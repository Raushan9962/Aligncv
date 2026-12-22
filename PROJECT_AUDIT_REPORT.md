# AlignCV — Project Audit & Readiness Report

**Audit Date:** 2026-12-23  
**Workspace Audited:** `C:\Users\HP\Downloads\aligncv-fullstack\aligncv`  
**Environment:** Windows · Node `v26.14.0` · Express `^4.21.2` · React `18` / Vite `6.4.6` · Built-in `node:sqlite` (`DatabaseSync`)

---

## A. Project Overview

| Inventory Item | Count / Details | Notes |
|---|---|---|
| **Frontend Pages / Views** | 6 top-level views + 4 wizard steps | `AuthPage`, `OverviewPage`, `ProfilePage`, `AgentPage`, `OutreachPage`, `HistoryPage` + `ResumeStep`, `JobStep`, `AnalysisStep`, `ReviewStep` |
| **Backend API Endpoints** | **29** endpoints across 6 route modules | `health` (1), `auth` (4), `profile` (2), `resume/jd/email` (11), `agent` (4), `outreach` (7) |
| **AI Agents / Pipelines** | **1** 5-step Career Agent + **3** helper pipelines | `executeCareerAgent` (Intel/Enrichment → Fit Gate → Tailoring → ATS Critic → Outreach/Send); `analyzeJobDescription`, `tailorProfile`, `enrichCompanyContacts` |
| **External Integrations** | **5** (3 LLM + 1 SMTP + 1 HTTP enrichment) | Groq (`/openai/v1/chat/completions`), Gemini (`generateContent`), OpenAI (`/v1/chat/completions`), Nodemailer SMTP, SSRF-safe public URL contact fetcher |
| **Database Tables / Models** | **7** SQLite tables across **5** model files | `users`, `sessions`, `profiles`, `resumes`, `agent_settings`, `agent_runs`, `outreach_items` |
| **Chrome / Edge Extension** | **1** Manifest V3 extension | `manifest.json`, `background.js`, `content.js` (Shadow DOM drawer), `extractor.js`, `popup.html`, `popup.js` |

### Implemented vs. Partial vs. Missing Features

| Feature Area | Status | What Exists in Codebase | Gaps / Missing |
|---|---|---|---|
| Auth & Multi-user Isolation | Implemented | Register, Login, Bearer session (`sessions`), Logout, `me`, per-user SQLite scoping | No Forgot/Reset Password flow, no Account Deletion endpoint/UI |
| Master Profile | Implemented (Core) | Personal, Summary, Experience (add/remove roles + bullets), Education (add/remove), Skills, Projects (add/remove), Certifications, Resume auto-fill | No dedicated fields for Salary (current/expected), Notice period, GitHub/Portfolio split, Preferred locations/work-mode |
| Resume Parsing (`.docx`, `.pdf`, `.txt`) | Implemented (Text-based) | `mammoth` for DOCX, `pdfjs-dist` for text PDF, UTF-8 TXT, structured section parser | Scanned image-only PDFs return empty text (no OCR) |
| Job Discovery | **Partial (Extension-only)** | DOM extraction + search card skill badges on LinkedIn, Naukri, Indeed; generic fallback on career pages | No automated backend portal crawler/API for LinkedIn, Naukri, Indeed, Glassdoor, Wellfound, Foundit, Cutshort, Instahyre, Hirist, Internshala, Greenhouse, Lever, Ashby |
| AI JD Analysis & ATS Scoring | Implemented | Deterministic `KEYWORD_BANK` + custom profile skills matching (0–100) + LLM JSON refinement + ATS critic | Score uses keyword coverage + structural ATS rubric (no weighted experience-years or education-level parser yet) |
| Tailored Resume Builder & A4 Export | Implemented | Live 4-step editor, real-time A4 sheet preview, `.docx` export (`docx`), browser print-to-PDF | `.pdf` binary server generation for email attachment is not implemented (emails attach `.docx`) |
| HR & Company Research | Partial | Public JD email/phone/recruiter/website extraction + SSRF-guarded fetch of `/`, `/careers`, `/contact` | No paid/authorized LinkedIn/Apollo/Hunter lookup; fails when portal hides contact info behind login/apply forms |
| AI Outreach & Outreach Hub | Implemented | Personalized Interview Email, WhatsApp (`wa.me`), SMS (`sms:`), Follow-up email; Outreach Hub preview/edit, **Send All Emails**, duplicate guard, status tracking | No cover-letter/referral/LinkedIn-DM generator UI; WhatsApp/SMS open client apps rather than server API dispatch |

