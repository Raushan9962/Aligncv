# AlignCV — End-to-End Test Report

## 1. Complete Workflow Coverage

| E2E Flow | Test Suite | Verification Mode | Result |
| :--- | :--- | :--- | :--- |
| Register -> Verify Email -> Forgot/Reset Password -> Session Revoke -> Cascade Delete | `test_acceptance_all.mjs` (`AUTH-01`..`03`, `OPS-01`) | Isolated SQLite DB | `PASS` |
| Master Profile Extended Save -> Reload -> DOCX & PDF Upload Parsing -> Cross-User Isolation | `test_acceptance_all.mjs` (`PROF-01`..`03`) | Isolated SQLite DB | `PASS` |
| Source Config -> Live Remotive & Arbeitnow Discovery -> Dedup -> Filters -> Expire -> Queue | `test_live_groq_discovery.mjs` + `JOBS-01` | Live Public APIs + Isolated SQLite | `PASS` |
| Prompt-Injection JD -> Analysis -> Live Groq AI Tailor -> A4 PDF & DOCX Binary Validation | `AI-01` + `test_live_groq_discovery.mjs` | Live Groq + `pdfjs-dist` + `mammoth` | `PASS` |
| Explicit Batch Approve -> Idempotent Send -> Timeout Uncertain Lock -> Duplicate Prevent -> Interview Status Clears Follow-up | `BULK-01` + `WA-TRK-01` | In-process Mock SMTP (`127.0.0.1`) | `PASS` |
| Browser Full User Journey (`AuthPage` -> `ProfilePage` -> `OverviewPage` -> 4-step Wizard -> `HistoryPage` -> `AgentPage` -> `OutreachPage` -> Mobile/Tablet -> `Logout`) | `audit_browser_e2e.mjs` (`UI-01`..`UI-10`) | Real Microsoft Edge CDP + Vite | `PASS (10/10)` |
| Extension LinkedIn & Naukri DOM Extraction + Match Badges + 1,000-Record SQLite Scale | `audit_groq_scale_ext.mjs` | Headless Edge HTML Fixtures + SQLite | `PASS` (`insert1000Ms: 1370ms`, `read1000Ms: 22ms`) |

## 2. Explicit Mock vs. Live Boundary

- **Live Tested**: Live `groq:openai/gpt-oss-120b` completion, live Remotive (`12` jobs) and Arbeitnow (`60` jobs) JSON feeds, real Chromium/Edge browser rendering, real SQLite WAL persistence, real `.pdf` & `.docx` binary generation and re-parsing.
- **Mock Tested**: Email SMTP transport, socket drop (`ECONNRESET`), `550` bounce simulation, Groq HTTP 404/429 error conditions (`audit_groq_edge_cases.mjs`), and simulated LinkedIn/Naukri DOM fixtures for extension extraction.
- **Blocked / External Auth Required**: Real Gmail SMTP sending (no credentials in automated test env), live logged-in LinkedIn/Naukri/Indeed tabs, Google OAuth login, automated WhatsApp Cloud API (`501`), and Gmail IMAP inbox reply sync.
