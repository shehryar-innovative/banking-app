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
