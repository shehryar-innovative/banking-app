using System.Globalization;
using Banking.Application.Abstractions;
using Banking.Application.Common;
using Banking.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Banking.Application.BankPortal;

/// <summary>
/// Bank staff portal. The bank is always taken from the caller's token (bank_id claim), never from the request,
/// so staff can only ever see their own bank's data.
/// </summary>
public class BankPortalService(IAppDbContext db, ICurrentUser me)
{
    private int MyBankId => me.BankId ?? throw new ForbiddenException("Your login is not linked to a bank.");

    // ---------------- Summary ----------------

    public async Task<BankSummaryDto> SummaryAsync(CancellationToken ct)
    {
        var bankId = MyBankId;
        var bank = await db.Banks.Where(b => b.Id == bankId).Select(b => new { b.Name, b.Code }).FirstAsync(ct);
        var accounts = db.Accounts.Where(a => a.BankId == bankId);
        var today = DateTime.UtcNow.Date;
        var entriesToday = db.LedgerEntries.Where(e => e.Account.BankId == bankId && e.CreatedAt >= today);

        return new BankSummaryDto(bank.Name, bank.Code,
            Accounts: await accounts.CountAsync(ct),
            ActiveAccounts: await accounts.CountAsync(a => a.IsActive, ct),
            Customers: await accounts.Select(a => a.UserId).Distinct().CountAsync(ct),
            TotalBalance: await accounts.SumAsync(a => (decimal?)a.Balance, ct) ?? 0,
            CashInToday: await entriesToday.Where(e => e.Direction == EntryDirection.Credit).SumAsync(e => (decimal?)e.Amount, ct) ?? 0,
            CashOutToday: await entriesToday.Where(e => e.Direction == EntryDirection.Debit).SumAsync(e => (decimal?)e.Amount, ct) ?? 0,
            TransactionsToday: await entriesToday.Select(e => e.TransactionId).Distinct().CountAsync(ct));
    }

    // ---------------- Transaction logs ----------------

    public async Task<PagedResult<TransactionLogDto>> TransactionLogsAsync(TransactionLogQuery q, CancellationToken ct)
    {
        var bankId = MyBankId;
        DateRules.CheckDates(q.From, q.To);
        if (q.From > q.To) throw new ValidationException("From", "From date must be on or before To date.");

        var txns = db.Transactions.Where(t =>
            (t.FromAccount != null && t.FromAccount.BankId == bankId) || (t.ToAccount != null && t.ToAccount.BankId == bankId));

        if (q.From is { } from) txns = txns.Where(t => t.CreatedAt >= from.Date);
        if (q.To is { } to) { var end = to.Date.AddDays(1); txns = txns.Where(t => t.CreatedAt < end); }
        if (q.Type is { } type) txns = txns.Where(t => t.Type == type);
        if (!string.IsNullOrWhiteSpace(q.AccountNumber))
        {
            var n = q.AccountNumber.Trim();
            txns = txns.Where(t => (t.FromAccount != null && t.FromAccount.AccountNumber == n) || (t.ToAccount != null && t.ToAccount.AccountNumber == n));
        }
        if (!string.IsNullOrWhiteSpace(q.Reference))
        {
            var r = q.Reference.Trim();
            txns = txns.Where(t => t.Reference == r);
        }

        var total = await txns.CountAsync(ct);
        var rows = await txns.OrderByDescending(t => t.Id).Skip(q.Skip).Take(q.PageSize)
            .Select(t => new
            {
                t.Id, t.Reference, t.Type, t.Status, t.Amount, t.CreatedAt, t.Description,
                FromNo = t.FromAccount != null ? t.FromAccount.AccountNumber : null,
                FromBankId = t.FromAccount != null ? (int?)t.FromAccount.BankId : null,
                FromCode = t.FromAccount != null ? t.FromAccount.Bank.Code : null,
                ToNo = t.ToAccount != null ? t.ToAccount.AccountNumber : null,
                ToBankId = t.ToAccount != null ? (int?)t.ToAccount.BankId : null,
                ToCode = t.ToAccount != null ? t.ToAccount.Bank.Code : null,
            })
            .ToListAsync(ct);

        var items = rows.Select(t =>
        {
            bool fromMine = t.FromBankId == bankId, toMine = t.ToBankId == bankId;
            var direction = fromMine && toMine ? FlowDirection.Internal : toMine ? FlowDirection.In : FlowDirection.Out;
            return new TransactionLogDto(t.Id, t.Reference, t.Type, t.Status, direction, t.Amount, t.CreatedAt,
                fromMine ? t.FromNo : Mask(t.FromNo), t.FromCode,
                toMine ? t.ToNo : Mask(t.ToNo), t.ToCode, t.Description);
        }).ToList();

        return new PagedResult<TransactionLogDto>(items, q.Page, q.PageSize, total);
    }

