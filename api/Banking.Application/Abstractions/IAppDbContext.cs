using Banking.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Banking.Application.Abstractions;

public interface IAppDbContext
{
    DbSet<Bank> Banks { get; }
    DbSet<AppUser> Users { get; }
    DbSet<Account> Accounts { get; }
    DbSet<Transaction> Transactions { get; }
    DbSet<LedgerEntry> LedgerEntries { get; }
    DbSet<Beneficiary> Beneficiaries { get; }
    DbSet<AuditLog> AuditLogs { get; }

    /// <summary>For explicit DB transactions (e.g. transfers).</summary>
    Microsoft.EntityFrameworkCore.Infrastructure.DatabaseFacade Database { get; }

    Task<int> SaveChangesAsync(CancellationToken ct = default);
}
