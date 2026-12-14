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

11. **Subscription creation** — Present in source; endpoint not integration-tested.
12. **Subscription editing** — Present in source; endpoint not integration-tested.
13. **Subscription deletion** — Present with confirmation; endpoint not integration-tested.
14. **Pause subscriptions** — Present via status update; not integration-tested.
15. **Resume subscriptions** — Present via status update; not integration-tested.
16. **Cancel subscriptions** — Present via status update; not integration-tested.
17. **Subscription reactivation** — Present via status update; not integration-tested.
18. **Subscription details** — Implemented in source and browser-tested: details modal includes price history, payment status, notes, and cancellation link.
19. **Subscription search** — Implemented in the client for name and category; not UI-tested.
20. **Subscription filtering** — Implemented in the client for category, status, cycle, and renewal window; not UI-tested.
21. **Subscription sorting** — Implemented in the client for name, amount, category, and renewal date; not UI-tested.
22. **Custom categories** — Implemented in source and browser-tested: per-user category CRUD, with rename propagation and delete guard for in-use values.
23. **Subscription notes** — Implemented in source and browser-tested: optional notes persisted on subscription records.
24. **Cancellation links** — Implemented in source and browser-tested: optional validated URL shown in subscription details.
25. **Multiple currencies** — Common currencies are selectable and totals are kept per currency; exchange-rate conversion is intentionally absent.
26. **Currency formatting** — Present using `Intl.NumberFormat`; formatting not browser-tested.
27. **Billing cycle calculations** — Monthly normalization for weekly/monthly/quarterly/annual cycles is present; cycle advancement has focused unit tests.
28. **Date calculations** — Implemented in source and unit-tested: UTC date validation, month-end/leap-year clamping, and local-calendar-day derivation by IANA timezone.
29. **Free trial management** — Present using trial fields; not integration-tested.
30. **Trial countdown** — Present in the client; not UI-tested.
31. **Trial expiration** — Implemented in reminder worker: expired trials are converted and their next billing date is advanced; scheduler not provisioned.
32. **Trial notifications** — Implemented in reminder worker/preferences; requires the external daily job for processing.
33. **Trial-to-paid conversion** — Implemented for manual payment and automatic trial expiry; not verified against a real scheduled email.
34. **Quick add templates** — Partial: six built-in presets exist; provider catalog is intentionally limited.
35. **Custom templates** — Implemented in source: per-user create/list/delete and quick-add UI.

### Dashboard and payments (36–54)

36. **Dashboard summary** — Present in source; API health was smoke-tested, but dashboard data was not.
37. **Monthly spending** — Present in source, normalized and grouped by currency; not integration-tested.
38. **Annual spending** — Present in source; not integration-tested.
39. **Category analytics** — Present as category totals/bars; not integration-tested.
40. **Upcoming renewals** — Implemented for 7/14/30-day client windows; not UI-tested.
41. **Dashboard statistics** — Counts for active, paused, canceled, and trial subscriptions are present; not integration-tested.
42. **Spending charts** — Partial: category bars and six-month paid-amount bars exist; no external charting or currency conversion.
43. **Spending trends** — Implemented in source: six-month chart from recorded paid transactions; not separately browser-verified with multiple months of data.
44. **Savings insights** — Partial: monthly-normalized paused/canceled spend estimate is shown; it is not a verified realized-savings calculation.
45. **Price increase detection** — Implemented in source: compares recent price history in normalized monthly values within a currency; not integration-tested across cycles.
46. **Subscription calendar** — Implemented in source and browser-rendered: month navigation and selected-day renewals.
47. **Payment recording** — Present, including a transaction to advance the renewal; not integration-tested.
48. **Payment history** — Present with user-scoped listing; not integration-tested.
49. **Payment editing** — Implemented in API/client and browser-tested: editing a payment to failed restored the pending renewal date.
50. **Payment deletion** — Implemented in API and client; does not roll back a subscription renewal; not integration-tested.
51. **Automatic renewal updates** — Implemented and browser-tested: recording a payment advances the renewal date; marking the payment failed rolls it back when it is still the latest renewal.
52. **Overdue tracking** — Dashboard count and renewal filter are present; not integration-tested.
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
64. **Daily reminder scheduler** — Documented, but not provisioned; external cron configuration remains required.
65. **Duplicate reminder prevention** — Implemented with per-user notification and email-outbox dedupe keys; concurrent job behavior not stress-tested.
66. **Email retry system** — Implemented in source: leased outbox worker, bounded retries and backoff; SMTP not verified.
67. **Timezone-aware scheduling** — Implemented in source and unit-tested for local-day boundaries; full cron execution remains unverified.
68. **Cron endpoint security** — `CRON_SECRET` check is present; not endpoint-tested with a valid secret.
69. **CSV import** — Implemented with validation, price-history recording, and transactional insertion; browser/database flow not tested with an import file.
70. **CSV preview** — Implemented in the client/API; not UI-tested.
71. **CSV column mapping** — Implemented for recognized import fields; not UI-tested.
72. **CSV validation** — Implemented for amounts, currencies, cycles, trial fields, and dates; route not integration-tested.
73. **CSV duplicate detection** — Implemented as a pre-import match against existing and same-file rows; no database uniqueness constraint, so concurrent imports can race.
74. **CSV export** — Implemented for subscriptions; not authenticated-download tested.
75. **Payment export** — Implemented for payment history; not authenticated-download tested.
76. **Receipt attachments** — Implemented in source and browser-tested: upload/download/delete PDF, PNG, or JPEG up to 2 MB; content signature is checked.
77. **Receipt information extraction** — Not implemented.
78. **Bulk operations** — Implemented in source and browser-tested: pause, resume, cancel, or delete up to 100 selected subscriptions.

