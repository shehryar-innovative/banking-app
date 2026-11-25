using Banking.Domain.Enums;

namespace Banking.Domain.Entities;

/// <summary>Debit or credit on one account. Credits = cash-in, debits = cash-out.</summary>
public class LedgerEntry
{
    public long Id { get; set; }
    public long TransactionId { get; set; }
    public int AccountId { get; set; }
    public EntryDirection Direction { get; set; }
    public decimal Amount { get; set; }
    public decimal BalanceAfter { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Transaction Transaction { get; set; } = null!;
    public Account Account { get; set; } = null!;
}
