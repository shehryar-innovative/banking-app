# Banking Application — Handover

**Status:** feature-complete, tested and deployment-ready (Nov 26, 2026; due Nov 30, 2026).
**Branch:** all work is on `dev` (local commits, not pushed). `main` holds only the initial scaffold.

| Read this for | Document |
|---|---|
| What was built, how it fits together, what is left | this file |
| Running it on a developer machine | [README.md](README.md) |
| Deploying to servers | [DEPLOYMENT.md](DEPLOYMENT.md) |
| Original requirements | [docs/Banking Application – Project Objective.pdf](docs/) |

---

## 1. Requirements coverage

| # | Objective | Delivered | Evidence |
|---|---|---|---|
| 1 | Role-based access (User, Bank, Admin) | JWT with role claim; every endpoint locked to one role on the server; Bank staff scoped to their own bank by a `bank_id` claim; customers scoped to their own data (others' data returns 404); deactivated users and banks lose access on their next request | `RoleAccessTests` (14-case matrix), `AuthTests` |
| 2 | Customer services (mobile) | Balance, statement (7/30/90/365 days, paging), add/remove beneficiaries, transfers with review step and receipt | `CustomerTests`, `TransferTests`; browser-tested |
| 3 | Bank monitoring and reporting (web) | Transaction logs with filters; cash-in / cash-out report by day, ISO week and month, with totals and CSV export | `BankPortalTests`; browser-tested |
| 4 | Administration (web) | Manage banks and users (create, edit, activate/deactivate, reset password), system overview, searchable audit log | `AdminTests`; browser-tested |
| 5 | Validation on client and server | Same rules in web forms, mobile forms and API DTO attributes; server field errors shown next to inputs | validation cases across all test classes |
| 6 | Centralized error handling and logging | One exception handler maps errors to RFC 9457 problem responses; every response, log line and audit entry carries a correlation ID, shown to users as "Reference" | `ErrorHandlingTests` |
| 7 | Layered architecture | Api / Application / Domain / Infrastructure projects; UI apps only talk to the API | project references (below) |
| 8 | Tested and deployment-ready | 83 automated API tests, 3 smoke scripts (90 checks), browser testing of every screen, rehearsed production deployment | sections 5 and 6 |

## 2. Architecture

```mermaid
flowchart LR
  subgraph Clients
    W["Web portal<br/>React + Vite<br/>Bank & Admin"]
    M["Mobile app<br/>React Native + Expo<br/>Customers"]
  end
  subgraph API[".NET 10 Web API"]
    A["Banking.Api<br/>controllers, JWT, middleware"]
    B["Banking.Application<br/>services, DTOs, validation"]
    D["Banking.Domain<br/>entities, enums"]
    I["Banking.Infrastructure<br/>EF Core, password hashing"]
  end
  DB[("SQL Server<br/>BankingDb")]
  W -- "HTTPS + JWT" --> A
  M -- "HTTPS + JWT" --> A
  A --> B --> D
  A --> I --> DB
  I --> B
```

- **Banking.Api** (presentation of the API): controllers are thin, one line per endpoint. Also auth setup, `CorrelationIdMiddleware`, `GlobalExceptionHandler`, `SecurityHeadersMiddleware`, login rate limiting, `AdminSeeder`.
- **Banking.Application** (business): all rules live here (`*Service.cs`), behind `IAppDbContext`, `ICurrentUser`, `IPasswordHasher` so it does not depend on ASP.NET or SQL Server.
- **Banking.Domain**: entities `Bank`, `AppUser`, `Account`, `Transaction`, `LedgerEntry`, `Beneficiary`, `AuditLog`.
- **Banking.Infrastructure** (data): `BankingDbContext`, migrations, PBKDF2 password hashing.

### Data model

| Table | Purpose |
|---|---|
| `Banks` | Banks (name, unique code, active flag) |
| `Users` | All people; `Role` = User / Bank / Admin; `BankId` only for bank staff |
| `Accounts` | Customer accounts (12-digit number, balance, row version) |
| `Transactions` | One row per money movement (reference `TXN…`, type, amount, from/to) |
| `LedgerEntries` | Double entry: one debit and/or one credit per transaction with balance after |
| `Beneficiaries` | Saved recipients per customer |
| `AuditLogs` | Logins, failed logins and every change, with user, IP and correlation ID |

Money is `decimal(18,2)`. The database enforces `Balance >= 0` and `Amount > 0`. No cascade deletes.

### How a transfer works

One database transaction: the debit is a conditional `UPDATE … WHERE Balance >= amount`, so two transfers racing
for the same money cannot both succeed (no overdraft, no lost update). Accounts are updated in ID order, so
opposite transfers (A to B and B to A at once) cannot deadlock. Then the credit, the `Transaction` row,
two `LedgerEntries` and the audit entry are written; any failure rolls everything back.
Proven by `Concurrent_transfers_never_overdraw_and_conserve_money` and `Opposite_concurrent_transfers_do_not_deadlock`.

## 3. API reference

All endpoints need `Authorization: Bearer <token>` except those marked public. Errors are `application/problem+json` with `title`, `status`, `errors` (validation) and `correlationId`.

| Area | Endpoint | Role |
|---|---|---|
| Health | `GET /api/health`, `GET /api/health/ready` | public |
| Auth | `POST /api/auth/login` (rate-limited) | public |
| | `GET /api/auth/me` | any |
| Admin | `GET/POST /api/admin/banks`, `GET/PUT /api/admin/banks/{id}` | Admin |
| | `GET/POST /api/admin/users`, `GET/PUT /api/admin/users/{id}`, `POST /api/admin/users/{id}/reset-password` | Admin |
| | `GET /api/admin/overview`, `GET /api/admin/audit-logs` | Admin |
| Bank | `GET /api/bank/summary`, `GET /api/bank/transactions`, `GET /api/bank/reports/cash?period=Daily\|Weekly\|Monthly` | Bank |
| Customer | `GET /api/customer/accounts`, `GET /api/customer/accounts/{id}/statement` | User |
| | `GET/POST /api/customer/beneficiaries`, `DELETE /api/customer/beneficiaries/{id}` | User |
| | `POST /api/customer/transfers` | User |

In Development the OpenAPI document is at `/openapi/v1.json` (hidden in Production).

Status codes: 400 validation, 401 not signed in / session ended, 403 wrong role, 404 not found or not yours,
409 duplicate, 422 business rule (e.g. insufficient balance), 429 too many sign-in attempts, 500 unexpected (generic message only).

## 4. Applications

### Web portal (`web/`)
- **Admin:** Overview, Banks, Users (filters, search, paging, create, details pop-up), Audit log.
- **Bank:** Dashboard, Transactions (filters; other banks' account numbers masked), Cash reports (Daily/Weekly/Monthly, CSV).
- Customers who try to sign in are told to use the mobile app. Session lasts 60 minutes, kept per browser tab.
- Bank report dates are UTC calendar days (labelled "UTC" in the UI).

### Mobile app (`mobile/`)
- Tabs: **Accounts** (tap for statement), **Transfer**, **Beneficiaries** (Send / Remove), **Profile** (sign out).
- Customers only; bank staff and admins are refused with a message. Token in the device's secure storage.
- Built with Expo Router (`src/app/`). Always add packages with `npx expo install`.

## 5. Testing

| What | How to run | Result |
|---|---|---|
| Automated API tests (xUnit, real API, throwaway SQL Server DB) | `dotnet test api/Banking.Api.Tests` (stop the dev API first) | 83 passed |
| Smoke scripts against a running API | `powershell -ExecutionPolicy Bypass -File api\scripts\smoke-admin.ps1` (also `smoke-user.ps1`, `smoke-bank.ps1`); prompt for admin credentials | 29 + 33 + 28 passed |
| Web portal | Every Admin and Bank screen exercised in a browser, including validation, errors and role guards | passed |
| Mobile app | Every screen exercised in the Expo web build at phone size; Android bundle builds; `expo-doctor` 20/20 | passed |
| Production rehearsal | Release build in Production mode against a fresh database built by `db/apply-migrations.ps1` | passed (see DEPLOYMENT.md) |

The automated tests were mutation-checked: removing a role lock, account masking or the timing-safe login makes them fail.

## 6. Security summary

- Passwords: PBKDF2 (ASP.NET Identity hasher); rule 8-100 characters with a letter and a digit.
- Sign-in: generic "Invalid email or password." for every failure; same work for unknown emails (no account discovery by timing); 10 attempts per minute per IP (100 in Development, so the smoke scripts can run back to back); every attempt audited.
- Tokens: HMAC-SHA256 JWT, 60 minutes; deactivation takes effect on the next request.
- Authorization on the server for every endpoint (secure by default: anything new requires sign-in).
- Responses: `nosniff`, `X-Frame-Options: DENY`, `no-referrer`, restrictive CSP, `Cache-Control: no-store`; HSTS in Production; 1 MB request limit; CORS limited to configured origins.
- Secrets: never in the repository (user secrets in development, environment variables in production).

## 7. Known limitations and open decisions

| Item | Detail | Suggested next step |
|---|---|---|
| Cash-in / cash-out meaning | Reports count all money credited to / debited from the bank's accounts (deposits and transfers). If the business means physical teller cash only, that needs teller deposit/withdrawal features. | Confirm with the business owner |
| Deposits and withdrawals | Money enters only through an admin-set opening deposit; there are no teller deposit or withdrawal screens. | Add if required |
| Mobile on real devices | Tested in the Expo web build and by building the Android bundle, not yet on a physical phone or emulator. | Test with Expo Go over USB (`adb reverse`, see README) or a preview APK |
| Placeholder values | `com.example.banking` app IDs (`mobile/app.json`), API URLs in `mobile/eas.json` and the CSP in `web/public/web.config` | Replace before release |
| Reverse proxy | Forwarded headers are not configured, so TLS must terminate at IIS/Kestrel, not at nginx or a load balancer. | Add `UseForwardedHeaders` if a proxy is used |
| Rate limiting | In-memory, per server instance. | Use a shared store if running several instances |
| Accounts | One account per customer, opened by the admin. No self-registration, password change or "forgot password". | Product decision |
| Sessions | No refresh tokens; users sign in again after 60 minutes. | Add refresh tokens if needed |
| CI | No pipeline yet; tests are run locally. | Run `dotnet test` and the web/mobile builds in CI |

## 8. Development environment notes

- SQL Server Express on `localhost` (TCP/IP disabled, shared memory). The app uses login `banking_app`; tests use Windows authentication to create `BankingDb_Test_*` databases.
- Secrets in user secrets (`api/Banking.Api`): `ConnectionStrings:BankingDb`, `Jwt:Key`, `Seed:AdminEmail`, `Seed:AdminPassword`.
- PowerShell scripts must run on Windows PowerShell 5.1 (no PowerShell 7-only syntax or .NET Core-only APIs).
- The dev database contains test data from smoke runs and manual testing: banks `T#####`, `U#####`, `X#####`, `Y#####`, `QA1126`, `T40000` (Allied Bank), plus test staff and customers (`qa.staff1126@example.test`, `qa.customer1126@example.test`). Reset passwords from the Admin portal if needed; do not migrate this data to production.

## 9. History (branch `dev`, oldest first)

| Commit | Change |
|---|---|
| `7288505` | Scaffold API solution, web portal and mobile app (on `main`) |
| `e3e7dce`, `a9cc211` | Domain entities, DbContext, InitialCreate migration |
| `73c9a4b` | JWT authentication with User / Bank / Admin roles |
| `1c0a62a` | Centralized error handling and correlation IDs |
| `db0a634`, `7774151`, `3811384` | Admin, Customer and Bank API features |
| `70eeb78`, `01f5352`, `bb82783` | Web portal: login and routing, Admin pages, Bank pages |
| `330f58e`, `de3da2f`, `ab0c51b`, `5faed48`, `72014a7` | Mobile app: foundation, statement, beneficiaries, transfer |
| `a9f8ba6` | Automated API integration tests |
| `3a2250e` | Security hardening |
| `89976f4` | Deployment setup and guide |
