import { apiUrl } from './api-base';

function buildResponseError(message, status) {
  let errorMessage = message || 'Paraphrasing failed';
  let retryAfterSeconds;

  try {
    const parsed = JSON.parse(message);
    errorMessage = parsed?.message || errorMessage;
    retryAfterSeconds = parsed?.retryAfterSeconds;
  } catch {
    // Keep the raw text body when the server does not send JSON.
  }

  const error = new Error(errorMessage);
  error.status = status;
  if (typeof retryAfterSeconds === 'number') {
    error.retryAfterSeconds = retryAfterSeconds;
  }

  return error;
}

export async function fetchParaphraseMeta(signal) {
  const response = await fetch(apiUrl('/api/paraphrase/meta'), { signal });

  if (!response.ok) {
    throw new Error('Could not load paraphraser settings.');
  }

  return response.json();
}

export async function pingHealth(signal) {
  try {
    const response = await fetch(apiUrl('/api/health'), { signal });
    return response.ok;
  } catch {
    return false;
  }
}

export async function paraphraseStream(payload, { signal, onChunk } = {}) {
  const response = await fetch(apiUrl('/api/paraphrase'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal
  });

  if (!response.ok || !response.body) {
    const message = await response.text();
    throw buildResponseError(message, response.status);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult = null;

  const consumeLine = (line) => {
    if (!line.trim()) {
      return;
    }

    const parsed = JSON.parse(line);

    if (parsed.error) {
      throw new Error(parsed.error);
    }

    if (parsed.done) {
      finalResult = parsed;
    } else if (typeof onChunk === 'function') {
      onChunk(parsed);
    }
  };

  while (true) {
    const { value, done } = await reader.read();

    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      consumeLine(line);
    }
  }

  if (buffer.trim()) {
    consumeLine(buffer);
  }

  if (!finalResult) {
    throw new Error('The connection ended before the rewrite finished.');
  }

  return finalResult;
}

export async function paraphraseOnce(payload, { signal } = {}) {
  const response = await fetch(apiUrl('/api/paraphrase?stream=0'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal
  });

  if (!response.ok) {
    const message = await response.text();
    throw buildResponseError(message, response.status);
  }

  return response.json();
}

export async function fetchSentenceAlternatives(payload, { signal } = {}) {
  const response = await fetch(apiUrl('/api/paraphrase/alternatives'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal
  });

  if (!response.ok) {
    const message = await response.text();
    throw buildResponseError(message, response.status);
  }

  return response.json();
}