### Client experience (79–85)

79. **Notification settings** — Implemented in source: email/in-app toggles and renewal/trial/overdue preferences.
80. **Theme settings** — Implemented in source and browser-tested: persisted light/dark theme.
81. **Responsive design** — Responsive styles exist; tablet/mobile layouts were not visually tested.
82. **Loading states** — Partial: initial page loading exists; individual asynchronous actions lack consistent busy states.
83. **Empty states** — Present in source; not UI-tested.
84. **Error handling** — Improved startup/API response errors and visible banners; no error boundary or full-flow testing.
85. **Form validation** — Client and server validation exist for main account/subscription/payment flows; not all form cases are tested.

### API, security, and database (86–103)

86. **API authentication** — Private routers use authentication middleware; unauthenticated access to payment/export routes returned 401 through Vite proxy.
87. **API authorization** — Subscription/payment queries are scoped to the current user in source; cross-user integration tests are missing.
88. **API error handling** — JSON 404/500 middleware exists; full error-contract tests are missing.
89. **API rate limiting** — Partial: authentication/recovery endpoints have in-memory per-IP limits; this is not shared across instances.
90. **CSRF protection** — Partial: SameSite cookie, restricted CORS, and authenticated-request Origin validation; no synchronizer token.
91. **XSS protection** — React escaping and Helmet are present; no dedicated security test suite.
92. **CORS configuration** — Configurable client origin and credentials are present; deployment configuration not verified.
93. **Secure HTTP headers** — Helmet is present; production deployment not verified.
94. **Environment configuration** — Required database/JWT/cron values and JWT length are checked; optional values are not comprehensively validated.
95. **Database relationships** — Prisma relations/cascades exist; current migration is applied.
96. **Database indexing** — User/status/renewal, payment-date, and reminder indexes exist.
97. **Database transactions** — Payment recording and CSV insertion use transactions; reminder delivery is not fully transactional.
98. **Database migrations** — Implemented and applied: additive feature migration; `prisma migrate status` reports the local schema up to date.
99. **Database backups** — Not configured.
100. **Data isolation** — User scoping is present in relevant source; multi-user isolation tests are missing.
101. **Session management** — Implemented in source: seven-day JWT with database session-version checks and revocation on logout/password change.
102. **Email outbox** — Implemented in source: deduplicated persistence, leases, bounded retries, and error logging.
103. **Application logging** — Partial: reminder/outbox failures use structured JSON console events; centralized logging/observability is absent.

### Testing, builds, and release (104–130)

104. **Automated testing** — Partial: nine focused tests cover date arithmetic/timezones, CSV parsing/serialization, and rate-limit behavior; database integration tests are absent.
105. **API integration testing** — Not implemented.
106. **Authentication testing** — Not implemented.
107. **Subscription testing** — Not implemented.
108. **Payment testing** — Not implemented; concurrency behavior is not integration-tested.
109. **Reminder testing** — Not implemented.
110. **CSV testing** — Partial: parser/serializer unit tests pass; import API/database behavior is not tested.
111. **Multi-user testing** — Not implemented.
112. **Frontend testing** — Partial: authenticated browser checks covered login, settings, category CRUD, subscription details/payment, receipt upload/removal, bulk operations, notifications, and theme; no automated frontend suite exists.
113. **End-to-end testing** — Not implemented.
114. **TypeScript verification** — Verified: client and server production builds pass.
115. **Dependency verification** — Verified: `npm ls --depth=0` completed without dependency errors.
116. **Production build** — Verified: client Vite build and server TypeScript build pass after the latest changes.
117. **Docker configuration** — Compose and Dockerfiles exist; Docker build/run was not tested.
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
129. **Documentation** — README setup/security notes and draft policy links exist; production operations documentation is incomplete.
130. **Final application audit** — Partial: source inventory and this report are complete; the full required integration, isolation, reminder, and end-to-end audit is not.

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
