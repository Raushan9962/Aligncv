# AlignCV — Project Audit & Requirement Matrix

## A. Project Overview (Observed Inventory)

- **Stack**: React 18 + Vite 6 + Tailwind CSS (`frontend/`), Express.js `^4.21.2` + Node.js `v26.14.0` + built-in `node:sqlite` (`backend/`), Chrome/Edge Manifest V3 (`extension/`).
- **Frontend Pages (10 files)**: `AuthPage.jsx`, `OverviewPage.jsx`, `AgentPage.jsx`, `OutreachPage.jsx`, `HistoryPage.jsx`, `ProfilePage.jsx`, plus 4 builder steps (`ResumeStep.jsx`, `JobStep.jsx`, `AnalysisStep.jsx`, `ReviewStep.jsx`).
- **Backend API Endpoints (50 endpoints across 7 route modules)**: `index.js` (`/health`), `authRoutes.js` (11), `profileRoutes.js` (2), `resumeRoutes.js` (12), `sourceRoutes.js` (6), `agentRoutes.js` (6), `outreachRoutes.js` (12).
- **Database Schema (13 SQLite tables across 6 model modules)**: `app_state`, `users`, `sessions`, `profiles`, `resumes`, `agent_settings`, `agent_runs`, `user_sources`, `jobs`, `outreach_items`, `send_batches`, `send_attempts`, `audit_events` — migrated additively via `ensureColumns()`.
- **AI / Discovery / Document Services (7 modules)**: `agentService.js`, `discoveryService.js`, `enrichmentService.js`, `tailorService.js`, `llmService.js`, `fileService.js`, `emailService.js`.

## B. Complete Requirement Matrix

| Requirement | Status | Evidence (Files & Tests) | Gaps / External Limitations |
| :--- | :--- | :--- | :--- |
| Email registration, login, session persistence & duplicate check | `working` | `authController.js`, `userModel.js`, `AuthPage.jsx` (`AUTH-01`, `AUTH-03`, `UI-01`, `UI-02`) | None |
| Email verification & password reset (token + SMTP dispatch) | `working` | `/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password` (`AUTH-01`, `AUTH-02`) | Live email delivery of reset/verify codes requires configured SMTP (`ALIGNCV_SMTP_*` or user SMTP) |
| Active session listing, revocation & cascade account deletion | `working` | `/sessions`, `/sessions/:prefix`, `/account`, `ProfilePage.jsx` (`AUTH-03`, `OPS-01`) | None |
| Google OAuth Login | `missing` | — | Not implemented; requires OAuth client credentials & callback flow |
| Master Profile (extended fields: salary, notice period, GitHub, portfolio, work mode) | `working` | `ProfilePage.jsx`, `profileController.js`, `helpers.js` (`PROF-01`, `UI-03`) | None |
| Resume parsing (DOCX, PDF, TXT; empty/corrupt/unsupported/scanned fallback) | `working` | `fileService.js`, `resumeController.js` (`PROF-02`) | Scanned image-only PDFs return `scannedWarning` without OCR to avoid inventing data |
| Public job discovery feeds (Remotive, Arbeitnow, Greenhouse, Lever, Ashby) & filters | `working` | `discoveryService.js`, `sourceJobModel.js`, `AgentPage.jsx` (`JOBS-01`, live feed test `72` scanned / `6` matched) | LinkedIn, Naukri, Indeed, Wellfound, Foundit lack open unauthenticated job search APIs and require browser extension tab capture |
| Job matching weights, explanation & undisclosed `unknownFields` | `working` | `tailorService.js` (`analyzeJobDescription`), `sourceJobModel.js` (`JOBS-01`, `AI-01`) | None |
| Contact discovery with provenance (`job_specific` vs `general_company` vs `not_found`) | `working` | `enrichmentService.js`, `outreachModel.js` (`CONT-01`) | Private emails/phones are never inferred; unavailable contacts link back to official job URL |
| Fact-safe AI tailoring + prompt-injection JD sanitization + `Hiring Team` fallback | `working` | `tailorService.js` (`sanitizeUntrustedJdText`), `agentService.js` (`AI-01`, live Groq test) | None |
| A4 single-column DOCX & native PDF export (`export.docx`, `export.pdf`) | `working` | `fileService.js` (`createDocx`, `createPdf`), `ReviewStep.jsx` (`AI-01` verified via `mammoth` & `pdfjs-dist`) | None |
| Bulk approval gate, idempotency keys, batch cancel & `uncertain` reconciliation | `working` | `outreachController.js`, `outreachModel.js`, `OutreachPage.jsx` (`BULK-01`) | Mock SMTP tested end-to-end; live Gmail SMTP not run in automated tests |
| WhatsApp & SMS drafts + user-initiated click + consent gate | `partial` | `tailorService.js`, `outreachController.js` (`/whatsapp`), `OutreachPage.jsx` (`WA-TRK-01`) | Official WhatsApp Cloud API automated sending returns `501` without `ALIGNCV_WHATSAPP_TOKEN`/`PHONE_ID` |
| Application tracking, interviews, reminders & auto-cancel follow-up after reply | `working` | `outreachModel.js`, `outreachController.js`, `OverviewPage.jsx`, `OutreachPage.jsx` (`WA-TRK-01`) | Automated Gmail/IMAP inbox polling for reply detection is not implemented (manual reply snippet / status tracking works) |
| Browser extension DOM extraction & search badges (LinkedIn, Naukri, Indeed) | `partial` | `extension/extractor.js`, `content.js`, `popup.js` (`audit_groq_scale_ext.mjs`, `EXT_SYNTAX_OK`) | Verified on headless Edge HTML fixtures; live logged-in LinkedIn/Naukri/Indeed extension clicks require manual interactive browser session |
| Admin multi-tenant management console | `missing` | — | Not implemented (`audit_events` and health endpoints exist per user/system, no multi-tenant admin UI) |

