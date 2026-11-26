using Banking.Api.Security;
using Microsoft.AspNetCore.RateLimiting;
using Banking.Application.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Banking.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController(AuthService auth) : ControllerBase
{
    [AllowAnonymous]
    [HttpPost("login")]
    [EnableRateLimiting(RateLimitSetup.LoginPolicy)]
    public async Task<ActionResult<LoginResponse>> Login(LoginRequest req, CancellationToken ct)
    {
        var result = await auth.LoginAsync(req, HttpContext.Connection.RemoteIpAddress?.ToString(), HttpContext.TraceIdentifier, ct);
        return result is null
            ? Problem(title: "Invalid email or password.", statusCode: StatusCodes.Status401Unauthorized)
            : Ok(result);
    }

    [HttpGet("me")]
    public async Task<ActionResult<UserInfo>> Me(CancellationToken ct)
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var id)) return Unauthorized();
        var user = await auth.GetUserAsync(id, ct);
        return user is null ? Unauthorized() : Ok(user);
    }
}
