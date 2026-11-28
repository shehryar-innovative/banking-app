# Deployment Guide

Three deployable pieces share one SQL Server database:

| Piece | Built from | Output | Runs on |
|---|---|---|---|
| API (.NET 10) | `api/Banking.Api` | `dotnet publish` folder | IIS (ASP.NET Core Hosting Bundle) or Kestrel / Windows service |
| Web portal (Bank + Admin) | `web/` | `web/dist/` static files | IIS or any static host |
| Mobile app (Customers) | `mobile/` | Android APK/AAB, iOS IPA | Expo Application Services (EAS) build |

Order: **database, then API, then web, then mobile.** Everything below is tested on Windows / PowerShell 5.1.

---

## 1. Database

1. Create an empty database (or let the script do it with `-CreateDatabase`) and a SQL login for the API
   with `db_datareader`, `db_datawriter` (and `db_ddladmin` only if the API account also runs migrations).
2. Apply the schema. `db/migrations.sql` is **idempotent**: it skips migrations already applied, so it is safe to re-run.

```powershell
# Windows authentication (deploying user needs rights to create/alter the database)
powershell -ExecutionPolicy Bypass -File db\apply-migrations.ps1 -Server <sql-server> -Database BankingDb -CreateDatabase
```

```powershell
# Or any connection string (e.g. a SQL login)
powershell -ExecutionPolicy Bypass -File db\apply-migrations.ps1 -ConnectionString "Server=<sql-server>;Database=BankingDb;User Id=<deployer>;Password=<secret>;TrustServerCertificate=True"
```

After adding an EF migration, regenerate the script and commit it:

```powershell
dotnet ef migrations script --idempotent -p api/Banking.Infrastructure -s api/Banking.Api -o db/migrations.sql
```

## 2. API

### Build

```powershell
dotnet publish api/Banking.Api -c Release -o publish/api
```

`appsettings.Development.json` is excluded from the package. Nothing secret is in the package; all secrets come from the environment.

### Configuration (environment variables)

ASP.NET Core maps `__` to `:`. Set these for the API process (IIS: in `web.config` `<environmentVariables>` or the app pool; service: system environment).

| Variable | Required | Example / notes |
|---|---|---|
| `ASPNETCORE_ENVIRONMENT` | yes | `Production` (hides OpenAPI, enables HSTS) |
| `ConnectionStrings__BankingDb` | yes | `Server=<sql>;Database=BankingDb;User Id=banking_api;Password=<secret>;Encrypt=True` |
| `Jwt__Key` | yes | Base64 of 32+ random bytes. Generate: `[Convert]::ToBase64String((1..32 \| % { Get-Random -Max 256 }) -as [byte[]])` or better a secrets manager. Changing it signs everyone out. |
| `Cors__AllowedOrigins__0` | yes (web) | The portal origin, e.g. `https://portal.example.com` (add `__1`, `__2` for more) |
| `AllowedHosts` | recommended | The API host name, e.g. `api.example.com` (requests for other hosts get 400) |
| `Jwt__Issuer`, `Jwt__Audience`, `Jwt__ExpiryMinutes` | no | Defaults `banking-api`, `banking-clients`, `60` |
| `RateLimiting__Login__PermitLimit`, `RateLimiting__Login__WindowSeconds` | no | Defaults `10` attempts per `60` s per client IP |
| `Seed__AdminEmail`, `Seed__AdminPassword` | first start only | Creates the first Admin if none exists. **Remove after the first start** (the log reminds you). Password: 8-100 chars with a letter and a digit. |

### HTTPS

The API redirects HTTP to HTTPS and sends HSTS in Production, so it must have a certificate:
- **IIS:** bind HTTPS on the site; the Hosting Bundle runs the API in-process.
- **Kestrel directly:** `ASPNETCORE_URLS=https://+:443` plus `Kestrel__Certificates__Default__Path` / `__Password`.
- **Behind a TLS-terminating proxy (nginx, load balancer):** forwarded headers must be enabled first; not configured in this release.

### Health checks

| URL | Meaning |
|---|---|
| `GET /api/health` | Process is up (liveness) |
| `GET /api/health/ready` | Database reachable **and** all migrations applied (readiness); 503 otherwise |

### Logs

Console logs (captured by IIS stdout logging or the service host) carry a `CorrelationId` on every line.
Users see the same ID as "Reference" on error messages, so support can find the exact request.

## 3. Web portal

```powershell
Copy-Item web\.env.production.example web\.env.production   # then set VITE_API_URL=https://<api-host>
npm --prefix web ci
npm --prefix web run build
```

Deploy `web/dist/` as a static site.
- **IIS:** `dist/web.config` is included (needs the **URL Rewrite** module) for client-side routes and security headers.
  **Edit its `Content-Security-Policy`**: replace `https://api.example.com` with the real API origin.
- Other hosts: serve `index.html` for unknown paths, and never cache `index.html` (assets are content-hashed and can be cached for a year).
- The portal origin must be listed in the API's `Cors__AllowedOrigins__*`.

## 4. Mobile app

1. Replace the placeholder app IDs in `mobile/app.json` (`ios.bundleIdentifier`, `android.package`, currently `com.example.banking`) with your organisation's IDs.
2. Set the API URLs in `mobile/eas.json` (`preview` = staging, `production`). They must be **HTTPS**: Android release builds block plain HTTP.
3. Build with Expo Application Services (needs an Expo account):

```powershell
cd mobile
npx eas-cli@latest build --platform android --profile preview      # installable APK for testers
npx eas-cli@latest build --platform all --profile production       # store builds
```

The session token is kept in the device's secure storage (Keychain / Keystore).

## 5. After each deployment

1. `GET /api/health/ready` returns 200.
2. Sign in to the portal as the Admin; create a bank, a bank-staff user and a customer.
3. Sign in as bank staff: dashboard, transaction logs and cash report load.
4. Sign in on the mobile app as the customer: balance, statement, add beneficiary, transfer.
5. Check the Admin audit log shows those actions with references.

For a full automated check before releasing, run the API test suite (`dotnet test api/Banking.Api.Tests`, see README).

## Rehearsal record

This guide was rehearsed on 2026-11-26 on the dev laptop: `apply-migrations.ps1` run twice on an empty database
(second run a no-op), the Release package started with `ASPNETCORE_ENVIRONMENT=Production` and environment variables only,
first admin seeded and signed in, readiness 200, OpenAPI hidden, CORS limited to the configured origin,
wrong `Host` header rejected, security headers present. The throwaway database was dropped afterwards.
