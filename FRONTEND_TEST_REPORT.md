# AlignCV — Frontend Website Test Report (`FRONTEND_TEST_REPORT.md`)

**Test Tooling:** Headless Microsoft Edge (`Edg/159.0.4402.72`) driven via Chrome DevTools Protocol (CDP) against live Vite dev server (`127.0.0.1:<port>`) + isolated Express/SQLite backend (`audit_browser_e2e.mjs`), plus Vite production build (`npm run build`).  
**Latest Post-Fix Run:** **10/10 Browser Tests PASSED** · `initialLoadMs: 3765ms` · `consoleErrors: 0` · `pageExceptions: 0` · `unexpectedHttpErrors: 0`.

| Test ID | Page / Scope | Description | Expected | Actual (Latest Run) | Status | Bug Found & Fix |
|---|---|---|---|---|---|---|
| **UI-01** | `AuthPage` | Load landing auth screen, switch tabs, test `<6` char password validation | Renders form & shows `"at least 6 characters"` error (`422`) | Initially failed `403 Origin not allowed by CORS` -> after fix rendered error cleanly (`550ms`) | **PASS** | Fixed Express CORS regex in `app.js` + added SVG favicon to eliminate `/favicon.ico` `404` |
| **UI-02** | `AuthPage` → `ProfilePage` | Register `Raushan UI` and verify new account routes to Master Profile | Creates token & lands on `Master profile` | Redirected cleanly with empty-profile onboarding toast (`1232ms`) | **PASS** | None |
| **UI-03** | `ProfilePage` | Fill fields, `+ Add project`, verify `Remove project` deletes entry, reload (`F5`) | Edits persist in SQLite across full reload; remove deletes extra items | Persisted `Full Stack Developer`; Remove buttons added & verified (`3615ms`) | **PASS** | **Bug:** Zero Remove buttons for Experience/Education/Projects -> **Fixed & Retested PASS** |
| **UI-04** | `OverviewPage` & Navigation | Navigate to Overview, verify KPIs, test Browser `Back` and `Forward` | Back returns to `Master profile`, Forward returns to `Overview` | Failed initially (`pushState`/`popstate` missing) -> after fix both Back & Forward work (`1480ms`) | **PASS** | **Bug:** Browser Back/Forward didn't switch views -> **Fixed in `App.jsx` & Retested PASS** |
| **UI-05** | `Builder` (Steps 1–4) & `EmailOutreachCard` | Step 1 → Step 2 tabs (`Paste text`, `Job link`, `Upload file`) → Analyze → Step 3 → Step 4 A4 Preview + `WhatsApp`/`SMS`/`Email` tabs + `Queue in Outreach Hub` + `Save version` | All tabs switch, score donut renders, A4 sheet updates live, queues & saves cleanly | All 4 steps + tabs + Outreach queueing passed (`5460ms`) | **PASS** | None |
| **UI-06** | `HistoryPage` | Navigate to `My resumes`, verify saved resume card, test search query filtering | Lists `Vertex Systems` card; filters to `"No matching versions"` on non-match | Rendered & filtered accurately (`753ms`) | **PASS** | None |
| **UI-07** | `AgentPage` | Navigate to `AI Agent`, inspect active engine badge & LLM Provider dropdown (`Groq`) | Dropdown includes `groq` option & renders Agent form/activity log | Rendered cleanly (`681ms`) | **PASS** | Added `Groq (Fast LLM)` & API key input |
| **UI-08** | `OutreachPage` | View KPIs, switch `Interview Email` / `WhatsApp & SMS` / `Follow-up Email` tabs, open/cancel `Add Recruiter`, click `Send All Emails` without SMTP | Tabs render editable fields; `Add Recruiter` toggles; `Send All Emails` prompts SMTP form gracefully | Passed cleanly without crash (`2448ms`) | **PASS** | **Fix:** Aligned retry logic with `'failed'` status |
| **UI-09** | Mobile (`390×844`) & Tablet (`768×1024`) | Check horizontal overflow (`scrollWidth <= innerWidth`), open & close mobile drawer | Zero horizontal overflow; `Open navigation` opens drawer & `Close navigation` closes it | Passed on both viewports (`1100ms`) | **PASS** | None |
| **UI-10** | Logout & Auth Guard | Click `Log out` button in Sidebar | Clears token & returns to `AuthPage` | Returned to `AuthPage` (`928ms`) | **PASS** | None |

### Vite Production Bundle Verification
- `npm run build` in `frontend/`: `1942 modules transformed`, built `dist/` in `21.02s` (`exit code 0`).

### Unimplemented Pages Requested in Audit Checklist
- Standalone **Forgot / Reset Password** page: **NOT IMPLEMENTED**.
- Standalone **Job Search / Recommendations Feed** page inside web app (discovery relies on browser extension on portals): **NOT IMPLEMENTED**.
- Standalone **Settings** page: **MERGED into `AgentPage`**.
