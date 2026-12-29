# AlignCV – External & Backend API Test Report

> **Security Notice:** No API keys, passwords, or full credential values are printed in this report.

## 1. Real External API Verification Results (Live Calls, Isolated Test DB)

| Provider | Key Configured | Test Result | Measured Latency | Observed Evidence |
|---|---|---|---|---|
| **Groq API** | Yes | **PASS** | 1329 ms | Verified model `openai/gpt-oss-120b`; real JSON resume summary + interview request email returned; 2 successful calls + 1 transient rate/failure cleanly caught and fell back to `local-rules` with `$0` failure cost. |
| **Serper API** | Yes | **PASS** | 14355 ms | Discovered live career URLs (`careers.gorinsystems.com`, `jobs.helloinnovation.com`), location query (`Full Stack Developer Bengaluru` -> 3 URLs), empty query rejected cleanly; crawled 2 live jobs directly from Serper target site. |
| **Gemini API** | **No** | **BLOCKED** | N/A | GEMINI_API_KEY not configured in backend/.env. Controlled simulation in `test_complete_150plus.mjs` verified Gemini failure tracking, alerting, and fallback behavior. |
| **OpenAI API** | **No** | **BLOCKED (Not Configured)** | N/A | `OPENAI_API_KEY` not configured in `backend/.env`. |

## 2. Live E2E Pipeline (Remotive + Arbeitnow + Serper + Groq)
- Scanned: **78** jobs across Remotive (12), Arbeitnow (60), and Serper-discovered Company Career Pages (6)
- Matched: **4** jobs
- Tailored & Queued for Review (Zero Auto-Send): **2** jobs (first queued job tailored by `groq:openai/gpt-oss-120b`, ATS score `87/100`, discovered official contact form `https://www.helloinnovation.com/contact/`).

## 3. Recorded `ai_usage_logs` & Estimated API Expenses During Live Test
> Note: Costs below are **estimated USD** computed from `provider_configs` rates (`groq: $0.25/1M tokens`, `serper: $0.001/request`, `failed: $0`), not live billing invoices.

| Provider | Model | Operation | Status | Input Tokens | Output Tokens | Total Tokens | Est. Cost (USD) | Latency |
|---|---|---|---|---|---|---|---|---|
| groq | openai/gpt-oss-120b | agent_tailoring | **success** | 208 | 478 | 686 | $0.000171 | 941 ms |
| serper | google-serper | company_web_search | **success** | 0 | 0 | 0 | $0.001 | 2808 ms |
| serper | google-serper | company_web_search | **success** | 0 | 0 | 0 | $0.001 | 1981 ms |
| serper | google-serper | company_web_search | **success** | 0 | 0 | 0 | $0.001 | 2129 ms |
| serper | google-serper | company_web_search | **success** | 0 | 0 | 0 | $0.001 | 2643 ms |
| groq | openai/gpt-oss-120b | agent_tailoring | **success** | 2297 | 1124 | 3421 | $0.000855 | 1644 ms |
| groq | openai/gpt-oss-120b | agent_tailoring | **failed** | 0 | 0 | 0 | $0 | 43 ms |

- **Total Measured Test Spend:** `$0.005` USD (`groq: $0.001`, `serper: $0.004`, failed calls: `$0`).

## 4. Simulated Failure & Fallback Verification
- Mock HTTP career server closed port -> handled cleanly with `errors[]` populated.
- Simulated Gemini/OpenAI failure -> logged `status = 'failed'`, `estimated_cost_usd = 0`, created `system_events` warning, and preserved fallback.
- Prompt injection strings inside JD -> detected and stripped by `sanitizeUntrustedJdText`.
