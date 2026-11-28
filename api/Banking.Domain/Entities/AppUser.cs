using Banking.Domain.Enums;

namespace Banking.Domain.Entities;

public class AppUser
{
    public int Id { get; set; }
    public string FullName { get; set; } = "";
    public string Email { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public UserRole Role { get; set; }
    /// <summary>Set only for Bank-role users: the bank they work for.</summary>
    public int? BankId { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Bank? Bank { get; set; }
    public ICollection<Account> Accounts { get; set; } = [];
    public ICollection<Beneficiary> Beneficiaries { get; set; } = [];
}
