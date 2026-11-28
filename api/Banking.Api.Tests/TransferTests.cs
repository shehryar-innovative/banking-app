using System.Net;
using Banking.Api.Tests.Infrastructure;

namespace Banking.Api.Tests;

[Collection(ApiCollection.Name)]
public class TransferTests(ApiFactory factory)
{
    private readonly TestApi _api = new(factory);

    private async Task<(TestCustomer From, HttpClient FromClient, TestCustomer To, HttpClient ToClient)> Pair(decimal fromBalance, decimal toBalance = 0m, bool sameBank = true)
    {
        var bankA = await _api.CreateBank();
        var bankB = sameBank ? bankA : await _api.CreateBank();
        var from = await _api.CreateCustomer(bankA.Id, fromBalance == 0 ? null : fromBalance);
        var to = await _api.CreateCustomer(bankB.Id, toBalance == 0 ? null : toBalance);
        return (from, await _api.SignIn(from.Email, from.Password), to, await _api.SignIn(to.Email, to.Password));
    }

    [Fact]
    public async Task Transfer_moves_money_and_records_both_ledger_entries()
    {
        var (from, fromClient, to, toClient) = await Pair(500m, 20m, sameBank: false);

        var res = await TestApi.Transfer(fromClient, from.AccountId, to.AccountNumber, 125.25m, "Rent");

        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var receipt = await res.Json();
        Assert.Equal(374.75m, receipt.GetProperty("balanceAfter").GetDecimal());
        Assert.Matches(@"^TXN\d+$", receipt.GetProperty("reference").GetString());
        Assert.Equal(374.75m, await _api.Balance(fromClient, from.AccountId));
        Assert.Equal(145.25m, await _api.Balance(toClient, to.AccountId));

        var line = (await (await toClient.GetAsync($"/api/customer/accounts/{to.AccountId}/statement")).Json())
            .GetProperty("lines").GetProperty("items")[0];
        Assert.Equal("Credit", line.GetProperty("direction").GetString());
        Assert.Equal(125.25m, line.GetProperty("amount").GetDecimal());
        Assert.Equal("Rent", line.GetProperty("description").GetString());
        Assert.Equal(from.AccountNumber, line.GetProperty("counterpartyAccount").GetString());
    }

    [Fact]
    public async Task Insufficient_balance_is_rejected_and_nothing_changes()
    {
        var (from, fromClient, to, toClient) = await Pair(50m);

        var res = await TestApi.Transfer(fromClient, from.AccountId, to.AccountNumber, 50.01m);

        var body = await res.AssertProblem(HttpStatusCode.UnprocessableEntity);
        Assert.Equal("Insufficient balance.", body.GetProperty("title").GetString());
        Assert.Equal(50m, await _api.Balance(fromClient, from.AccountId));
        Assert.Equal(0m, await _api.Balance(toClient, to.AccountId));
    }

    [Fact]
    public async Task Exact_balance_can_be_sent()
    {
        var (from, fromClient, to, _) = await Pair(80m);
        Assert.Equal(HttpStatusCode.Created, (await TestApi.Transfer(fromClient, from.AccountId, to.AccountNumber, 80m)).StatusCode);
        Assert.Equal(0m, await _api.Balance(fromClient, from.AccountId));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    [InlineData(10.555)]
    [InlineData(2000000000)]
    public async Task Invalid_amounts_are_rejected(double amount)
    {
        var (from, fromClient, to, _) = await Pair(100m);
        var res = await TestApi.Transfer(fromClient, from.AccountId, to.AccountNumber, (decimal)amount);
        await res.AssertFieldError("Amount");
    }

    [Fact]
    public async Task Cannot_transfer_to_the_same_account()
    {
        var (from, fromClient, _, _) = await Pair(100m);
        await (await TestApi.Transfer(fromClient, from.AccountId, from.AccountNumber, 1m)).AssertFieldError("ToAccountNumber");
    }

    [Fact]
    public async Task Cannot_transfer_from_someone_elses_account()
    {
        var (from, _, to, toClient) = await Pair(100m);
        await (await TestApi.Transfer(toClient, from.AccountId, to.AccountNumber, 1m)).AssertProblem(HttpStatusCode.NotFound);
        Assert.Equal(100m, await _api.Balance(await _api.SignIn(from.Email, from.Password), from.AccountId));
    }

    [Fact]
    public async Task Unknown_recipient_is_404()
    {
        var (from, fromClient, _, _) = await Pair(100m);
        await (await TestApi.Transfer(fromClient, from.AccountId, "000000000000", 1m)).AssertProblem(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Cannot_send_to_a_deactivated_customer()
    {
        var (from, fromClient, to, _) = await Pair(100m);
        var admin = await _api.Admin();
        await System.Net.Http.Json.HttpClientJsonExtensions.PutAsJsonAsync(admin, $"/api/admin/users/{to.UserId}", new { fullName = "Test Customer", isActive = false });

        await (await TestApi.Transfer(fromClient, from.AccountId, to.AccountNumber, 1m)).AssertProblem(HttpStatusCode.UnprocessableEntity);
        Assert.Equal(100m, await _api.Balance(fromClient, from.AccountId));
    }

    [Fact]
    public async Task Concurrent_transfers_never_overdraw_and_conserve_money()
    {
        // 10 parallel transfers of 30 from a balance of 100: exactly 3 can succeed.
        var (from, fromClient, to, toClient) = await Pair(100m, 0m, sameBank: false);

        var results = await Task.WhenAll(Enumerable.Range(0, 10)
            .Select(_ => TestApi.Transfer(fromClient, from.AccountId, to.AccountNumber, 30m)));

        Assert.Equal(3, results.Count(r => r.StatusCode == HttpStatusCode.Created));
        Assert.All(results.Where(r => r.StatusCode != HttpStatusCode.Created),
            r => Assert.Equal(HttpStatusCode.UnprocessableEntity, r.StatusCode));
        var fromBalance = await _api.Balance(fromClient, from.AccountId);
        var toBalance = await _api.Balance(toClient, to.AccountId);
        Assert.Equal(10m, fromBalance);
        Assert.Equal(90m, toBalance);
        Assert.Equal(100m, fromBalance + toBalance);
    }

    [Fact]
    public async Task Opposite_concurrent_transfers_do_not_deadlock()
    {
        // A->B and B->A at the same time exercise the ID-ordered row locking.
        var (a, aClient, b, bClient) = await Pair(1000m, 1000m);

        var tasks = Enumerable.Range(0, 10).Select(i => i % 2 == 0
            ? TestApi.Transfer(aClient, a.AccountId, b.AccountNumber, 10m)
            : TestApi.Transfer(bClient, b.AccountId, a.AccountNumber, 10m));
        var results = await Task.WhenAll(tasks);

        Assert.All(results, r => Assert.Equal(HttpStatusCode.Created, r.StatusCode));
        Assert.Equal(2000m, await _api.Balance(aClient, a.AccountId) + await _api.Balance(bClient, b.AccountId));
    }
}
