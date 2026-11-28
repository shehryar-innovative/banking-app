using Banking.Domain.Enums;

namespace Banking.Domain.Entities;

/// <summary>One money movement. Its LedgerEntries record the debit/credit per account.</summary>
public class Transaction
{
    public long Id { get; set; }
    public string Reference { get; set; } = "";
    public TransactionType Type { get; set; }
    public TransactionStatus Status { get; set; } = TransactionStatus.Completed;
    public int? FromAccountId { get; set; }
    public int? ToAccountId { get; set; }
    public decimal Amount { get; set; }
    public string? Description { get; set; }
    public int? InitiatedByUserId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Account? FromAccount { get; set; }
    public Account? ToAccount { get; set; }
    public ICollection<LedgerEntry> Entries { get; set; } = [];
}
