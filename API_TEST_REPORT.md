# AlignCV — Backend API Test Matrix (`API_TEST_REPORT.md`)

**Audited Source:** `backend/src/routes/index.js`, `authRoutes.js`, `profileRoutes.js`, `resumeRoutes.js`, `agentRoutes.js`, `outreachRoutes.js`  
**Total Endpoints Discovered:** **29** (0 invented routes)  
**Test Execution:** Isolated Express server + temporary SQLite DB (`audit_backend_full.mjs`) + in-process mock SMTP server.

| Endpoint | Method | Purpose | Test Input | Expected | Actual | Status | Bug Found / Fix Applied / Retest |
|---|---|---|---|---|---|---|---|
| `/api/health` | `GET` | Service & active AI provider health | No auth | `200`, `ok: true`, includes `groq` when key set | Returned `local-rules` initially -> after fix `aiProvider: "groq"` (`50ms`) | **PASS** | **Bug:** Missing `GROQ_API_KEY` check in `healthController.js` -> **Fixed & Retested PASS** |
| `/api/auth/register` | `POST` | Register account & issue session token | Valid user; invalid name/email/pw; duplicate email | `200` w/ token; `422` validation; `409` duplicate | `200` + `422` + `409` exact | **PASS** | None |
| `/api/auth/login` | `POST` | Authenticate user | Valid creds; wrong pw; unknown email; missing fields | `200` w/ token; `401` invalid; `422` missing | `200` + `401` + `422` exact | **PASS** | None |
| `/api/auth/me` | `GET` | Fetch current authenticated user | Valid token; missing token; expired token | `200` user; `401` missing/expired | `200` + `401` (expired token purged) | **PASS** | None |
| `/api/auth/logout` | `POST` | Revoke Bearer token session | Valid token; missing token | `200 ok` (subsequent `/me` `401`); `401` if no token | `200` -> `/me` `401` | **PASS** | None |
| `/api/profile` | `GET` | Load user Master Profile | Uninitialized user; saved user; cross-user B | `{ initialized: false }`; `{ initialized: true, profile }`; User B isolated | `200` isolated per user | **PASS** | None |
| `/api/profile` | `PUT` | Save/update Master Profile | Valid JSON profile; non-object (`"bad"`) | `200` persisted; `422` non-object | `200` + `422` | **PASS** | None |
| `/api/resume/parse` | `POST` | Extract text & profile draft from DOCX/PDF/TXT | Valid DOCX, PDF, empty TXT, corrupt DOCX/PDF, PNG, >12MB, no file | `200` extracted; `422` corrupt/empty upload; `415` PNG; `413` >12MB | All HTTP statuses & extracted fields matched | **PASS** | None |
| `/api/jd/analyze` | `POST` | Match JD keywords vs profile | High/Med/Zero JD; non-object profile; `<10` chars JD | `200` score 0–100; `422` invalid/short | Scores differentiated cleanly; `422` on short/invalid | **PASS** | Expanded `KEYWORD_BANK` w/ AI/MERN keywords |
| `/api/resume/tailor` | `POST` | Reorder profile without inventing facts | React / Full Stack JD + `onlyMatchedSkills: true` | `200` tailored JSON, omits unowned skills (`Kubernetes`) | Tailored cleanly without inventing skills | **PASS** | None |
| `/api/resumes` | `GET` | List resumes owned by user | User A & User B | `200` scoped to logged-in user | Isolated cleanly | **PASS** | None |
| `/api/resumes` | `POST` | Create/upsert saved resume | Valid record; invalid body (`422`); User B overwriting User A (`403`) | `200`; `422`; `403` | `200` + `422` + `403` | **PASS** | None |
| `/api/resumes/:id` | `GET` | Fetch single resume by ID | Owner A (`200`); User B (`404`) | `200`; `404` | `200` + `404` | **PASS** | None |
| `/api/resumes/:id/status` | `PATCH` | Update application status | `'Applied'` (`200`); `'InvalidStatus'` (`422`) | `200` updated; `422` | `200` + `422` | **PASS** | None |
| `/api/resumes/:id/export.docx` | `GET` | Generate A4 single-column DOCX | Valid ID (owner A); User B (`404`) | Binary `.docx` (`PK` zip, verified via `mammoth`) | Verified `Raushan Kumar`, `Mayank Digital`, `React` inside DOCX XML | **PASS** | None |
| `/api/resumes/:id` | `DELETE` | Delete resume | User B (`404`), Owner A (`200`) | `404`; `200 deleted: true` | `404` + `200` | **PASS** | None |
| `/api/email/draft` | `POST` | Generate Email + WhatsApp + SMS + Follow-up draft | Profile + JD + recruiter details | `200` structured `emailDraft` | Returned email, WA, SMS, follow-up | **PASS** | Fixed 5+5 phone regex in `resumeTailor.js` |
| `/api/email/send` | `POST` | Send single email w/ `.docx` via SMTP | Missing subject/body (`422`); missing SMTP (`400`); mock SMTP | `422` / `400` / `200` MIME + `.docx` | Verified in `emailService.js` + `audit_backend_full.mjs` | **PASS (Mock SMTP)** | Live Gmail SMTP **BLOCKED** (no creds) |
| `/api/agent/settings` | `GET` | Get masked AI & SMTP settings | Auth user | `200` `hasGroqKey`, `hasGeminiKey`, `activeProvider` | `200` no raw keys leaked | **PASS** | Added `hasGroqKey` support |
| `/api/agent/settings` | `PUT` | Save provider, model, auto-pilot, SMTP | `provider: 'local'` / `'groq'` | `200` persisted in SQLite | `200` updated & masked | **PASS** | Added `groq_api_key` DB column & migration |
| `/api/agent/runs` | `GET` | Fetch AI agent execution trace log | Auth user | `200 runs[]` | Returns stored traces | **PASS** | None |
| `/api/agent/run` | `POST` | Execute 5-step Career Agent | Short JD (`422`); Nurse 0-match (`skippedNoMatch`); Full Stack match (`skipEnrichment: true`) | `422` / `200` queued + resume + trace | Local rules + live Groq (`groq:openai/gpt-oss-120b`) both `200` | **PASS** | Live Groq verified; company scrape skipped offline |
| `/api/outreach` | `GET` | List outreach queue + KPI stats + `smtpConfigured` | Auth user | `200 items, stats, smtpConfigured` | Measured `100` items fetched in `12ms` | **PASS** | None |
| `/api/outreach` | `POST` | Queue recruiter & auto-draft Email/WA/SMS/FU | Valid recruiter; missing fields handled | `200 { item }` | Upserts & deduplicates cleanly | **PASS** | None |
| `/api/outreach/:id` | `PATCH` | Edit drafts, contact fields, status | Owner A (`200`), User B (`404`) | `200`; `404` isolation | `200` + `404` | **PASS** | None |
| `/api/outreach/:id` | `DELETE` | Delete outreach entry | Owner A (`200`), User B (`404`) | `200 deleted: true`; `404` | `200` + `404` | **PASS** | None |
| `/api/outreach/:id/send` | `POST` | Send single interview email w/ `.docx` | Mock SMTP (`200`); bad email (`422`); duplicate email (`409`) | `200` / `422` / `409 duplicatePrevented` | Verified MIME `.docx` & duplicate block; error sets `status: 'failed'` | **PASS (Mock SMTP)** | **Fix:** Persist `status: 'failed'` on send failure |
| `/api/outreach/send-all` | `POST` | Batch send ready/failed outreach emails | No SMTP (`400`); invalid SMTP fails (`status: 'failed'`); fixed SMTP retries failed + skips duplicate | `400` / `200` (`sentCount`, `skippedDuplicates`, `failedCount`) | Retrying failed items now works cleanly | **PASS (Mock SMTP)** | **Bug:** Excluded `'failed'` items & didn't set `status='failed'` -> **Fixed & Retested PASS** |
| `/api/outreach/:id/followup` | `POST` | Send follow-up email to contacted recruiter | Valid `sent` item w/ mock SMTP | `200` (`status: 'followed_up'`) | Verified via `test_all_cases.mjs` | **PASS (Mock SMTP)** | Live Gmail SMTP **BLOCKED** (no creds) |
