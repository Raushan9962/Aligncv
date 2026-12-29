# AlignCV – Bug & Fix Report

## Fixed Bugs Found During Testing

| Bug ID | Severity | Module | Root Cause | Fix Applied | Retest Result |
|---|---|---|---|---|---|
| **BUG-01** | High | AI Expense Telemetry (`telemetryService.js`) | `recordAiUsage` computed `reqRate` (`$0.001`) even when `status === 'failed'` (e.g., network/provider failure before response). | Updated `recordAiUsage` so `estCost = 0` whenever `status === 'failed'` or `local-rules`. | **PASS** — `QA-061` and live `test_real_apis_qa.mjs` confirmed failed requests record `estimated_cost_usd: 0`. |
| **BUG-02** | Medium | Activity Tracking Coverage | Several controllers (`profileController`, `resumeController` upload/download/status, `sourceController` save/applied, `outreachController` draft, `telemetryService` extension telemetry) did not log `user_activities` events. | Instrumented all missing Section 12 lifecycle events cleanly + added `daily_jobs` quota check on background discovery. | **PASS** — `QA-064` verified all 20 distinct lifecycle event types in `user_activities`. |
| **BUG-03** | High | Admin Bootstrap Script (`scripts/createAdmin.js`) | Relative imports pointed to `../config/database.js` instead of `../src/config/database.js`. | Fixed module imports to `../src/...`. | **PASS** — `node scripts/createAdmin.js` and `test_super_admin_100plus.mjs` (105/105) passed. |
| **BUG-04** | Medium | Serper Career Search (`discoveryService.js`) | Complex negative-site operator query triggered HTTP 400 on Serper; `in.indeed.com` and `dice.com` bypassed `BLOCKED_SEARCH_HOSTS`. | Simplified Serper query to `cleanQuery careers hiring` (`num: 10`) and switched to subdomain regex `BLOCKED_SEARCH_DOMAIN_RE`. | **PASS** — Live Serper returned `ok: true` and crawled direct career pages cleanly. |
| **BUG-05** | Medium | Contact Classification (`enrichmentService.js`) | Generic emails (`hello@company.com`) listed on a job page were misclassified as `job_specific_recruiter`. | Evaluated generic company inbox prefixes before `fromJobPosting` fallback. | **PASS** — `test_job_discovery_agent.mjs` (6/6) & live test verified `hello@remotive.com` labeled `general_company_email_found`. |
| **BUG-06** | Low | AuthController Logout Telemetry | `logout` ran without `requireAuth`, leaving `req.user` undefined when recording `auth_logout`. | Resolved session user via `findSessionWithUser(token)` before deleting session token. | **PASS** — Verified `auth_logout` recorded accurately in `user_activities`. |

## Open Low-Priority / External Observations
| Item ID | Severity | Description | Status |
|---|---|---|---|
| **OBS-01** | Low | When crawling unconfigured third-party ATS subdomains without `JobPosting` JSON-LD (e.g., `jobs.helloinnovation.com`), `<title>`-derived company fallback can pick page header text instead of subdomain org name. | Documented (Open, Low priority) |
| **OBS-02** | Blocked | Live **Gemini API**, **OpenAI API**, and live external **Gmail SMTP** delivery were not live-tested because credentials for those providers are intentionally absent from `backend/.env`. | Requires Credentials |
