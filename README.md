# Banking App

| Folder | What | Run |
|---|---|---|
| `api/` | .NET 10 Web API (Api / Application / Domain / Infrastructure) | `cd api; dotnet run --project Banking.Api` → http://localhost:5276/api/health |
| `web/` | React + Vite — Bank & Admin portal | `cd web; npm install; npm run dev` |
| `mobile/` | Expo — User app | `cd mobile; npm install; npx expo start` |
| `db/` | Seed scripts | |
| `Docs/` | Requirements | |

## First-time setup
Set the DB connection string (never committed):
```
cd api
dotnet user-secrets set "ConnectionStrings:BankingDb" "Server=localhost;Database=BankingDb;User Id=banking_app;Password=<secret>;TrustServerCertificate=True;" --project Banking.Api
```
Copy `web/.env.example` → `web/.env` and `mobile/.env.example` → `mobile/.env`.

## Automated API tests

```powershell
dotnet test "api/Banking.Api.Tests"
```

- 78 integration tests run the real API in-process against a throwaway SQL Server database
  (`BankingDb_Test_<random>`), built from the real migrations and deleted afterwards. `BankingDb` is never touched.
- Uses Windows authentication to `localhost` (your login needs permission to create databases).
  To use another server, set `BANKING_TEST_SQL` to a connection string containing `{db}` as the database name.
- Stop a running `dotnet run` of the API first; it locks the build output.
- Covers: login and tokens, role access matrix, admin rules, customer data isolation, beneficiaries,
  transfers (validation, atomicity, concurrency, deadlock-free opposite transfers), bank scoping and masking,
  cash-report totals for daily/weekly/monthly, and error handling (generic 500, correlation IDs).

The older `api/scripts/smoke-*.ps1` scripts test a running API end to end and prompt for admin credentials.
