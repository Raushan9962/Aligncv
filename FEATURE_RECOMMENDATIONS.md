# AlignCV — Prioritized Feature Recommendations

Based on the audited Express.js + `node:sqlite` + React architecture and remaining `partial` / `missing` items in the Requirement Matrix:

## Priority 1 — High Impact (Production Readiness)
1. **Google OAuth + Gmail API / IMAP Reply Sync**: Add OAuth2 login & authorized Gmail/IMAP polling so recruiter replies automatically transition outreach items from `sent` to `responded` or `interview_scheduled` without manual copy/paste.
2. **Encrypted Envelope Storage for Per-User Secrets**: Move user API keys (`gemini_api_key`, `openai_api_key`, `groq_api_key`) and SMTP app passwords in `agent_settings` from plaintext columns to authenticated encryption (`AES-256-GCM`) keyed from a server environment secret (`ALIGNCV_MASTER_KEY`).
3. **Background Job Queue & Persistent Worker Recovery**: Move scheduled batch email sends and recurring 30-minute discovery scans to an in-process restart-safe job scheduler (persisted `pending` queue resumed on server boot) or BullMQ/Redis for multi-instance deployments.

## Priority 2 — Candidate Productivity
4. **AI Mock Interview & JD Question Generator**: Reuse existing Groq/Gemini JSON orchestration (`llmService.js`) + saved tailored resumes to generate technical and behavioral Q&A anchored to real Master Profile projects.
5. **Skill Gap Roadmap & Resume Version Diff**: Compare `missing` keywords across multiple discovered jobs and visualize side-by-side diffs between Master Profile and tailored A4 versions.
6. **Official WhatsApp Business Cloud API Adapter**: Complete the `501` stub in `POST /api/outreach/:id/whatsapp` with Graph API template messaging when official business credentials are supplied.

## Priority 3 — Multi-Tenant Operations
7. **Admin SaaS & Quota Console**: Role-guarded admin endpoints displaying user counts, LLM token/latency telemetry, failed `send_batches`, and global audit logs (with strict redaction of private resume text).
