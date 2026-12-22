# AlignCV — Prioritized Feature & Architecture Recommendations (`FEATURE_RECOMMENDATIONS.md`)

Based on inspection of the current Express/SQLite/React/Extension architecture and functional audit gaps, below are prioritized recommendations (do not add unapproved portal scraping that breaks site ToS).

---

## P0 — High Impact / Close Core Functional Gaps

1. **Server-Side PDF Resume Export + Dual Attachment Option**
   - Currently `.docx` is generated via `docx` and PDF uses browser `window.print()`. Adding pure-JS PDF generation (e.g. `pdf-lib` or `pdfkit`, avoiding headless Chrome native binaries blocked by Windows AppControl) lets users download `.pdf` directly AND attach `.pdf` (preferred by many Indian HR teams) in Outreach Hub emails.
2. **Master Profile Extended Preferences (Matching Section 4)**
   - Add dedicated fields to `profiles`: `github`, `portfolio`, `totalExperienceYears`, `currentCompany`, `noticePeriod`, `currentCtc`, `expectedCtc`, `preferredLocations`, `workMode` (`Remote` / `Hybrid` / `On-site`) — and weave `noticePeriod` / `expectedCtc` / `github` / `portfolio` cleanly into HR introduction emails & cover letters.
3. **Permitted Job Discovery Feed (Greenhouse, Lever, Ashby & Official RSS/APIs)**
   - Add a `Job Discovery` page powered by **public, officially exposed ATS job board JSON endpoints** (Greenhouse Boards API, Lever Postings API, Ashby public job feeds, Remotive/Arbeitnow) with scheduled 30-minute background polling (`node` interval / cron), deduplication by `(source, external_job_id)`, and automatic match scoring against the Master Profile — keeping LinkedIn/Naukri/Indeed safely inside the user's Chrome Extension.
4. **Expanded Outreach & Application Statuses**
   - Expand `outreach_items.status` & `resumes.applicationStatus` to track the full funnel (`Discovered` → `Matched` → `Draft Ready` → `Applied` → `Follow-up Sent` → `Responded` → `Interview Scheduled` → `Rejected` → `Selected`), plus cover letter & LinkedIn DM / referral templates inside `OutreachPage` & `EmailOutreachCard`.

---

## P1 — Smart AI & Career Acceleration

5. **AI Interview Preparation & JD-Specific Technical Questions**
   - Add an `Interview Prep` tab per saved resume/outreach item generating likely **Technical + System Design + Behavioral/HR questions** anchored strictly in the matched JD requirements and the candidate's actual listed projects.
6. **AI Skill Gap Analysis & Personalized Learning Roadmap**
   - Group `analysis.missing` keywords across the user's recent 10 target jobs to rank highest-ROI skills to learn next, with concrete mini-project ideas.
7. **Source-Backed Recruiter Verification & Reply Classification**
   - Store provenance (`sourceUrl`, `verificationStatus`: `'verified_mailto' | 'public_website' | 'manual_unverified'`, `checkedAt`) on `outreach_items` so unverified contacts are clearly flagged before batch sending, plus optional IMAP reply polling / AI reply classifier (`Interview Invite` / `Assignment` / `Rejection`).
8. **AI Usage, Latency & Token Cost Tracking + Resume Diff Viewer**
   - Log token counts / provider / latency per `agent_runs` row and show side-by-side diff comparing Master Profile vs Tailored Resume changes.

---

## P2 — Security & Production Hardening

9. **Password Reset & Account Deletion**
   - Add Forgot/Reset Password (tokenized email link via Nodemailer) and `DELETE /api/auth/account` purging user rows across all 7 tables.
10. **At-Rest Encryption for Saved API Keys & SMTP Passwords**
    - Encrypt `gemini_api_key`, `groq_api_key`, `openai_api_key`, and `smtp_pass` in `agent_settings` using Node's `crypto` (`aes-256-gcm`) keyed from an env secret (`ALIGNCV_MASTER_KEY`).
11. **Scanned PDF OCR Fallback & AI Mock Interviews**
    - Optional OCR bridge (`tesseract.js`) when `pdfjs-dist` extracts `< 50` characters from a PDF, plus interactive voice/chat AI mock interview mode.
