# Banking App

A secure, role-based banking system with three kinds of user:

| Role | App | What they can do |
|---|---|---|
| **Customer** | Mobile app (React Native / Expo) | See balance, view statement, add and remove payees, transfer money (with review step and receipt) |
| **Bank staff** | Web portal (React) | Dashboard, transaction logs with filters, cash-in / cash-out reports (daily, weekly, monthly, CSV export) |
| **Admin** | Web portal (React) | Manage banks and users (create, edit, activate/deactivate, reset password), system overview, audit log |

Every rule is enforced on the server: each role reaches only its own features and data. Passwords are hashed,
sign-in uses JWT tokens with role claims, every action is audited, and transfers run in a single database transaction.

**More documents:** [HANDOVER.md](HANDOVER.md) (architecture, API reference, testing, limitations) ·
[DEPLOYMENT.md](DEPLOYMENT.md) (deploying to servers)

## Tech stack

| Layer | Technology |
|---|---|
| API | .NET 10 Web API, EF Core 10, JWT authentication |
| Database | SQL Server (2019+ or Express) |
| Web portal | React 19 + Vite + React Router |
| Mobile app | React Native + Expo (Expo Router) |

## Folder structure

```
banking-app/
├── api/                          .NET 10 solution (Banking.slnx, global.json)
│   ├── Banking.Api/              Controllers, JWT auth, error handling, security headers, startup
│   ├── Banking.Application/      Business rules: services, DTOs, validation
│   ├── Banking.Domain/           Entities (Bank, User, Account, Transaction, LedgerEntry, Beneficiary, AuditLog)
│   ├── Banking.Infrastructure/   EF Core DbContext, migrations, password hashing
│   ├── Banking.Api.Tests/        Automated integration tests (xUnit)
│   └── scripts/                  Smoke-test scripts for a running API (PowerShell)
├── web/                          Bank staff + Admin portal (React + Vite)
│   └── src/
│       ├── pages/admin/          Overview, Banks, Users, Audit log
│       ├── pages/bank/           Dashboard, Transactions, Cash reports
│       ├── components/           Layout, shared UI (fields, dialogs, icons)
│       ├── api/  auth/  lib/     API client, sign-in session, helpers and validation
├── mobile/                       Customer app (Expo)
│   └── src/
│       ├── app/                  Screens: sign-in, Home, Transfer, Payees, Profile, statement, add payee
│       ├── components/           Shared UI and balance card
│       └── api/  auth/  lib/     API client, secure session storage, helpers
├── db/                           migrations.sql (full schema, safe to re-run) + apply-migrations.ps1
└── Docs/                         Project requirements
```

## Run it locally (first time)

These steps work on a fresh computer: they create the database from scratch, so no existing database is needed.
Commands are for Windows PowerShell, run from the repository folder unless stated.

### 1. Install the prerequisites

