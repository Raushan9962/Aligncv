# AlignCV — Frontend Test Report

## 1. Production Bundle Verification

- Command: `cd aligncv/frontend && npm run build`
- Result: **PASS** — Vite v6.4.6 transformed **1,942 modules** cleanly in **20.24s** with 0 errors.

## 2. Real Headless Browser E2E Verification (Microsoft Edge CDP)

Executed `node .../audit_browser_e2e.mjs` against a live Vite dev server proxying to an isolated Express + SQLite backend (`initialLoadMs: 4137ms`).

| Test ID | Scope Tested | Result | Timing |
| :--- | :--- | :--- | :--- |
| `UI-01` | `AuthPage` login/register/forgot-password toggle & min password validation | `PASS` | 996 ms |
| `UI-02` | Account registration -> workspace bootstrap -> redirects to Master Profile | `PASS` | 1,231 ms |
| `UI-03` | `ProfilePage` edits, F5 reload persistence, item add/remove & `Account, sessions & deletion` visibility | `PASS` | 3,938 ms |
| `UI-04` | `OverviewPage` dashboard KPIs (`Selected sources`, `Discovered jobs`, `Interviews & follow-ups`) + Browser Back/Forward | `PASS` | 1,602 ms |
| `UI-05` | 4-step Resume Wizard (`JobStep`, `AnalysisStep`, `ReviewStep`, `Download PDF`, `Download DOCX`, `EmailOutreachCard`, `Save version`) | `PASS` | 5,456 ms |
| `UI-06` | `HistoryPage` saved resume listing & search filter empty state | `PASS` | 763 ms |
| `UI-07` | `AgentPage` hides platform API keys/provider overrides from end users, shows `Auto-Pilot & Outreach Email Settings`, `Source Selection`, and `Audit Events Trail` | `PASS` | 768 ms |
| `UI-08` | `OutreachPage` tabs (`Interview Email`, `WhatsApp & SMS`, `Follow-up & Outcome`), `Select Ready` + `Approve Selected`, `Send All Emails` validation | `PASS` | 3,145 ms |
| `UI-09` | Responsive layout checks at Mobile (`390x844`) & Tablet (`768x1024`), zero horizontal overflow & mobile sidebar drawer | `PASS` | 1,139 ms |
| `UI-10` | Logout clears session & restores `AuthPage` | `PASS` | 930 ms |

- **Browser Console Errors**: `0`
- **Uncaught Page Exceptions**: `0`
- **Unexpected HTTP Failures**: `0`
