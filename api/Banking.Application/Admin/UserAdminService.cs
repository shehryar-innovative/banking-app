using Banking.Application.Abstractions;
using Banking.Application.Common;
using Banking.Domain.Entities;
using Banking.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Banking.Application.Admin;

public class UserAdminService(IAppDbContext db, ICurrentUser me, IPasswordHasher hasher)
{
    public async Task<PagedResult<UserDto>> ListAsync(UserQuery q, CancellationToken ct)
    {
        var users = db.Users.AsQueryable();
        if (q.Role is { } role) users = users.Where(u => u.Role == role);
        if (q.BankId is { } bankId) users = users.Where(u => u.BankId == bankId || u.Accounts.Any(a => a.BankId == bankId));
        if (q.IsActive is { } active) users = users.Where(u => u.IsActive == active);
        if (!string.IsNullOrWhiteSpace(q.Search))
        {
            var s = q.Search.Trim();
            users = users.Where(u => u.FullName.Contains(s) || u.Email.Contains(s) || u.Accounts.Any(a => a.AccountNumber == s));
        }

        var total = await users.CountAsync(ct);
        var items = await Project(users.OrderByDescending(u => u.Id).Skip(q.Skip).Take(q.PageSize)).ToListAsync(ct);
        return new PagedResult<UserDto>(items, q.Page, q.PageSize, total);
    }

    public async Task<UserDto> GetAsync(int id, CancellationToken ct) =>
        await Project(db.Users.Where(u => u.Id == id)).FirstOrDefaultAsync(ct)
        ?? throw new NotFoundException("User not found.");

    public async Task<UserDto> CreateAsync(CreateUserRequest req, CancellationToken ct)
    {
        var email = req.Email.Trim().ToLowerInvariant();
        if (await db.Users.AnyAsync(u => u.Email == email, ct))
            throw new ConflictException("A user with this email already exists.");

        Bank? bank = null;
        if (req.Role == UserRole.Admin)
        {
            if (req.BankId is not null) throw new ValidationException("BankId", "Admins are not linked to a bank.");
        }
        else
        {
            if (req.BankId is null) throw new ValidationException("BankId", "Bank is required for this role.");
            bank = await db.Banks.FindAsync([req.BankId.Value], ct)
                   ?? throw new ValidationException("BankId", "Bank not found.");
            if (!bank.IsActive) throw new ValidationException("BankId", "Bank is inactive.");
        }
        if (req.InitialDeposit is > 0 && req.Role != UserRole.User)
            throw new ValidationException("InitialDeposit", "Only customers (role User) have accounts.");

        var user = new AppUser
        {
            FullName = req.FullName.Trim(),
            Email = email,
            PasswordHash = hasher.Hash(req.Password),
            Role = req.Role,
            BankId = req.Role == UserRole.Bank ? bank!.Id : null,
        };
        db.Users.Add(user);

        if (req.Role == UserRole.User)
        {
            var account = new Account { User = user, BankId = bank!.Id, AccountNumber = await NewAccountNumberAsync(ct) };
            db.Accounts.Add(account);

            if (req.InitialDeposit is > 0 and var amount)
            {
                account.Balance = amount;
                var txn = new Transaction
                {
                    Reference = Generators.TransactionReference(),
                    Type = TransactionType.Deposit,
                    ToAccount = account,
                    Amount = amount,
                    Description = "Opening deposit",
                    InitiatedByUserId = me.UserId,
                };
                db.Transactions.Add(txn);
                db.LedgerEntries.Add(new LedgerEntry
                {
                    Transaction = txn, Account = account, Direction = EntryDirection.Credit, Amount = amount, BalanceAfter = amount,
                });
            }
        }

        // One SaveChanges = one DB transaction: user + account + deposit + ledger entry together.
        await db.SaveChangesAsync(ct);
        db.Audit(me, "UserCreated", $"userId={user.Id} role={user.Role} bankId={bank?.Id}");
        await db.SaveChangesAsync(ct);
        return await GetAsync(user.Id, ct);
    }

    public async Task<UserDto> UpdateAsync(int id, UpdateUserRequest req, CancellationToken ct)
    {
        var user = await db.Users.FindAsync([id], ct) ?? throw new NotFoundException("User not found.");
        if (id == me.UserId && !req.IsActive)
            throw new ValidationException("IsActive", "You cannot deactivate your own account.");

        var changes = new List<string>();
        if (user.FullName != req.FullName.Trim()) changes.Add("name");
        if (user.IsActive != req.IsActive) changes.Add(req.IsActive ? "activated" : "deactivated");

        user.FullName = req.FullName.Trim();
        user.IsActive = req.IsActive;
        db.Audit(me, "UserUpdated", $"userId={id} {string.Join(",", changes)}");
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task ResetPasswordAsync(int id, ResetPasswordRequest req, CancellationToken ct)
    {
        var user = await db.Users.FindAsync([id], ct) ?? throw new NotFoundException("User not found.");
        user.PasswordHash = hasher.Hash(req.NewPassword);
        db.Audit(me, "PasswordReset", $"userId={id}");
        await db.SaveChangesAsync(ct);
    }

    private async Task<string> NewAccountNumberAsync(CancellationToken ct)
    {
        while (true)
        {
            var n = Generators.AccountNumber();
            if (!await db.Accounts.AnyAsync(a => a.AccountNumber == n, ct)) return n;
        }
    }

    private static IQueryable<UserDto> Project(IQueryable<AppUser> q) => q.Select(u => new UserDto(
        u.Id, u.FullName, u.Email, u.Role, u.BankId, u.Bank != null ? u.Bank.Name : null, u.IsActive, u.CreatedAt,
        u.Accounts.OrderBy(a => a.Id)
            .Select(a => new AccountSummaryDto(a.Id, a.AccountNumber, a.BankId, a.Bank.Name, a.Balance, a.IsActive)).ToList()));
}
