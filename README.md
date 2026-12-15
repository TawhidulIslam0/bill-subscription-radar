# Bill & Subscription Radar

A privacy-first, manual-entry bill and subscription tracker. No bank linking, Plaid, or transaction scraping.

## Included
- React + TypeScript + Vite dashboard with responsive layout
- Express + TypeScript REST API
- PostgreSQL + Prisma schema and migration-ready workflow
- Email/password authentication with bcrypt, password recovery, email verification, and revocable HTTP-only JWT sessions
- User-scoped subscription CRUD, pause/cancel, renew/payment history
- Timezone-aware trial/reminder processing, user notification preferences, and in-app notification history
- Custom categories/templates, subscription notes/cancellation links, price history and payment status
- CSV import preview/column mapping/export, bulk actions, payment receipts, and full account export
- Retryable email outbox, processed by the protected daily reminder endpoint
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

The Docker Compose setup includes a `reminder-scheduler` service that calls the protected endpoint immediately and once every 24 hours.

For a local or hosted non-Docker deployment, call the protected endpoint once per day:

```bash
curl -X POST https://YOUR_API_HOST/api/internal/run-reminders \
  -H "x-cron-secret: YOUR_CRON_SECRET"
```

Set `CRON_SECRET`. Reminder dates are calculated in each user's configured IANA timezone. In-app notifications are recorded according to the user's preferences; eligible emails are queued and retried with exponential backoff. Actual email delivery requires SMTP configuration. Notification/outbox dedupe keys prevent duplicate queued reminders.

You can also run the reminder worker once manually:

```bash
npm run reminders:run --workspace server
```

The Docker scheduler is included for local Compose deployments. Production hosts should still configure monitoring and restart/retry policies. The included outbox worker is a compact single-process implementation; use a managed queue and distributed rate limiting for a multi-instance production deployment.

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
- Back up PostgreSQL regularly and test restores before launch. Docker Compose users can create a database dump with `docker compose exec -T db pg_dump -U radar radar > radar-backup.sql`.
- Configure SMTP credentials using a provider-specific app password/API relay.
- Restrict CORS to your deployed client origin using `CLIENT_ORIGIN`.
- Add distributed API rate limiting/WAF, database backups, monitoring, and email delivery observability before public launch. Authentication endpoints have process-local throttles, which are not shared across instances.
- Review privacy policy, terms, retention/deletion, and applicable tax/privacy obligations.
- Add automated integration tests and a managed background queue before treating this as a high-availability service.
- Review the draft [Privacy Policy](./PRIVACY_POLICY.md) and [Terms of Service](./TERMS_OF_SERVICE.md); replace their operator/provider placeholders and obtain legal review before public launch.

## Notes
- No financial account credentials or bank data are collected.
- Currency conversion is intentionally not performed. Dashboard totals are calculated per currency to avoid misleading cross-currency totals.
- Billing cycle normalization: weekly × 52 / 12, monthly × 1, quarterly ÷ 3, annual ÷ 12.
- “Mark paid” records the actual payment and advances the next date using calendar arithmetic.
