# Bill & Subscription Radar

A privacy-first, manual-entry bill and subscription tracker. No bank linking, Plaid, or transaction scraping.

## Included
- React + TypeScript + Vite dashboard with responsive layout
- Express + TypeScript REST API
- PostgreSQL + Prisma schema and migration-ready workflow
- Email/password authentication with bcrypt and signed, HTTP-only JWT cookies
- User-scoped subscription CRUD, pause/cancel, renew/payment history
- Trial countdowns, quick-add templates, monthly/annual spend normalization
- CSV import preview/import
- Daily reminder endpoint with duplicate-safe reminder logs and optional SMTP email
- Docker Compose for PostgreSQL and the app services
- Basic API health endpoint and deployment/security notes

## Requirements
- Node.js 20+
- npm 10+
- Docker Desktop (recommended) or PostgreSQL 15+

## Run locally

1. Copy environment templates:

   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```

2. Start PostgreSQL:

   ```bash
   docker compose up -d db
   ```

3. Install dependencies and prepare the database:

   ```bash
   npm install
   npm run install:all
   npm run db:generate
   npm run db:migrate
   ```

4. Start API and web client in separate terminals:

   ```bash
   npm run dev:server
   npm run dev:client
   ```

5. Open http://localhost:5173 and register an account.

The API runs on http://localhost:4000. Vite proxies `/api` to the API.

## Docker

Set values in `server/.env`, then:

```bash
docker compose up --build
```

The web app is available at http://localhost:5173 and API at http://localhost:4000.

## Daily reminders

Call the protected endpoint once per day from a scheduler (GitHub Actions, Render Cron, Railway Cron, etc.):

```bash
curl -X POST https://YOUR_API_HOST/api/internal/run-reminders \
  -H "x-cron-secret: YOUR_CRON_SECRET"
```

Set `CRON_SECRET`. If SMTP is configured, reminders are emailed. If SMTP is not configured, reminders are still recorded as in-app reminders in `reminder_logs`. The endpoint only sends reminders whose calculated reminder date is today, and the database unique constraint prevents duplicate sends for the same subscription, renewal date, and channel.

For reliable production delivery, use a dedicated job queue and retry policy; the included daily endpoint is intentionally a compact MVP worker.

## CSV format

The importer accepts headers such as:

```csv
name,amount,currency,billing_cycle,next_renewal_date,category
Netflix,15.49,USD,monthly,2027-01-05,streaming
Gym,45,USD,monthly,2027-01-10,fitness
```

`amount` is a decimal major-unit value and is converted to integer cents. Dates must be `YYYY-MM-DD`. Imported rows are validated individually; invalid rows are skipped with an error message.

## Security and production checklist
- Use HTTPS in production; set `COOKIE_SECURE=true`.
- Set strong unique `JWT_SECRET` and `CRON_SECRET`.
- Configure SMTP credentials using a provider-specific app password/API relay.
- Restrict CORS to your deployed client origin using `CLIENT_ORIGIN`.
- Add rate limiting/WAF, database backups, monitoring, and email delivery observability before public launch.
- Review privacy policy, terms, retention/deletion, and applicable tax/privacy obligations.
- Add automated integration tests and a managed background queue before treating this as a high-availability service.

## Notes
- No financial account credentials or bank data are collected.
- Currency conversion is intentionally not performed. Dashboard totals are calculated per currency to avoid misleading cross-currency totals.
- Billing cycle normalization: weekly × 52 / 12, monthly × 1, quarterly ÷ 3, annual ÷ 12.
- “Mark paid” records the actual payment and advances the next date using calendar arithmetic.
