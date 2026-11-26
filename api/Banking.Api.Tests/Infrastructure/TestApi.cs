using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;

namespace Banking.Api.Tests.Infrastructure;

public record TestCustomer(int UserId, string Email, string Password, int AccountId, string AccountNumber, int BankId);
public record TestStaff(int UserId, string Email, string Password, int BankId);
public record TestBank(int Id, string Code);

/// <summary>HTTP helpers and test-data builders that go through the public API (as the Admin would).</summary>
public sealed class TestApi(ApiFactory factory)
{
    private HttpClient? _admin;

    public HttpClient Anonymous() => factory.CreateClient();

    public async Task<HttpClient> Admin() => _admin ??= await SignIn(ApiFactory.AdminEmail, ApiFactory.AdminPassword);

    public async Task<HttpClient> SignIn(string email, string password)
    {
        var client = factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/login", new { email, password });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var token = (await res.Json()).GetProperty("token").GetString();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    public static string NewPassword() => "Pw1-" + RandomNumberGenerator.GetHexString(12);
    public static string Unique(int length = 6) => RandomNumberGenerator.GetHexString(length).ToUpperInvariant();

    public async Task<TestBank> CreateBank()
    {
        var code = "T" + Unique(7);
        var res = await (await Admin()).PostAsJsonAsync("/api/admin/banks", new { name = $"Test Bank {code}", code });
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return new TestBank((await res.Json()).GetProperty("id").GetInt32(), code);
    }

    public async Task<TestCustomer> CreateCustomer(int bankId, decimal? deposit = null)
    {
        var email = $"cust.{Unique(8).ToLowerInvariant()}@banking.test";
        var password = NewPassword();
        var res = await (await Admin()).PostAsJsonAsync("/api/admin/users",
            new { fullName = "Test Customer", email, password, role = "User", bankId, initialDeposit = deposit });
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var user = await res.Json();
        var account = user.GetProperty("accounts")[0];
        return new TestCustomer(user.GetProperty("id").GetInt32(), email, password,
            account.GetProperty("id").GetInt32(), account.GetProperty("accountNumber").GetString()!, bankId);
    }

    public async Task<TestStaff> CreateStaff(int bankId)
    {
        var email = $"staff.{Unique(8).ToLowerInvariant()}@banking.test";
        var password = NewPassword();
        var res = await (await Admin()).PostAsJsonAsync("/api/admin/users",
            new { fullName = "Test Staff", email, password, role = "Bank", bankId });
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return new TestStaff((await res.Json()).GetProperty("id").GetInt32(), email, password, bankId);
    }

    public async Task<decimal> Balance(HttpClient customer, int accountId)
    {
        var accounts = await (await customer.GetAsync("/api/customer/accounts")).Json();
        return accounts.EnumerateArray().Single(a => a.GetProperty("id").GetInt32() == accountId).GetProperty("balance").GetDecimal();
    }

    public static Task<HttpResponseMessage> Transfer(HttpClient customer, int fromAccountId, string to, decimal amount, string? description = null) =>
        customer.PostAsJsonAsync("/api/customer/transfers", new { fromAccountId, toAccountNumber = to, amount, description });
}

public static class HttpExtensions
{
    public static async Task<JsonElement> Json(this HttpResponseMessage res)
    {
        var text = await res.Content.ReadAsStringAsync();
        return JsonDocument.Parse(text).RootElement.Clone();
    }

    /// <summary>Asserts an RFC 9457 problem response with the expected status and a correlation ID.</summary>
    public static async Task<JsonElement> AssertProblem(this HttpResponseMessage res, HttpStatusCode status)
    {
        Assert.Equal(status, res.StatusCode);
        Assert.Equal("application/problem+json", res.Content.Headers.ContentType?.MediaType);
        var body = await res.Json();
        Assert.False(string.IsNullOrEmpty(body.GetProperty("correlationId").GetString()));
        return body;
    }

    /// <summary>Field errors of a 400 validation problem, keyed case-insensitively.</summary>
    public static async Task<string[]> AssertFieldError(this HttpResponseMessage res, string field)
    {
        var body = await res.AssertProblem(HttpStatusCode.BadRequest);
        var errors = body.GetProperty("errors").EnumerateObject()
            .FirstOrDefault(p => p.Name.Equals(field, StringComparison.OrdinalIgnoreCase) || p.Name.Equals("$." + field, StringComparison.OrdinalIgnoreCase));
        Assert.True(errors.Value.ValueKind == JsonValueKind.Array, $"Expected a field error for '{field}' in: {body}");
        return errors.Value.EnumerateArray().Select(e => e.GetString()!).ToArray();
    }
}
