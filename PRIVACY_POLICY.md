# Privacy Policy

**Draft for review.** This document is a starting point, not legal advice. Before public release, replace the contact placeholder, identify the actual hosting and email providers, and have counsel review it for the jurisdictions where the service is offered.

## Information this application handles

Bill & Subscription Radar stores the email address and password hash used for an account, account preferences, subscription details entered by the user, payment records entered by the user, and reminder delivery records. Passwords are hashed with bcrypt; the application does not store them in plain text.

The application does not connect to bank accounts, collect bank credentials, or import transactions from financial institutions.

## How information is used

Information is used to authenticate users, show their subscription dashboard, record payments they choose to enter, and deliver renewal reminders when reminder delivery is configured.

## Sharing and service providers

Account data is stored in the configured PostgreSQL database. If SMTP is configured, reminder email addresses and reminder content are sent through the configured email provider. The operator must identify its actual hosting, database, and email providers here before public launch.

The application is designed to scope subscription and payment queries to the signed-in user. No application can guarantee absolute security; operators are responsible for securing hosting credentials, database access, backups, HTTPS, and email-provider accounts.

## Retention and deletion

Account data remains in the database until the user deletes the account or the operator removes it. Account deletion removes the user's account and related subscriptions, payment history, and reminder records through database cascading relationships. Backup copies may persist until the configured backup-retention period expires; that period must be documented by the operator.

Users can export subscription and payment records from the application. For access, correction, or privacy requests, contact **[replace with operator contact email]**.

## Cookies

The application uses an HTTP-only session cookie to keep users signed in. Production deployments should use HTTPS and set `COOKIE_SECURE=true`.

## Changes and contact

The operator should publish an effective date and update this policy when data practices change. Contact: **[replace with operator contact email]**.
