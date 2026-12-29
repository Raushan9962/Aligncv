# AlignCV – Real-Time User Activity & Multi-User Verification Report

## 1. Tracked Lifecycle Events Verified (QA-064)
Every event below was persisted in SQLite `user_activities` during live test flows and queried via `GET /api/admin/activities` without storing sensitive private credentials:
- `auth_register`, `auth_login`, `auth_logout`
- `profile_created`, `profile_updated`
- `resume_uploaded`, `resume_generated`, `resume_downloaded`
- `job_search_started`, `job_search_completed`, `job_matched`, `job_saved`
- `agent_run`
- `email_generated`, `email_sent`, `email_failed`
- `application_submitted`, `application_status_updated`
- `extension_connected`, `extension_used`

## 2. 10-User Multi-Profile Isolation Results
- Created 10 independent candidate accounts (`u1@qa.local` through `u10@qa.local`) across distinct specializations (Full Stack, React Frontend, Node Backend, AI Agent, MERN, Python ML, DevOps, Junior, Architect, plus Login-Only `u10`) and plans (`free`, `basic`, `pro`, `premium`, `custom`).
- Confirmed `u10@qa.local` (login-only) was accurately flagged in `idleRegisteredUsers`.
- Confirmed cross-user reads/mutations (`/resumes/:id`, `/jobs/:id/save`) returned `404`, with zero cross-user telemetry or resume leakage.
