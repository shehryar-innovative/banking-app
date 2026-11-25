using Banking.Api.Auth;
using Banking.Application.BankPortal;
using Banking.Application.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Banking.Api.Controllers;

/// <summary>Bank staff portal. The bank comes from the caller's token, never from the request.</summary>
[ApiController]
[Authorize(Roles = Roles.Bank)]
[Route("api/bank")]
public class BankPortalController(BankPortalService portal) : ControllerBase
{
    [HttpGet("summary")]
    public Task<BankSummaryDto> Summary(CancellationToken ct) => portal.SummaryAsync(ct);

    [HttpGet("transactions")]
    public Task<PagedResult<TransactionLogDto>> Transactions([FromQuery] TransactionLogQuery q, CancellationToken ct) =>
        portal.TransactionLogsAsync(q, ct);

    /// <summary>?period=Daily|Weekly|Monthly&amp;from=yyyy-MM-dd&amp;to=yyyy-MM-dd</summary>
    [HttpGet("reports/cash")]
    public Task<CashReportDto> CashReport([FromQuery] CashReportQuery q, CancellationToken ct) => portal.CashReportAsync(q, ct);
}
