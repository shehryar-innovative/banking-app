using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Banking.Api.Tests.Infrastructure;

/// <summary>Test-only endpoint (registered by ApiFactory, never in the real API) that throws an unexpected exception.</summary>
[ApiController]
[AllowAnonymous]
[Route("api/test-only/throw")]
public class ThrowingController : ControllerBase
{
    public const string SecretDetail = "connection string Server=secret-host;Password=hunter2";

    [HttpGet]
    public IActionResult Throw() => throw new InvalidOperationException(SecretDetail);
}
