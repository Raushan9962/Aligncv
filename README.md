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

- `GET /api/health` — API status and storage mode
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` — token authentication
- `GET /api/profile`, `PUT /api/profile` — per-user master profile persistence
- `POST /api/resume/parse` — DOCX/PDF/TXT text extraction and full profile auto-fill suggestions
- `POST /api/jd/analyze` — job keyword comparison against profile evidence
- `POST /api/resume/tailor` — filter & reorder existing skills and experience for the JD; returns an ATS-ready draft
- `GET /api/resumes`, `POST /api/resumes`, `GET /api/resumes/:id`, `DELETE /api/resumes/:id` — saved versions
- `PATCH /api/resumes/:id/status` — application tracker status
- `GET /api/resumes/:id/export.docx` — server-generated ATS-first DOCX

## Included

- Responsive dashboard, resume history, and profile editor
- DOCX/PDF resume parsing through the backend (text-based PDFs; scanned PDFs need OCR)
- Job description paste/upload and job-link open-and-copy flow
- Matched / not-found keyword analysis
- Editable, fact-safe draft and ATS-format checklist
- DOCX download, browser Print → Save as PDF, and application status tracking
- Browser local-storage fallback if the API is offline

## Current limits

- The tailoring engine is deterministic and keyword-based; it does not call an AI provider. It only reorders profile facts and adds a short target-role line to the summary.
- LinkedIn/Naukri pages are opened for the user to read and copy; the app does not scrape portal pages, sign in, or submit applications. User reviews and submits on the portal.
- Exports use a clean single-column ATS layout; they do not preserve arbitrary uploaded DOCX template formatting.
- This is a single-user local backend: no login, cloud deployment, or PostgreSQL yet. Before hosting publicly, add authentication, per-user authorization, encryption, rate limiting, and a production database.

The API is structured so an AI provider can be added server-side later, using a server-held API key; no key is included or sent to the browser in this project.
