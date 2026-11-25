namespace Banking.Domain.Enums;

public enum UserRole { User = 1, Bank = 2, Admin = 3 }

public enum TransactionType { Transfer = 1, Deposit = 2, Withdrawal = 3 }

public enum TransactionStatus { Completed = 1, Failed = 2 }

public enum EntryDirection { Debit = 1, Credit = 2 }
