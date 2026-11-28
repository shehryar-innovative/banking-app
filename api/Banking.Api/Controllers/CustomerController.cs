using Banking.Api.Auth;
using Banking.Application.Customer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Banking.Api.Controllers;

/// <summary>Customer (User role) self-service for the mobile app. All data is scoped to the caller.</summary>
[ApiController]
[Authorize(Roles = Roles.User)]
[Route("api/customer")]
public class CustomerController(CustomerService customer, TransferService transfers) : ControllerBase
{
    [HttpGet("accounts")]
    public Task<IReadOnlyList<AccountDto>> Accounts(CancellationToken ct) => customer.AccountsAsync(ct);

    [HttpGet("accounts/{id:int}/statement")]
    public Task<StatementDto> Statement(int id, [FromQuery] StatementQuery q, CancellationToken ct) => customer.StatementAsync(id, q, ct);

    [HttpGet("beneficiaries")]
    public Task<IReadOnlyList<BeneficiaryDto>> Beneficiaries(CancellationToken ct) => customer.BeneficiariesAsync(ct);

    [HttpPost("beneficiaries")]
    public async Task<ActionResult<BeneficiaryDto>> AddBeneficiary(AddBeneficiaryRequest req, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await customer.AddBeneficiaryAsync(req, ct));

    [HttpDelete("beneficiaries/{id:int}")]
    public async Task<IActionResult> DeleteBeneficiary(int id, CancellationToken ct)
    {
        await customer.DeleteBeneficiaryAsync(id, ct);
        return NoContent();
    }

    [HttpPost("transfers")]
    public async Task<ActionResult<TransferResultDto>> Transfer(TransferRequest req, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await transfers.TransferAsync(req, ct));
}
