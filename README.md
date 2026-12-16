<div align="center">

# 📡 Bill & Subscription Radar

**A privacy-first, manual-entry dashboard for tracking recurring bills, subscriptions, free trials, and payment history.**

*Zero bank credentials required. Zero third-party financial linking. 100% control over your data.*

[![React](https://img.shields.io/badge/React-18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15+-316192?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)

[Features](#-key-features) • [Tech Stack](#-tech-stack) • [Quick Start](#-local-setup) • [Docker](#-docker-deployment) • [Configuration](#-environment-reference) • [Production](#-production-checklist)

</div>

---

## 📖 Overview

**Bill & Subscription Radar** helps you stay ahead of recurring expenses without sacrificing financial privacy. Instead of connecting to Plaid or handing over bank logins, you manage your subscriptions, trials, and receipts manually—backed by automated timezone-aware reminders, OCR receipt parsing, and clean multi-currency analytics.

---

## ✨ Key Features

- **📊 Multi-Currency Spending Analytics:** View normalized monthly and annual spending summaries grouped strictly by currency (no forced or inaccurate FX conversions).
- **📅 Renewal Calendar & Reminders:** Interactive renewal calendar paired with upcoming-renewal alerts, free-trial expiration tracking, and user-timezone awareness.
- **🧾 Payment History & Receipt OCR:** Log payments, advance renewal dates automatically, attach receipts, and extract text from PDFs and images using `pdf-parse` and `Tesseract.js`.
- **🗂️ Granular Organization:** Manage custom categories, reusable templates, cancellation URLs, and personal notes for every recurring charge.
- **🔐 Hardened Authentication:** Email/password auth powered by `bcrypt` and revocable HTTP-only JWT cookie sessions.
- **📬 Reliable Notification Engine:** In-app alerts paired with a persistent, retryable Nodemailer email outbox and an automated reminder scheduler.
- **🔄 Seamless Data Portability:** Import subscriptions via CSV (with preview, column mapping, duplicate detection, and validation), export to CSV, or download a full JSON account backup.

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite |
| **Backend** | Node.js, Express, TypeScript |
| **Database & ORM** | PostgreSQL 15+, Prisma |
| **Authentication** | `bcrypt`, JSON Web Tokens (JWT), HTTP-only cookies |
| **Notifications & Email** | Nodemailer with persistent outbox & bounded retry backoff |
| **Receipt Processing** | `pdf-parse`, `Tesseract.js` (OCR) |
| **Infrastructure** | Docker, Docker Compose |

---

## 📋 Prerequisites

Ensure you have the following installed before setting up the project locally:

- **Node.js** `v20.0.0` or newer
- **npm** `v10.0.0` or newer
- **PostgreSQL** `v15` or newer *(or **Docker Desktop** to run the containerized database)*

---

## 🚀 Local Setup

### 1. Configure Environment Variables

Create `server/.env` and populate it with your local configuration:

```dotenv
DATABASE_URL="postgresql://radar:radar_dev_password@localhost:5432/radar?schema=public"
PORT=4000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173

# Security secrets (minimum 32 characters each)
JWT_SECRET=replace-with-a-random-secret-at-least-32-characters
COOKIE_SECURE=false
CRON_SECRET=replace-with-a-different-random-secret-at-least-32-characters

# Optional SMTP settings (leave blank to queue emails locally)
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM="Bill & Subscription Radar <alerts@example.com>"
```

*(Optional)* Create `client/.env` only if your API is hosted on a different origin:

```dotenv
VITE_API_URL=http://localhost:4000
```

> **Note:** Leave `VITE_API_URL` unset during standard local development to use the built-in Vite `/api` proxy.

### 2. Start PostgreSQL

Spin up the database container via Docker Compose:

```bash
docker compose up -d db
```

### 3. Install Dependencies & Initialize Database

```bash
npm install
npm run install:all
npm run db:generate
npm run db:migrate
```

### 4. Start Development Servers

Run the backend and frontend in separate terminal windows:

```bash
# Terminal 1: Start Express API
npm run dev:server

# Terminal 2: Start Vite React Client
npm run dev:client
```

Once running, access the services at:
- **Web Dashboard:** [http://localhost:5173](http://localhost:5173)
- **API Health Check:** [http://localhost:4000/api/health](http://localhost:4000/api/health)

---

## 🐳 Docker Deployment

To run the entire stack (PostgreSQL, Express API, React Client, and the Reminder Scheduler) in containers:

1. Configure `server/.env` as shown in Step 1.
2. Build and launch the Compose stack:

```bash
docker compose up --build
```

> **How it works:** Compose automatically overrides the server's `DATABASE_URL` with the internal PostgreSQL service hostname, routes client `/api` traffic across the internal Docker network, and excludes `.env` files and host `node_modules` from build contexts.

---

## ⚙️ Environment Reference

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | **Yes** | — | PostgreSQL connection string |
| `JWT_SECRET` | **Yes** | — | Secret used to sign session JWTs (min. 32 chars) |
| `CRON_SECRET` | **Yes** | — | Bearer/header token protecting the reminder endpoint (min. 32 chars) |
| `PORT` | No | `4000` | Port for the Express API server |
| `CLIENT_ORIGIN` | No | `http://localhost:5173` | Allowed CORS origin for the frontend client |
| `COOKIE_SECURE` | No | `false` | Set to `true` in production when serving over HTTPS |
| `NODE_ENV` | No | `development` | Runtime environment (`development` or `production`) |
| `SMTP_HOST` | Email | — | SMTP server hostname |
| `SMTP_PORT` | No | `587` | SMTP server port |
| `SMTP_SECURE` | No | `false` | Set to `true` for implicit TLS (e.g., port 465) |
| `SMTP_USER` | Email | — | SMTP account or relay username |
| `SMTP_PASS` | Email | — | SMTP password or API relay key |
| `SMTP_FROM` | No | — | Sender name and email address for notifications |

> **Email Queue Behavior:** `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` must be configured together. When left blank in development, notification emails remain safely queued in the database outbox until SMTP credentials are provided.

---

## ⏰ Reminder Scheduler

The Docker Compose stack includes a `reminder-scheduler` service that waits for the API health check, triggers the protected reminder worker, retries failed attempts after 60 seconds, and sleeps for 24 hours upon success.

### Manual & External Execution

Trigger a reminder run manually via npm:

```bash
npm run reminders:run --workspace server
```

Or invoke the endpoint from an external cron runner (e.g., GitHub Actions, Railway Cron, systemd):

```bash
curl --fail --silent --show-error \
  -X POST "https://YOUR_API_HOST/api/internal/run-reminders" \
  -H "x-cron-secret: YOUR_CRON_SECRET"
```

### Worker Lifecycle
All date comparisons—including overdue/upcoming dashboard badges and trial expirations—evaluate against each user's configured **IANA timezone**. On each execution, the worker:
1. Converts expired free trials into active paid subscriptions.
2. Generates deduplicated in-app notifications.
3. Enqueues deduplicated email reminders.
4. Flushes the email outbox with bounded exponential retry backoff.

*(For multi-instance production deployments, pair this worker with distributed rate limiting and a managed job queue.)*

---

## 📄 CSV Import Format

Bulk-import subscriptions using standard CSV headers. Amounts are parsed as decimal major units and stored safely as integer cents; dates must follow `YYYY-MM-DD`.

```csv
name,amount,currency,billing_cycle,next_renewal_date,category
Netflix,15.49,USD,monthly,2027-01-05,streaming
Gym,45.00,USD,monthly,2027-01-10,fitness
```

- **Supported Column Aliases:** `billingCycle`, `cycle`, `renewalDate`, `trialEndsAt`, `remindDaysBefore`, `cancellationUrl`, `notes`
- **Validation & Safety:** Preview mode flags duplicate entries before insertion, and malformed rows are skipped without blocking valid imports.

---

## 🧪 Testing & Validation

| Task | Command |
| :--- | :--- |
| **Run Server Test Suite** | `npm run test --workspace server` |
| **Build Production Bundles** | `npm run build` |
| **Validate Prisma Schema** | `npm run prisma:validate --workspace server` |
| **Check Migration Status** | `npm run prisma:status --workspace server` |
| **Verify Docker Builds** | `docker compose build && docker compose config --quiet` |

The test suite covers timezone/date math, CSV parsing & serialization, auth & rate limiting, payment logging, dashboard aggregations, data exports, reminder execution, and cross-user data isolation.

---

## 🗄️ Database Operations

```bash
# Apply pending migrations in development
npm run db:migrate

# Launch Prisma Studio GUI
npm run db:studio

# Export a PostgreSQL backup from Docker
docker compose exec -T db pg_dump -U radar radar > radar-backup.sql

# Restore a PostgreSQL backup into Docker
docker compose exec -T db psql -U radar -d radar < radar-backup.sql
```

> Always verify database backups with a test restore before relying on them in production.

---

## 🧠 Design & Privacy Principles

- **Strict Data Isolation:** Zero bank credentials, Plaid integrations, or third-party transaction scraping.
- **Per-Currency Totals:** Currency conversion is intentionally omitted to prevent misleading exchange-rate estimates; totals are aggregated per currency.
- **Billing Cycle Normalization:** Monthly equivalents are calculated using standard factors:
  - **Weekly:** `× 52 / 12`
  - **Monthly:** `× 1`
  - **Quarterly:** `× 1 / 3`
  - **Annual:** `× 1 / 12`
- **Atomic Payment Logging:** Marking an invoice paid logs the payment record and advances `next_renewal_date` in a single workflow.
- **Complete Account Erasure:** Deleting an account permanently purges all associated subscriptions, receipts, notifications, and payment history via Prisma cascading deletes.

---

## ✅ Production Checklist

- [ ] Deploy behind HTTPS and set `COOKIE_SECURE=true`
- [ ] Generate strong, unique 32+ character secrets for `JWT_SECRET` and `CRON_SECRET`
- [ ] Set `CLIENT_ORIGIN` to your exact deployed frontend URL and restrict CORS
- [ ] Configure production SMTP credentials and verify live email delivery
- [ ] Schedule a monitored daily cron job against `/api/internal/run-reminders`
- [ ] Automate PostgreSQL backups, retention policies, and restore drills
- [ ] Enable centralized logging, uptime alerts, and application monitoring
- [ ] Configure distributed rate limiting and a managed queue if scaling across multiple API instances
- [ ] Review and customize the draft [Privacy Policy](./PRIVACY_POLICY.md) and [Terms of Service](./TERMS_OF_SERVICE.md) before public launch

---

## 📋 Implementation Status

For a granular breakdown of completed modules, architecture decisions, and verification results, see [IMPLEMENTATION_REPORT.md](./IMPLEMENTATION_REPORT.md).