namespace Banking.Api.Errors;

public static class ErrorSetup
{
    public static IServiceCollection AddErrorHandling(this IServiceCollection services)
    {
        services.AddExceptionHandler<GlobalExceptionHandler>();
        services.AddProblemDetails(o => o.CustomizeProblemDetails = c =>
        {
            // Every error body (validation, 401/403/404, 500) carries the same ID as the logs and X-Correlation-ID header.
            c.ProblemDetails.Extensions.Remove("traceId");
            c.ProblemDetails.Extensions["correlationId"] = c.HttpContext.TraceIdentifier;
            c.ProblemDetails.Instance ??= c.HttpContext.Request.Path;
        });
        return services;
    }
}
