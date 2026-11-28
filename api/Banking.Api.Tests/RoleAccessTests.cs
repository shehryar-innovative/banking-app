using System.Net;
using Banking.Api.Tests.Infrastructure;

namespace Banking.Api.Tests;

/// <summary>Each role reaches only its own endpoints; the server enforces this, not just the UI.</summary>
[Collection(ApiCollection.Name)]
public class RoleAccessTests(ApiFactory factory) : IAsyncLifetime
{
    private readonly TestApi _api = new(factory);
    private HttpClient _admin = null!, _bank = null!, _user = null!;

    public async Task InitializeAsync()
    {
        var bank = await _api.CreateBank();
        var staff = await _api.CreateStaff(bank.Id);
        var customer = await _api.CreateCustomer(bank.Id);
        _admin = await _api.Admin();
        _bank = await _api.SignIn(staff.Email, staff.Password);
        _user = await _api.SignIn(customer.Email, customer.Password);
    }

    public Task DisposeAsync() => Task.CompletedTask;

    private HttpClient As(string role) => role switch { "Admin" => _admin, "Bank" => _bank, _ => _user };

    public static TheoryData<string, string, HttpStatusCode> Matrix => new()
    {
        // Admin endpoints
        { "Admin", "/api/admin/overview", HttpStatusCode.OK },
        { "Bank", "/api/admin/overview", HttpStatusCode.Forbidden },
        { "User", "/api/admin/overview", HttpStatusCode.Forbidden },
        { "Bank", "/api/admin/users", HttpStatusCode.Forbidden },
        { "User", "/api/admin/banks", HttpStatusCode.Forbidden },
        { "User", "/api/admin/audit-logs", HttpStatusCode.Forbidden },
        // Bank endpoints
        { "Bank", "/api/bank/summary", HttpStatusCode.OK },
        { "Admin", "/api/bank/summary", HttpStatusCode.Forbidden },
        { "User", "/api/bank/transactions", HttpStatusCode.Forbidden },
        { "User", "/api/bank/reports/cash", HttpStatusCode.Forbidden },
        // Customer endpoints
        { "User", "/api/customer/accounts", HttpStatusCode.OK },
        { "Admin", "/api/customer/accounts", HttpStatusCode.Forbidden },
        { "Bank", "/api/customer/accounts", HttpStatusCode.Forbidden },
        { "Bank", "/api/customer/beneficiaries", HttpStatusCode.Forbidden },
    };

    [Theory]
    [MemberData(nameof(Matrix))]
    public async Task Role_can_only_reach_its_own_endpoints(string role, string path, HttpStatusCode expected)
    {
        var res = await As(role).GetAsync(path);
        if (expected == HttpStatusCode.OK) Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        else await res.AssertProblem(expected);
    }
}
