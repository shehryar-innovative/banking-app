using Banking.Application.Abstractions;
using Banking.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Banking.Application.Auth;

public class AuthService(IAppDbContext db, IPasswordHasher hasher, ITokenService tokens)
{
    // Hash of a random value, created once per process; compared against when the email is unknown (same cost as a real check).
    private static string? _dummyHash;
    private string DummyHash => _dummyHash ??= hasher.Hash(Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(16)));

    /// <summary>Returns null on bad credentials or inactive account (caller shows one generic message).</summary>
    public async Task<LoginResponse?> LoginAsync(LoginRequest req, string? ip, string? correlationId, CancellationToken ct)
    {
        var email = req.Email.Trim().ToLowerInvariant();
        var user = await db.Users.Include(u => u.Bank).FirstOrDefaultAsync(u => u.Email == email, ct);

        // Always run one hash check, even for unknown or inactive users, so response time does not reveal which emails exist.
        var passwordOk = hasher.Verify(user?.PasswordHash ?? DummyHash, req.Password);
        var ok = user is { IsActive: true }
                 && passwordOk
                 && (user.Role != Domain.Enums.UserRole.Bank || user.Bank is { IsActive: true });

        db.AuditLogs.Add(new AuditLog
        {
            UserId = user?.Id,
            Action = ok ? "Login" : "LoginFailed",
            Details = ok ? null : $"email={email}",
            IpAddress = ip,
            CorrelationId = correlationId,
        });
        await db.SaveChangesAsync(ct);

        if (!ok) return null;

        var (token, expires) = tokens.CreateToken(user!);
        return new LoginResponse(token, expires, ToInfo(user!));
    }

    public async Task<UserInfo?> GetUserAsync(int id, CancellationToken ct) =>
        await db.Users.Where(u => u.Id == id && u.IsActive)
            .Select(u => new UserInfo(u.Id, u.FullName, u.Email, u.Role.ToString(), u.BankId))
            .FirstOrDefaultAsync(ct);

    private static UserInfo ToInfo(AppUser u) => new(u.Id, u.FullName, u.Email, u.Role.ToString(), u.BankId);
}
