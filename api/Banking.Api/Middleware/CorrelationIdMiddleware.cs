using System.Text.RegularExpressions;

namespace Banking.Api.Middleware;

/// <summary>
/// Reads X-Correlation-ID (or creates one), stores it as HttpContext.TraceIdentifier,
/// echoes it in the response and adds it to every log line written during the request.
/// </summary>
public partial class CorrelationIdMiddleware(RequestDelegate next, ILogger<CorrelationIdMiddleware> logger)
{
    public const string Header = "X-Correlation-ID";

    public async Task InvokeAsync(HttpContext ctx)
    {
        var incoming = ctx.Request.Headers[Header].ToString();
        // Accept client IDs only if short and safe, so they can't inject into logs.
        var id = SafeId().IsMatch(incoming) ? incoming : Guid.NewGuid().ToString("N");

        ctx.TraceIdentifier = id;
        ctx.Response.OnStarting(() => { ctx.Response.Headers[Header] = id; return Task.CompletedTask; });

        using (logger.BeginScope("CorrelationId:{CorrelationId}", id))
            await next(ctx);
    }

    [GeneratedRegex("^[A-Za-z0-9-]{8,64}$")]
    private static partial Regex SafeId();
}
