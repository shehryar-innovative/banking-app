using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using Banking.Application.Abstractions;
using Banking.Domain.Entities;

namespace Banking.Application.Common;

public record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int Total);

public class PageQuery
{
    [Range(1, int.MaxValue)] public int Page { get; set; } = 1;
    [Range(1, 100)] public int PageSize { get; set; } = 20;
    public int Skip => (Page - 1) * PageSize;
}

/// <summary>Money: positive-or-zero, at most 2 decimal places.</summary>
public class MoneyAttribute(double min = 0) : ValidationAttribute("{0} must be at least " + min + " with at most 2 decimal places.")
{
    public override bool IsValid(object? value) =>
        value is null || value is decimal d && d >= (decimal)min && d <= 1_000_000_000m && decimal.Round(d, 2) == d;
}

public static class Generators
{
    public static string AccountNumber() => RandomDigits(12);

    public static string TransactionReference() => $"TXN{DateTime.UtcNow:yyyyMMddHHmmss}{RandomDigits(6)}";

    private static string RandomDigits(int n) =>
        string.Concat(Enumerable.Range(0, n).Select(i => RandomNumberGenerator.GetInt32(i == 0 ? 1 : 0, 10)));
}

public static class AuditExtensions
{
    public static void Audit(this IAppDbContext db, ICurrentUser user, string action, string? details = null) =>
        db.AuditLogs.Add(new AuditLog
        {
            UserId = user.UserId,
            Action = action,
            Details = details,
            CorrelationId = user.CorrelationId,
            IpAddress = user.IpAddress,
        });
}
