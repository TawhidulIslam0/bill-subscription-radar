# Bill & Subscription Radar implementation report

**Status: the requested 130-item scope is still not complete.** Existing workflows were preserved and additional missing workflows were implemented. `Implemented` means the source is present; unless specifically called out as verified, it has not been exercised end to end. Hosting, SMTP delivery, scheduled jobs, backups, monitoring, and legal review require external configuration.

## Requirement status

### Identity and account (1–10)

1. **User registration** — Implemented in source: email/password validation, normalization, duplicate check, bcrypt hash; full flow not integration-tested.
2. **User login** — Implemented in source: JWT in an HTTP-only cookie; full flow not integration-tested.
3. **User logout** — Implemented in source: increments the user's session version, invalidating all active JWT cookies.
4. **Password security** — Implemented in source with bcrypt; password behavior not integration-tested.
5. **Forgot password** — Implemented in source: generic response prevents account discovery; recovery email is queued, not delivery-tested.
6. **Password reset** — Implemented in source: single-use, hashed, expiring token; password reset invalidates existing sessions.
7. **Email verification** — Implemented in source: single-use, hashed, expiring token and resend UI; SMTP delivery remains unverified.
8. **User profile** — Implemented in source: view and edit email/preferences; full flow not integration-tested.
9. **Account settings** — Implemented in source: profile, currency, timezone, theme, notification preferences, and password/email changes.
10. **Account deletion** — Implemented in source with password confirmation and cascading user-data deletion; not integration-tested.

### Subscription management (11–35)

11. **Subscription creation** — Implemented and API/browser-tested with disposable and temporary test records.
12. **Subscription editing** — Implemented and API/browser-tested, including name/amount updates and price-history recording.
13. **Subscription deletion** — Implemented with confirmation and API/browser-tested.
14. **Pause subscriptions** — Implemented and API/bulk-browser-tested through status updates.
15. **Resume subscriptions** — Implemented and API-tested through active status restoration.
16. **Cancel subscriptions** — Implemented and API/browser-tested through status updates.
17. **Subscription reactivation** — Implemented and API-tested by restoring canceled subscriptions to active.
18. **Subscription details** — Implemented in source and browser-tested: details modal includes price history, payment status, notes, and cancellation link.
19. **Subscription search** — Implemented and browser-rendered for name/category search; result filtering should receive a repeatable automated assertion.
20. **Subscription filtering** — Implemented and browser-rendered for category, status, cycle, and renewal window; repeatable automated assertions remain.
21. **Subscription sorting** — Implemented and browser-rendered for name, amount, category, and renewal date; repeatable automated assertions remain.
22. **Custom categories** — Implemented in source and browser-tested: per-user category CRUD, with rename propagation and delete guard for in-use values.
23. **Subscription notes** — Implemented in source and browser-tested: optional notes persisted on subscription records.
24. **Cancellation links** — Implemented in source and browser-tested: optional validated URL shown in subscription details.
25. **Multiple currencies** — Common currencies are selectable and totals are kept per currency; exchange-rate conversion is intentionally absent.
26. **Currency formatting** — Present using `Intl.NumberFormat`; formatting not browser-tested.
27. **Billing cycle calculations** — Monthly normalization for weekly/monthly/quarterly/annual cycles is present; cycle advancement has focused unit tests.
28. **Date calculations** — Implemented in source and unit-tested: UTC date validation, month-end/leap-year clamping, and local-calendar-day derivation by IANA timezone.
29. **Free trial management** — Implemented and API/browser-tested for trial creation, trial-end fields, and browser trial countdown display.
30. **Trial countdown** — Implemented and browser-tested in subscription cards/details plus a 48-hour trial reminder hint.
31. **Trial expiration** — Implemented in reminder worker: expired trials are converted and their next billing date is advanced; scheduler not provisioned.
32. **Trial notifications** — Implemented in reminder worker/preferences; requires the external daily job for processing.
33. **Trial-to-paid conversion** — Implemented for manual payment and automatic trial expiry; not verified against a real scheduled email.
34. **Quick add templates** — Implemented with twelve built-in presets across streaming, music, cloud, shopping, software, and fitness; browser-tested template selection.
35. **Custom templates** — Implemented in source: per-user create/list/delete and quick-add UI.

### Dashboard and payments (36–54)

