using Banking.Application.Abstractions;
using Banking.Domain.Entities;
using Banking.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Banking.Api.Seeding;

/// <summary>Development only: creates the first Admin from user secrets (Seed:AdminEmail / Seed:AdminPassword).</summary>
public static class DevSeeder
{
    public static async Task SeedAsync(IServiceProvider services, IConfiguration config, ILogger logger)
    {
        var email = config["Seed:AdminEmail"]?.Trim().ToLowerInvariant();
        var password = config["Seed:AdminPassword"];
        if (string.IsNullOrEmpty(email) || string.IsNullOrEmpty(password)) return;

        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<IAppDbContext>();
        if (await db.Users.AnyAsync(u => u.Role == UserRole.Admin)) return;

        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
        db.Users.Add(new AppUser
        {
            FullName = "System Admin",
            Email = email,
            PasswordHash = hasher.Hash(password),
            Role = UserRole.Admin,
        });
        await db.SaveChangesAsync();
        logger.LogInformation("Seeded admin user {Email}", email);
    }
}
