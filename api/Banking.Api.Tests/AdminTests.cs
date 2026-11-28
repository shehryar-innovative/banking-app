using System.Net;
using System.Net.Http.Json;
using Banking.Api.Tests.Infrastructure;

namespace Banking.Api.Tests;

[Collection(ApiCollection.Name)]
public class AdminTests(ApiFactory factory)
{
    private readonly TestApi _api = new(factory);

    [Fact]
    public async Task Bank_codes_are_unique_case_insensitively()
    {
        var bank = await _api.CreateBank();
        var res = await (await _api.Admin()).PostAsJsonAsync("/api/admin/banks", new { name = "Duplicate", code = bank.Code.ToLowerInvariant() });
        await res.AssertProblem(HttpStatusCode.Conflict);
    }

    [Theory]
    [InlineData("", "AB12", "Name")]
    [InlineData("Valid Name", "A", "Code")]
    [InlineData("Valid Name", "AB-12", "Code")]
    public async Task Bank_input_is_validated(string name, string code, string field)
    {
        var res = await (await _api.Admin()).PostAsJsonAsync("/api/admin/banks", new { name, code });
        await res.AssertFieldError(field);
    }

    [Fact]
    public async Task Creating_a_customer_opens_an_account_with_the_opening_deposit_on_the_ledger()
    {
        var bank = await _api.CreateBank();
        var customer = await _api.CreateCustomer(bank.Id, 250.75m);
        var client = await _api.SignIn(customer.Email, customer.Password);

        Assert.Equal(250.75m, await _api.Balance(client, customer.AccountId));
        Assert.Matches(@"^\d{12}$", customer.AccountNumber);
        var statement = await (await client.GetAsync($"/api/customer/accounts/{customer.AccountId}/statement")).Json();
        var line = statement.GetProperty("lines").GetProperty("items")[0];
        Assert.Equal("Deposit", line.GetProperty("type").GetString());
        Assert.Equal(250.75m, line.GetProperty("balanceAfter").GetDecimal());
    }

    [Fact]
    public async Task User_emails_are_unique()
    {
        var bank = await _api.CreateBank();
        var customer = await _api.CreateCustomer(bank.Id);
        var res = await (await _api.Admin()).PostAsJsonAsync("/api/admin/users",
            new { fullName = "Copy", email = customer.Email.ToUpperInvariant(), password = TestApi.NewPassword(), role = "User", bankId = bank.Id });
        await res.AssertProblem(HttpStatusCode.Conflict);
    }

    [Theory]
    [InlineData("User", null, null, "BankId")]          // customers need a bank
    [InlineData("Bank", null, null, "BankId")]          // staff need a bank
    [InlineData("Admin", 1, null, "BankId")]            // admins have no bank
    [InlineData("Bank", 1, 100.0, "InitialDeposit")]    // only customers have accounts
    public async Task User_role_rules_are_enforced(string role, int? bankId, double? deposit, string field)
    {
        var bank = await _api.CreateBank();
        var res = await (await _api.Admin()).PostAsJsonAsync("/api/admin/users", new
        {
            fullName = "Rule Check", email = $"rule.{TestApi.Unique(8).ToLowerInvariant()}@banking.test", password = TestApi.NewPassword(),
            role, bankId = bankId is null ? (int?)null : bank.Id, initialDeposit = (decimal?)deposit,
        });
        await res.AssertFieldError(field);
    }

    [Theory]
    [InlineData("short1")]
    [InlineData("lettersonly")]
    [InlineData("1234567890")]
    public async Task Weak_passwords_are_rejected(string password)
    {
        var bank = await _api.CreateBank();
        var res = await (await _api.Admin()).PostAsJsonAsync("/api/admin/users",
            new { fullName = "Weak", email = $"weak.{TestApi.Unique(8).ToLowerInvariant()}@banking.test", password, role = "User", bankId = bank.Id });
        await res.AssertFieldError("Password");
    }

