using Banking.Application.Common;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Banking.Api.Errors;

/// <summary>
/// Single place that turns exceptions into RFC 9457 problem responses.
/// Known AppExceptions show their message; anything else shows a generic message
/// and is logged in full under the request's correlation ID.
/// </summary>
public class GlobalExceptionHandler(IProblemDetailsService problems, ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext ctx, Exception ex, CancellationToken ct)
    {
        if (ex is OperationCanceledException && ctx.RequestAborted.IsCancellationRequested)
        {
            ctx.Response.StatusCode = 499; // client closed request; nothing to report
            return true;
        }

        var (status, title) = ex switch
        {
            ValidationException => (StatusCodes.Status400BadRequest, ex.Message),
            NotFoundException => (StatusCodes.Status404NotFound, ex.Message),
            ForbiddenException => (StatusCodes.Status403Forbidden, ex.Message),
            ConflictException => (StatusCodes.Status409Conflict, ex.Message),
            BusinessRuleException => (StatusCodes.Status422UnprocessableEntity, ex.Message),
            DbUpdateConcurrencyException => (StatusCodes.Status409Conflict, "This record was changed by another request. Please try again."),
            BadHttpRequestException b => (b.StatusCode, "The request could not be read."),
            _ => (StatusCodes.Status500InternalServerError, "Something went wrong. Please try again later."),
        };

        if (status >= 500)
            logger.LogError(ex, "Unhandled exception on {Method} {Path}", ctx.Request.Method, ctx.Request.Path);
        else
            logger.LogWarning("{ExceptionType} on {Method} {Path}: {Message}", ex.GetType().Name, ctx.Request.Method, ctx.Request.Path, ex.Message);

        ProblemDetails problem = ex is ValidationException v
            ? new HttpValidationProblemDetails(v.Errors) { Title = title, Status = status }
            : new ProblemDetails { Title = title, Status = status };

        ctx.Response.StatusCode = status;
        return await problems.TryWriteAsync(new ProblemDetailsContext { HttpContext = ctx, ProblemDetails = problem, Exception = ex });
    }
}