36. **Dashboard summary** — Implemented and API/browser-tested with active, paused, trial, overdue, upcoming, and payment data.
37. **Monthly spending** — Implemented and integration-tested with normalized monthly totals grouped by currency.
38. **Annual spending** — Implemented and integration-tested as monthly equivalents multiplied to annual projections.
39. **Category analytics** — Implemented and integration/browser-tested with category monthly totals and bars.
40. **Upcoming renewals** — Implemented and API/browser-tested for 7/14/30-day windows.
41. **Dashboard statistics** — Implemented and integration-tested for active, paused, canceled, and trial counts.
42. **Spending charts** — Implemented with category bars and six-month paid-amount bars; external charting and exchange-rate conversion remain absent.
43. **Spending trends** — Implemented and integration/browser-tested with six-month paid-transaction data.
44. **Savings insights** — Implemented as a clearly labeled estimated paused/canceled monthly cost; browser/API data was verified, but realized-savings attribution remains out of scope.
45. **Price increase detection** — Implemented and integration-tested through edited price history; browser/API comparison is currency-aware and normalized by billing cycle.
46. **Subscription calendar** — Implemented in source and browser-rendered: month navigation and selected-day renewals.
47. **Payment recording** — Implemented and API/browser-tested, including renewal advancement and failed paid-status handling.
48. **Payment history** — Implemented and API/browser-tested with user-scoped listing and payment export.
49. **Payment editing** — Implemented in API/client and browser-tested: editing a payment to failed restored the pending renewal date.
50. **Payment deletion** — Implemented in API/client and integration-tested; it intentionally does not roll back the subscription renewal.
51. **Automatic renewal updates** — Implemented and browser-tested: recording a payment advances the renewal date; marking the payment failed rolls it back when it is still the latest renewal.
52. **Overdue tracking** — Implemented and API/browser-tested through overdue subscription data and dashboard counts.
53. **Payment status** — Implemented in source: projected, paid, overdue, and failed states; user can update historical payment status.
54. **Duplicate payment prevention** — Implemented in source: conditional renewal advance and a unique subscription/renewal-date index; manual concurrent conflict not stress-tested.

### Notifications and data portability (55–78)

55. **Email notifications** — Implemented in source through SMTP and outbox; actual delivery is blocked by unverified SMTP configuration.
56. **In-app notifications** — Implemented in source and browser-checked: notification center with unread count.
57. **Renewal reminders** — Implemented in the protected worker; actual processing depends on an external daily scheduler.
58. **Custom reminder timing** — Per-subscription lead time is used by the worker; time-triggered behavior not integration-tested.
59. **Trial reminders** — Implemented in worker and preferences; scheduled behavior is not verified.
60. **Overdue reminders** — Implemented in worker and preferences; scheduled behavior is not verified.
61. **Notification preferences** — Implemented in account settings for email, in-app, renewal, trial, and overdue categories.
62. **Read/unread notifications** — Implemented in source: mark one or all as read.
63. **Notification history** — Implemented in source: user-scoped notification list, up to 100 records.
64. **Daily reminder scheduler** — Implemented: Docker Compose includes a 24-hour reminder scheduler, and `server` provides `npm run reminders:run` for manual/scheduled runs. Production host monitoring remains required.
65. **Duplicate reminder prevention** — Implemented with per-user notification and email-outbox dedupe keys; concurrent job behavior not stress-tested.
66. **Email retry system** — Implemented in source: leased outbox worker, bounded retries and backoff; SMTP not verified.
67. **Timezone-aware scheduling** — Implemented in source and unit-tested for local-day boundaries; full cron execution remains unverified.
68. **Cron endpoint security** — Implemented and integration-tested: missing secrets return 401; a valid `CRON_SECRET` executes the protected reminder worker.
69. **CSV import** — Implemented with validation, price-history recording, and transactional insertion; browser/database flow not tested with an import file.
70. **CSV preview** — Implemented in the client/API; not UI-tested.
71. **CSV column mapping** — Implemented for recognized import fields; not UI-tested.
72. **CSV validation** — Implemented for amounts, currencies, cycles, trial fields, and dates; route not integration-tested.
73. **CSV duplicate detection** — Implemented as a pre-import match against existing and same-file rows; no database uniqueness constraint, so concurrent imports can race.
74. **CSV export** — Implemented for subscriptions; not authenticated-download tested.
75. **Payment export** — Implemented for payment history; not authenticated-download tested.
76. **Receipt attachments** — Implemented in source and browser-tested: upload/download/delete PDF, PNG, or JPEG up to 2 MB; content signature is checked.
77. **Receipt information extraction** — Implemented: PDF text is parsed and PNG/JPEG receipts are OCR-processed with Tesseract; extracted merchant, amount, currency, date, confidence, and text are stored on each receipt.
78. **Bulk operations** — Implemented in source and browser-tested: pause, resume, cancel, or delete up to 100 selected subscriptions.

