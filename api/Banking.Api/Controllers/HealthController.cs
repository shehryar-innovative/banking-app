using Banking.Application.Abstractions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Banking.Api.Controllers;

[AllowAnonymous]
[ApiController]
[Route("api/[controller]")]
public class HealthController(IAppDbContext db) : ControllerBase
{
    /// <summary>Liveness: the process is up.</summary>
    [HttpGet]
    public IActionResult Get() => Ok(new { status = "ok", utc = DateTime.UtcNow });

    /// <summary>Readiness: the database is reachable and fully migrated. 503 otherwise (no internal details).</summary>
    [HttpGet("ready")]
    public async Task<IActionResult> Ready(CancellationToken ct)
    {
        try
        {
            if (!await db.Database.CanConnectAsync(ct))
                return Problem(title: "Database is not reachable.", statusCode: StatusCodes.Status503ServiceUnavailable);
            if ((await db.Database.GetPendingMigrationsAsync(ct)).Any())
                return Problem(title: "Database migrations are pending.", statusCode: StatusCodes.Status503ServiceUnavailable);
            return Ok(new { status = "ready", utc = DateTime.UtcNow });
        }
        catch (Exception) when (!ct.IsCancellationRequested)
        {
            return Problem(title: "Database is not reachable.", statusCode: StatusCodes.Status503ServiceUnavailable);
        }
    }
}
