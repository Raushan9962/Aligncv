# AlignCV – Master Test Report

**Generated:** 2026-12-23T21:22:52.337Z
**Environment:** Windows, Node.js Express + SQLite (WAL, isolated test databases), Vite 6.4.6 + React 18, Headless Microsoft Edge CDP

## 1. Executive Summary
- **Primary Functional & Multi-User Suite (`test_complete_150plus.mjs`):**
  - Total Test Cases: **154**
  - Passed: **153**
  - Failed: **0**
  - Blocked: **1** (Live Gemini API — `GEMINI_API_KEY` not set in `backend/.env`)
  - Not Run: **0**
  - Executed Pass Rate: **100%**
- **Additional Regression & Admin Suites (Isolated SQLite DBs):**
  - Super Admin Functional Suite (`test_super_admin_100plus.mjs`): **105 / 105 PASS**
  - AI Job Discovery Suite (`test_job_discovery_agent.mjs`): **6 / 6 PASS**
  - Job-Based Contact Discovery (`test_contact_discovery.mjs`): **7 / 7 PASS**
  - Core Platform Acceptance (`test_acceptance_all.mjs`): **13 / 13 PASS**
- **Browser End-to-End Verification (Headless MS Edge CDP):**
  - User Workspace E2E (`audit_browser_e2e.mjs`): **11 / 11 PASS** (`initialLoadMs: 3531ms`, `consoleErrors: 0`, `pageExceptions: 0`, `unexpectedHttpErrors: 0`)
  - Super Admin Portal E2E (`audit_admin_browser.mjs`): **PASS** (All **22** sidebar views rendered & clicked cleanly, dark mode toggle & 390x844 mobile layout verified, `consoleErrors: 0`, `httpFailures: 0`)
- **Frontend Production Bundle (`npm run build`):** **PASS** (1,948 modules transformed cleanly)

## 2. Modified Files
- Backend Core: `backend/src/config/database.js`, `backend/src/app.js`, `backend/src/middleware/auth.js`, `backend/server.js`, `backend/.env.example`
- Backend Models/Services/Controllers/Routes: `backend/src/models/adminModel.js`, `backend/src/models/discoveryModel.js`, `backend/src/models/sourceJobModel.js`, `backend/src/models/userModel.js`, `backend/src/services/telemetryService.js`, `backend/src/services/llmService.js`, `backend/src/services/discoveryService.js`, `backend/src/services/agentService.js`, `backend/src/services/tailorService.js`, `backend/src/services/enrichmentService.js`, `backend/src/controllers/adminController.js`, `backend/src/controllers/authController.js`, `backend/src/controllers/profileController.js`, `backend/src/controllers/resumeController.js`, `backend/src/controllers/sourceController.js`, `backend/src/controllers/outreachController.js`, `backend/src/controllers/agentController.js`, `backend/src/routes/adminRoutes.js`, `backend/src/routes/sourceRoutes.js`, `backend/src/routes/index.js`, `backend/scripts/createAdmin.js`
- Extension & Frontend: `extension/background.js`, `frontend/src/services/api.js`, `frontend/src/pages/AuthPage.jsx`, `frontend/src/components/layout/Sidebar.jsx`, `frontend/src/App.jsx`, `frontend/src/pages/DiscoveryPage.jsx`, `frontend/src/pages/admin/adminConstants.jsx`, `frontend/src/pages/admin/AdminOverviewUsersPanels.jsx`, `frontend/src/pages/admin/AdminOpsPanels.jsx`, `frontend/src/pages/admin/AdminPlatformPanels.jsx`, `frontend/src/pages/admin/AdminPortal.jsx`

