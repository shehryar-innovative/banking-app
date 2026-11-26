# Banking App — Project Context

Secure, role-based banking application. **Deadline: Nov 30, 2026** (developed, tested, deployment-ready).
Full requirements: `docs/Banking_Application_Project_Objective.pdf`.

## Roles
- **User** (React Native mobile): transfer funds, balance inquiry, view statement, add beneficiary
- **Bank** (React web): view transaction logs; cash-in / cash-out reports (daily, weekly, monthly)
- **Admin** (React web): manage users and banks, oversee system activity

Each role must reach only its own features and data — enforce on the server, not just the UI.

## Stack
| Layer | Tech |
|---|---|
| Web (Bank + Admin) | React + Vite |
| Mobile (User) | React Native + Expo |
| API | .NET 10 Web API, EF Core 10, JWT auth |
| Database | SQL Server 2022 Express |

## Repo layout
```
/api     .NET 10 solution
           Banking.Api            controllers, auth, middleware
           Banking.Application    services, DTOs, validation
           Banking.Domain         entities, enums
           Banking.Infrastructure EF Core DbContext, migrations, repositories
/web     React (Vite) — Bank + Admin portal
/mobile  Expo app — User
/db      seed scripts
/docs    requirements
```

## Requirements that shape every feature
- Validation on both client and server
- Centralized error handling + logging: clear user-facing messages, traceable internal diagnostics (correlation IDs)
- Layered architecture: presentation / business / data kept separate
- Security first: hashed passwords, JWT with role claims, no secrets in code
- Money: `decimal(18,2)`; transfers run inside a DB transaction (debit + credit + ledger entry atomically)

## Environment (Windows, company laptop)
- **.NET:** SDKs 10.0.404 and 11.0.100 installed. Pin to .NET 10 via `global.json` (`10.0.404`, rollForward `latestFeature`); target `net10.0`. `dotnet-ef` 10.0.15 installed globally.
- **Node:** v26.13.1
- **SQL Server:** default instance on `localhost`, database `BankingDb`, app login `banking_app` (db_owner, dev only).
  TCP/IP is **disabled** (no admin rights); connect via shared memory. If the API can't connect, use `Server=lpc:localhost`.
  Connection string template — password comes from user secrets, never committed:
  `Server=localhost;Database=BankingDb;User Id=banking_app;Password=<secret>;TrustServerCertificate=True;`
