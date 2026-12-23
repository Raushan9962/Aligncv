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

export function resolveActiveProvider(settings = {}) {
  const pref = settings.provider || 'auto';
  const geminiKey = process.env.GEMINI_API_KEY || settings.geminiApiKey || '';
  const groqKey = process.env.GROQ_API_KEY || settings.groqApiKey || '';
  const openaiKey = process.env.OPENAI_API_KEY || settings.openaiApiKey || '';

  const geminiModel = process.env.GEMINI_MODEL || settings.model || 'gemini-2.5-flash';
  const groqModel = process.env.GROQ_MODEL || settings.model || 'openai/gpt-oss-120b';
  const openaiModel = process.env.OPENAI_MODEL || settings.model || 'gpt-4o-mini';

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

  if (geminiKey) return { provider: 'gemini', apiKey: geminiKey, model: geminiModel };
  if (groqKey) return { provider: 'groq', apiKey: groqKey, model: groqModel };
  if (openaiKey) return { provider: 'openai', apiKey: openaiKey, model: openaiModel };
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
  return JSON.parse(stripJsonFences(text));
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
  return JSON.parse(stripJsonFences(text));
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

export async function generateStructuredJson({ settings, systemPrompt, userPrompt }) {
  const resolved = resolveActiveProvider(settings);
  if (resolved.provider === 'gemini') {
    const data = await callGeminiJson({
      apiKey: resolved.apiKey,
      model: resolved.model,
      systemPrompt,
      userPrompt,
    });
    return { providerUsed: `gemini:${resolved.model}`, data };
  }
  if (resolved.provider === 'groq') {
    const candidates = [
      resolved.model,
      ...GROQ_FALLBACK_MODELS.filter((m) => m !== resolved.model),
    ];
    let lastError = null;
    for (const candidateModel of candidates) {
      try {
        const data = await callOpenAiCompatibleJson({
          endpoint: 'https://api.groq.com/openai/v1/chat/completions',
          providerLabel: 'Groq',
          apiKey: resolved.apiKey,
          model: candidateModel,
          systemPrompt,
          userPrompt,
        });
        return { providerUsed: `groq:${candidateModel}`, data };
      } catch (error) {
        lastError = error;
        if (!/does not exist|do not have access|model.*not found/i.test(error?.message || '')) {
          throw error;
        }
      }
    }
    throw lastError || new Error('No accessible Groq chat model found for this API key.');
  }
  if (resolved.provider === 'openai') {
    const data = await callOpenAiCompatibleJson({
      endpoint: 'https://api.openai.com/v1/chat/completions',
      providerLabel: 'OpenAI',
      apiKey: resolved.apiKey,
      model: resolved.model,
      systemPrompt,
      userPrompt,
    });
    return { providerUsed: `openai:${resolved.model}`, data };
  }
  return { providerUsed: 'local-rules', data: null };
}
