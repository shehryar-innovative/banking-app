namespace Banking.Application.Common;

/// <summary>Expected business errors. The message is safe to show to the user; the API maps each type to a status code.</summary>
public abstract class AppException(string message) : Exception(message);

public class NotFoundException(string message) : AppException(message);

public class ForbiddenException(string message = "You do not have access to this resource.") : AppException(message);

public class ConflictException(string message) : AppException(message);

/// <summary>A rule was broken, e.g. insufficient balance or inactive account.</summary>
public class BusinessRuleException(string message) : AppException(message);

public class ValidationException(IDictionary<string, string[]> errors)
    : AppException("One or more validation errors occurred.")
{
    public IDictionary<string, string[]> Errors { get; } = errors;

    public ValidationException(string field, string error) : this(new Dictionary<string, string[]> { [field] = [error] }) { }
}
