using Banking.Api.Auth;
using Banking.Application.Admin;
using Banking.Application.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Banking.Api.Controllers;

[ApiController]
[Authorize(Roles = Roles.Admin)]
[Route("api/admin/banks")]
public class AdminBanksController(BankAdminService banks) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<BankDto>> List(CancellationToken ct) => banks.ListAsync(ct);

    [HttpGet("{id:int}")]
    public Task<BankDto> Get(int id, CancellationToken ct) => banks.GetAsync(id, ct);

    [HttpPost]
    public async Task<ActionResult<BankDto>> Create(CreateBankRequest req, CancellationToken ct)
    {
        var bank = await banks.CreateAsync(req, ct);
        return CreatedAtAction(nameof(Get), new { id = bank.Id }, bank);
    }

    [HttpPut("{id:int}")]
    public Task<BankDto> Update(int id, UpdateBankRequest req, CancellationToken ct) => banks.UpdateAsync(id, req, ct);
}

[ApiController]
[Authorize(Roles = Roles.Admin)]
[Route("api/admin/users")]
public class AdminUsersController(UserAdminService users) : ControllerBase
{
    [HttpGet]
    public Task<PagedResult<UserDto>> List([FromQuery] UserQuery q, CancellationToken ct) => users.ListAsync(q, ct);

    [HttpGet("{id:int}")]
    public Task<UserDto> Get(int id, CancellationToken ct) => users.GetAsync(id, ct);

    [HttpPost]
    public async Task<ActionResult<UserDto>> Create(CreateUserRequest req, CancellationToken ct)
    {
        var user = await users.CreateAsync(req, ct);
        return CreatedAtAction(nameof(Get), new { id = user.Id }, user);
    }

    [HttpPut("{id:int}")]
    public Task<UserDto> Update(int id, UpdateUserRequest req, CancellationToken ct) => users.UpdateAsync(id, req, ct);

    [HttpPost("{id:int}/reset-password")]
    public async Task<IActionResult> ResetPassword(int id, ResetPasswordRequest req, CancellationToken ct)
    {
        await users.ResetPasswordAsync(id, req, ct);
        return NoContent();
    }
}

[ApiController]
[Authorize(Roles = Roles.Admin)]
[Route("api/admin")]
public class AdminActivityController(ActivityService activity) : ControllerBase
{
    [HttpGet("overview")]
    public Task<OverviewDto> Overview(CancellationToken ct) => activity.OverviewAsync(ct);

    [HttpGet("audit-logs")]
    public Task<PagedResult<AuditLogDto>> AuditLogs([FromQuery] AuditLogQuery q, CancellationToken ct) => activity.AuditLogsAsync(q, ct);
}
