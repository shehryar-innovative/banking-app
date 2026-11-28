using Banking.Application.Abstractions;
using Banking.Application.Common;
using Banking.Domain.Entities;
using Banking.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Banking.Application.Customer;

/// <summary>
/// Moves money between two accounts in one DB transaction: debit + credit + transaction row + two ledger entries.
/// Race-safe: the debit is a single conditional UPDATE ("... WHERE Balance >= amount"), so two concurrent transfers
/// can never overdraw an account. Rows are always updated in account-ID order to avoid deadlocks.
/// </summary>
public class TransferService(IAppDbContext db, ICurrentUser me)
{
    public async Task<TransferResultDto> TransferAsync(TransferRequest req, CancellationToken ct)
    {
        var myId = me.UserId ?? throw new ForbiddenException();
        var amount = req.Amount;
        var toNumber = req.ToAccountNumber.Trim();

        var from = await db.Accounts.Where(a => a.Id == req.FromAccountId && a.UserId == myId)
                       .Select(a => new { a.Id, a.AccountNumber, a.IsActive, BankActive = a.Bank.IsActive })
                       .FirstOrDefaultAsync(ct)
                   ?? throw new NotFoundException("Account not found.");
        if (!from.IsActive || !from.BankActive) throw new BusinessRuleException("Your account is not active.");

        var to = await db.Accounts.Where(a => a.AccountNumber == toNumber)
                     .Select(a => new { a.Id, a.AccountNumber, a.IsActive, BankActive = a.Bank.IsActive, UserActive = a.User.IsActive, Holder = a.User.FullName })
                     .FirstOrDefaultAsync(ct)
                 ?? throw new NotFoundException("No account found with this account number.");
        if (to.Id == from.Id) throw new ValidationException("ToAccountNumber", "You cannot transfer to the same account.");
        if (!to.IsActive || !to.BankActive || !to.UserActive) throw new BusinessRuleException("The recipient account is not available.");

        await using var tx = await db.Database.BeginTransactionAsync(ct);

        int debited = 0, credited = 0;
        foreach (var id in new[] { from.Id, to.Id }.Order())
        {
            if (id == from.Id)
                debited = await db.Accounts.Where(a => a.Id == from.Id && a.IsActive && a.Balance >= amount)
                    .ExecuteUpdateAsync(s => s.SetProperty(a => a.Balance, a => a.Balance - amount), ct);
            else
                credited = await db.Accounts.Where(a => a.Id == to.Id && a.IsActive)
                    .ExecuteUpdateAsync(s => s.SetProperty(a => a.Balance, a => a.Balance + amount), ct);
        }
        if (debited == 0) throw new BusinessRuleException("Insufficient balance."); // tx disposed => rolled back
        if (credited == 0) throw new BusinessRuleException("The recipient account is not available.");

        var balances = await db.Accounts.Where(a => a.Id == from.Id || a.Id == to.Id)
            .ToDictionaryAsync(a => a.Id, a => a.Balance, ct);

        var now = DateTime.UtcNow;
        var txn = new Transaction
        {
            Reference = Generators.TransactionReference(),
            Type = TransactionType.Transfer,
            FromAccountId = from.Id,
            ToAccountId = to.Id,
            Amount = amount,
            Description = string.IsNullOrWhiteSpace(req.Description) ? null : req.Description.Trim(),
            InitiatedByUserId = myId,
            CreatedAt = now,
        };
        db.Transactions.Add(txn);
        db.LedgerEntries.Add(new LedgerEntry { Transaction = txn, AccountId = from.Id, Direction = EntryDirection.Debit, Amount = amount, BalanceAfter = balances[from.Id], CreatedAt = now });
        db.LedgerEntries.Add(new LedgerEntry { Transaction = txn, AccountId = to.Id, Direction = EntryDirection.Credit, Amount = amount, BalanceAfter = balances[to.Id], CreatedAt = now });
        db.Audit(me, "TransferCompleted", $"ref={txn.Reference} from={from.Id} to={to.Id} amount={amount}");
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return new TransferResultDto(txn.Reference, amount, from.AccountNumber, to.AccountNumber,
            CustomerService.MaskName(to.Holder), balances[from.Id], now);
    }
}
