# Banking App

Secure, role-based banking application: customers use a mobile app, banks and admins use a web portal, all backed by one .NET API and SQL Server.

- **[HANDOVER.md](HANDOVER.md)**: what was built, architecture, API reference, testing, known limitations
- **[DEPLOYMENT.md](DEPLOYMENT.md)**: deploying the database, API, web portal and mobile app

| Folder | What | Run (development) |
|---|---|---|
| `api/` | .NET 10 Web API (Api / Application / Domain / Infrastructure) + tests | `dotnet run --project api/Banking.Api --launch-profile http` → http://localhost:5276/api/health |
| `web/` | React + Vite: Bank & Admin portal | `npm --prefix web install`, then `npm --prefix web run dev` → http://localhost:5173 |
| `mobile/` | React Native + Expo: customer app | `npm --prefix mobile install`, then `npm --prefix mobile start` |
| `db/` | Idempotent schema script + `apply-migrations.ps1` | see DEPLOYMENT.md |
| `docs/` | Requirements | |

## First-time setup

1. SQL Server with a `BankingDb` database and a login for the app.
2. API secrets (never committed), from the `api` folder:

```powershell
dotnet user-secrets set "ConnectionStrings:BankingDb" "Server=localhost;Database=BankingDb;User Id=banking_app;Password=<secret>;TrustServerCertificate=True;" --project Banking.Api
dotnet user-secrets set "Jwt:Key" "<base64 of 32+ random bytes>" --project Banking.Api
dotnet user-secrets set "Seed:AdminEmail" "<admin email>" --project Banking.Api
dotnet user-secrets set "Seed:AdminPassword" "<8+ chars, letter and digit>" --project Banking.Api
```

3. Create the tables: `dotnet ef database update -p api/Banking.Infrastructure -s api/Banking.Api` (or `db/apply-migrations.ps1`). The first start creates the Admin from the `Seed` secrets.
4. Mobile: copy `mobile/.env.example` to `mobile/.env`. The web portal's development API address is in `web/.env.development`.

### Mobile on a phone

The API listens only on this machine. With USB debugging on, map the phone's ports to the laptop (no firewall change needed), then open `exp://localhost:8081` in Expo Go:

```powershell
adb reverse tcp:5276 tcp:5276
adb reverse tcp:8081 tcp:8081
```

## Automated API tests

```powershell
dotnet test "api/Banking.Api.Tests"
```

- 83 integration tests run the real API in-process against a throwaway SQL Server database
  (`BankingDb_Test_<random>`), built from the real migrations and deleted afterwards. `BankingDb` is never touched.
- Uses Windows authentication to `localhost` (your login needs permission to create databases).
  To use another server, set `BANKING_TEST_SQL` to a connection string containing `{db}` as the database name.
- Stop a running `dotnet run` of the API first; it locks the build output.
- Covers: login and tokens, role access matrix, admin rules, customer data isolation, beneficiaries,
  transfers (validation, atomicity, concurrency, deadlock-free opposite transfers), bank scoping and masking,
  cash-report totals for daily/weekly/monthly, error handling, security headers, login rate limiting, readiness.

The `api/scripts/smoke-*.ps1` scripts test a running API end to end and prompt for admin credentials
(Windows PowerShell 5.1: `powershell -ExecutionPolicy Bypass -File api\scripts\smoke-admin.ps1`).
