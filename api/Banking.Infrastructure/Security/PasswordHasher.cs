using Banking.Application.Abstractions;
using Microsoft.AspNetCore.Identity;

namespace Banking.Infrastructure.Security;

/// <summary>PBKDF2 (ASP.NET Core Identity v3 format) with per-password salt.</summary>
public class PasswordHasher : IPasswordHasher
{
    private static readonly PasswordHasher<object> Inner = new();

    public string Hash(string password) => Inner.HashPassword(null!, password);

    public bool Verify(string hash, string password) =>
        Inner.VerifyHashedPassword(null!, hash, password) != PasswordVerificationResult.Failed;
}
