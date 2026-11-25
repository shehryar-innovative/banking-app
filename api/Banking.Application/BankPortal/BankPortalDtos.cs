using System.ComponentModel.DataAnnotations;
using Banking.Application.Common;
using Banking.Domain.Enums;

namespace Banking.Application.BankPortal;

/// <summary>Direction of a transaction relative to the caller's bank.</summary>
public enum FlowDirection { In = 1, Out = 2, Internal = 3 }

public enum ReportPeriod { Daily = 1, Weekly = 2, Monthly = 3 }

// ---- Transaction logs ----
public class TransactionLogQuery : PageQuery
{
    /// <summary>UTC date, inclusive.</summary>
    public DateTime? From { get; set; }
    /// <summary>UTC date, inclusive.</summary>
    public DateTime? To { get; set; }
    public TransactionType? Type { get; set; }
    [RegularExpression(@"^\d{12}$", ErrorMessage = "Account number must be 12 digits.")] public string? AccountNumber { get; set; }
    [MaxLength(40)] public string? Reference { get; set; }
}

/// <summary>Account numbers at other banks are masked (last 4 digits only).</summary>
public record TransactionLogDto(long Id, string Reference, TransactionType Type, TransactionStatus Status, FlowDirection Direction,
    decimal Amount, DateTime CreatedAt, string? FromAccount, string? FromBankCode, string? ToAccount, string? ToBankCode, string? Description);

// ---- Cash-in / cash-out report ----
public class CashReportQuery
{
    [EnumDataType(typeof(ReportPeriod))] public ReportPeriod Period { get; set; } = ReportPeriod.Daily;
    /// <summary>UTC date, inclusive. Default depends on period (30 days / 12 weeks / 12 months).</summary>
    public DateTime? From { get; set; }
    /// <summary>UTC date, inclusive. Default: today.</summary>
    public DateTime? To { get; set; }
}

public record CashReportRow(DateTime PeriodStart, DateTime PeriodEnd, string Label,
    decimal CashIn, decimal CashOut, decimal Net, int InCount, int OutCount);

public record CashReportDto(string BankName, string BankCode, ReportPeriod Period, DateTime From, DateTime To,
    decimal TotalCashIn, decimal TotalCashOut, decimal Net, int InCount, int OutCount, IReadOnlyList<CashReportRow> Rows);

// ---- Dashboard summary ----
public record BankSummaryDto(string BankName, string BankCode, int Accounts, int ActiveAccounts, int Customers,
    decimal TotalBalance, decimal CashInToday, decimal CashOutToday, int TransactionsToday);