---

## B. Test Summary (Across Latest Post-Fix Runs)

| Metric | Count | Notes |
|---|---|---|
| **Automated Backend & Integration Suites** | 12 (`audit_backend_full.mjs`) + 4 (`audit_groq_edge_cases.mjs`) + 1 (`audit_groq_scale_ext.mjs`) | All executed cleanly against isolated temp SQLite DBs & local mock servers |
| **Live Browser E2E Flows (Edge CDP)** | 10 (`UI-01` to `UI-10`) | Executed on isolated Vite + Express instance after all fixes (`consoleErrors: 0`, `pageExceptions: 0`) |
| **Live External Provider Check (`test_live_env.mjs`)** | 1 Passed (Groq `openai/gpt-oss-120b`), 1 Blocked (SMTP) | Gemini & OpenAI unconfigured in `.env`; live Gmail SMTP unconfigured in `.env` |
| **Passed** | **28** executed test cases (Backend + Browser + Scale/Extension + Groq Edge + Live Groq) | Zero failures on latest post-fix run |
| **Failed** | **0** remaining failures (2 test runs failed during audit before bug fixes and passed on retest) | See `BUG_FIX_REPORT.md` |
| **Blocked (Missing Credentials / External Portals)** | **15** external/credential-dependent checks | Live Gmail SMTP, Gemini API, OpenAI API, live authenticated portal pages (LinkedIn/Naukri/Indeed/etc.) |
| **Bugs Found & Fixed** | **8** bugs fixed in codebase during audit | Groq `/api/health`, CORS local ports, `favicon.ico` 404, Back/Forward history, Profile Remove buttons, Batch `'failed'` retry, AI/MERN keywords, 5+5 Indian phone regex |

---

## D. Integration Status Separation

| Integration | Verification Method | Current Status |
|---|---|---|
| **Groq Chat Completions API** | Live API tested (`groq:openai/gpt-oss-120b`) + Mock edge tests | **LIVE VERIFIED** |
| **Gemini & OpenAI APIs** | Code inspected; `.env` keys absent | **BLOCKED (No credentials in `.env`)** |
| **Nodemailer SMTP + `.docx` Attach** | Local mock SMTP socket server (MIME + `.docx` bytes verified); `.env` Gmail creds empty | **MOCK VERIFIED / LIVE BLOCKED (No SMTP creds)** |
| **Express API + `node:sqlite` DB** | Functional API suite + 1,000-record scale test + multi-user isolation | **END-TO-END VERIFIED** |
| **React/Vite Web UI** | Real headless Microsoft Edge CDP automation (`UI-01` to `UI-10`) | **BROWSER VERIFIED** |
| **Extension Extractor (`extractor.js`)** | Executed in live Edge DOM against LinkedIn & Naukri HTML fixtures | **MOCK DOM VERIFIED (Live portal tabs require user login)** |
| **Live Job Portals (LinkedIn, Naukri, Indeed, etc.)** | Extension code inspected; live logged-in portal tabs not accessible in sandbox | **BLOCKED (Requires user browser session / portal auth)** |

---

## E. Final Readiness Report

- **Production Readiness:** Ready for **local/personal workflow automation** (Account/Profile → Extension JD capture on LinkedIn/Naukri/Indeed → Groq AI tailoring + A4 `.docx` generation → Outreach Hub review + 1-click batch send once Gmail App Password is added). Not yet multi-tenant SaaS hardened (no password reset, no server-side `.pdf` renderer, no encrypted secret vault at rest beyond local SQLite file).
- **Missing Configurations & Required Credentials (User Side):**
  1. `ALIGNCV_SMTP_USER` and `ALIGNCV_SMTP_PASS` (16-char Gmail App Password) in `backend/.env` or **AI Agent** settings for live email delivery.
  2. Optional `GEMINI_API_KEY` / `OPENAI_API_KEY` if multi-provider fallback beyond `GROQ_API_KEY` is desired.
  3. Optional `GROQ_MODEL=openai/gpt-oss-120b` in `backend/.env` (note: backend auto-fallback already recovers from inaccessible `llama-3.3-70b-versatile`).
- **Remaining Limitations:**
  1. Image-only scanned PDFs cannot be parsed (no OCR library).
  2. Automated email attachments send `.docx` only; PDF relies on browser `Print / save PDF`.
  3. Job portals without public APIs cannot be crawled server-side in background every 30 minutes without violating TOS or requiring user browser extension tabs.
- **Next Development Priorities:** See `FEATURE_RECOMMENDATIONS.md`.
