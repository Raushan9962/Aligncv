# AlignCV — End-to-End & Performance Test Report (`E2E_TEST_REPORT.md`)

## 1. End-to-End Workflows Tested

| Flow ID | Workflow | Steps Verified | Environment | Outcome |
|---|---|---|---|---|
| **E2E-01** | Onboarding → Profile → Tailor → Export → Outreach → Mock SMTP Send | Register → `PUT /api/profile` → `POST /api/agent/run` (`skipEnrichment: true`) → `GET /export.docx` (`mammoth` validated) → `PATCH /api/outreach/:id` → `POST /api/outreach/:id/send` → Duplicate `409` → Batch `Send All` (`sentCount: 2`, `skippedDuplicates: 1`) → `POST /followup` (`followed_up`) → `PATCH status: 'responded'` | Isolated SQLite + Local Mock SMTP Socket | **PASS** (4 MIME emails + `.docx` verified) |
| **E2E-02** | Browser Full Stack Interactive Flow | Edge CDP (`1440×900`, `768×1024`, `390×844`) across Auth, Profile (`F5` reload + remove project), Overview + Back/Forward, 4-step Builder + Outreach Card, My Resumes search, AI Agent page, Outreach Hub + Send All SMTP validation, Logout | Isolated Vite + Express + SQLite | **PASS** (`10/10` UI tests, `0` console/page/HTTP errors) |
| **E2E-03** | File Parsing Edge Cases | Valid `.docx` (generated via `docx`), valid `.pdf` (minimal PDF stream parsed via `pdfjs-dist`), valid `.txt`, empty `.txt` (`200`), corrupt `.docx`/`.pdf` (`422`), `.png` (`415`), `>12 MB` (`413`), missing file (`422`) | Express `multer` + `fileService.js` | **PASS** |
| **E2E-04** | Multi-User Isolation | User B attempting `GET /profile`, `GET/DELETE/export.docx` `/resumes/:id`, `POST /resumes` overwrite (`403`), and `PATCH/DELETE /outreach/:id` (`404`) | Isolated SQLite | **PASS** |
| **E2E-05** | Live End-to-End Agent w/ Groq API | `executeCareerAgent` calling live `https://api.groq.com/openai/v1/chat/completions` (`openai/gpt-oss-120b`) | Live Groq API (`BypassSandbox: true`) | **PASS** |
| **E2E-06** | Live Gmail SMTP Delivery & Live Portal Scrape | Real Gmail handshake / live LinkedIn & Naukri logged-in extraction | External Gmail + Live Portals | **BLOCKED** (`ALIGNCV_SMTP_USER` / `PASS` empty in `.env`; live portals require authenticated Chrome/Edge session) |

## 2. Measured Performance & Scale Results

*(Actual measured numbers from `audit_backend_full.mjs`, `audit_groq_scale_ext.mjs`, and `audit_browser_e2e.mjs` — zero invented metrics.)*

| Metric | Measured Result | Conditions |
|---|---|---|
| `GET /api/health` latency | **50.16 ms** | Local loopback HTTP |
| Initial React/Vite cold load (Browser CDP) | **3,765 ms** | Vite unbundled ESM transform in sandbox |
| 100 Outreach API `POST` inserts (sequential HTTP) | **884 ms** (~8.8 ms/req) | Express + SQLite |
| `GET /api/outreach` listing 100 records | **12 ms** | Express + SQLite |
| 1,000 SQLite outreach inserts (single transaction) | **2,266 ms** (~2.27 ms/row) | `upsertOutreachItem` w/ deduplication query per insert |
| `listOutreachByUserId` + `getOutreachStats` for 1,000 records | **95 ms** | SQLite read + stats aggregation |
| Node.js Backend Process RSS Memory (after 100-record API suite) | **158.9 MB** | Node v26.14.0 |
