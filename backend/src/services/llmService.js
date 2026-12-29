import { getDb } from '../config/database.js';
import { recordAiUsage } from './telemetryService.js';

const GROQ_FALLBACK_MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
  'llama-3.3-70b-versatile',
];

function stripJsonFences(raw = '') {
  const withoutThink = String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = withoutThink.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = withoutThink.indexOf('{');
  const lastBrace = withoutThink.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return withoutThink.slice(firstBrace, lastBrace + 1);
  }
  return withoutThink;
}

function readProviderConfigsMap() {
  try {
    const rows = getDb().prepare('SELECT * FROM provider_configs ORDER BY priority ASC').all();
    return new Map(rows.map((r) => [r.provider, r]));
  } catch {
    return new Map();
  }
}

export function resolveActiveProvider(settings = {}) {
  const pref = settings.provider || 'auto';
  const cfgMap = readProviderConfigsMap();
  const geminiCfg = cfgMap.get('gemini');
  const groqCfg = cfgMap.get('groq');
  const openaiCfg = cfgMap.get('openai');

  const geminiKey = (!geminiCfg || geminiCfg.enabled) ? (process.env.GEMINI_API_KEY || settings.geminiApiKey || '') : '';
  const groqKey = (!groqCfg || groqCfg.enabled) ? (process.env.GROQ_API_KEY || settings.groqApiKey || '') : '';
  const openaiKey = (!openaiCfg || openaiCfg.enabled) ? (process.env.OPENAI_API_KEY || settings.openaiApiKey || '') : '';

  const geminiModel = process.env.GEMINI_MODEL || geminiCfg?.model_name || settings.model || 'gemini-2.5-flash';
  const groqModel = process.env.GROQ_MODEL || groqCfg?.model_name || settings.model || 'openai/gpt-oss-120b';
  const openaiModel = process.env.OPENAI_MODEL || openaiCfg?.model_name || settings.model || 'gpt-4o-mini';

  if (pref === 'local') return { provider: 'local', apiKey: '', model: '' };
  if (pref === 'gemini') {
    return geminiKey ? { provider: 'gemini', apiKey: geminiKey, model: geminiModel } : { provider: 'local', apiKey: '', model: '' };
  }
  if (pref === 'groq') {
    return groqKey ? { provider: 'groq', apiKey: groqKey, model: groqModel } : { provider: 'local', apiKey: '', model: '' };
  }
  if (pref === 'openai') {
    return openaiKey ? { provider: 'openai', apiKey: openaiKey, model: openaiModel } : { provider: 'local', apiKey: '', model: '' };
  }

  const ordered = [
    { name: 'gemini', key: geminiKey, model: geminiModel, prio: geminiCfg?.priority ?? 2 },
    { name: 'groq', key: groqKey, model: groqModel, prio: groqCfg?.priority ?? 1 },
    { name: 'openai', key: openaiKey, model: openaiModel, prio: openaiCfg?.priority ?? 3 },
  ]
    .filter((item) => Boolean(item.key))
    .sort((a, b) => a.prio - b.prio);

  if (ordered.length) {
    return { provider: ordered[0].name, apiKey: ordered[0].key, model: ordered[0].model };
  }
  return { provider: 'local', apiKey: '', model: '' };
}

async function callGeminiJson({ apiKey, model, systemPrompt, userPrompt }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(25000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.25,
        responseMimeType: 'application/json',
      },
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body?.error?.message || `Gemini API failed (${response.status})`);
  }
  const text = body?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const usage = body?.usageMetadata || {};
  return {
    data: JSON.parse(stripJsonFences(text)),
    usage: {
      promptTokens: Number(usage.promptTokenCount || Math.ceil((systemPrompt.length + userPrompt.length) / 4)),
      completionTokens: Number(usage.candidatesTokenCount || Math.ceil(text.length / 4)),
      totalTokens: Number(usage.totalTokenCount || 0),
    },
  };
}

async function callOpenAiCompatibleJson({ endpoint, providerLabel, apiKey, model, systemPrompt, userPrompt }) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(25000),
    body: JSON.stringify({
      model,
      temperature: 0.25,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body?.error?.message || `${providerLabel} API failed (${response.status})`);
  }
  const text = body?.choices?.[0]?.message?.content || '';
  const usage = body?.usage || {};
  return {
    data: JSON.parse(stripJsonFences(text)),
    usage: {
      promptTokens: Number(usage.prompt_tokens || Math.ceil((systemPrompt.length + userPrompt.length) / 4)),
      completionTokens: Number(usage.completion_tokens || Math.ceil(text.length / 4)),
      totalTokens: Number(usage.total_tokens || 0),
    },
  };
}

const groqModelCache = new Map();

