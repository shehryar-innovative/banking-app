namespace Banking.Domain.Entities;

public class Beneficiary
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public string Nickname { get; set; } = "";
    public string AccountNumber { get; set; } = "";
    public int BankId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public AppUser User { get; set; } = null!;
    public Bank Bank { get; set; } = null!;
}
