using System.Security.Cryptography;
using Banking.Application.Abstractions;
using Banking.Domain.Entities;
using Banking.Domain.Enums;
using Banking.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Banking.Api.Tests.Infrastructure;

/// <summary>
/// Runs the real API in-process against a throwaway SQL Server database (BankingDb_Test_xxxxxxxx),
/// created from the real migrations and deleted after the run. Uses Windows authentication, so no
/// password is needed. The "Testing" environment means user secrets (the dev database) are never loaded.
/// </summary>
public sealed class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string AdminEmail = "test.admin@banking.test";
    public static readonly string AdminPassword = "Adm1n-" + RandomNumberGenerator.GetHexString(12);

    private readonly string _dbName = $"BankingDb_Test_{Guid.NewGuid():N}"[..23];
    private string ConnectionString =>
        Environment.GetEnvironmentVariable("BANKING_TEST_SQL")?.Replace("{db}", _dbName)
        ?? $"Server=localhost;Database={_dbName};Integrated Security=True;TrustServerCertificate=True;";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        if (!_dbName.StartsWith("BankingDb_Test_", StringComparison.Ordinal))
            throw new InvalidOperationException("Refusing to run tests against a non-test database.");

        builder.UseEnvironment("Testing");
        // UseSetting values are visible to Program's early configuration reads.
        builder.UseSetting("ConnectionStrings:BankingDb", ConnectionString);
        builder.UseSetting("Jwt:Key", Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)));
        builder.UseSetting("RateLimiting:Login:PermitLimit", "100000"); // tests sign in a lot; SecurityTests checks the real limit
        builder.ConfigureLogging(l => l.SetMinimumLevel(LogLevel.Warning));
        builder.ConfigureTestServices(s => s.AddControllers().AddApplicationPart(typeof(ThrowingController).Assembly));
    }

    public async Task InitializeAsync()
    {
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<BankingDbContext>();
        if (!db.Database.GetDbConnection().Database.StartsWith("BankingDb_Test_", StringComparison.Ordinal))
            throw new InvalidOperationException("Refusing to migrate a non-test database.");
        await db.Database.MigrateAsync();

        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
        db.Users.Add(new AppUser { FullName = "Test Admin", Email = AdminEmail, PasswordHash = hasher.Hash(AdminPassword), Role = UserRole.Admin });
        await db.SaveChangesAsync();
    }

    async Task IAsyncLifetime.DisposeAsync()
    {
        using (var scope = Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<BankingDbContext>();
            if (db.Database.GetDbConnection().Database.StartsWith("BankingDb_Test_", StringComparison.Ordinal))
                await db.Database.EnsureDeletedAsync();
        }
        await base.DisposeAsync();
    }
}

/// <summary>All API test classes share one factory (one test database per run).</summary>
[CollectionDefinition(Name)]
public sealed class ApiCollection : ICollectionFixture<ApiFactory>
{
    public const string Name = "api";
}