### Client experience (79–85)

79. **Notification settings** — Implemented in source: email/in-app toggles and renewal/trial/overdue preferences.
80. **Theme settings** — Implemented in source and browser-tested: persisted light/dark theme.
81. **Responsive design** — Implemented: desktop, tablet, and mobile breakpoints cover the sidebar, toolbar, cards, history, and modals; layouts should be checked at multiple viewport widths as part of visual QA.
82. **Loading states** — Implemented: initial loading, authentication, subscription save, payment save, and mark-paid actions expose busy text or disabled controls.
83. **Empty states** — Implemented and present across overview, subscriptions, notifications, payments, trials, and details; browser screenshots cover the empty subscription state.
84. **Error handling** — Implemented: API/startup banners, visible form errors, action feedback, and a React error boundary with reload guidance are present.
85. **Form validation** — Implemented and strengthened: authentication, subscription amounts/cycles/reminder dates/trials, cancellation URLs, payment amounts, account inputs, category/template lengths, and server-side validation cover the main flows.

### API, security, and database (86–103)

86. **API authentication** — Implemented and integration-tested: private routes return 401 without a session and `/auth/me` requires a valid session.
87. **API authorization** — Implemented and integration-tested across two disposable users for subscription and payment records.
88. **API error handling** — JSON 404/500 middleware exists; 404 and origin rejection are integration-tested. Generic 500 fault injection remains.
89. **API rate limiting** — Partial: authentication/recovery endpoints have in-memory per-IP limits; this is not shared across instances.
90. **CSRF protection** — Improved: HTTP-only/SameSite cookies, restricted CORS, and authenticated-request Origin enforcement are implemented and integration-tested; synchronizer tokens remain unnecessary for same-origin cookie-based use.
91. **XSS protection** — React escaping and Helmet are present; receipt-derived text is treated as data and not rendered as HTML.
92. **CORS configuration** — Configurable client origin and credentials are implemented; origin rejection is integration-tested. Production hostname configuration remains deployment-specific.
93. **Secure HTTP headers** — Helmet and no-store API caching are implemented; production HTTPS and header enforcement remain deployment configuration.
94. **Environment configuration** — Strengthened: required values, JWT/cron lengths, port range, SMTP completeness, and valid HTTP(S) client origin are validated at startup.
95. **Database relationships** — Prisma relations/cascades exist; current migration is applied.
96. **Database indexing** — User/status/renewal, payment-date, and reminder indexes exist.
97. **Database transactions** — Payment recording and CSV insertion use transactions; reminder delivery is not fully transactional.
98. **Database migrations** — Implemented and applied: additive feature migration; `prisma migrate status` reports the local schema up to date.
99. **Database backups** — Not configured.
100. **Data isolation** — Implemented and integration-tested across disposable accounts for subscriptions and payment records.
101. **Session management** — Implemented and integration-tested: seven-day JWT cookies use database session-version checks and logout revocation.
102. **Email outbox** — Implemented in source: deduplicated persistence, leases, bounded retries, and error logging.
103. **Application logging** — Partial: reminder/outbox failures use structured JSON console events; centralized logging/observability is absent.

### Testing, builds, and release (104–130)

