# AlignCV — AI Agent, Groq Provider & Extension Audit (`AI_AGENT_TEST_REPORT.md`)

## 1. AI Agents Audited

1. **5-Step Autonomous Career Agent (`backend/src/services/agentService.js` → `executeCareerAgent`)**
   - Step 1: JD Company Intelligence + SSRF-safe public company website contact enrichment (`enrichmentService.js`).
   - Step 2: Profile Match Gatekeeper (`analyzeJobDescription`) — blocks 0-match jobs when `forceCreate === false`.
   - Step 3: Fact-Safe Tailoring (`generateStructuredJson` via Groq/Gemini/OpenAI + `sanitizeAiTailoring` skill whitelist guardrail + deterministic `tailorProfile` fallback).
   - Step 4: ATS Critic Review (`runAtsCritic`) — structural 0–100 estimate (`contactOk`, `summaryLen`, `skillCount`, `bulletCount`, `matchScore`).
   - Step 5: Persistent `.docx`-ready resume save + Email/WhatsApp/SMS/Follow-up draft + Outreach Hub queue + Duplicate-guarded Auto-Pilot SMTP dispatch.

2. **Groq & LLM Provider Integration (`backend/src/services/llmService.js`)**
   - **Live Discovery Finding:** User's Groq API key did not have access to `llama-3.3-70b-versatile`, causing initial failure, while `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, and `qwen/qwen3.8-27b` were enabled.
   - **Fix Applied:** Default Groq model changed to `openai/gpt-oss-120b` + automatic fallback loop (`openai/gpt-oss-120b` → `openai/gpt-oss-20b` → `qwen/qwen3.8-27b` → `llama-3.3-70b-versatile`) + `<think>...</think>` & Markdown code-fence JSON stripping.

## 2. AI & Provider Test Results

| Test ID | Scope | Test Description | Mode | Result | Status |
|---|---|---|---|---|---|
| **LIVE-GROQ-01** | `llmService.js` | Real `generateStructuredJson` health prompt with `.env` `GROQ_API_KEY` | Live Groq API (`BypassSandbox: true`) | `providerUsed: "groq:openai/gpt-oss-120b"`, valid JSON returned | **PASS** |
| **LIVE-GROQ-02** | `agentService.js` | Full 5-step `executeCareerAgent` with live Groq API against Full Stack JD | Live Groq API + Isolated SQLite | `providerUsed: "groq:openai/gpt-oss-120b"`, `matchScore: 100`, `atsScore: 100`, queued Email/WA/SMS | **PASS** |
| **GROQ-01** | `llmService.js` | Strip `<think>...</think>` blocks and ` ```json ` fences | Mocked `fetch` | Extracted clean JSON `{"summary":"Valid tailored summary.","skills":["React"]}` | **PASS** |
| **GROQ-02** | `llmService.js` | Primary model unavailable (`404 does not exist`) → auto fallback | Mocked `fetch` | Fell back `llama-3.3-70b-versatile -> openai/gpt-oss-120b` cleanly | **PASS** |
| **GROQ-03** | `llmService.js` | `429 Rate limit`, invalid JSON, empty content rejection | Mocked `fetch` | Rejected cleanly without silent fake success | **PASS** |
| **GROQ-04** | `llmService.js` | 5 concurrent `generateStructuredJson` calls | Mocked `fetch` | All 5 resolved independently | **PASS** |
| **TAILOR-01** | `tailorService.js` | High vs Medium vs 0-match JD scoring (0–100) + no invented skills | Unit / API | High `>=80%`, Med `10–70%`, Nurse `0%`; `Kubernetes` not invented | **PASS** |
| **EXT-DOM-01** | `extension/extractor.js` | Edge CDP injection extracting title, email, `+91 98220 11223`, recruiter, website & card match badges | Real Edge DOM + local HTML fixtures | Extracted all fields accurately + badged Full Stack card (`1`), skipped Accountant card | **PASS** |
| **EXT-LIVE-PORTALS** | Extension on Live Sites | LinkedIn, Naukri, Indeed, Glassdoor, Wellfound, Foundit, Cutshort, Instahyre, Hirist, Internshala, Greenhouse, Lever, Ashby | Live External Portals | Requires user-logged-in browser tabs; backend has no portal discovery crawler | **BLOCKED (Auth / Scope)** |
| **GEMINI / OPENAI** | `llmService.js` | Live Gemini & OpenAI API checks | Live API | No `GEMINI_API_KEY` or `OPENAI_API_KEY` configured in `.env` | **BLOCKED (No credentials)** |

## 3. Fact-Safety Guardrails Verified
- `sanitizeAiTailoring` intersects LLM-returned skills against `profile.skills` and base matched skills, preventing hallucinated technologies.
- Company names, employment titles, and dates are preserved directly from `baseTailored` (Master Profile), never overwritten by AI.
- ATS scores are explicitly documented in UI as estimates (`ATS Quality Score: X/100`), never hardcoded to 100 (`audit_backend_full.mjs` verified `0%` on Dentist/Nurse JDs and partial scores on Medium JDs).
