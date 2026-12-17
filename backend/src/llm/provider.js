const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MAX_RETRIES = 3;

export const MODEL_TIERS = {
  fast: process.env.LLM_MODEL_FAST || process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
  strong: process.env.LLM_MODEL_STRONG || process.env.GROQ_MODEL || 'openai/gpt-oss-120b'
};

function getFallbackModel() {
  return process.env.GROQ_FALLBACK_MODEL || 'openai/gpt-oss-20b';
}

function getApiKey() {
  return process.env.GROQ_API_KEY;
}

export function isConfigured() {
  return Boolean(getApiKey());
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callWithRetry(initialPayload, { signal, apiKey } = {}) {
  const key = apiKey || getApiKey();

  if (!key) {
    const error = new Error('The AI provider is not configured. Missing GROQ_API_KEY.');
    error.status = 500;
    throw error;
  }

  const fallbackModel = getFallbackModel();
  let payload = initialPayload;
  let usedFallback = false;
  let attempt = 0;

  while (true) {
    let response;

    try {
      response = await fetch(GROQ_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`
        },
        body: JSON.stringify(payload),
        signal
      });
    } catch (error) {
      if (error?.name === 'AbortError') {
        throw error;
      }
      if (attempt >= MAX_RETRIES) {
        throw new Error('Could not reach the AI service.');
      }
      await sleep(2 ** attempt * 500);
      attempt += 1;
      continue;
    }

    if (response.ok) {
      const data = await response.json();
      return { data, usedFallback };
    }

    const retryable = response.status === 429 || response.status >= 500;

    if (!retryable || attempt >= MAX_RETRIES) {
      let detail = '';
      try {
        const body = await response.json();
        detail = body?.error?.message || '';
      } catch {
        // Non-JSON error body, fall back to the generic message below.
      }
      const error = new Error(detail || `AI service returned status ${response.status}.`);
      error.status = response.status;
      throw error;
    }

    if (response.status === 429 && !usedFallback && payload.model !== fallbackModel) {
      payload = { ...payload, model: fallbackModel };
      usedFallback = true;
    }

    const retryAfterHeader = response.headers.get('retry-after');
    const retryAfterMs = retryAfterHeader ? Number(retryAfterHeader) * 1000 : NaN;
    const backoffMs = Number.isFinite(retryAfterMs) ? retryAfterMs : 2 ** attempt * 500;

    await sleep(backoffMs);
    attempt += 1;
  }
}

/**
 * Low-level chat completion call. Returns the raw assistant message plus
 * whether the 429 fallback model was used, so callers can track their own stats.
 */
export async function complete({
  model,
  messages,
  temperature = 0.7,
  maxTokens = 2048,
  tools,
  toolChoice,
  signal,
  apiKey
} = {}) {
  const payload = {
    model: model || MODEL_TIERS.fast,
    temperature,
    reasoning_effort: 'low',
    max_completion_tokens: maxTokens,
    messages
  };

  if (tools) {
    payload.tools = tools;
  }

  if (toolChoice) {
    payload.tool_choice = toolChoice;
  }

  const { data, usedFallback } = await callWithRetry(payload, { signal, apiKey });

  return {
    message: data?.choices?.[0]?.message,
    finishReason: data?.choices?.[0]?.finish_reason,
    usage: data?.usage,
    usedFallback
  };
}

/** Convenience wrapper for plain text-in, text-out completions (no tool calls). */
export async function completeText(args) {
  const { message, usedFallback } = await complete(args);
  const content = message?.content;

  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('The AI service returned an empty result.');
  }

  return { text: content.trim(), usedFallback };
}
