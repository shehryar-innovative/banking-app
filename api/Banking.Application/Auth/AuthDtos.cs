using System.ComponentModel.DataAnnotations;

namespace Banking.Application.Auth;

public record LoginRequest(
    [Required, EmailAddress, MaxLength(256)] string Email,
    [Required, MinLength(8), MaxLength(100)] string Password);

public record LoginResponse(string Token, DateTime ExpiresAt, UserInfo User);

public record UserInfo(int Id, string FullName, string Email, string Role, int? BankId);
