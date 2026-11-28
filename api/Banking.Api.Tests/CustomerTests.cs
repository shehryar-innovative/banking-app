using System.Net;
using System.Net.Http.Json;
using Banking.Api.Tests.Infrastructure;

namespace Banking.Api.Tests;

[Collection(ApiCollection.Name)]
public class CustomerTests(ApiFactory factory)
{
    private readonly TestApi _api = new(factory);

    [Fact]
    public async Task Customers_see_only_their_own_accounts_and_statements()
    {
        var bank = await _api.CreateBank();
        var alice = await _api.CreateCustomer(bank.Id, 100m);
        var bob = await _api.CreateCustomer(bank.Id, 100m);
        var aliceClient = await _api.SignIn(alice.Email, alice.Password);

        var accounts = await (await aliceClient.GetAsync("/api/customer/accounts")).Json();
        Assert.Equal(alice.AccountId, Assert.Single(accounts.EnumerateArray()).GetProperty("id").GetInt32());

        // Someone else's account looks the same as one that does not exist.
        await (await aliceClient.GetAsync($"/api/customer/accounts/{bob.AccountId}/statement")).AssertProblem(HttpStatusCode.NotFound);
        await (await aliceClient.GetAsync("/api/customer/accounts/999999/statement")).AssertProblem(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Statement_rejects_ranges_over_a_year_and_reversed_dates()
    {
        var bank = await _api.CreateBank();
        var c = await _api.CreateCustomer(bank.Id);
        var client = await _api.SignIn(c.Email, c.Password);

        await (await client.GetAsync($"/api/customer/accounts/{c.AccountId}/statement?from=2024-01-01&to=2026-01-01")).AssertFieldError("From");
        await (await client.GetAsync($"/api/customer/accounts/{c.AccountId}/statement?from=2026-02-01&to=2026-01-01")).AssertFieldError("From");
    }

    [Fact]
    public async Task Beneficiary_lifecycle_with_masked_holder_name()
    {
        var bank = await _api.CreateBank();
        var me = await _api.CreateCustomer(bank.Id);
        var payee = await _api.CreateCustomer(bank.Id);
        var client = await _api.SignIn(me.Email, me.Password);

        var add = await client.PostAsJsonAsync("/api/customer/beneficiaries", new { nickname = "Payee", accountNumber = payee.AccountNumber });
        Assert.Equal(HttpStatusCode.Created, add.StatusCode);
        var saved = await add.Json();
        Assert.Equal("Test C.", saved.GetProperty("accountHolder").GetString()); // "Test Customer" masked

        var dup = await client.PostAsJsonAsync("/api/customer/beneficiaries", new { nickname = "Again", accountNumber = payee.AccountNumber });
        await dup.AssertProblem(HttpStatusCode.Conflict);

        var id = saved.GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/customer/beneficiaries/{id}")).StatusCode);
        Assert.Equal(0, (await (await client.GetAsync("/api/customer/beneficiaries")).Json()).GetArrayLength());
    }

    [Fact]
    public async Task Beneficiary_rules_are_enforced()
    {
        var bank = await _api.CreateBank();
        var me = await _api.CreateCustomer(bank.Id);
        var client = await _api.SignIn(me.Email, me.Password);

        await (await client.PostAsJsonAsync("/api/customer/beneficiaries", new { nickname = "Me", accountNumber = me.AccountNumber })).AssertFieldError("AccountNumber");
        await (await client.PostAsJsonAsync("/api/customer/beneficiaries", new { nickname = "Bad", accountNumber = "123" })).AssertFieldError("AccountNumber");
        await (await client.PostAsJsonAsync("/api/customer/beneficiaries", new { nickname = "Ghost", accountNumber = "000000000000" })).AssertProblem(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Customers_cannot_delete_someone_elses_beneficiary()
    {
        var bank = await _api.CreateBank();
        var alice = await _api.CreateCustomer(bank.Id);
        var bob = await _api.CreateCustomer(bank.Id);
        var payee = await _api.CreateCustomer(bank.Id);
        var aliceClient = await _api.SignIn(alice.Email, alice.Password);
        var bobClient = await _api.SignIn(bob.Email, bob.Password);

        var saved = await (await aliceClient.PostAsJsonAsync("/api/customer/beneficiaries", new { nickname = "P", accountNumber = payee.AccountNumber })).Json();
        await (await bobClient.DeleteAsync($"/api/customer/beneficiaries/{saved.GetProperty("id").GetInt32()}")).AssertProblem(HttpStatusCode.NotFound);
        Assert.Equal(1, (await (await aliceClient.GetAsync("/api/customer/beneficiaries")).Json()).GetArrayLength());
    }
}
