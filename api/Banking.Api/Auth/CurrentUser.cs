using Banking.Application.Abstractions;
using Banking.Domain.Enums;

namespace Banking.Api.Auth;

public class CurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    private HttpContext? Ctx => accessor.HttpContext;

    public int? UserId => int.TryParse(Ctx?.User.FindFirst("sub")?.Value, out var id) ? id : null;
    public UserRole? Role => Enum.TryParse<UserRole>(Ctx?.User.FindFirst("role")?.Value, out var r) ? r : null;
    public int? BankId => int.TryParse(Ctx?.User.FindFirst(AppClaims.BankId)?.Value, out var b) ? b : null;
    public string? CorrelationId => Ctx?.TraceIdentifier;
    public string? IpAddress => Ctx?.Connection.RemoteIpAddress?.ToString();
}