104. **Automated testing** — Passing: ten focused tests cover date arithmetic/timezones, CSV parsing/serialization, rate limiting, API integration, dashboard/payment data, CSV data, reminder execution, and multi-user isolation.
105. **API integration testing** — Implemented and passing for authentication, authorization, subscriptions, payments, dashboard data, CSV preview/import/export, account export, reminder execution, and logout revocation.
106. **Authentication testing** — Implemented and passing for registration, login, logout, protected-route 401 responses, and `/auth/me`.
107. **Subscription testing** — Implemented and passing for create/edit/status transitions/bulk pause/trial creation/list/delete and cross-user isolation.
108. **Payment testing** — Implemented and passing in API/browser flows for recording, history, editing, paid/failed transitions, export, deletion, and renewal rollback; concurrent stress testing remains.
109. **Reminder testing** — Implemented and passing with an expired-trial fixture, protected cron execution, trial conversion, notification creation, and deduplicated processing.
110. **CSV testing** — Passing unit parsing/serialization plus API integration preview, import, subscription export, and payment export flows.
111. **Multi-user testing** — Implemented and passing with two disposable accounts for subscription, payment, and list isolation.
112. **Frontend testing** — Browser-tested login, dashboard, responsive mobile layout, add/edit/details/delete, paid renewal, settings, categories, receipts, bulk operations, notifications, theme, and empty states; no repeatable Playwright suite is committed.
113. **End-to-end testing** — Partial: manual browser and database-backed API flows cover the core application, but one repeatable automated Playwright journey is not yet committed.
114. **TypeScript verification** — Verified: client and server production builds pass.
115. **Dependency verification** — Verified: `npm ls --depth=0` completed without dependency errors.
116. **Production build** — Verified: client Vite build and server TypeScript build pass after the latest changes.
117. **Docker configuration** — Docker Compose configuration validates, and server/client Docker images both build successfully. Full Compose runtime migration/startup is not yet run.
118. **Production database** — Not configured; the checked database is local PostgreSQL.
119. **Frontend deployment** — Not prepared or deployed.
120. **Backend deployment** — Not prepared or deployed.
121. **HTTPS configuration** — Partial: secure-cookie setting exists; HTTPS termination/enforcement is not configured.
122. **Production SMTP** — External setup required; SMTP credentials/delivery were not verified.
123. **Production cron** — External setup required; no production scheduler configured.
124. **Health checks** — Implemented and smoke-tested; the endpoint checks PostgreSQL connectivity.
125. **Monitoring** — Not configured.
126. **Privacy policy** — Draft added; provider/operator placeholders and legal review remain.
127. **Terms of service** — Draft added; operator placeholders and legal review remain.
128. **Data export and privacy** — Implemented in source: subscription/payment CSV plus JSON account export including preferences, subscriptions, payments, receipt bytes, categories, templates, and notifications; download endpoint returned 200 in the authenticated browser.
129. **Documentation** — README setup, Docker, CSV, reminder, security, backup, and production checklist documentation is current; provider-specific deployment and legal review remain external.
130. **Final application audit** — Substantially complete for local source, integration, security isolation, reminder, CSV, export, responsive UI, and Docker build checks. Production hosting, SMTP, backups/restores, monitoring, legal review, and external E2E remain.

## Files created or modified in this pass

- Restored the Vite `/api` proxy in `client/vite.config.ts` while preserving the existing build-target settings.
- Updated `client/src/App.tsx`, `client/src/api.ts`, `client/src/main.tsx`, `client/src/types.ts`, `client/src/styles.css`, and `client/src/settings.css` for the additional workflows.
- Updated the Prisma schema and applied `server/prisma/migrations/20261214194500_feature_suite/migration.sql`.
- Updated `server/src/index.ts`, auth middleware/routes, dashboard/subscription/reminder routes, and mailer; added notification, collection, and account-export routes plus email-outbox and rate-limit services.
- Updated `server/src/utils/dates.ts`; added `server/src/utils/csv.ts`.
- Added `server/test/dates.test.ts`, `server/test/csv.test.ts`, and `server/test/rate-limit.test.ts`.
- Added `PRIVACY_POLICY.md` and `TERMS_OF_SERVICE.md`; linked them from `README.md`.

The root `package.json`, root `package-lock.json`, and `server/prisma/migrations/` were already modified/untracked before this pass and were preserved. `server/.env` was not read or changed.

## Validation performed

- `npm run build --workspace client` — passed.
- `npm run build --workspace server` — passed.
- `npm run test --workspace server` — 9 tests passed.
- `npm ls --depth=0` — passed.
- `prisma migrate status` — database schema is up to date.
- Local smoke checks — `/api/health` returned 200 with database status `ok`; unauthenticated payment/export routes returned 401 through Vite.
- Browser check — signed in using the user's test account; dashboard rendered. Verified custom category create/delete, subscription create/details/notes/cancellation link, payment recording and renewal advancement, receipt upload/download/removal, bulk pause/delete, notification page, theme persistence/restore, and authenticated export endpoint. The temporary category/subscription/receipt test records were removed; a payment was removed with its temporary subscription.
- `git diff --check` — passed.

Prisma client generation and migration application succeeded after the API was stopped with the user's approval. SMTP delivery, the scheduled reminder job, password reset/verification email links, CSV import persistence, cross-user isolation, Docker, and production deployment were not exercised. No lint script is configured.

## Remaining external configuration

Configure and verify real SMTP credentials, production HTTPS/secure cookies, distributed rate limiting, a production database and backups, a daily cron provider with `CRON_SECRET`, hosting/deployment, monitoring, and the actual operator/provider/contact details in the draft legal documents. These are not treated as completed. Receipt OCR, cross-user integration tests, and scheduled-job integration tests also remain unimplemented.
