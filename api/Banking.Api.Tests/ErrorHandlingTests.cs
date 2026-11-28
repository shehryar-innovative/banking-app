using System.Net;
using System.Net.Http.Json;
using System.Text;
using Banking.Api.Tests.Infrastructure;

namespace Banking.Api.Tests;

[Collection(ApiCollection.Name)]
public class ErrorHandlingTests(ApiFactory factory)
{
    private readonly TestApi _api = new(factory);

    [Fact]
    public async Task Unexpected_errors_return_a_generic_500_without_internal_details()
    {
        var res = await _api.Anonymous().GetAsync("/api/test-only/throw");

        var body = await res.AssertProblem(HttpStatusCode.InternalServerError);
        var text = body.ToString();
        Assert.DoesNotContain("hunter2", text);
        Assert.DoesNotContain("secret-host", text);
        Assert.DoesNotContain("InvalidOperationException", text);
        Assert.DoesNotContain("   at ", text); // no stack trace
        // The same correlation ID is in the header and body, so support can find the log entry.
        Assert.Equal(res.Headers.GetValues("X-Correlation-ID").Single(), body.GetProperty("correlationId").GetString());
    }

    [Fact]
    public async Task Malformed_json_is_a_400_problem()
    {
        var client = await _api.Admin();
        var res = await client.PostAsync("/api/admin/banks", new StringContent("{ not json", Encoding.UTF8, "application/json"));
        await res.AssertProblem(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Unknown_routes_are_404_problems()
    {
        var res = await (await _api.Admin()).GetAsync("/api/does-not-exist");
        await res.AssertProblem(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Paging_limits_are_validated()
    {
        var admin = await _api.Admin();
        await (await admin.GetAsync("/api/admin/users?pageSize=500")).AssertFieldError("PageSize");
        await (await admin.GetAsync("/api/admin/users?page=0")).AssertFieldError("Page");
    }

    [Fact]
    public async Task Missing_records_are_404_problems_with_a_clear_message()
    {
        var res = await (await _api.Admin()).GetAsync("/api/admin/banks/999999");
        var body = await res.AssertProblem(HttpStatusCode.NotFound);
        Assert.Equal("Bank not found.", body.GetProperty("title").GetString());
    }

    [Fact]
    public async Task Overlong_input_is_rejected_by_validation_not_the_database()
    {
        var res = await (await _api.Admin()).PostAsJsonAsync("/api/admin/banks", new { name = new string('x', 500), code = "LONG1" });
        await res.AssertFieldError("Name");
    }
}
