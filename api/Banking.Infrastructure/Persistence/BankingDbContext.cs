using Banking.Application.Abstractions;
using Banking.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Banking.Infrastructure.Persistence;

public class BankingDbContext(DbContextOptions<BankingDbContext> options) : DbContext(options), IAppDbContext
{
    public DbSet<Bank> Banks => Set<Bank>();
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<Transaction> Transactions => Set<Transaction>();
    public DbSet<LedgerEntry> LedgerEntries => Set<LedgerEntry>();
    public DbSet<Beneficiary> Beneficiaries => Set<Beneficiary>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    protected override void ConfigureConventions(ModelConfigurationBuilder b)
    {
        b.Properties<decimal>().HavePrecision(18, 2);
        b.Properties<string>().HaveMaxLength(200);
        b.Properties<Enum>().HaveConversion<string>().HaveMaxLength(20);
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Bank>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(100);
            e.Property(x => x.Code).HasMaxLength(10);
            e.HasIndex(x => x.Code).IsUnique();
        });

        b.Entity<AppUser>(e =>
        {
            e.Property(x => x.FullName).HasMaxLength(100);
            e.Property(x => x.Email).HasMaxLength(256);
            e.Property(x => x.PasswordHash).HasMaxLength(500);
            e.HasIndex(x => x.Email).IsUnique();
            e.HasOne(x => x.Bank).WithMany(x => x.Staff).HasForeignKey(x => x.BankId);
        });

        b.Entity<Account>(e =>
        {
            e.Property(x => x.AccountNumber).HasMaxLength(20);
            e.HasIndex(x => x.AccountNumber).IsUnique();
            e.Property(x => x.RowVersion).IsRowVersion();
            e.HasOne(x => x.User).WithMany(x => x.Accounts).HasForeignKey(x => x.UserId);
            e.HasOne(x => x.Bank).WithMany(x => x.Accounts).HasForeignKey(x => x.BankId);
            e.ToTable(t => t.HasCheckConstraint("CK_Account_Balance", "[Balance] >= 0"));
        });

        b.Entity<Transaction>(e =>
        {
            e.Property(x => x.Reference).HasMaxLength(40);
            e.HasIndex(x => x.Reference).IsUnique();
            e.HasIndex(x => x.CreatedAt);
            e.HasOne(x => x.FromAccount).WithMany().HasForeignKey(x => x.FromAccountId);
            e.HasOne(x => x.ToAccount).WithMany().HasForeignKey(x => x.ToAccountId);
            e.ToTable(t => t.HasCheckConstraint("CK_Transaction_Amount", "[Amount] > 0"));
        });

        b.Entity<LedgerEntry>(e =>
        {
            e.HasIndex(x => new { x.AccountId, x.CreatedAt });
            e.HasOne(x => x.Transaction).WithMany(x => x.Entries).HasForeignKey(x => x.TransactionId);
            e.HasOne(x => x.Account).WithMany(x => x.Entries).HasForeignKey(x => x.AccountId);
        });

        b.Entity<Beneficiary>(e =>
        {
            e.Property(x => x.Nickname).HasMaxLength(50);
            e.Property(x => x.AccountNumber).HasMaxLength(20);
            e.HasIndex(x => new { x.UserId, x.AccountNumber }).IsUnique();
            e.HasOne(x => x.User).WithMany(x => x.Beneficiaries).HasForeignKey(x => x.UserId);
            e.HasOne(x => x.Bank).WithMany().HasForeignKey(x => x.BankId);
        });

        b.Entity<AuditLog>(e =>
        {
            e.Property(x => x.Action).HasMaxLength(100);
            e.Property(x => x.Details).HasMaxLength(2000);
            e.Property(x => x.CorrelationId).HasMaxLength(64);
            e.Property(x => x.IpAddress).HasMaxLength(45);
            e.HasIndex(x => x.CreatedAt);
        });

        // No cascades: money/history rows must never disappear with a parent.
        foreach (var fk in b.Model.GetEntityTypes().SelectMany(t => t.GetForeignKeys()))
            fk.DeleteBehavior = DeleteBehavior.Restrict;
    }
}
