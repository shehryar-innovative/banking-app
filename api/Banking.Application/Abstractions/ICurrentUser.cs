using Banking.Domain.Enums;

namespace Banking.Application.Abstractions;

/// <summary>The caller of the current request (from the validated JWT).</summary>
public interface ICurrentUser
{
    int? UserId { get; }
    UserRole? Role { get; }
    int? BankId { get; }
    string? CorrelationId { get; }
    string? IpAddress { get; }
}