    [Fact]
    public async Task Deposit_with_more_than_two_decimals_is_rejected()
    {
        var bank = await _api.CreateBank();
        var res = await (await _api.Admin()).PostAsJsonAsync("/api/admin/users", new
        {
            fullName = "Cents", email = $"cents.{TestApi.Unique(8).ToLowerInvariant()}@banking.test", password = TestApi.NewPassword(),
            role = "User", bankId = bank.Id, initialDeposit = 10.555m,
        });
        await res.AssertFieldError("InitialDeposit");
    }

    [Fact]
    public async Task Users_cannot_be_created_at_an_inactive_bank()
    {
        var bank = await _api.CreateBank();
        var admin = await _api.Admin();
        await admin.PutAsJsonAsync($"/api/admin/banks/{bank.Id}", new { name = $"Test Bank {bank.Code}", isActive = false });

        var res = await admin.PostAsJsonAsync("/api/admin/users",
            new { fullName = "Late", email = $"late.{TestApi.Unique(8).ToLowerInvariant()}@banking.test", password = TestApi.NewPassword(), role = "User", bankId = bank.Id });
        await res.AssertFieldError("BankId");
    }

    [Fact]
    public async Task Admin_cannot_deactivate_their_own_account()
    {
        var admin = await _api.Admin();
        var me = await (await admin.GetAsync("/api/auth/me")).Json();
        var res = await admin.PutAsJsonAsync($"/api/admin/users/{me.GetProperty("id").GetInt32()}", new { fullName = "Test Admin", isActive = false });
        await res.AssertFieldError("IsActive");
    }

    [Fact]
    public async Task Password_reset_replaces_the_old_password()
    {
        var bank = await _api.CreateBank();
        var customer = await _api.CreateCustomer(bank.Id);
        var newPassword = TestApi.NewPassword();

        var res = await (await _api.Admin()).PostAsJsonAsync($"/api/admin/users/{customer.UserId}/reset-password", new { newPassword });
        Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);

        var oldLogin = await _api.Anonymous().PostAsJsonAsync("/api/auth/login", new { email = customer.Email, password = customer.Password });
        await oldLogin.AssertProblem(HttpStatusCode.Unauthorized);
        await _api.SignIn(customer.Email, newPassword); // asserts 200
    }

    [Fact]
    public async Task User_list_filters_and_pages()
    {
        var bank = await _api.CreateBank();
        for (var i = 0; i < 3; i++) await _api.CreateCustomer(bank.Id);
        await _api.CreateStaff(bank.Id);
        var admin = await _api.Admin();

        var customers = await (await admin.GetAsync($"/api/admin/users?bankId={bank.Id}&role=User&pageSize=2&page=1")).Json();
        Assert.Equal(3, customers.GetProperty("total").GetInt32());
        Assert.Equal(2, customers.GetProperty("items").GetArrayLength());
        Assert.All(customers.GetProperty("items").EnumerateArray(), u => Assert.Equal("User", u.GetProperty("role").GetString()));

        var page2 = await (await admin.GetAsync($"/api/admin/users?bankId={bank.Id}&role=User&pageSize=2&page=2")).Json();
        Assert.Equal(1, page2.GetProperty("items").GetArrayLength());
    }

    [Fact]
    public async Task Admin_actions_are_written_to_the_audit_log_with_correlation_ids()
    {
        var bank = await _api.CreateBank();
        var logs = await (await (await _api.Admin()).GetAsync("/api/admin/audit-logs?action=BankCreated&pageSize=100")).Json();

        var entry = logs.GetProperty("items").EnumerateArray().First(l => l.GetProperty("details").GetString()!.Contains(bank.Code));
        Assert.Equal(ApiFactory.AdminEmail, entry.GetProperty("userEmail").GetString());
        Assert.False(string.IsNullOrEmpty(entry.GetProperty("correlationId").GetString()));
    }

    [Fact]
    public async Task Failed_logins_are_audited()
    {
        var email = $"ghost.{TestApi.Unique(8).ToLowerInvariant()}@banking.test";
        await _api.Anonymous().PostAsJsonAsync("/api/auth/login", new { email, password = "WrongPass123" });

        var logs = await (await (await _api.Admin()).GetAsync("/api/admin/audit-logs?action=LoginFailed&pageSize=100")).Json();
        Assert.Contains(logs.GetProperty("items").EnumerateArray(), l => l.GetProperty("details").GetString()!.Contains(email));
    }
}