- [.NET SDK 10.0.404 or newer](https://dotnet.microsoft.com/download/dotnet/10.0)
- [Node.js 20 or newer](https://nodejs.org/) (includes npm)
- [SQL Server Express](https://www.microsoft.com/sql-server/sql-server-downloads) (or any SQL Server 2019+)
- [Git](https://git-scm.com/)

### 2. Get the code

```powershell
git clone -b dev https://github.com/shehryar-innovative/banking-app.git
cd banking-app
```

### 3. Find your SQL Server name

```powershell
Get-Service MSSQL*
```

- Service `MSSQLSERVER` (default instance): the server name is `localhost`
- Service `MSSQL$SQLEXPRESS` (default for SQL Server Express): the server name is `.\SQLEXPRESS`

Use that name wherever `<server>` appears below.

### 4. Create the database

This creates an empty `BankingDb` database and all tables, using your Windows login
(the account that installed SQL Server Express can create databases):

```powershell
powershell -ExecutionPolicy Bypass -File db\apply-migrations.ps1 -Server "<server>" -Database BankingDb -CreateDatabase
```

> Alternative (any OS, or a SQL login): install the EF tool with `dotnet tool install --global dotnet-ef --version 10.0.15`,
> set the connection string in step 5 first, then run `dotnet ef database update -p api/Banking.Infrastructure -s api/Banking.Api`.

### 5. Configure the API (stored outside the repository, never committed)

```powershell
# Database connection (Windows login)
dotnet user-secrets set "ConnectionStrings:BankingDb" "Server=<server>;Database=BankingDb;Trusted_Connection=True;TrustServerCertificate=True;" --project api/Banking.Api

# Token signing key: a random 32-byte key
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
dotnet user-secrets set "Jwt:Key" ([Convert]::ToBase64String($b)) --project api/Banking.Api

# First Admin account, created on the first start (choose your own; password: 8+ characters with a letter and a digit)
dotnet user-secrets set "Seed:AdminEmail" "admin@example.com" --project api/Banking.Api
dotnet user-secrets set "Seed:AdminPassword" "ChangeMe123" --project api/Banking.Api
```

Using a SQL login instead of Windows authentication? Use
`Server=<server>;Database=BankingDb;User Id=<login>;Password=<password>;TrustServerCertificate=True;` as the connection string.

### 6. Start the three parts (one terminal window each)

**API**: http://localhost:5276 (the first start creates the Admin account)

```powershell
dotnet run --project api/Banking.Api --launch-profile http
```

Check it: http://localhost:5276/api/health/ready should return `"status":"ready"` (database reachable, tables up to date).

**Web portal** (Bank staff + Admin): http://localhost:5173

```powershell
npm --prefix web install
npm --prefix web run dev
```

**Mobile app** (Customers): runs in the browser at http://localhost:8081

```powershell
Copy-Item mobile\.env.example mobile\.env
npm --prefix mobile install
npm --prefix mobile run web
```

### 7. Sign in and create demo data

The new database has only the Admin account.

1. Open http://localhost:5173 and sign in with the admin email and password from step 5.
2. **Banks**: create a bank.
3. **Users**: create a **Bank staff** user for that bank, and two **Customers** with an opening deposit (e.g. 5000).
4. Sign in to the web portal as the bank staff user to see the dashboard, transactions and cash reports.
5. Sign in to the mobile app as a customer: add the other customer as a payee and send a transfer.
6. Back in the Admin portal, the **Audit log** shows every sign-in and change.

### Mobile app on a real phone (optional)

Install **Expo Go** on an Android phone, connect it by USB with USB debugging on, then map the phone's ports to the computer
(no firewall change needed) and run `npm --prefix mobile start`; open `exp://localhost:8081` in Expo Go:

```powershell
adb reverse tcp:5276 tcp:5276
adb reverse tcp:8081 tcp:8081
```

On the same Wi-Fi instead, set `EXPO_PUBLIC_API_URL=http://<computer-LAN-IP>:5276` in `mobile/.env`
(the API then needs to listen on that address and the firewall must allow port 5276).

## Troubleshooting

| Problem | Fix |
|---|---|
| `apply-migrations.ps1` cannot connect | Check the server name (step 3) and that the SQL Server service is running (`Get-Service MSSQL*`). |
| API fails with a connection error | Same server name in the connection string as in step 4. If TCP/IP is disabled, use `localhost` / `.\SQLEXPRESS` (shared memory), not an IP. |
| `/api/health/ready` returns 503 | Database not reachable or tables missing: re-run step 4. |
| Portal says "Cannot reach the server" / app says "Cannot reach the bank" | Start the API first (step 6). |
| Admin sign-in fails | The admin is created only if no admin exists yet; check the `Seed:*` secrets with `dotnet user-secrets list --project api/Banking.Api`. |
| `dotnet` reports a missing SDK | Install .NET SDK 10.0.404 or newer (pinned in `api/global.json`). |

## Automated API tests

```powershell
dotnet test api/Banking.Api.Tests
```

- 83 integration tests run the real API in-process against a throwaway database (`BankingDb_Test_<random>`), built from
  the migrations and deleted afterwards. `BankingDb` is never touched.
- Uses Windows authentication to `localhost`. For another server, set `BANKING_TEST_SQL` to a connection string with `{db}`
  as the database name, e.g. `Server=.\SQLEXPRESS;Database={db};Trusted_Connection=True;TrustServerCertificate=True;`.
- Stop a running `dotnet run` of the API first; it locks the build output.

The `api/scripts/smoke-*.ps1` scripts test a running API end to end and prompt for the admin credentials:
`powershell -ExecutionPolicy Bypass -File api\scripts\smoke-admin.ps1` (also `smoke-bank.ps1`, `smoke-user.ps1`).
