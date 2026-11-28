namespace Banking.Application.Common;

/// <summary>Shared checks for date filters on reports, logs and statements.</summary>
public static class DateRules
{
    /// <summary>Oldest date a filter may use (rejects typos such as year 0202).</summary>
    public static readonly DateTime Earliest = new(2000, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    /// <summary>
    /// Calendar-date filters (UTC days): each date must be on or after <see cref="Earliest"/> and not after today (UTC).
    /// Field errors are reported on "From" / "To".
    /// </summary>
    public static void CheckDates(DateTime? from, DateTime? to)
    {
        var today = DateTime.UtcNow.Date;
        var errors = new Dictionary<string, string[]>();
        foreach (var (field, value) in new[] { ("From", from), ("To", to) })
        {
            if (value is not { } d) continue;
            if (d.Date < Earliest) errors[field] = [$"{field} date must be on or after 1 January 2000."];
            else if (d.Date > today) errors[field] = [$"{field} date cannot be in the future."];
        }
        if (errors.Count > 0) throw new ValidationException(errors);
    }

    /// <summary>
    /// Time-range filters (UTC instants, "To" exclusive): From not before <see cref="Earliest"/> and not in the future,
    /// and From before To. "To" may be up to a day ahead because clients send the start of the day after their last date.
    /// </summary>
    public static void CheckInstants(DateTime? from, DateTime? to)
    {
        var now = DateTime.UtcNow;
        if (from is { } f)
        {
            if (f < Earliest) throw new ValidationException("From", "From date must be on or after 1 January 2000.");
            if (f > now) throw new ValidationException("From", "From date cannot be in the future.");
        }
        if (to is { } t)
        {
            if (t < Earliest) throw new ValidationException("To", "To date must be on or after 1 January 2000.");
            if (t > now.AddDays(2)) throw new ValidationException("To", "To date cannot be in the future.");
        }
        if (from is { } a && to is { } b && a >= b) throw new ValidationException("To", "To date must be on or after From date.");
    }
}
