namespace Banking.Api.Security;

/// <summary>
/// Hardening headers for a JSON API: no MIME sniffing, no framing, no referrer leakage, no content loading,
/// and no caching of responses (they contain account data).
/// </summary>
public class SecurityHeadersMiddleware(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext context)
    {
        context.Response.OnStarting(() =>
        {
            var h = context.Response.Headers;
            h.XContentTypeOptions = "nosniff";
            h.XFrameOptions = "DENY";
            h["Referrer-Policy"] = "no-referrer";
            h.ContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'";
            h["Cross-Origin-Resource-Policy"] = "same-site";
            h.CacheControl = "no-store";
            h.Pragma = "no-cache";
            return Task.CompletedTask;
        });
        return next(context);
    }
}
