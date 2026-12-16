# Bill & Subscription Radar

Bill & Subscription Radar is a privacy-first, manual-entry dashboard for recurring bills, subscriptions, free trials, and payment history. It does not collect bank credentials or connect to financial accounts.

## Highlights

- Responsive React and TypeScript dashboard
- Secure email/password authentication with bcrypt and revocable HTTP-only JWT sessions
- Subscription, trial, category, template, notes, and cancellation-link management
- Monthly and annual spending summaries grouped by currency
- Renewal calendar, upcoming-renewal reminders, payment history, receipts, and OCR extraction
- CSV import preview, mapping, validation, and export
- Full account JSON export
- In-app notifications and retryable email outbox
- PostgreSQL and Prisma migrations
- Docker Compose support

## Technology

| Area | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL, Prisma |
| Authentication | bcrypt, JSON Web Tokens, HTTP-only cookies |
| Email | Nodemailer with persistent outbox retries |
| Receipt OCR | pdf-parse and Tesseract.js |
| Infrastructure | Docker Compose |

## Requirements

- Node.js 20 or newer
- npm 10 or newer
- PostgreSQL 15 or newer, or Docker Desktop

## Local setup

### 1. Configure the environment

Create `server/.env`:

```dotenv
DATABASE_URL="postgresql://radar:radar_dev_password@localhost:5432/radar?schema=public"
PORT=4000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173
JWT_SECRET=replace-with-a-random-secret-at-least-32-characters
COOKIE_SECURE=false
CRON_SECRET=replace-with-a-different-random-secret-at-least-32-characters

SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM="Bill & Subscription Radar <alerts@example.com>"
```

Create `client/.env` when the API is hosted at a different origin:

```dotenv
VITE_API_URL=http://localhost:4000
```

Leave `VITE_API_URL` empty for the default Vite `/api` proxy.

### 2. Start PostgreSQL

```bash
docker compose up -d db
```

### 3. Install and prepare the application

```bash
npm install
npm run install:all
npm run db:generate
npm run db:migrate
```

### 4. Start the application

Run each command in its own terminal:

```bash
npm run dev:server
npm run dev:client
```

Open:

- Web app: http://localhost:5173
- API health: http://localhost:4000/api/health

The Vite server proxies `/api` requests to `http://localhost:4000`.

## Docker

Configure `server/.env`, then start the complete Compose stack:

```bash
docker compose up --build
```

Compose overrides the server's local `DATABASE_URL` with the internal PostgreSQL service address. The web client proxies `/api` requests to the API in the Compose network. Environment files and host dependencies are excluded from both image build contexts.

This starts PostgreSQL, the API, the web client, and the local reminder scheduler.

## Environment reference

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection URL |
| `JWT_SECRET` | Yes | Signs session JWTs; at least 32 characters |
| `CRON_SECRET` | Yes | Protects the reminder worker; at least 32 characters |
| `PORT` | No | API port; defaults to `4000` |
| `CLIENT_ORIGIN` | No | Allowed browser origin; defaults to `http://localhost:5173` |
| `COOKIE_SECURE` | No | Set `true` when cookies must use HTTPS |
| `NODE_ENV` | No | Application environment; defaults to `development` |
| `SMTP_HOST` | For email | SMTP server hostname |
| `SMTP_PORT` | No | SMTP port; defaults to `587` |
| `SMTP_SECURE` | No | Set `true` for implicit TLS |
| `SMTP_USER` | For email | SMTP account or relay username |
| `SMTP_PASS` | For email | SMTP password or API relay credential |
| `SMTP_FROM` | No | From name and address for notification emails |

SMTP host, username, and password must be configured together. Leave them empty for local development; reminder emails will remain queued until SMTP is configured.

## Reminder scheduler

The Docker Compose stack includes `reminder-scheduler`, which waits for the API health check, calls the protected reminder endpoint, and retries failed calls after 60 seconds. After a successful run it waits 24 hours before running again.

Run the reminder worker manually:

```bash
npm run reminders:run --workspace server
```

Call it from an external scheduler with:

```bash
curl --fail --silent --show-error \
  -X POST "https://YOUR_API_HOST/api/internal/run-reminders" \
  -H "x-cron-secret: YOUR_CRON_SECRET"
```

Renewal and trial day comparisons, including dashboard overdue/upcoming status, use each user's IANA timezone. The worker:

- Converts expired trials to paid subscriptions
- Creates deduplicated in-app notifications
- Queues deduplicated email reminders
- Processes the email outbox
- Applies bounded retry backoff

The included scheduler and outbox worker are suitable for local and small deployments. Multi-instance production deployments should use distributed rate limiting and a managed queue or scheduler.

## CSV format

Subscription imports accept common headers, including:

```csv
name,amount,currency,billing_cycle,next_renewal_date,category
Netflix,15.49,USD,monthly,2027-01-05,streaming
Gym,45,USD,monthly,2027-01-10,fitness
```

Amounts use decimal major-unit values and are converted to integer cents. Dates must use `YYYY-MM-DD`. Invalid rows are skipped while valid rows can be imported. Preview mode can also report duplicates before insertion.

Other supported aliases include `billingCycle`, `cycle`, `renewalDate`, `trialEndsAt`, `remindDaysBefore`, `cancellationUrl`, and `notes`.

## Validation and testing

Run all server tests:

```bash
npm run test --workspace server
```

Run the production build:

```bash
npm run build
```

Validate the database schema:

```bash
npm run prisma:validate --workspace server
npm run prisma:status --workspace server
```

Build the Docker images:

```bash
docker compose build
docker compose config --quiet
```

The local suite covers date and timezone calculations, CSV parsing and serialization, authentication and rate limiting, subscription/payment integration, dashboard data, CSV and account exports, reminder execution, and cross-user isolation.

## Database operations

Apply migrations during development:

```bash
npm run db:migrate
```

Open Prisma Studio:

```bash
npm run db:studio
```

Create and restore a PostgreSQL backup from Docker Compose:

```bash
docker compose exec -T db pg_dump -U radar radar > radar-backup.sql
docker compose exec -T db psql -U radar -d radar < radar-backup.sql
```

Test restores regularly before relying on them.

## Production checklist

- Deploy behind HTTPS and set `COOKIE_SECURE=true`
- Set strong, unique `JWT_SECRET` and `CRON_SECRET`
- Set `CLIENT_ORIGIN` to the deployed frontend origin
- Configure SMTP and verify real email delivery
- Configure a monitored daily production reminder job
- Configure database backups, restore testing, and retention
- Add centralized logs and application monitoring
- Use distributed rate limiting and a managed queue for multiple API instances
- Restrict CORS and keep secrets outside source control
- Review the draft [Privacy Policy](./PRIVACY_POLICY.md) and [Terms of Service](./TERMS_OF_SERVICE.md)
- Replace legal/operator placeholders and complete legal review before public launch

## Behavior and privacy notes

- The app does not collect bank credentials or transaction data.
- Currency conversion is intentionally not performed.
- Dashboard totals are calculated per currency.
- Billing cycle normalization is weekly: 52/12 per month, monthly: 1, quarterly: 1/3, annual: 1/12.
- Marking a payment paid records the payment and advances the renewal date.
- Account deletion removes the associated user data through Prisma cascading deletes.

## Implementation status

Detailed implementation and verification status is maintained in [IMPLEMENTATION_REPORT.md](./IMPLEMENTATION_REPORT.md).
