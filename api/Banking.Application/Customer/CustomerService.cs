using Banking.Application.Abstractions;
using Banking.Application.Common;
using Banking.Domain.Entities;
using Banking.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Banking.Application.Customer;

/// <summary>Customer self-service. Every query is filtered by the caller's user ID, so other customers' data is unreachable.</summary>
public class CustomerService(IAppDbContext db, ICurrentUser me)
{
    private int MyId => me.UserId ?? throw new ForbiddenException();

    private IQueryable<Account> MyAccounts => db.Accounts.Where(a => a.UserId == MyId);

    public async Task<IReadOnlyList<AccountDto>> AccountsAsync(CancellationToken ct) =>
        await MyAccounts.OrderBy(a => a.Id)
            .Select(a => new AccountDto(a.Id, a.AccountNumber, a.Bank.Name, a.Bank.Code, a.Balance, a.IsActive))
            .ToListAsync(ct);

    public async Task<StatementDto> StatementAsync(int accountId, StatementQuery q, CancellationToken ct)
    {
        var account = await MyAccounts.Where(a => a.Id == accountId)
                          .Select(a => new AccountDto(a.Id, a.AccountNumber, a.Bank.Name, a.Bank.Code, a.Balance, a.IsActive))
                          .FirstOrDefaultAsync(ct)
                      ?? throw new NotFoundException("Account not found.");

        DateRules.CheckDates(q.From, q.To);
        var to = (q.To ?? DateTime.UtcNow).Date;
        var from = (q.From ?? to.AddDays(-30)).Date;
        if (from > to) throw new ValidationException("From", "From date must be on or before To date.");
        if ((to - from).TotalDays > 366) throw new ValidationException("From", "Statement range cannot exceed one year.");

        var end = to.AddDays(1);
        var entries = db.LedgerEntries.Where(e => e.AccountId == accountId && e.CreatedAt >= from && e.CreatedAt < end);

        var totals = await entries.GroupBy(_ => 1).Select(g => new
        {
            Credits = g.Where(e => e.Direction == EntryDirection.Credit).Sum(e => (decimal?)e.Amount) ?? 0,
            Debits = g.Where(e => e.Direction == EntryDirection.Debit).Sum(e => (decimal?)e.Amount) ?? 0,
            Count = g.Count(),
        }).FirstOrDefaultAsync(ct);

        var lines = await entries.OrderByDescending(e => e.Id).Skip(q.Skip).Take(q.PageSize)
            .Select(e => new StatementLineDto(
                e.Id, e.CreatedAt, e.Transaction.Reference, e.Transaction.Type, e.Direction, e.Amount, e.BalanceAfter,
                e.Transaction.Description,
                e.Direction == EntryDirection.Debit
                    ? (e.Transaction.ToAccount != null ? e.Transaction.ToAccount.AccountNumber : null)
                    : (e.Transaction.FromAccount != null ? e.Transaction.FromAccount.AccountNumber : null)))
            .ToListAsync(ct);

        return new StatementDto(account, from, to, totals?.Credits ?? 0, totals?.Debits ?? 0,
            new PagedResult<StatementLineDto>(lines, q.Page, q.PageSize, totals?.Count ?? 0));
    }

    // ---- Beneficiaries ----

    public async Task<IReadOnlyList<BeneficiaryDto>> BeneficiariesAsync(CancellationToken ct)
    {
        var rows = await db.Beneficiaries.Where(b => b.UserId == MyId).OrderBy(b => b.Nickname)
            .Select(b => new
            {
                b.Id, b.Nickname, b.AccountNumber, BankName = b.Bank.Name, b.CreatedAt,
                Holder = db.Accounts.Where(a => a.AccountNumber == b.AccountNumber).Select(a => a.User.FullName).FirstOrDefault(),
            })
            .ToListAsync(ct);
        return rows.Select(r => new BeneficiaryDto(r.Id, r.Nickname, r.AccountNumber, r.BankName, MaskName(r.Holder), r.CreatedAt)).ToList();
    }

    public async Task<BeneficiaryDto> AddBeneficiaryAsync(AddBeneficiaryRequest req, CancellationToken ct)
    {
        var number = req.AccountNumber.Trim();
        var target = await db.Accounts.Where(a => a.AccountNumber == number)
                         .Select(a => new { a.UserId, a.BankId, BankName = a.Bank.Name, Holder = a.User.FullName, a.IsActive })
                         .FirstOrDefaultAsync(ct)
                     ?? throw new NotFoundException("No account found with this account number.");
        if (target.UserId == MyId)
            throw new ValidationException("AccountNumber", "You cannot add your own account as a beneficiary.");
        if (!target.IsActive)
            throw new BusinessRuleException("This account is not active.");
        if (await db.Beneficiaries.AnyAsync(b => b.UserId == MyId && b.AccountNumber == number, ct))
            throw new ConflictException("This beneficiary is already saved.");

        var beneficiary = new Beneficiary { UserId = MyId, Nickname = req.Nickname.Trim(), AccountNumber = number, BankId = target.BankId };
        db.Beneficiaries.Add(beneficiary);
        await db.SaveChangesAsync(ct);
        db.Audit(me, "BeneficiaryAdded", $"beneficiaryId={beneficiary.Id}");
        await db.SaveChangesAsync(ct);

        return new BeneficiaryDto(beneficiary.Id, beneficiary.Nickname, number, target.BankName, MaskName(target.Holder), beneficiary.CreatedAt);
    }

    public async Task DeleteBeneficiaryAsync(int id, CancellationToken ct)
    {
        var beneficiary = await db.Beneficiaries.FirstOrDefaultAsync(b => b.Id == id && b.UserId == MyId, ct)
                          ?? throw new NotFoundException("Beneficiary not found.");
        db.Beneficiaries.Remove(beneficiary);
        db.Audit(me, "BeneficiaryRemoved", $"beneficiaryId={id}");
        await db.SaveChangesAsync(ct);
    }

    /// <summary>"Jane Smith" -> "Jane S." so a sender can confirm the recipient without exposing full names.</summary>
    public static string MaskName(string? fullName)
    {
        if (string.IsNullOrWhiteSpace(fullName)) return "";
        var parts = fullName.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return parts.Length == 1 ? parts[0] : $"{parts[0]} {parts[^1][0]}.";
    }
}
