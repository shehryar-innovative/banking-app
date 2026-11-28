using System.Linq.Expressions;
using Banking.Application.Abstractions;
using Banking.Application.Common;
using Banking.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Banking.Application.Admin;

public class BankAdminService(IAppDbContext db, ICurrentUser me)
{
    public async Task<IReadOnlyList<BankDto>> ListAsync(CancellationToken ct) =>
        await db.Banks.OrderBy(b => b.Name).Select(ToDto).ToListAsync(ct);

    public async Task<BankDto> GetAsync(int id, CancellationToken ct) =>
        await db.Banks.Where(b => b.Id == id).Select(ToDto).FirstOrDefaultAsync(ct)
        ?? throw new NotFoundException("Bank not found.");

    public async Task<BankDto> CreateAsync(CreateBankRequest req, CancellationToken ct)
    {
        var code = req.Code.Trim().ToUpperInvariant();
        if (await db.Banks.AnyAsync(b => b.Code == code, ct))
            throw new ConflictException($"A bank with code '{code}' already exists.");

        var bank = new Bank { Name = req.Name.Trim(), Code = code };
        db.Banks.Add(bank);
        await db.SaveChangesAsync(ct);
        db.Audit(me, "BankCreated", $"bankId={bank.Id} code={code}");
        await db.SaveChangesAsync(ct);
        return await GetAsync(bank.Id, ct);
    }

    public async Task<BankDto> UpdateAsync(int id, UpdateBankRequest req, CancellationToken ct)
    {
        var bank = await db.Banks.FindAsync([id], ct) ?? throw new NotFoundException("Bank not found.");
        var changes = new List<string>();
        if (bank.Name != req.Name.Trim()) changes.Add("name");
        if (bank.IsActive != req.IsActive) changes.Add(req.IsActive ? "activated" : "deactivated");

        bank.Name = req.Name.Trim();
        bank.IsActive = req.IsActive;
        db.Audit(me, "BankUpdated", $"bankId={id} {string.Join(",", changes)}");
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    private static readonly Expression<Func<Bank, BankDto>> ToDto = b =>
        new BankDto(b.Id, b.Name, b.Code, b.IsActive, b.CreatedAt, b.Staff.Count, b.Accounts.Count);
}
