using System.Net;
using Banking.Api.Tests.Infrastructure;

namespace Banking.Api.Tests;

[Collection(ApiCollection.Name)]
public class HealthTests(ApiFactory factory)
{
    private readonly TestApi _api = new(factory);

    [Fact]
    public async Task Readiness_reports_a_migrated_reachable_database()
    {
        var res = await _api.Anonymous().GetAsync("/api/health/ready");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Equal("ready", (await res.Json()).GetProperty("status").GetString());
    }
}
