# AlignCV — React + Tailwind + Express.js

A responsive resume-builder MVP. The frontend is Vite + React + Tailwind; the API is Express.js (Node.js); SQLite (`node:sqlite`) stores user accounts, master profiles, and saved resume/application records.

## Project structure

- `frontend/` — Vite + React + Tailwind web app (`npm run dev`, `npm run build`)
- `backend/` — Express.js + SQLite API (`npm start`, `npm run dev`)
- `extension/` — Chrome/Edge Manifest V3 extension for LinkedIn, Naukri & Indeed

## Run the full app locally

Requirements: Node.js 22.5+ (for built-in `node:sqlite`).

Run the backend and frontend in separate terminals:

```bash
# Terminal 1 — Backend (from aligncv/backend)
cd backend
npm install
npm run dev
```

```bash
# Terminal 2 — Frontend (from aligncv/frontend)
cd frontend
npm install
npm run dev
```

## Browser Extension (LinkedIn, Naukri & Indeed)

1. Start the backend (`http://127.0.0.1:8000`) and open the web app (`http://localhost:5173`) once to create your account and fill/upload your Master Profile.
2. In Chrome or Edge, open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select `aligncv/extension`.
4. Open any job listing on **LinkedIn**, **Naukri**, or **Indeed** — sign in via the floating **AlignCV** pill or extension icon to automatically extract the JD, match against your profile skills, create a tailored ATS resume, and download `.docx`.

- Web app: `http://localhost:5173`
- Health check: `http://127.0.0.1:8000/api/health`

Vite proxies `/api/*` to Express.js, so the browser uses same-origin requests. The backend creates `backend/data/aligncv.sqlite3` on first run. Original resume files are parsed in memory and are not retained.

## Backend endpoints

- `GET /api/health` — API status, storage mode, and active AI provider
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` — token authentication
- `GET /api/profile`, `PUT /api/profile` — per-user master profile persistence
- `POST /api/resume/parse` — DOCX/PDF/TXT text extraction and full profile auto-fill suggestions
- `POST /api/jd/analyze` — job keyword comparison against profile evidence
- `POST /api/resume/tailor` — filter & reorder existing skills and experience for the JD; returns an ATS-ready draft
- `POST /api/agent/run`, `GET /api/agent/runs` — 5-step Agentic AI pipeline (Job/Company Intel -> Fit Check -> AI Tailor -> Self-Refining ATS Critic -> Outreach & Auto-Pilot)
- `GET /api/agent/settings`, `PUT /api/agent/settings` — per-user Gemini / OpenAI API key, auto-pilot, and SMTP settings
- `POST /api/email/draft`, `POST /api/email/send` — tailored company outreach email drafting and SMTP sending with A4 `.docx` attachment
- `GET /api/resumes`, `POST /api/resumes`, `GET /api/resumes/:id`, `DELETE /api/resumes/:id` — saved versions
- `PATCH /api/resumes/:id/status` — application tracker status
- `GET /api/resumes/:id/export.docx` — server-generated A4 ATS-first DOCX

## Included

- Multi-user account creation, login, and per-user SQLite persistence
- Responsive dashboard, **AI Agent Hub** (Gemini / OpenAI / Local Rules + Auto-Pilot), resume history, and master profile editor
- DOCX/PDF/TXT resume parsing & automatic profile form fill
- LinkedIn, Naukri, Indeed & career-page Chrome/Edge extension with company email extraction, 5-step AI Agent trace, and 1-click Gmail/SMTP outreach
- True A4 single-column ATS resume preview, Print → Save as PDF, and server-generated A4 `.docx` export
- Fact-safety guardrail so AI tailoring never invents skills, employers, metrics, or dates outside your Master Profile