- **Git:** account `shehryar-innovative`, SSH over port 443 (port 22 blocked by the office network). Repo cloned at `G:\Github repos\banking-app`.
- **Android:** SDK + platform-tools on PATH, hypervisor enabled. Emulator not created yet. Expo Go on a phone also works (phone and laptop on the same Wi-Fi; point the app at the laptop's LAN IP, not localhost).
- No admin rights: avoid anything that needs elevation.

## Plan
1. Scaffold solution, web, mobile; first commit — Nov 25
2. EF entities + migrations, JWT auth with 3 roles — Nov 26
3. API features, validation, error handling — Nov 27
4. Web portal + mobile app — Nov 28–29
5. Testing + deployment-ready handover — Nov 30

## Status
Scaffold done (Nov 25): `api/` solution builds, `GET /api/health` works on http://localhost:5276; `web/` (Vite React, JS) builds; `mobile/` (Expo blank) installed. EF Core SqlServer + JwtBearer packages added, user-secrets initialized on Banking.Api. Entities + `InitialCreate` migration applied: `BankingDb` has 7 tables (connects fine with `Server=localhost`). JWT auth done: `POST /api/auth/login`, `GET /api/auth/me`; all endpoints require a token unless `[AllowAnonymous]`; role claim `role` (User|Bank|Admin), `bank_id` for Bank users; PBKDF2 hashes; logins audited. `AdminSeeder` creates first Admin from `Seed:AdminEmail`/`Seed:AdminPassword` (user secrets in dev, env vars in prod). Admin seeded, login tested OK. Error handling: `X-Correlation-ID` middleware (in logs, response header, audit, every problem body); `GlobalExceptionHandler` maps `Banking.Application.Common` exceptions (NotFound 404, Forbidden 403, Conflict 409, BusinessRule 422, Validation 400; unknown → 500 generic message). Admin features done (`/api/admin/banks`, `/api/admin/users`, `/api/admin/overview`, `/api/admin/audit-logs`; Admin-only; deactivated users/banks lose access immediately via `OnTokenValidated`); `api/scripts/smoke-admin.ps1` 29/29 pass (leaves a `T#####` test bank + staff + customer in the DB). Scripts must run on Windows PowerShell 5.1. Customer features done (`/api/customer/accounts`, `.../accounts/{id}/statement`, `.../beneficiaries`, `.../transfers`; User-only, scoped to caller, others' data → 404). Transfers: one DB transaction, conditional-UPDATE debit (race-safe), ID-ordered updates. `api/scripts/smoke-user.ps1` 33/33 pass (shared helpers in `_smoke-common.ps1`). Bank features done (`/api/bank/summary`, `/api/bank/transactions`, `/api/bank/reports/cash?period=Daily|Weekly|Monthly`; Bank-only, bank from `bank_id` claim; other banks' account numbers masked; cash-in = credits, cash-out = debits to the bank's accounts). `api/scripts/smoke-bank.ps1` 28/28 pass. **Step 3 API complete.** Web portal started: CORS (`Cors:AllowedOrigins` in appsettings.Development.json, Vite fixed on :5173), React Router 7, `web/src/api/client.js` (token, ApiError w/ correlationId, 401 → logout), session in sessionStorage, `RequireRole` guards `/admin` and `/bank`; Admin overview + Bank summary pages; admin login verified in browser. `.claude/launch.json` has the `web` dev server. API JSON writes DateTime as UTC ("Z") via `Banking.Api/Json/UtcDateTimeConverter.cs`. Admin pages done and browser-tested (Nov 26): `/admin/banks` (add, rename, activate/deactivate), `/admin/users` (filters, search, paging, create, details pop-up: edit name, reset password, activate/deactivate), `/admin/audit-log` (date/action/user filters). Shared UI in `components/common.jsx` (`Field`, `Pager`, `Modal`, `ConfirmDialog`); client rules in `lib/validation.js`. Never use `window.confirm` (blocked in the app's browser pane) — use `ConfirmDialog`. Bank pages done and browser-tested (Nov 26): `/bank/transactions` (date/type/account/reference filters, flow badges, masked other-bank accounts), `/bank/reports` (Daily/Weekly/Monthly tabs, optional UTC date range, totals, in/out bars, CSV export). Bank-portal dates are UTC calendar dates — send `yyyy-mm-dd`, display without time-zone conversion. Test logins created via Admin UI: staff `qa.staff1126@example.test` (Smoke Bank X 59462). Mobile foundation done (Nov 26): Expo Router (`mobile/src/app`, JS), `"main": "expo-router/entry"`; `Stack.Protected` auth guard; token in SecureStore (sessionStorage on web); `src/api/client.js` (timeout, ApiError w/ correlationId, 401 → logout; `setApiToken` set before session state); sign-in (customers only), Accounts tab, Profile/sign out. API URL from `EXPO_PUBLIC_API_URL` in `mobile/.env` (git-ignored; copy from `mobile/.env.example`). Dev testing via Expo web on :8081 (launch config `mobile-web`, CORS allows it); Android bundle exports; expo-doctor 20/20. Phone testing: USB + `adb reverse tcp:5276 tcp:5276` and `tcp:8081` (no firewall/admin needed). Test customer `qa.customer1126@example.test`. Always use `npx expo install`. Routes: `(app)/_layout` Stack → `(tabs)` (Accounts, Profile) + `account/[id]` statement (7/30/90/365-day chips, totals, infinite scroll, UTC yyyy-mm-dd range). Beneficiaries tab (list, remove via in-app `ConfirmDialog` — `Alert.alert` does not work on web) + `beneficiaries/new` (shows masked holder after save; refreshes list on focus). Validation 400s show field messages only (no generic banner). Transfer tab: from-account chips, beneficiary chips or typed number, amount/description; Review step then Send; receipt with reference, balance after, View statement. Beneficiary "Send" opens `/transfer?to=`. Accounts/Transfer refresh on focus. Browser-tested incl. 404 recipient and 27-line statement paging. **All features for the 3 roles are done.** Step 5 (testing + handover): `api/Banking.Api.Tests` (xUnit + WebApplicationFactory, 78 tests, throwaway `BankingDb_Test_*` DB via Windows auth, "Testing" env so user secrets are not loaded; test-only `ThrowingController`) — run `dotnet test api/Banking.Api.Tests` with the dev API stopped. Mutation-checked (removing a role lock / masking makes tests fail). Security hardening done: login rate limit per IP (`RateLimiting:Login:PermitLimit`=10 / `WindowSeconds`=60, 429 problem + Retry-After; tests override to 100000), login always runs one hash verify (no user-enumeration timing), `SecurityHeadersMiddleware` (nosniff, DENY, no-referrer, CSP none, no-store), HSTS outside Development/Testing, 1 MB request body limit. 82 tests. Deployment setup done: `DEPLOYMENT.md`; `db/migrations.sql` (idempotent) + `db/apply-migrations.ps1` (PS 5.1; use `.PSBase` on SqlConnectionStringBuilder); `AdminSeeder` runs in any env when `Seed:*` set (remove after first start); `GET /api/health/ready` (DB + pending migrations); dev settings excluded from publish; `web/public/web.config` (IIS SPA fallback + headers, edit CSP API origin), `web/.env.production.example`; `mobile/eas.json` (preview APK / production) + placeholder IDs `com.example.banking`. Production rehearsal passed on a throwaway DB. Dev login rate limit raised to 100 in appsettings.Development.json (smoke scripts back to back). Handover done: `HANDOVER.md` (requirements coverage, architecture, API reference, testing, security, known limitations, history); README refreshed. User skipped a separate regression pass (tests already run repeatedly). **Project complete pending user testing; still never push until the user has tested the full app.**

## Working style
- Keep answers concise; prefer compact solutions over verbose ones
- Say exactly which file and location to change
- Go step by step and confirm output before moving on
