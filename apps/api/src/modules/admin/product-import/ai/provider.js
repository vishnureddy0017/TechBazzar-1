import { aiExtractionResponseSchema } from '../schemas.js';

const DEFAULT_TIMEOUT_MS = 45000;

export function getAiConfig(env = process.env) {
  const explicitProvider = (env.AI_PROVIDER || '').trim().toLowerCase();
  const geminiKey = (env.GEMINI_API_KEY || '').trim();
  const openaiKey = (env.OPENAI_API_KEY || '').trim();

  let provider = null;
  if (explicitProvider === 'gemini' && geminiKey) {
    provider = 'gemini';
  } else if ((explicitProvider === 'openai' || explicitProvider === 'openai-compatible') && openaiKey) {
    provider = 'openai';
  } else if (!explicitProvider) {
    if (geminiKey) provider = 'gemini';
    else if (openaiKey) provider = 'openai';
  }

  if (!provider) {
    return {
      configured: false,
      provider: null,
      model: null,
      apiKey: null,
      baseUrl: null
    };
  }

  if (provider === 'gemini') {
    return {
      configured: true,
      provider: 'gemini',
      model: (env.AI_MODEL || env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
      apiKey: geminiKey,
      baseUrl: (env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '')
    };
  }

  return {
    configured: true,
    provider: 'openai',
    model: (env.AI_MODEL || env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
    apiKey: openaiKey,
    baseUrl: (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '')
  };
}

function stripMarkdownJsonFences(text) {
  if (typeof text !== 'string') return '';
  let trimmed = text.trim();
  if (trimmed.startsWith('```')) {
    trimmed = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  return trimmed.trim();
}

export function parseAndValidateAiJson(rawText) {
  const cleaned = stripMarkdownJsonFences(rawText);
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const error = new Error(`AI provider returned invalid JSON: ${err.message}`);
    error.code = 'AI_INVALID_JSON';
    throw error;
  }

  const result = aiExtractionResponseSchema.safeParse(parsed);
  if (!result.success) {
    const issue = result.error.issues?.[0];
    const error = new Error(`AI response failed schema validation: ${issue?.path?.join('.') || 'root'} - ${issue?.message || 'invalid shape'}`);
    error.code = 'AI_SCHEMA_INVALID';
    throw error;
  }

  return result.data;
}

async function callGemini({ config, systemPrompt, userPrompt, fetchImpl, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini API request failed with status ${response.status}`);
    }

    const json = await response.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('Gemini API returned an empty response');
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAi({ config, systemPrompt, userPrompt, fetchImpl, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `${config.baseUrl}/chat/completions`;
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI-compatible API request failed with status ${response.status}`);
    }

    const json = await response.json();
    const text = json?.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error('OpenAI-compatible API returned an empty response');
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export function createAiProvider({ env = process.env, fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const config = getAiConfig(env);

  return {
    isConfigured: () => config.configured,
    getMetadata: () => ({
      configured: config.configured,
      provider: config.provider,
      model: config.model
    }),
    async extractStructured({ systemPrompt, userPrompt }) {
      if (!config.configured) {
        const err = new Error('AI provider is not configured.');
        err.code = 'AI_NOT_CONFIGURED';
        throw err;
      }

      const rawText = config.provider === 'gemini'
        ? await callGemini({ config, systemPrompt, userPrompt, fetchImpl, timeoutMs })
        : await callOpenAi({ config, systemPrompt, userPrompt, fetchImpl, timeoutMs });

      return parseAndValidateAiJson(rawText);
    }
  };
}
