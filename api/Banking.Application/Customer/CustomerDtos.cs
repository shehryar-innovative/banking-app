using System.ComponentModel.DataAnnotations;
using Banking.Application.Common;
using Banking.Domain.Enums;

namespace Banking.Application.Customer;

public static class AccountNumberRule
{
    public const string Pattern = @"^\d{12}$";
    public const string Message = "Account number must be 12 digits.";
}

public record AccountDto(int Id, string AccountNumber, string BankName, string BankCode, decimal Balance, bool IsActive);

// ---- Statement ----
public class StatementQuery : PageQuery
{
    /// <summary>UTC date, inclusive. Default: 30 days before To.</summary>
    public DateTime? From { get; set; }
    /// <summary>UTC date, inclusive. Default: today.</summary>
    public DateTime? To { get; set; }
}

public record StatementLineDto(long EntryId, DateTime Date, string Reference, TransactionType Type, EntryDirection Direction,
    decimal Amount, decimal BalanceAfter, string? Description, string? CounterpartyAccount);

public record StatementDto(AccountDto Account, DateTime From, DateTime To, decimal TotalCredits, decimal TotalDebits,
    PagedResult<StatementLineDto> Lines);

// ---- Beneficiaries ----
public record BeneficiaryDto(int Id, string Nickname, string AccountNumber, string BankName, string AccountHolder, DateTime CreatedAt);

public record AddBeneficiaryRequest(
    [Required, StringLength(50, MinimumLength = 1)] string Nickname,
    [Required, RegularExpression(AccountNumberRule.Pattern, ErrorMessage = AccountNumberRule.Message)] string AccountNumber);

// ---- Transfers ----
public record TransferRequest(
    [Range(1, int.MaxValue, ErrorMessage = "Choose the account to transfer from.")] int FromAccountId,
    [Required, RegularExpression(AccountNumberRule.Pattern, ErrorMessage = AccountNumberRule.Message)] string ToAccountNumber,
    [Money(0.01)] decimal Amount,
    [MaxLength(140)] string? Description);

public record TransferResultDto(string Reference, decimal Amount, string FromAccountNumber, string ToAccountNumber,
    string ToAccountHolder, decimal BalanceAfter, DateTime CreatedAt);
