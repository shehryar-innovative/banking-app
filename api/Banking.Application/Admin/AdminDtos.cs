using System.ComponentModel.DataAnnotations;
using Banking.Application.Common;
using Banking.Domain.Enums;

namespace Banking.Application.Admin;

// ---- Banks ----
public record BankDto(int Id, string Name, string Code, bool IsActive, DateTime CreatedAt, int StaffCount, int AccountCount);

public record CreateBankRequest(
    [Required, StringLength(100, MinimumLength = 2)] string Name,
    [Required, RegularExpression("^[A-Za-z0-9]{2,10}$", ErrorMessage = "Code must be 2-10 letters or digits.")] string Code);

public record UpdateBankRequest(
    [Required, StringLength(100, MinimumLength = 2)] string Name,
    bool IsActive);

// ---- Users ----
public record AccountSummaryDto(int Id, string AccountNumber, int BankId, string BankName, decimal Balance, bool IsActive);

public record UserDto(int Id, string FullName, string Email, UserRole Role, int? BankId, string? BankName,
    bool IsActive, DateTime CreatedAt, IReadOnlyList<AccountSummaryDto> Accounts);

public static class PasswordRule
{
    public const string Pattern = @"^(?=.*[A-Za-z])(?=.*\d).{8,100}$";
    public const string Message = "Password must be 8-100 characters and contain a letter and a digit.";
}

/// <summary>
/// Role User: BankId = bank where the first account is opened (InitialDeposit optional).
/// Role Bank: BankId = bank the staff member works for. Role Admin: no BankId.
/// </summary>
public record CreateUserRequest(
    [Required, StringLength(100, MinimumLength = 2)] string FullName,
    [Required, EmailAddress, MaxLength(256)] string Email,
    [Required, RegularExpression(PasswordRule.Pattern, ErrorMessage = PasswordRule.Message)] string Password,
    [Required, EnumDataType(typeof(UserRole))] UserRole Role,
    int? BankId,
    [Money] decimal? InitialDeposit);

public record UpdateUserRequest(
    [Required, StringLength(100, MinimumLength = 2)] string FullName,
    bool IsActive);

public record ResetPasswordRequest(
    [Required, RegularExpression(PasswordRule.Pattern, ErrorMessage = PasswordRule.Message)] string NewPassword);

public class UserQuery : PageQuery
{
    public UserRole? Role { get; set; }
    public int? BankId { get; set; }
    public bool? IsActive { get; set; }
    [MaxLength(100)] public string? Search { get; set; }
}

// ---- Activity ----
public record AuditLogDto(long Id, DateTime CreatedAt, int? UserId, string? UserEmail, string Action, string? Details, string? CorrelationId, string? IpAddress);

public class AuditLogQuery : PageQuery
{
    public DateTime? From { get; set; }
    public DateTime? To { get; set; }
    public int? UserId { get; set; }
    [MaxLength(100)] public string? Action { get; set; }
}

public record OverviewDto(int Banks, int ActiveBanks, int Customers, int BankStaff, int Admins,
    int Accounts, decimal TotalBalance, int TransactionsToday, decimal VolumeToday, int FailedLoginsToday);
