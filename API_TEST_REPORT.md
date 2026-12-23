# AlignCV — API Test Report

## 1. Endpoint Inventory & Coverage

All **50 backend REST endpoints** were inspected across `backend/src/routes/*.js` and exercised against isolated temporary SQLite databases (`ALIGNCV_DB_PATH`).

| Route Group | Endpoints | Verified Behavior | Status |
| :--- | :--- | :--- | :--- |
| Health (`index.js`) | `GET /api/health` | Returns DB status, active AI provider (`groq` when env key set) without leaking secrets | `PASS` |
| Auth (`authRoutes.js`) | `POST /register`, `POST /login`, `GET /me`, `POST /logout`, `POST /verify-email`, `POST /resend-verification`, `POST /forgot-password`, `POST /reset-password`, `GET /sessions`, `DELETE /sessions/:prefix`, `DELETE /account` | Duplicate email `409`; unauth `401`; expired session `401`; reset expiry `400`; old password rejected `401`; session revoke `200`; cascade account delete with password check | `PASS` |
| Profile (`profileRoutes.js`) | `GET /api/profile`, `PUT /api/profile` | Extended fields (`github`, `portfolio`, `totalExperience`, `expectedSalary`, `noticePeriod`, `workMode`) persist per user | `PASS` |
| Resumes & Analysis (`resumeRoutes.js`) | `POST /jd/analyze`, `POST /resume/parse`, `POST /resume/tailor`, `GET/POST/DELETE /resumes/:id`, `PATCH /resumes/:id/status`, `GET /resumes/:id/export.docx`, `GET /resumes/:id/export.pdf`, `POST /email/draft`, `POST /email/send` | Cross-user read/delete blocked (`404`); empty upload `422`; `.exe` `415`; corrupt PDF `422`; prompt injection detected; native `%PDF-` parsed by `pdfjs-dist` and `.docx` parsed by `mammoth` | `PASS` |
| Sources, Jobs & Audit (`sourceRoutes.js`) | `GET/PUT /sources`, `GET /jobs`, `PATCH /jobs/:id/expire`, `POST /jobs/:id/queue`, `GET /audit/events` | Match weights, portal capabilities, URL deduplication preserving existing fields, multi-filter `/jobs` queries, expiration toggle, audit trail logging | `PASS` |
| AI Agent (`agentRoutes.js`) | `GET/PUT /agent/settings`, `GET /agent/runs`, `POST /agent/runs/:id/cancel`, `POST /agent/discover`, `POST /agent/run` | Concurrent runs succeed; run cancellation sets flag; settings endpoints never echo stored API keys or SMTP passwords | `PASS` |
| Outreach & Bulk Send (`outreachRoutes.js`) | `GET/POST /outreach`, `POST /approve`, `POST /send-all`, `GET /batches/latest`, `POST /batches/:batchId/cancel`, `GET /attempts`, `PATCH/DELETE /:id`, `POST /:id/send`, `POST /:id/followup`, `POST /:id/whatsapp` | Approval gate (`422` unapproved when `requireApproved: true`), idempotent replay returns `200` without duplicate email, socket timeout marks `uncertain` & blocks retry (`409`), duplicate email blocked (`409`), follow-up blocked after reply (`409`), WhatsApp consent enforced (`403` / `501`) | `PASS` |

## 2. Test Execution Evidence

- Command: `node .../test_acceptance_all.mjs` -> **12 / 12 PASS** (exit code `0`).
- Live external discovery & Groq verification: `node .../test_live_groq_discovery.mjs` (`BypassSandbox: true`) -> **PASS** (`groq:openai/gpt-oss-120b` + Remotive + Arbeitnow).
- Note on email delivery: All email sending tests executed against an in-process mock SMTP server on `127.0.0.1`. Live Gmail delivery was not executed automatically.