## C. Execution Summary

| Suite / Check | Result | Scope & Mode |
| :--- | :--- | :--- |
| Section 7 Acceptance Suite (`test_acceptance_all.mjs`) | **12 / 12 PASS** | Isolated temp SQLite DB + local mock SMTP (`BULK-01` timeouts/bounces) + `pdfjs-dist`/`mammoth` verification |
| Real Headless Edge Browser E2E (`audit_browser_e2e.mjs`) | **10 / 10 PASS** | Real Chromium/Edge CDP, Vite dev server, isolated DB, `0` console errors, `0` exceptions, mobile + tablet verified |
| Live Groq & Discovery Check (`test_live_groq_discovery.mjs`) | **PASS** | Live `groq:openai/gpt-oss-120b` (1,918 ms, injection blocked) + live Remotive (12) & Arbeitnow (60) feeds (2,565 ms) |
| Groq Edge Cases & Fallback (`audit_groq_edge_cases.mjs`) | **4 / 4 PASS** | Mocked `fetch` for `<think>`, markdown JSON, 404 fallback, 429 rate limits, empty JSON, 5 concurrent calls |
| 1,000-Record Scale & Extension DOM (`audit_groq_scale_ext.mjs`) | **PASS** | SQLite 1,000-row insert (1,370 ms) + read (22 ms) + LinkedIn/Naukri extractor DOM verification |
| Frontend Build & JS Syntax (`vite build`, `node --check`) | **PASS** | `1,942` Vite modules built in `14.35s`; all backend & extension `.js` files syntax clean |
| External Live Integrations Not Automated | **BLOCKED / NOT CONFIGURED** | Live Gmail SMTP send (no `ALIGNCV_SMTP_*` creds), WhatsApp Cloud API (`501`), Google OAuth, IMAP reply sync, live LinkedIn/Naukri DOM clicks |