export async function resolveActiveProviderVerified(settings = {}) {
  const resolved = resolveActiveProvider(settings);
  if (resolved.provider !== 'groq' || !resolved.apiKey) return resolved;

  const cacheKey = `${resolved.apiKey.slice(-8)}::${resolved.model}`;
  const cached = groqModelCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...resolved, model: cached.model };
  }

  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${resolved.apiKey}` },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const body = await res.json().catch(() => ({}));
      const available = new Set((body?.data || []).map((m) => m.id).filter(Boolean));
      const best = available.has(resolved.model)
        ? resolved.model
        : GROQ_FALLBACK_MODELS.find((m) => available.has(m)) || resolved.model;
      groqModelCache.set(cacheKey, { model: best, expiresAt: Date.now() + 15 * 60 * 1000 });
      return { ...resolved, model: best };
    }
  } catch {
    /* keep resolved fallback */
  }
  return resolved;
}

export async function generateStructuredJson({ settings, systemPrompt, userPrompt, userId = '', operation = 'agent_tailoring' }) {
  const resolved = resolveActiveProvider(settings);
  const startMs = Date.now();

  if (resolved.provider === 'gemini') {
    try {
      const out = await callGeminiJson({
        apiKey: resolved.apiKey,
        model: resolved.model,
        systemPrompt,
        userPrompt,
      });
      recordAiUsage({
        userId,
        provider: 'gemini',
        model: resolved.model,
        operation,
        status: 'success',
        promptTokens: out.usage.promptTokens,
        completionTokens: out.usage.completionTokens,
        totalTokens: out.usage.totalTokens,
        latencyMs: Date.now() - startMs,
      });
      return { providerUsed: `gemini:${resolved.model}`, data: out.data };
    } catch (err) {
      recordAiUsage({
        userId,
        provider: 'gemini',
        model: resolved.model,
        operation,
        status: 'failed',
        latencyMs: Date.now() - startMs,
        errorMessage: err?.message || 'Gemini failed',
      });
      throw err;
    }
  }
  if (resolved.provider === 'groq') {
    const candidates = [
      resolved.model,
      ...GROQ_FALLBACK_MODELS.filter((m) => m !== resolved.model),
    ];
    let lastError = null;
    for (const candidateModel of candidates) {
      const t0 = Date.now();
      try {
        const out = await callOpenAiCompatibleJson({
          endpoint: 'https://api.groq.com/openai/v1/chat/completions',
          providerLabel: 'Groq',
          apiKey: resolved.apiKey,
          model: candidateModel,
          systemPrompt,
          userPrompt,
        });
        recordAiUsage({
          userId,
          provider: 'groq',
          model: candidateModel,
          operation,
          status: 'success',
          promptTokens: out.usage.promptTokens,
          completionTokens: out.usage.completionTokens,
          totalTokens: out.usage.totalTokens,
          latencyMs: Date.now() - t0,
        });
        return { providerUsed: `groq:${candidateModel}`, data: out.data };
      } catch (error) {
        lastError = error;
        recordAiUsage({
          userId,
          provider: 'groq',
          model: candidateModel,
          operation,
          status: 'failed',
          latencyMs: Date.now() - t0,
          errorMessage: error?.message || 'Groq failed',
        });
        if (!/does not exist|do not have access|model.*not found/i.test(error?.message || '')) {
          throw error;
        }
      }
    }
    throw lastError || new Error('No accessible Groq chat model found for this API key.');
  }
  if (resolved.provider === 'openai') {
    try {
      const out = await callOpenAiCompatibleJson({
        endpoint: 'https://api.openai.com/v1/chat/completions',
        providerLabel: 'OpenAI',
        apiKey: resolved.apiKey,
        model: resolved.model,
        systemPrompt,
        userPrompt,
      });
      recordAiUsage({
        userId,
        provider: 'openai',
        model: resolved.model,
        operation,
        status: 'success',
        promptTokens: out.usage.promptTokens,
        completionTokens: out.usage.completionTokens,
        totalTokens: out.usage.totalTokens,
        latencyMs: Date.now() - startMs,
      });
      return { providerUsed: `openai:${resolved.model}`, data: out.data };
    } catch (err) {
      recordAiUsage({
        userId,
        provider: 'openai',
        model: resolved.model,
        operation,
        status: 'failed',
        latencyMs: Date.now() - startMs,
        errorMessage: err?.message || 'OpenAI failed',
      });
      throw err;
    }
  }
  recordAiUsage({
    userId,
    provider: 'local',
    model: 'local-rules',
    operation,
    status: 'success',
    latencyMs: Date.now() - startMs,
  });
  return { providerUsed: 'local-rules', data: null };
}

export async function extractResumeProfileWithLlm(rawText = '', { userId = '', settings = {} } = {}) {
  const text = String(rawText || '').trim().slice(0, 14000);
  if (text.length < 40) return { providerUsed: 'local-rules', data: null };
  const resolved = resolveActiveProvider(settings);
  if (resolved.provider === 'local') return { providerUsed: 'local-rules', data: null };

  const systemPrompt =
    'You are an exact resume parser. Extract ONLY factual information explicitly written in the resume text. Return strict JSON with keys: ' +
    '{"personal":{"name":"","role":"","email":"","phone":"","location":"","linkedin":"","github":"","portfolio":"","totalExperience":"","relevantExperience":"","currentCompany":""},' +
    '"summary":"","skills":[],"experience":[{"role":"","company":"","dates":"","location":"","bullets":[]}],"education":[{"degree":"","school":"","dates":""}],"projects":[{"name":"","description":""}],"certifications":[]}. ' +
    'If a field is missing from the resume, keep it as "" or []. NEVER invent companies, dates, degrees, URLs, or skills.';

  return generateStructuredJson({
    settings,
    systemPrompt,
    userPrompt: `Extract the candidate profile JSON from this resume text:\n\n${text}`,
    userId,
    operation: 'resume_parse',
  });
}
