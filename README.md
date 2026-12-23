# AlignCV — Agentic AI Job Assistant

AlignCV is a multi-user Agentic AI job discovery, fact-safe ATS resume tailoring, verified contact provenance, and interview outreach platform.

## Architecture

- **Frontend (`frontend/`)**: React 18 + Vite 6 + Tailwind CSS workspace (`Overview`, `AI Agent`, `Outreach Hub`, `Create Resume`, `My Resumes`, `Master Profile`, and Account/Security settings).
- **Backend (`backend/`)**: Express.js (`^4.21.2`) + Node.js (`v22.5+` built-in `node:sqlite` WAL database) API with Multer/Mammoth/PDF.js parsing, pure-JS A4 PDF & DOCX export, Groq/Gemini/OpenAI multi-model JSON orchestration, Nodemailer SMTP delivery, and prompt-injection guards.
- **Browser Extension (`extension/`)**: Chrome/Edge Manifest V3 extension supporting job extraction and agent sync across LinkedIn, Naukri, Indeed, and company career pages.

## Project Structure

- `frontend/` — Vite + React + Tailwind web application (`npm run dev`, `npm run build`)
- `backend/` — Express.js + `node:sqlite` API (`npm start`, `npm run dev`)
- `extension/` — Chrome/Edge Manifest V3 extension (`manifest.json`, `content.js`, `extractor.js`, `background.js`, `popup.html`, `popup.js`)

## Environment Variables (`backend/.env`)

See `backend/.env.example`:

- `PORT` (default `8000`) & `HOST` (default `127.0.0.1`)
- `ALIGNCV_DB_PATH` (default `./data/aligncv.sqlite3`)
- `GROQ_API_KEY`, `GROQ_MODEL`, `GEMINI_API_KEY`, `OPENAI_API_KEY`
- `ALIGNCV_SMTP_HOST`, `ALIGNCV_SMTP_PORT`, `ALIGNCV_SMTP_USER`, `ALIGNCV_SMTP_PASS`
- `ALIGNCV_WHATSAPP_TOKEN`, `ALIGNCV_WHATSAPP_PHONE_ID` (optional official WhatsApp Cloud API)

## Setup & Local Run

Requirements: Node.js 22.5+ (tested on Node.js v26.14.0).

```bash
# Terminal 1 — Backend (http://127.0.0.1:8000)
cd aligncv/backend
npm install
npm run dev
```

```bash
# Terminal 2 — Frontend (http://localhost:5173)
cd aligncv/frontend
npm install
npm run dev
```

## Database Schema & Additive Migrations (`node:sqlite`)

Initialized automatically by `backend/src/config/database.js` (`getDb()` + `ensureColumns()`):

- `users`, `sessions`, `profiles` — user authentication (`email_verified`, `verification_token`, `reset_token`, `reset_expires_at`), persistent token sessions, and per-user Master Profiles
- `resumes` — per-user tailored resume snapshots, match scores, application statuses, and exports (`docx` / `pdf`)
- `agent_settings`, `agent_runs` — per-user provider keys, auto-pilot thresholds, cancellation flag (`cancelled`), and step execution traces
- `user_sources`, `jobs` — enabled job portals (`remotive`, `arbeitnow`, `greenhouse`, `lever`, `ashby`), match weights, and deduplicated discovered jobs store (`is_expired`)
- `outreach_items`, `send_batches`, `send_attempts` — draft email/WhatsApp/SMS items with contact provenance (`contact_type`, `contact_source_url`, `verification_status`), explicit batch approval, idempotency keys, and ambiguous send reconciliation (`uncertain`)
- `audit_events` — timestamped user workflow audit log

## API Reference Groups (`/api`)

- **Health**: `GET /api/health`
- **Auth & Account**: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/verify-email`, `POST /api/auth/resend-verification`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:prefix`, `DELETE /api/auth/account`
- **Profile & Resumes**: `GET /api/profile`, `PUT /api/profile`, `POST /api/resume/parse`, `POST /api/jd/analyze`, `POST /api/resume/tailor`, `GET/POST /api/resumes`, `GET/DELETE /api/resumes/:id`, `PATCH /api/resumes/:id/status`, `GET /api/resumes/:id/export.docx`, `GET /api/resumes/:id/export.pdf`
- **Sources, Jobs & Audit**: `GET/PUT /api/sources`, `GET /api/jobs`, `PATCH /api/jobs/:id/expire`, `POST /api/jobs/:id/queue`, `GET /api/audit/events`
- **AI Agent**: `GET/PUT /api/agent/settings`, `GET /api/agent/runs`, `POST /api/agent/runs/:id/cancel`, `POST /api/agent/discover`, `POST /api/agent/run`
- **Outreach & Bulk Send**: `GET/POST /api/outreach`, `PATCH/DELETE /api/outreach/:id`, `POST /api/outreach/approve`, `POST /api/outreach/:id/send`, `POST /api/outreach/send-all`, `GET /api/outreach/batches/latest`, `POST /api/outreach/batches/:batchId/cancel`, `GET /api/outreach/attempts`, `POST /api/outreach/:id/followup`, `POST /api/outreach/:id/whatsapp`
- **Legacy Email Helpers**: `POST /api/email/draft`, `POST /api/email/send`

## Browser Extension Setup

1. Start the backend (`http://127.0.0.1:8000`) and sign in at `http://localhost:5173`.
2. Open `chrome://extensions` (or `edge://extensions`), enable **Developer mode**, click **Load unpacked**, and select `aligncv/extension`.
3. Open a job post on LinkedIn, Naukri, Indeed, or a company career page and use the popup or floating pill.

## Deployment Notes

1. Set `PORT`, `HOST=0.0.0.0`, `ALIGNCV_DB_PATH` on a persistent volume, and provider keys in production environment variables.
2. Build static frontend assets with `cd frontend && npm run build` (`frontend/dist/`) and serve behind Nginx/reverse proxy routing `/api/*` to the Express backend (`cd backend && npm start`).
3. Ensure SMTP credentials or OAuth mail relay and HTTPS origins are configured before enabling production outreach.

## Test & Verification Commands

- Backend syntax check: `node --check` across all `backend/*.js` files
- Frontend production build: `cd aligncv/frontend && npm run build`
- Acceptance & API/Agent/E2E verification scripts (isolated temp DB, mock SMTP, headless Edge CDP) are documented in `PROJECT_AUDIT_REPORT.md` and companion reports.
