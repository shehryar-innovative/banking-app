using Banking.Application.Abstractions;
using Banking.Application.Common;
using Banking.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Banking.Application.Admin;

public class ActivityService(IAppDbContext db)
{
    public async Task<PagedResult<AuditLogDto>> AuditLogsAsync(AuditLogQuery q, CancellationToken ct)
    {
        DateRules.CheckInstants(q.From, q.To);
        var logs = db.AuditLogs.AsQueryable();
        if (q.From is { } from) logs = logs.Where(l => l.CreatedAt >= from);
        if (q.To is { } to) logs = logs.Where(l => l.CreatedAt < to);
        if (q.UserId is { } userId) logs = logs.Where(l => l.UserId == userId);
        if (!string.IsNullOrWhiteSpace(q.Action))
        {
            var action = q.Action.Trim();
            logs = logs.Where(l => l.Action == action);
        }

        var total = await logs.CountAsync(ct);
        var items = await (
            from l in logs.OrderByDescending(l => l.Id).Skip(q.Skip).Take(q.PageSize)
            join u in db.Users on l.UserId equals u.Id into us
            from u in us.DefaultIfEmpty()
            orderby l.Id descending
            select new AuditLogDto(l.Id, l.CreatedAt, l.UserId, u != null ? u.Email : null, l.Action, l.Details, l.CorrelationId, l.IpAddress)
        ).ToListAsync(ct);
        return new PagedResult<AuditLogDto>(items, q.Page, q.PageSize, total);
    }

    public async Task<OverviewDto> OverviewAsync(CancellationToken ct)
    {
        var today = DateTime.UtcNow.Date;
        var roles = await db.Users.GroupBy(u => u.Role).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct);
        int RoleCount(UserRole r) => roles.FirstOrDefault(x => x.Key == r)?.Count ?? 0;

        var txToday = db.Transactions.Where(t => t.CreatedAt >= today && t.Status == TransactionStatus.Completed);

        return new OverviewDto(
            Banks: await db.Banks.CountAsync(ct),
            ActiveBanks: await db.Banks.CountAsync(b => b.IsActive, ct),
            Customers: RoleCount(UserRole.User),
            BankStaff: RoleCount(UserRole.Bank),
            Admins: RoleCount(UserRole.Admin),
            Accounts: await db.Accounts.CountAsync(ct),
            TotalBalance: await db.Accounts.SumAsync(a => (decimal?)a.Balance, ct) ?? 0,
            TransactionsToday: await txToday.CountAsync(ct),
            VolumeToday: await txToday.SumAsync(t => (decimal?)t.Amount, ct) ?? 0,
            FailedLoginsToday: await db.AuditLogs.CountAsync(l => l.Action == "LoginFailed" && l.CreatedAt >= today, ct));
    }
}
