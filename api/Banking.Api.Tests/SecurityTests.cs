using System.Net;
using System.Net.Http.Json;
using Banking.Api.Tests.Infrastructure;
using Banking.Application.Abstractions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Banking.Api.Tests;

[Collection(ApiCollection.Name)]
public class SecurityTests(ApiFactory factory)
{
    private readonly TestApi _api = new(factory);

    [Fact]
    public async Task Login_attempts_are_rate_limited_per_client()
    {
        // Same database, but with the production-like limit lowered to 3 per minute.
        using var limited = factory.WithWebHostBuilder(b => b.UseSetting("RateLimiting:Login:PermitLimit", "3"));
        var client = limited.CreateClient();
        var wrong = new { email = ApiFactory.AdminEmail, password = "WrongPass123" };

        for (var i = 0; i < 3; i++)
            await (await client.PostAsJsonAsync("/api/auth/login", wrong)).AssertProblem(HttpStatusCode.Unauthorized);

        // Even the correct password is refused once the limit is hit.
        var blocked = await client.PostAsJsonAsync("/api/auth/login", new { email = ApiFactory.AdminEmail, password = ApiFactory.AdminPassword });
        var body = await blocked.AssertProblem(HttpStatusCode.TooManyRequests);
        Assert.Contains("Too many sign-in attempts", body.GetProperty("title").GetString());
        Assert.True(blocked.Headers.RetryAfter is not null);

        // Other endpoints are not limited.
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/health")).StatusCode);
    }

    [Fact]
    public async Task Unknown_email_costs_one_password_hash_check_like_a_real_account()
    {
        var counter = new CountingHasher();
        using var counted = factory.WithWebHostBuilder(b => b.ConfigureTestServices(s =>
        {
            var real = s.BuildServiceProvider().GetRequiredService<IPasswordHasher>();
            counter.Inner = real;
            s.AddSingleton<IPasswordHasher>(counter);
        }));
        var client = counted.CreateClient();

        await client.PostAsJsonAsync("/api/auth/login", new { email = ApiFactory.AdminEmail, password = "WrongPass123" });
        var knownChecks = counter.Verifies;
        await client.PostAsJsonAsync("/api/auth/login", new { email = "nobody.at.all@banking.test", password = "WrongPass123" });
        var unknownChecks = counter.Verifies - knownChecks;

        Assert.Equal(1, knownChecks);
        Assert.Equal(1, unknownChecks); // no timing shortcut that reveals which emails exist
    }

    [Theory]
    [InlineData("/api/health")]              // 200
    [InlineData("/api/customer/accounts")]   // 401 problem
    public async Task Responses_carry_security_headers_and_are_not_cached(string path)
    {
        var res = await _api.Anonymous().GetAsync(path);

        Assert.Equal("nosniff", res.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", res.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("no-referrer", res.Headers.GetValues("Referrer-Policy").Single());
        Assert.Contains("frame-ancestors 'none'", res.Headers.GetValues("Content-Security-Policy").Single());
        Assert.True(res.Headers.CacheControl?.NoStore);
    }

    private sealed class CountingHasher : IPasswordHasher
    {
        private int _verifies;
        public IPasswordHasher Inner { get; set; } = null!;
        public int Verifies => Volatile.Read(ref _verifies);
        public string Hash(string password) => Inner.Hash(password);
        public bool Verify(string hash, string password)
        {
            Interlocked.Increment(ref _verifies);
            return Inner.Verify(hash, password);
        }
    }
}
