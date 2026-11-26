using System.Text.RegularExpressions;
using Banking.Application.Abstractions;
using Banking.Application.Admin;
using Banking.Domain.Entities;
using Banking.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Banking.Api.Seeding;

/// <summary>
/// Creates the first Admin from Seed:AdminEmail / Seed:AdminPassword (user secrets in development,
/// environment variables in production) only when no Admin exists yet. Remove the settings after first start.
/// </summary>
public static class AdminSeeder
{
    public static async Task SeedAsync(IServiceProvider services, IConfiguration config, ILogger logger)
    {
        var email = config["Seed:AdminEmail"]?.Trim().ToLowerInvariant();
        var password = config["Seed:AdminPassword"];
        if (string.IsNullOrEmpty(email) || string.IsNullOrEmpty(password)) return;

        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<IAppDbContext>();
        if (await db.Users.AnyAsync(u => u.Role == UserRole.Admin))
        {
            logger.LogInformation("Admin already exists; Seed settings ignored (they can be removed).");
            return;
        }
        if (!Regex.IsMatch(password, PasswordRule.Pattern))
            throw new InvalidOperationException($"Seed:AdminPassword is too weak. {PasswordRule.Message}");

        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
        db.Users.Add(new AppUser
        {
            FullName = "System Admin",
            Email = email,
            PasswordHash = hasher.Hash(password),
            Role = UserRole.Admin,
        });
        await db.SaveChangesAsync();
        logger.LogWarning("Seeded first admin {Email}. Remove the Seed settings now.", email);
    }
}
