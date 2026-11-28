using System.Net;
using System.Net.Http.Json;
using Banking.Api.Tests.Infrastructure;

namespace Banking.Api.Tests;

[Collection(ApiCollection.Name)]
public class AuthTests(ApiFactory factory)
{
    private readonly TestApi _api = new(factory);

    [Fact]
    public async Task Login_with_valid_credentials_returns_token_and_role()
    {
        var res = await _api.Anonymous().PostAsJsonAsync("/api/auth/login", new { email = ApiFactory.AdminEmail, password = ApiFactory.AdminPassword });

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var body = await res.Json();
        Assert.False(string.IsNullOrEmpty(body.GetProperty("token").GetString()));
        Assert.Equal("Admin", body.GetProperty("user").GetProperty("role").GetString());
        Assert.EndsWith("Z", body.GetProperty("expiresAt").GetString()); // times are UTC
    }

    [Fact]
    public async Task Login_email_is_case_insensitive()
    {
        var res = await _api.Anonymous().PostAsJsonAsync("/api/auth/login", new { email = ApiFactory.AdminEmail.ToUpperInvariant(), password = ApiFactory.AdminPassword });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
    }

    [Fact]
    public async Task Login_with_wrong_password_is_401_with_generic_message()
    {
        var res = await _api.Anonymous().PostAsJsonAsync("/api/auth/login", new { email = ApiFactory.AdminEmail, password = "WrongPass123" });

        var body = await res.AssertProblem(HttpStatusCode.Unauthorized);
        Assert.Equal("Invalid email or password.", body.GetProperty("title").GetString());
    }

    [Fact]
    public async Task Login_for_unknown_email_gives_same_message_as_wrong_password()
    {
        var res = await _api.Anonymous().PostAsJsonAsync("/api/auth/login", new { email = "nobody@banking.test", password = "WrongPass123" });

        var body = await res.AssertProblem(HttpStatusCode.Unauthorized);
        Assert.Equal("Invalid email or password.", body.GetProperty("title").GetString());
    }

    [Fact]
    public async Task Login_validates_input()
    {
        var res = await _api.Anonymous().PostAsJsonAsync("/api/auth/login", new { email = "not-an-email", password = "short" });

        await res.AssertFieldError("Email");
    }

    [Fact]
    public async Task Me_returns_the_signed_in_user()
    {
        var res = await (await _api.Admin()).GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Equal(ApiFactory.AdminEmail, (await res.Json()).GetProperty("email").GetString());
    }

    [Fact]
    public async Task Health_is_public_but_everything_else_needs_a_token()
    {
        var client = _api.Anonymous();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/health")).StatusCode);
        await (await client.GetAsync("/api/auth/me")).AssertProblem(HttpStatusCode.Unauthorized);
        await (await client.GetAsync("/api/customer/accounts")).AssertProblem(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Tampered_token_is_rejected()
    {
        var admin = await _api.Admin();
        var token = admin.DefaultRequestHeaders.Authorization!.Parameter!;
        var client = _api.Anonymous();
        client.DefaultRequestHeaders.Authorization = new("Bearer", token[..^4] + "AAAA");

        await (await client.GetAsync("/api/auth/me")).AssertProblem(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Correlation_id_is_echoed_when_safe_and_generated_otherwise()
    {
        var client = _api.Anonymous();

        var mine = new HttpRequestMessage(HttpMethod.Get, "/api/health");
        mine.Headers.Add("X-Correlation-ID", "test-1234-abcd");
        var echoed = await client.SendAsync(mine);
        Assert.Equal("test-1234-abcd", echoed.Headers.GetValues("X-Correlation-ID").Single());

        var unsafeId = new HttpRequestMessage(HttpMethod.Get, "/api/health");
        unsafeId.Headers.TryAddWithoutValidation("X-Correlation-ID", "<script>alert(1)</script>");
        var replaced = await client.SendAsync(unsafeId);
        Assert.Matches("^[A-Za-z0-9-]{8,64}$", replaced.Headers.GetValues("X-Correlation-ID").Single());
    }

    [Fact]
    public async Task Deactivated_user_loses_access_immediately_even_with_a_valid_token()
    {
        var bank = await _api.CreateBank();
        var customer = await _api.CreateCustomer(bank.Id);
        var client = await _api.SignIn(customer.Email, customer.Password);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/customer/accounts")).StatusCode);

        var admin = await _api.Admin();
        var deactivate = await admin.PutAsJsonAsync($"/api/admin/users/{customer.UserId}", new { fullName = "Test Customer", isActive = false });
        Assert.Equal(HttpStatusCode.OK, deactivate.StatusCode);

        await (await client.GetAsync("/api/customer/accounts")).AssertProblem(HttpStatusCode.Unauthorized);
        var login = await _api.Anonymous().PostAsJsonAsync("/api/auth/login", new { email = customer.Email, password = customer.Password });
        await login.AssertProblem(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Staff_of_a_deactivated_bank_lose_access()
    {
        var bank = await _api.CreateBank();
        var staff = await _api.CreateStaff(bank.Id);
        var client = await _api.SignIn(staff.Email, staff.Password);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/bank/summary")).StatusCode);

        var admin = await _api.Admin();
        await admin.PutAsJsonAsync($"/api/admin/banks/{bank.Id}", new { name = $"Test Bank {bank.Code}", isActive = false });

        await (await client.GetAsync("/api/bank/summary")).AssertProblem(HttpStatusCode.Unauthorized);
    }
}
