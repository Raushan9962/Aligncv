# AlignCV – Controlled Performance & Concurrency Report

**Test Scope:** Local Express.js + Node SQLite (WAL mode) under concurrent mixed read bursts (`GET /api/jobs`, `GET /api/resumes`, `GET /api/admin/overview`), excluding paid external LLM API calls to isolate backend & DB performance.

## 1. Concurrency Load Results
| Concurrency | Total Burst Time | P50 Latency | P95 Latency | Max Latency | Error Rate | Process RSS | RSS Delta |
|---|---|---|---|---|---|---|---|
| **10 concurrent** | 62 ms | 59 ms | 60 ms | 60 ms | 0% | 142 MB | +0.88 MB |
| **25 concurrent** | 141 ms | 135 ms | 137 ms | 137 ms | 0% | 143 MB | +1.58 MB |
| **50 concurrent** | 286 ms | 264 ms | 280 ms | 280 ms | 0% | 143 MB | +0.13 MB |
| **100 concurrent** | 494 ms | 455 ms | 461 ms | 482 ms | 0% | 146 MB | +2.96 MB |

## 2. Browser & Real API Timings
- Initial Frontend Cold Load (Vite + React via MS Edge CDP): **3,531 ms**
- Live Groq Call (`openai/gpt-oss-120b` JSON tailoring): **1,329 ms** (avg **876 ms** across 3 test calls)
- Live Serper Search Calls: avg **2,390 ms**