    private static string? Mask(string? accountNumber) =>
        accountNumber is { Length: > 4 } ? new string('*', accountNumber.Length - 4) + accountNumber[^4..] : accountNumber;

    // ---------------- Cash-in / cash-out report ----------------

    /// <summary>Cash-in = credits to this bank's accounts; cash-out = debits from them (deposits, withdrawals and transfers).</summary>
    public async Task<CashReportDto> CashReportAsync(CashReportQuery q, CancellationToken ct)
    {
        var bankId = MyBankId;
        DateRules.CheckDates(q.From, q.To);
        var bank = await db.Banks.Where(b => b.Id == bankId).Select(b => new { b.Name, b.Code }).FirstAsync(ct);

        var to = (q.To ?? DateTime.UtcNow).Date;
        var from = (q.From ?? DefaultFrom(q.Period, to)).Date;
        if (from > to) throw new ValidationException("From", "From date must be on or before To date.");

        // Align the range to whole periods so the first and last rows are complete weeks / months.
        from = PeriodStart(q.Period, from);
        to = NextPeriodStart(q.Period, PeriodStart(q.Period, to)).AddDays(-1);
        var maxDays = q.Period == ReportPeriod.Daily ? 366 : 3 * 366;
        if ((to - from).TotalDays > maxDays)
            throw new ValidationException("From", q.Period == ReportPeriod.Daily
                ? "A daily report can cover at most one year."
                : "A weekly or monthly report can cover at most three years.");

        // Aggregate per day in SQL, then roll days up into periods in memory (at most ~1100 small rows).
        var end = to.AddDays(1);
        var daily = await db.LedgerEntries
            .Where(e => e.Account.BankId == bankId && e.CreatedAt >= from && e.CreatedAt < end)
            .GroupBy(e => new { Day = e.CreatedAt.Date, e.Direction })
            .Select(g => new { g.Key.Day, g.Key.Direction, Amount = g.Sum(e => e.Amount), Count = g.Count() })
            .ToListAsync(ct);

        var rows = new List<CashReportRow>();
        for (var start = from; start <= to; start = NextPeriodStart(q.Period, start))
        {
            var next = NextPeriodStart(q.Period, start);
            var inPeriod = daily.Where(d => d.Day >= start && d.Day < next).ToList();
            var cashIn = inPeriod.Where(d => d.Direction == EntryDirection.Credit).Sum(d => d.Amount);
            var cashOut = inPeriod.Where(d => d.Direction == EntryDirection.Debit).Sum(d => d.Amount);
            rows.Add(new CashReportRow(start, next.AddDays(-1), Label(q.Period, start), cashIn, cashOut, cashIn - cashOut,
                inPeriod.Where(d => d.Direction == EntryDirection.Credit).Sum(d => d.Count),
                inPeriod.Where(d => d.Direction == EntryDirection.Debit).Sum(d => d.Count)));
        }

        var totalIn = rows.Sum(r => r.CashIn);
        var totalOut = rows.Sum(r => r.CashOut);
        return new CashReportDto(bank.Name, bank.Code, q.Period, from, to, totalIn, totalOut, totalIn - totalOut,
            rows.Sum(r => r.InCount), rows.Sum(r => r.OutCount), rows);
    }

    private static DateTime DefaultFrom(ReportPeriod p, DateTime to) => p switch
    {
        ReportPeriod.Weekly => PeriodStart(p, to).AddDays(-7 * 11),
        ReportPeriod.Monthly => PeriodStart(p, to).AddMonths(-11),
        _ => to.AddDays(-29),
    };

    private static DateTime PeriodStart(ReportPeriod p, DateTime d) => p switch
    {
        ReportPeriod.Weekly => d.AddDays(-(((int)d.DayOfWeek + 6) % 7)), // Monday
        ReportPeriod.Monthly => new DateTime(d.Year, d.Month, 1),
        _ => d,
    };

    private static DateTime NextPeriodStart(ReportPeriod p, DateTime start) => p switch
    {
        ReportPeriod.Weekly => start.AddDays(7),
        ReportPeriod.Monthly => start.AddMonths(1),
        _ => start.AddDays(1),
    };

    private static string Label(ReportPeriod p, DateTime start) => p switch
    {
        ReportPeriod.Weekly => $"{ISOWeek.GetYear(start)}-W{ISOWeek.GetWeekOfYear(start):00}",
        ReportPeriod.Monthly => start.ToString("yyyy-MM", CultureInfo.InvariantCulture),
        _ => start.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
    };
}
