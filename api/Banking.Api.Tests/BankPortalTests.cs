using System.Net;
using System.Text.Json;
using Banking.Api.Tests.Infrastructure;

namespace Banking.Api.Tests;

[Collection(ApiCollection.Name)]
public class BankPortalTests(ApiFactory factory) : IAsyncLifetime
{
    private readonly TestApi _api = new(factory);
    private TestBank _bankA = null!, _bankB = null!;
    private TestCustomer _a1 = null!, _a2 = null!, _b1 = null!;
    private HttpClient _staffA = null!;

    /// <summary>
    /// Bank A: a1 (deposit 1000), a2 (deposit 200). Bank B: b1 (deposit 300).
    /// Transfers: a1 -> a2 100 (internal), a1 -> b1 250 (out of A), b1 -> a2 40 (into A).
    /// </summary>
    public async Task InitializeAsync()
    {
        _bankA = await _api.CreateBank();
        _bankB = await _api.CreateBank();
        _a1 = await _api.CreateCustomer(_bankA.Id, 1000m);
        _a2 = await _api.CreateCustomer(_bankA.Id, 200m);
        _b1 = await _api.CreateCustomer(_bankB.Id, 300m);
        var a1 = await _api.SignIn(_a1.Email, _a1.Password);
        var b1 = await _api.SignIn(_b1.Email, _b1.Password);
        Assert.Equal(HttpStatusCode.Created, (await TestApi.Transfer(a1, _a1.AccountId, _a2.AccountNumber, 100m)).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await TestApi.Transfer(a1, _a1.AccountId, _b1.AccountNumber, 250m)).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await TestApi.Transfer(b1, _b1.AccountId, _a2.AccountNumber, 40m)).StatusCode);
        var staff = await _api.CreateStaff(_bankA.Id);
        _staffA = await _api.SignIn(staff.Email, staff.Password);
    }

    public Task DisposeAsync() => Task.CompletedTask;

    private static string Today => DateTime.UtcNow.ToString("yyyy-MM-dd");

    [Fact]
    public async Task Summary_covers_only_the_staff_members_bank()
    {
        var s = await (await _staffA.GetAsync("/api/bank/summary")).Json();

        Assert.Equal(_bankA.Code, s.GetProperty("bankCode").GetString());
        Assert.Equal(2, s.GetProperty("customers").GetInt32());
        // 1000 + 200 - 250 + 40 = 990 held at bank A
        Assert.Equal(990m, s.GetProperty("totalBalance").GetDecimal());
        Assert.Equal(1340m, s.GetProperty("cashInToday").GetDecimal());   // 1000 + 200 + 100 + 40
        Assert.Equal(350m, s.GetProperty("cashOutToday").GetDecimal());   // 100 + 250
    }

    [Fact]
    public async Task Transaction_log_shows_own_bank_activity_with_flow_and_masks_other_banks()
    {
        var log = await (await _staffA.GetAsync("/api/bank/transactions?pageSize=100")).Json();
        var items = log.GetProperty("items").EnumerateArray().ToList();

        Assert.Equal(5, log.GetProperty("total").GetInt32()); // 2 deposits + 3 transfers touch bank A
        var outgoing = items.Single(t => t.GetProperty("amount").GetDecimal() == 250m);
        Assert.Equal("Out", outgoing.GetProperty("direction").GetString());
        Assert.Equal(_a1.AccountNumber, outgoing.GetProperty("fromAccount").GetString());
        Assert.Equal("********" + _b1.AccountNumber[^4..], outgoing.GetProperty("toAccount").GetString());
        Assert.Equal("Internal", items.Single(t => t.GetProperty("amount").GetDecimal() == 100m).GetProperty("direction").GetString());
        Assert.Equal("In", items.Single(t => t.GetProperty("amount").GetDecimal() == 40m).GetProperty("direction").GetString());

        // Bank B's own deposit (300) is not visible to bank A.
        Assert.DoesNotContain(items, t => t.GetProperty("amount").GetDecimal() == 300m);
        Assert.DoesNotContain(items, t => JsonSerializer.Serialize(t).Contains(_b1.AccountNumber));
    }

    [Fact]
    public async Task Transaction_log_filters_by_type_and_account()
    {
        var deposits = await (await _staffA.GetAsync("/api/bank/transactions?type=Deposit")).Json();
        Assert.Equal(2, deposits.GetProperty("total").GetInt32());

        var forA2 = await (await _staffA.GetAsync($"/api/bank/transactions?accountNumber={_a2.AccountNumber}")).Json();
        Assert.Equal(3, forA2.GetProperty("total").GetInt32()); // deposit, from a1, from b1

        await (await _staffA.GetAsync("/api/bank/transactions?accountNumber=123")).AssertFieldError("AccountNumber");
        await (await _staffA.GetAsync("/api/bank/transactions?from=2026-02-01&to=2026-01-01")).AssertFieldError("From");
    }

    [Theory]
    [InlineData("Daily")]
    [InlineData("Weekly")]
    [InlineData("Monthly")]
    public async Task Cash_report_totals_match_the_ledger_for_every_period(string period)
    {
        var r = await (await _staffA.GetAsync($"/api/bank/reports/cash?period={period}&to={Today}")).Json();

        Assert.Equal(period, r.GetProperty("period").GetString());
        Assert.Equal(1340m, r.GetProperty("totalCashIn").GetDecimal());
        Assert.Equal(350m, r.GetProperty("totalCashOut").GetDecimal());
        Assert.Equal(990m, r.GetProperty("net").GetDecimal());
        Assert.Equal(4, r.GetProperty("inCount").GetInt32());
        Assert.Equal(2, r.GetProperty("outCount").GetInt32());

        var rows = r.GetProperty("rows").EnumerateArray().ToList();
        Assert.Equal(1340m, rows.Sum(x => x.GetProperty("cashIn").GetDecimal()));
        Assert.Equal(rows.Count, rows.Select(x => x.GetProperty("label").GetString()).Distinct().Count()); // no duplicate periods
        var expectedRows = period switch { "Daily" => 30, "Weekly" => 12, _ => 12 };
        Assert.Equal(expectedRows, rows.Count); // empty periods are filled in
    }

    [Fact]
    public async Task Weekly_and_monthly_labels_use_iso_weeks_and_months()
    {
        var weekly = await (await _staffA.GetAsync("/api/bank/reports/cash?period=Weekly&from=2026-11-02&to=2026-11-15")).Json();
        Assert.Equal(["2026-W45", "2026-W46"], weekly.GetProperty("rows").EnumerateArray().Select(x => x.GetProperty("label").GetString()));
        Assert.StartsWith("2026-11-02", weekly.GetProperty("from").GetString()); // Monday

        var monthly = await (await _staffA.GetAsync("/api/bank/reports/cash?period=Monthly&from=2026-10-15&to=2026-11-15")).Json();
        Assert.Equal(["2026-10", "2026-11"], monthly.GetProperty("rows").EnumerateArray().Select(x => x.GetProperty("label").GetString()));
    }

    [Fact]
    public async Task Cash_report_validates_period_and_range()
    {
        await (await _staffA.GetAsync("/api/bank/reports/cash?period=Hourly")).AssertProblem(HttpStatusCode.BadRequest);
        await (await _staffA.GetAsync("/api/bank/reports/cash?period=Daily&from=2024-01-01&to=2026-01-01")).AssertFieldError("From");
        await (await _staffA.GetAsync("/api/bank/reports/cash?period=Monthly&from=2026-03-01&to=2026-01-01")).AssertFieldError("From");
    }

    [Fact]
    public async Task Other_banks_staff_see_their_own_numbers()
    {
        var staffB = await _api.CreateStaff(_bankB.Id);
        var client = await _api.SignIn(staffB.Email, staffB.Password);
        var s = await (await client.GetAsync("/api/bank/summary")).Json();

        Assert.Equal(_bankB.Code, s.GetProperty("bankCode").GetString());
        Assert.Equal(510m, s.GetProperty("totalBalance").GetDecimal()); // 300 + 250 - 40
    }
}
