namespace Banking.Domain.Entities;

public class Account
{
    public int Id { get; set; }
    public string AccountNumber { get; set; } = "";
    public int UserId { get; set; }
    public int BankId { get; set; }
    public decimal Balance { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public byte[] RowVersion { get; set; } = [];

    public AppUser User { get; set; } = null!;
    public Bank Bank { get; set; } = null!;
    public ICollection<LedgerEntry> Entries { get; set; } = [];
}