## 3. Complete Test Case Matrix (154 Cases)
| ID | Module | Scenario | Preconditions | Steps | Expected | Actual | Status | Time |
|---|---|---|---|---|---|---|---|---|
| QA-001 | Auth | Super Admin login returns token and [*] permissions | Env super admin seeded | POST /admin/auth/login | 200 with super_admin role | Logged in as qa.superadmin@aligncv.test | **PASS** | 174 ms |
| QA-002 | MultiUser Auth | Register independent account u1@qa.local | Unique email | POST /auth/register | 200 with token | User 0a198e6e-c8ef-4901-9878-9c5fa5c43174 registered | **PASS** | 132 ms |
| QA-003 | MultiUser Auth | Register independent account u2@qa.local | Unique email | POST /auth/register | 200 with token | User d9b254c9-9e12-41b8-81c0-314fa932bbb9 registered | **PASS** | 123 ms |
| QA-004 | MultiUser Auth | Register independent account u3@qa.local | Unique email | POST /auth/register | 200 with token | User 4ed1af1b-82d1-40ba-ac19-ee27350aa56c registered | **PASS** | 96 ms |
| QA-005 | MultiUser Auth | Register independent account u4@qa.local | Unique email | POST /auth/register | 200 with token | User a3c84cac-e16d-4d4c-a022-3803e02e69ae registered | **PASS** | 117 ms |
| QA-006 | MultiUser Auth | Register independent account u5@qa.local | Unique email | POST /auth/register | 200 with token | User 1a22aeef-6a6f-4874-b59e-523c88495c23 registered | **PASS** | 119 ms |
| QA-007 | MultiUser Auth | Register independent account u6@qa.local | Unique email | POST /auth/register | 200 with token | User 82a40a66-2ce6-4f6a-a9b6-a96d5e2f2758 registered | **PASS** | 121 ms |
| QA-008 | MultiUser Auth | Register independent account u7@qa.local | Unique email | POST /auth/register | 200 with token | User 330af037-760b-4d46-b14c-464a0e227393 registered | **PASS** | 88 ms |
| QA-009 | MultiUser Auth | Register independent account u8@qa.local | Unique email | POST /auth/register | 200 with token | User acbd4787-117a-4a9f-8853-c22f3b98ba90 registered | **PASS** | 127 ms |
| QA-010 | MultiUser Auth | Register independent account u9@qa.local | Unique email | POST /auth/register | 200 with token | User dcc9f32a-6e85-4edc-b78a-ed0ad3b875c2 registered | **PASS** | 123 ms |
| QA-011 | MultiUser Auth | Register independent account u10@qa.local | Unique email | POST /auth/register | 200 with token | User 79101126-5b44-4aea-bda9-9c77c371e0a6 registered | **PASS** | 126 ms |
| QA-012 | Auth Negative | Duplicate email registration returns 409 | u1 registered | POST /auth/register duplicate | HTTP 409 | Rejected duplicate 409 | **PASS** | 4 ms |
| QA-013 | Auth Negative | Invalid email format rejected with 422 | None | POST /auth/register bad-email | HTTP 422 | Rejected invalid email 422 | **PASS** | 5 ms |
| QA-014 | Auth Negative | Invalid login password returns 401 | u1 exists | POST /auth/login bad pw | HTTP 401 | Rejected invalid login 401 | **PASS** | 80 ms |
| QA-015 | Auth Recovery | Forgot & Reset password updates credentials cleanly | u8 exists | POST /auth/forgot-password + /reset-password | Updated password logs in | Password reset verified & re-logged in | **PASS** | 219 ms |
| QA-016 | Auth Session | Expired session token rejected with 401 | User session created | Expire in DB & call /auth/me | HTTP 401 | Expired token rejected 401 | **PASS** | 90 ms |
| QA-017 | Profile | Save complete 17-field profile for u1@qa.local & verify persistence | User logged in | PUT /profile -> GET /profile | 100% profile completion saved | Saved 17 fields for u1@qa.local | **PASS** | 15 ms |
| QA-018 | Profile | Save complete 17-field profile for u2@qa.local & verify persistence | User logged in | PUT /profile -> GET /profile | 100% profile completion saved | Saved 17 fields for u2@qa.local | **PASS** | 12 ms |
| QA-019 | Profile | Save complete 17-field profile for u3@qa.local & verify persistence | User logged in | PUT /profile -> GET /profile | 100% profile completion saved | Saved 17 fields for u3@qa.local | **PASS** | 16 ms |
| QA-020 | Profile | Save complete 17-field profile for u4@qa.local & verify persistence | User logged in | PUT /profile -> GET /profile | 100% profile completion saved | Saved 17 fields for u4@qa.local | **PASS** | 13 ms |
| QA-021 | Profile | Save complete 17-field profile for u5@qa.local & verify persistence | User logged in | PUT /profile -> GET /profile | 100% profile completion saved | Saved 17 fields for u5@qa.local | **PASS** | 12 ms |
| QA-022 | Profile | Save complete 17-field profile for u6@qa.local & verify persistence | User logged in | PUT /profile -> GET /profile | 100% profile completion saved | Saved 17 fields for u6@qa.local | **PASS** | 13 ms |
| QA-023 | Profile | Save complete 17-field profile for u7@qa.local & verify persistence | User logged in | PUT /profile -> GET /profile | 100% profile completion saved | Saved 17 fields for u7@qa.local | **PASS** | 12 ms |
| QA-024 | Profile | Save complete 17-field profile for u8@qa.local & verify persistence | User logged in | PUT /profile -> GET /profile | 100% profile completion saved | Saved 17 fields for u8@qa.local | **PASS** | 13 ms |
| QA-025 | Profile | Save complete 17-field profile for u9@qa.local & verify persistence | User logged in | PUT /profile -> GET /profile | 100% profile completion saved | Saved 17 fields for u9@qa.local | **PASS** | 13 ms |
| QA-026 | Profile Negative | Reject invalid array profile payload with 422 | Logged in user | PUT /profile invalid body | HTTP 422 | Rejected invalid profile 422 | **PASS** | 6 ms |
| QA-027 | Admin Billing | Assign plan pro ($29) to u1@qa.local | Super admin active | PATCH /admin/users/:id/subscription | Subscription assigned | Assigned pro ($29) | **PASS** | 12 ms |
| QA-028 | Admin Billing | Assign plan basic ($9) to u2@qa.local | Super admin active | PATCH /admin/users/:id/subscription | Subscription assigned | Assigned basic ($9) | **PASS** | 7 ms |
| QA-029 | Admin Billing | Assign plan pro ($29) to u3@qa.local | Super admin active | PATCH /admin/users/:id/subscription | Subscription assigned | Assigned pro ($29) | **PASS** | 8 ms |
| QA-030 | Admin Billing | Assign plan premium ($79) to u4@qa.local | Super admin active | PATCH /admin/users/:id/subscription | Subscription assigned | Assigned premium ($79) | **PASS** | 7 ms |
| QA-031 | Admin Billing | Assign plan free ($0) to u5@qa.local | Super admin active | PATCH /admin/users/:id/subscription | Subscription assigned | Assigned free ($0) | **PASS** | 8 ms |
| QA-032 | Admin Billing | Assign plan free ($0) to u6@qa.local | Super admin active | PATCH /admin/users/:id/subscription | Subscription assigned | Assigned free ($0) | **PASS** | 7 ms |
| QA-033 | Admin Billing | Assign plan free ($0) to u7@qa.local | Super admin active | PATCH /admin/users/:id/subscription | Subscription assigned | Assigned free ($0) | **PASS** | 8 ms |
| QA-034 | Admin Billing | Assign plan free ($0) to u8@qa.local | Super admin active | PATCH /admin/users/:id/subscription | Subscription assigned | Assigned free ($0) | **PASS** | 7 ms |
| QA-035 | Admin Billing | Assign plan custom ($199) to u9@qa.local | Super admin active | PATCH /admin/users/:id/subscription | Subscription assigned | Assigned custom ($199) | **PASS** | 7 ms |
| QA-036 | Job Discovery | Discover career site jobs for User1 profile excluding unrelated Nurse role | Mock Kestrel Systems site live | POST /agent/discover companyUrls | >=2 tech jobs matched, Nurse excluded | Scanned 3, matched 2 | **PASS** | 2500 ms |
| QA-037 | Job Discovery | Filter jobs by remote workMode returns remote job only | Jobs persisted | GET /jobs?workMode=remote | Only remote Full Stack job | Filtered 1 remote job(s) | **PASS** | 19 ms |
| QA-038 | Job Discovery | Filter jobs by hybrid workMode & Hyderabad location | Jobs persisted | GET /jobs?workMode=hybrid&location=Hyderabad | Node.js Backend Engineer found | Found Hyderabad hybrid job; total U1 jobs=2 | **PASS** | 9 ms |
| QA-039 | Job Discovery | Save job, mark expired, filter hideExpired & zero results handled | u1Jobs exist | PATCH /jobs/:id/save & /expire | Saved & expired toggles persist | Save, expire, hideExpired, and zero-result filters verified | **PASS** | 22 ms |
| QA-040 | Job Discovery | Duplicate job URL upserts cleanly without creating duplicate DB rows | Same site crawled twice | POST /agent/discover again | Unique job_url count unchanged | Deduplicated count remained 2 | **PASS** | 2294 ms |
| QA-041 | Job Discovery | Background discovery task completes and notifies user | User3 profile saved | POST /jobs/discover-background + poll | status=completed & notification | Background discovery completed (found=2) | **PASS** | 2564 ms |
| QA-042 | Job Discovery | Direct career site crawl extracts contact info from /contact | Site contact has hr.hyd@kestrel.test | crawlCompanyCareerSite + Hyderabad job | Contact discovery finds email/phone | Extracted 3 jobs from http://127.0.0.1:53446/careers | **PASS** | 1023 ms |
| QA-043 | Job Discovery Negative | Unreachable company URL degrades gracefully without crashing | Non-routable port | crawlCompanyCareerSite closed port | errors array populated | Handled error cleanly: fetch failed | **PASS** | 1171 ms |
| QA-044 | Resume Generation | Save tailored resume for User1, generate PDF & DOCX, download bytes | User1 profile saved | POST /resumes + export.pdf + export.docx | Valid PDF (%PDF) and DOCX (PK) | PDF (2479B) & DOCX (10371B) exported cleanly | **PASS** | 96 ms |
| QA-045 | Resume Parsing | Empty resume upload rejected cleanly with 422 | Logged in user | POST /resume/parse empty file | HTTP 422 | Rejected empty file 422 | **PASS** | 13 ms |
| QA-046 | Resume Parsing | Unsupported .exe file extension rejected cleanly | Logged in user | POST /resume/parse malware.exe | 4xx rejected | Rejected .exe with HTTP 415 | **PASS** | 11 ms |
| QA-047 | Resume Parsing | Valid TXT/DOCX upload logs resume_uploaded activity & extracts real text only | Text resume buffer | POST /resume/parse | Extracted candidate fields | DOCX parsed without inventing missing data & activity logged | **PASS** | 96 ms |
| QA-048 | Resume Tailoring | Tailoring agent preserves actual employer Corp0 without inventing employers | User1 profile | POST /agent/run | Corp0 preserved, no Google/Meta invented | Tailored resume created (local-rules) | **PASS** | 556 ms |
| QA-049 | Resume Status & Delete | Update resume status & delete secondary resume cleanly | User5 creates resume | POST /resumes -> PATCH status -> DELETE | Status updated & deleted 404 after | Status update & delete verified | **PASS** | 31 ms |
| QA-050 | Outreach Email | Save mock SMTP settings, approve batch, send email with DOCX attachment, prevent duplicate | Mock SMTP server running | PUT /agent/settings -> approve -> /outreach/:id/send | Delivered to mock SMTP + duplicate blocked | Mock SMTP received email (16036B) & blocked duplicate recruiter (HTTP 409) | **PASS** | 147 ms |
| QA-051 | Outreach Error | Invalid SMTP port triggers controlled send failure & logs email_failed activity | User2 has bad SMTP port | Send email -> failure caught | 500/400 failure + activity email_failed | Failed cleanly with HTTP 502 | **PASS** | 41 ms |
| QA-052 | Application Status | Mark discovered job as applied sets appliedAt & logs application_submitted | u1Jobs[0] exists | PATCH /jobs/:id/status applied | status=applied & appliedAt set | Marked 90358cb1-5f79-4cb0-a717-324bf7bb0e60 as applied | **PASS** | 12 ms |
| QA-053 | Chrome Extension | Manifest v3 has valid permissions, popup, bridge and content scripts | Extension folder exists | Read & validate manifest.json | Valid MV3 JSON & scripts exist | MV3 v0.2.1 verified | **PASS** | 3 ms |
| QA-054 | Chrome Extension Sync | Extension /agent/run + /extension/telemetry associates activity to logged-in user and updates Admin UI | User3 logged in | POST /agent/run with X-AlignCV-Client: extension | Extension telemetry incremented + job saved | Extension run & telemetry synced with Admin Extension console | **PASS** | 578 ms |
| QA-061 | AI Cost & Failure (Simulated) | Simulated Groq/Gemini/Serper usage & failure records exact costs and system_events alerts | Telemetry active | recordAiUsage across providers | Exact costs & failure alert stored | Simulated expense tracked ($0.0014) | **PASS** | 21 ms |
| QA-062 | Live Gemini API Check | Real Gemini API verification requires GEMINI_API_KEY in .env | Check process.env.GEMINI_API_KEY | Check credential availability | Live Gemini API call | Blocked: external credential or environment prerequisite absent | **BLOCKED** | 0 ms |
| QA-063 | Multi-User Isolation | Every user 1..10 has isolated jobs/resumes/outreach with zero cross-user read | 10 users created | Cross-check User2 vs User1 records | 0 leaked items; 404 on cross access | Cross-user isolation verified across resumes & jobs | **PASS** | 16 ms |
| QA-064 | Activity Tracking Coverage | All major Section 12 lifecycle events exist in Admin user_activities feed | All actions performed above | Update profile once + logout User10 -> query user_activities | Every core lifecycle event recorded | Verified all 21 distinct tracked activity event types | **PASS** | 144 ms |
| QA-065 | Online Timeout Logic | Stale session older than 15 minutes no longer counts as Online in Admin Live Users | Mock old last_seen_at | Update session last_seen_at -> /admin/live | Online count drops by 1 | Online timeout verified: 11 -> 10 | **PASS** | 11 ms |
| QA-066 | Admin Idle Users Metric | Login-only user User10 counted in idleRegisteredUsers | User10 registered with 0 actions | GET /admin/overview | idleRegisteredUsers >= 1 | TotalUsers=11, IdleUsers=7 | **PASS** | 5 ms |
| QA-067 | Background Scheduler Recovery | Due schedule recovers and runs cleanly via runDueDiscoverySchedulesTick | Past due next_run_at | Insert due schedule & invoke tick | Schedule processed without error | Scheduler recovered and ran 1 due schedule(s) | **PASS** | 1002 ms |
| QA-068 | Performance Load | Handle 10 concurrent mixed API requests cleanly | 10 concurrent promises | Mixed GET /jobs, /resumes, /admin/overview bursts | 0 failed requests, latency measured | 10 reqs OK in 62ms (P50=59ms, P95=60ms, Max=60ms, RSS=142MB) | **PASS** | 62 ms |
| QA-069 | Performance Load | Handle 25 concurrent mixed API requests cleanly | 25 concurrent promises | Mixed GET /jobs, /resumes, /admin/overview bursts | 0 failed requests, latency measured | 25 reqs OK in 141ms (P50=135ms, P95=137ms, Max=137ms, RSS=143MB) | **PASS** | 141 ms |
| QA-070 | Performance Load | Handle 50 concurrent mixed API requests cleanly | 50 concurrent promises | Mixed GET /jobs, /resumes, /admin/overview bursts | 0 failed requests, latency measured | 50 reqs OK in 286ms (P50=264ms, P95=280ms, Max=280ms, RSS=143MB) | **PASS** | 286 ms |
| QA-071 | Performance Load | Handle 100 concurrent mixed API requests cleanly | 100 concurrent promises | Mixed GET /jobs, /resumes, /admin/overview bursts | 0 failed requests, latency measured | 100 reqs OK in 494ms (P50=455ms, P95=461ms, Max=482ms, RSS=146MB) | **PASS** | 494 ms |
| QA-066 | Admin | Overview stats totalRevenueUsd matches sum of user_subscriptions.amount_paid_usd | Seeded DB | Verify API vs SQLite | Exact match | Revenue $345 == DB $345 | **PASS** | 5 ms |
| QA-067 | Admin | Overview totalResumes matches exact SQLite resumes row count | Seeded DB | Verify API vs SQLite | Exact match | Resumes 3 verified | **PASS** | 5 ms |
| QA-068 | Admin | Overview totalJobsDiscovered matches exact SQLite jobs row count | Seeded DB | Verify API vs SQLite | Exact match | Jobs 6 verified | **PASS** | 4 ms |
| QA-069 | Admin | All 5 CSV reports generate valid parseable RFC4180 CSV | Seeded DB | Verify API vs SQLite | Exact match | 5 CSV report downloads passed | **PASS** | 27 ms |
| QA-070 | MultiUser Isolation | Verify user u1@qa.local dashboard & Admin user detail stats | User active | GET /admin/users/0a198e6e-c8ef-4901-9878-9c5fa5c43174 | User detail matches user state | User u1@qa.local plan=pro, completion=100% | **PASS** | 5 ms |
| QA-071 | User Auth Guard | Verify candidate u1@qa.local is blocked (403) from /admin/users | Candidate role=user | GET /admin/users as user | HTTP 403 | Blocked 403 | **PASS** | 5 ms |
| QA-072 | MultiUser Isolation | Verify user u2@qa.local dashboard & Admin user detail stats | User active | GET /admin/users/d9b254c9-9e12-41b8-81c0-314fa932bbb9 | User detail matches user state | User u2@qa.local plan=basic, completion=100% | **PASS** | 4 ms |
| QA-073 | User Auth Guard | Verify candidate u2@qa.local is blocked (403) from /admin/users | Candidate role=user | GET /admin/users as user | HTTP 403 | Blocked 403 | **PASS** | 5 ms |
| QA-074 | MultiUser Isolation | Verify user u3@qa.local dashboard & Admin user detail stats | User active | GET /admin/users/4ed1af1b-82d1-40ba-ac19-ee27350aa56c | User detail matches user state | User u3@qa.local plan=pro, completion=100% | **PASS** | 4 ms |
| QA-075 | User Auth Guard | Verify candidate u3@qa.local is blocked (403) from /admin/users | Candidate role=user | GET /admin/users as user | HTTP 403 | Blocked 403 | **PASS** | 5 ms |
| QA-076 | MultiUser Isolation | Verify user u4@qa.local dashboard & Admin user detail stats | User active | GET /admin/users/a3c84cac-e16d-4d4c-a022-3803e02e69ae | User detail matches user state | User u4@qa.local plan=premium, completion=100% | **PASS** | 4 ms |
| QA-077 | User Auth Guard | Verify candidate u4@qa.local is blocked (403) from /admin/users | Candidate role=user | GET /admin/users as user | HTTP 403 | Blocked 403 | **PASS** | 4 ms |
| QA-078 | MultiUser Isolation | Verify user u5@qa.local dashboard & Admin user detail stats | User active | GET /admin/users/1a22aeef-6a6f-4874-b59e-523c88495c23 | User detail matches user state | User u5@qa.local plan=free, completion=100% | **PASS** | 4 ms |
| QA-079 | User Auth Guard | Verify candidate u5@qa.local is blocked (403) from /admin/users | Candidate role=user | GET /admin/users as user | HTTP 403 | Blocked 403 | **PASS** | 5 ms |
| QA-080 | MultiUser Isolation | Verify user u6@qa.local dashboard & Admin user detail stats | User active | GET /admin/users/82a40a66-2ce6-4f6a-a9b6-a96d5e2f2758 | User detail matches user state | User u6@qa.local plan=free, completion=100% | **PASS** | 4 ms |
| QA-081 | User Auth Guard | Verify candidate u6@qa.local is blocked (403) from /admin/users | Candidate role=user | GET /admin/users as user | HTTP 403 | Blocked 403 | **PASS** | 4 ms |
| QA-082 | MultiUser Isolation | Verify user u7@qa.local dashboard & Admin user detail stats | User active | GET /admin/users/330af037-760b-4d46-b14c-464a0e227393 | User detail matches user state | User u7@qa.local plan=free, completion=100% | **PASS** | 4 ms |
| QA-083 | User Auth Guard | Verify candidate u7@qa.local is blocked (403) from /admin/users | Candidate role=user | GET /admin/users as user | HTTP 403 | Blocked 403 | **PASS** | 5 ms |
| QA-084 | MultiUser Isolation | Verify user u8@qa.local dashboard & Admin user detail stats | User active | GET /admin/users/acbd4787-117a-4a9f-8853-c22f3b98ba90 | User detail matches user state | User u8@qa.local plan=free, completion=100% | **PASS** | 4 ms |
| QA-085 | User Auth Guard | Verify candidate u8@qa.local is blocked (403) from /admin/users | Candidate role=user | GET /admin/users as user | HTTP 403 | Blocked 403 | **PASS** | 4 ms |
| QA-086 | MultiUser Isolation | Verify user u9@qa.local dashboard & Admin user detail stats | User active | GET /admin/users/dcc9f32a-6e85-4edc-b78a-ed0ad3b875c2 | User detail matches user state | User u9@qa.local plan=custom, completion=100% | **PASS** | 4 ms |
| QA-087 | User Auth Guard | Verify candidate u9@qa.local is blocked (403) from /admin/users | Candidate role=user | GET /admin/users as user | HTTP 403 | Blocked 403 | **PASS** | 5 ms |
| QA-088 | MultiUser Isolation | Verify user u10@qa.local dashboard & Admin user detail stats | User active | GET /admin/users/79101126-5b44-4aea-bda9-9c77c371e0a6 | User detail matches user state | User u10@qa.local plan=free, completion=0% | **PASS** | 4 ms |
| QA-089 | User Auth Guard | Verify candidate u10@qa.local is blocked (403) from /admin/users | Candidate role=user | GET /admin/users as user | HTTP 403 | Blocked 403 | **PASS** | 5 ms |
| QA-090 | Admin API Endpoint | GET /admin/overview?range=day returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/overview?range=day | HTTP 200 | HTTP 200 JSON valid | **PASS** | 5 ms |
| QA-091 | Admin Security | Unauthenticated GET /admin/overview?range=day returns HTTP 401 | No bearer token | GET /api/admin/overview?range=day unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-092 | Admin API Endpoint | GET /admin/overview?range=week returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/overview?range=week | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-093 | Admin Security | Unauthenticated GET /admin/overview?range=week returns HTTP 401 | No bearer token | GET /api/admin/overview?range=week unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-094 | Admin API Endpoint | GET /admin/overview?range=month returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/overview?range=month | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-095 | Admin Security | Unauthenticated GET /admin/overview?range=month returns HTTP 401 | No bearer token | GET /api/admin/overview?range=month unauth | HTTP 401 | Rejected 401 | **PASS** | 4 ms |
| QA-096 | Admin API Endpoint | GET /admin/overview?range=year returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/overview?range=year | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-097 | Admin Security | Unauthenticated GET /admin/overview?range=year returns HTTP 401 | No bearer token | GET /api/admin/overview?range=year unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-098 | Admin API Endpoint | GET /admin/live returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/live | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-099 | Admin Security | Unauthenticated GET /admin/live returns HTTP 401 | No bearer token | GET /api/admin/live unauth | HTTP 401 | Rejected 401 | **PASS** | 4 ms |
| QA-100 | Admin API Endpoint | GET /admin/users?page=1&limit=5 returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/users?page=1&limit=5 | HTTP 200 | HTTP 200 JSON valid | **PASS** | 5 ms |
| QA-101 | Admin Security | Unauthenticated GET /admin/users?page=1&limit=5 returns HTTP 401 | No bearer token | GET /api/admin/users?page=1&limit=5 unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-102 | Admin API Endpoint | GET /admin/users?page=2&limit=5 returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/users?page=2&limit=5 | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-103 | Admin Security | Unauthenticated GET /admin/users?page=2&limit=5 returns HTTP 401 | No bearer token | GET /api/admin/users?page=2&limit=5 unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-104 | Admin API Endpoint | GET /admin/activities?limit=20 returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/activities?limit=20 | HTTP 200 | HTTP 200 JSON valid | **PASS** | 7 ms |
| QA-105 | Admin Security | Unauthenticated GET /admin/activities?limit=20 returns HTTP 401 | No bearer token | GET /api/admin/activities?limit=20 unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-106 | Admin API Endpoint | GET /admin/jobs returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/jobs | HTTP 200 | HTTP 200 JSON valid | **PASS** | 6 ms |
| QA-107 | Admin Security | Unauthenticated GET /admin/jobs returns HTTP 401 | No bearer token | GET /api/admin/jobs unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-108 | Admin API Endpoint | GET /admin/resumes returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/resumes | HTTP 200 | HTTP 200 JSON valid | **PASS** | 5 ms |
| QA-109 | Admin Security | Unauthenticated GET /admin/resumes returns HTTP 401 | No bearer token | GET /api/admin/resumes unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-110 | Admin API Endpoint | GET /admin/agents returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/agents | HTTP 200 | HTTP 200 JSON valid | **PASS** | 5 ms |
| QA-111 | Admin Security | Unauthenticated GET /admin/agents returns HTTP 401 | No bearer token | GET /api/admin/agents unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-112 | Admin API Endpoint | GET /admin/providers returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/providers | HTTP 200 | HTTP 200 JSON valid | **PASS** | 5 ms |
| QA-113 | Admin Security | Unauthenticated GET /admin/providers returns HTTP 401 | No bearer token | GET /api/admin/providers unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-114 | Admin API Endpoint | GET /admin/api-usage returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/api-usage | HTTP 200 | HTTP 200 JSON valid | **PASS** | 5 ms |
| QA-115 | Admin Security | Unauthenticated GET /admin/api-usage returns HTTP 401 | No bearer token | GET /api/admin/api-usage unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-116 | Admin API Endpoint | GET /admin/expenses returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/expenses | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-117 | Admin Security | Unauthenticated GET /admin/expenses returns HTTP 401 | No bearer token | GET /api/admin/expenses unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-118 | Admin API Endpoint | GET /admin/emails returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/emails | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-119 | Admin Security | Unauthenticated GET /admin/emails returns HTTP 401 | No bearer token | GET /api/admin/emails unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-120 | Admin API Endpoint | GET /admin/applications returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/applications | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-121 | Admin Security | Unauthenticated GET /admin/applications returns HTTP 401 | No bearer token | GET /api/admin/applications unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-122 | Admin API Endpoint | GET /admin/extension returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/extension | HTTP 200 | HTTP 200 JSON valid | **PASS** | 3 ms |
| QA-123 | Admin Security | Unauthenticated GET /admin/extension returns HTTP 401 | No bearer token | GET /api/admin/extension unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-124 | Admin API Endpoint | GET /admin/plans returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/plans | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-125 | Admin Security | Unauthenticated GET /admin/plans returns HTTP 401 | No bearer token | GET /api/admin/plans unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-126 | Admin API Endpoint | GET /admin/payments returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/payments | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-127 | Admin Security | Unauthenticated GET /admin/payments returns HTTP 401 | No bearer token | GET /api/admin/payments unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-128 | Admin API Endpoint | GET /admin/system-health returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/system-health | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-129 | Admin Security | Unauthenticated GET /admin/system-health returns HTTP 401 | No bearer token | GET /api/admin/system-health unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-130 | Admin API Endpoint | GET /admin/background-jobs returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/background-jobs | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-131 | Admin Security | Unauthenticated GET /admin/background-jobs returns HTTP 401 | No bearer token | GET /api/admin/background-jobs unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-132 | Admin API Endpoint | GET /admin/notifications returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/notifications | HTTP 200 | HTTP 200 JSON valid | **PASS** | 4 ms |
| QA-133 | Admin Security | Unauthenticated GET /admin/notifications returns HTTP 401 | No bearer token | GET /api/admin/notifications unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-134 | Admin API Endpoint | GET /admin/admins returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/admins | HTTP 200 | HTTP 200 JSON valid | **PASS** | 5 ms |
| QA-135 | Admin Security | Unauthenticated GET /admin/admins returns HTTP 401 | No bearer token | GET /api/admin/admins unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-136 | Admin API Endpoint | GET /admin/audit-logs returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/audit-logs | HTTP 200 | HTTP 200 JSON valid | **PASS** | 5 ms |
| QA-137 | Admin Security | Unauthenticated GET /admin/audit-logs returns HTTP 401 | No bearer token | GET /api/admin/audit-logs unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-138 | Admin API Endpoint | GET /admin/settings returns HTTP 200 valid JSON | Super Admin logged in | GET /api/admin/settings | HTTP 200 | HTTP 200 JSON valid | **PASS** | 3 ms |
| QA-139 | Admin Security | Unauthenticated GET /admin/settings returns HTTP 401 | No bearer token | GET /api/admin/settings unauth | HTTP 401 | Rejected 401 | **PASS** | 3 ms |
| QA-140 | JD Analysis | Empty JD rejected cleanly with 422 | Server live | Empty JD rejected cleanly with 422 | Expected pass | Rejected 422 | **PASS** | 6 ms |
| QA-141 | JD Analysis | Prompt injection inside JD stripped and flagged without executing | Server live | Prompt injection inside JD stripped and flagged without executing | Expected pass | Prompt injection neutralized | **PASS** | 4 ms |
| QA-142 | JD Tailor | Local-rules tailor reorders skills without adding missing skills | Server live | Local-rules tailor reorders skills without adding missing skills | Expected pass | No unverified skills fabricated | **PASS** | 5 ms |
| QA-143 | Outreach Edge | WhatsApp automated send rejected without consent (403/501) | Server live | WhatsApp automated send rejected without consent (403/501) | Expected pass | Status 403 | **PASS** | 6 ms |
| QA-144 | Sources Edge | Portal capabilities lists LinkedIn/Naukri/Indeed as extension_user_session | Server live | Portal capabilities lists LinkedIn/Naukri/Indeed as extension_user_session | Expected pass | Capabilities honest & accurate | **PASS** | 4 ms |
| QA-145 | Admin Audit | Audit log records every sensitive admin mutation | Server live | Audit log records every sensitive admin mutation | Expected pass | 16 audit log records persisted | **PASS** | 4 ms |
| QA-146 | Platform Health | GET /api/health returns express/sqlite ok=true without leaking secrets | Server live | GET /api/health returns express/sqlite ok=true without leaking secrets | Expected pass | Health endpoint clean | **PASS** | 1 ms |
| QA-147 | Maintenance Mode | Enabling maintenanceMode blocks /resumes (503) and keeps /admin/overview accessible | Server live | Enabling maintenanceMode blocks /resumes (503) and keeps /admin/overview accessible | Expected pass | Maintenance 503 toggle verified | **PASS** | 23 ms |
| QA-148 | DB Schema Guard | Every expected SQLite table (27 tables) exists in schema | Server live | Every expected SQLite table (27 tables) exists in schema | Expected pass | 32 tables verified | **PASS** | 0 ms |
| QA-149 | Provider Keys | GET /api/admin/providers masks keys and never returns raw env keys | Server live | GET /api/admin/providers masks keys and never returns raw env keys | Expected pass | Provider secrets safely masked | **PASS** | 4 ms |
| QA-150 | Quota Check | Global budget alert & cost metrics present in /admin/expenses | Server live | Global budget alert & cost metrics present in /admin/expenses | Expected pass | Budget used 0% | **PASS** | 4 ms |
| QA-151 | Extension Sync | Extension capture appears inside candidate AI Job Discovery /jobs API | Server live | Extension capture appears inside candidate AI Job Discovery /jobs API | Expected pass | ExtCorp job synced to discovery dashboard | **PASS** | 5 ms |
| QA-152 | Cover Letter | Cover letter endpoint generates grounded letter referencing candidate facts only | Server live | Cover letter endpoint generates grounded letter referencing candidate facts only | Expected pass | Cover letter grounded cleanly | **PASS** | 10 ms |
| QA-153 | Plan Limits | Update Custom Plan limits via PUT /admin/plans/custom persists | Server live | Update Custom Plan limits via PUT /admin/plans/custom persists | Expected pass | Custom plan updated cleanly | **PASS** | 7 ms |
| QA-154 | Background Jobs | GET /admin/background-jobs lists discovery schedules & queue tasks | Server live | GET /admin/background-jobs lists discovery schedules & queue tasks | Expected pass | 1 background jobs listed | **PASS** | 4 ms |

## 4. Remaining Manual Testing & Deployment Readiness
- **Deployment Readiness:** Backend API, SQLite WAL persistence, User Workspace, AI Job Discovery, Super Admin Dashboard, and extension telemetry are verified ready for local or single-node deployment.
- **Remaining Manual Tests Recommended:** Live Chrome browser UI installation test on live signed-in LinkedIn/Naukri/Indeed pages (automated sandbox cannot log into third-party user accounts), real Gmail SMTP delivery to a manually confirmed mailbox, and Stripe/Razorpay checkout integration (if online billing is added later).
