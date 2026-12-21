function stripJsonFences(raw = '') {
  const trimmed = String(raw || '').trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function resolveActiveProvider(settings = {}) {
  const pref = settings.provider || 'auto';
  const geminiKey = settings.geminiApiKey || process.env.GEMINI_API_KEY || '';
  const openaiKey = settings.openaiApiKey || process.env.OPENAI_API_KEY || '';

  if (pref === 'local') return { provider: 'local', apiKey: '', model: '' };
  if (pref === 'gemini') {
    return geminiKey
      ? { provider: 'gemini', apiKey: geminiKey, model: settings.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash' }
      : { provider: 'local', apiKey: '', model: '' };
  }
  if (pref === 'openai') {
    return openaiKey
      ? { provider: 'openai', apiKey: openaiKey, model: settings.model || process.env.OPENAI_MODEL || 'gpt-4o-mini' }
      : { provider: 'local', apiKey: '', model: '' };
  }

  if (geminiKey) {
    return { provider: 'gemini', apiKey: geminiKey, model: settings.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash' };
  }
  if (openaiKey) {
    return { provider: 'openai', apiKey: openaiKey, model: settings.model || process.env.OPENAI_MODEL || 'gpt-4o-mini' };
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
  return JSON.parse(stripJsonFences(text));
}

async function callOpenAiJson({ apiKey, model, systemPrompt, userPrompt }) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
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
    throw new Error(body?.error?.message || `OpenAI API failed (${response.status})`);
  }
  const text = body?.choices?.[0]?.message?.content || '';
  return JSON.parse(stripJsonFences(text));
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
  if (resolved.provider === 'openai') {
    const data = await callOpenAiJson({
      apiKey: resolved.apiKey,
      model: resolved.model,
      systemPrompt,
      userPrompt,
    });
    return { providerUsed: `openai:${resolved.model}`, data };
  }
  return { providerUsed: 'local-rules', data: null };
}
