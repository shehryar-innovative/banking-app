using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Banking.Api.Security;

/// <summary>Limits login attempts per client IP to slow down password guessing. Settings: RateLimiting:Login.</summary>
public static class RateLimitSetup
{
    public const string LoginPolicy = "login";

    public static IServiceCollection AddLoginRateLimit(this IServiceCollection services, IConfiguration config)
    {
        var permitLimit = config.GetValue("RateLimiting:Login:PermitLimit", 10);
        var window = TimeSpan.FromSeconds(config.GetValue("RateLimiting:Login:WindowSeconds", 60));

        services.AddRateLimiter(o =>
        {
            o.AddPolicy(LoginPolicy, http => RateLimitPartition.GetFixedWindowLimiter(
                http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = permitLimit, Window = window, QueueLimit = 0 }));

            o.OnRejected = async (ctx, ct) =>
            {
                var http = ctx.HttpContext;
                http.Response.StatusCode = StatusCodes.Status429TooManyRequests;
                if (ctx.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
                    http.Response.Headers.RetryAfter = ((int)Math.Ceiling(retryAfter.TotalSeconds)).ToString();

                var problems = http.RequestServices.GetRequiredService<IProblemDetailsService>();
                await problems.WriteAsync(new ProblemDetailsContext
                {
                    HttpContext = http,
                    ProblemDetails = new ProblemDetails
                    {
                        Status = StatusCodes.Status429TooManyRequests,
                        Title = "Too many sign-in attempts. Please wait a minute and try again.",
                    },
                });
            };
        });
        return services;
    }
}
