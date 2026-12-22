import { utcNow } from '../config/database.js';

export function getHealth(_req, res) {
  const providers = [];
  if (process.env.GEMINI_API_KEY) providers.push('gemini');
  if (process.env.GROQ_API_KEY) providers.push('groq');
  if (process.env.OPENAI_API_KEY) providers.push('openai');
  res.json({
    ok: true,
    service: 'aligncv-api',
    framework: 'express',
    storage: 'sqlite',
    auth: 'token',
    aiProvider: providers.length ? providers.join(',') : 'local-rules',
    agentic: true,
    time: utcNow(),
  });
}
