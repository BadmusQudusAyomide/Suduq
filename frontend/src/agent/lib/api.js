import { apiUrl } from '../../lib/api-base';

class ApiError extends Error {
  constructor(message, status, retryAfterSeconds) {
    super(message);
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function request(path, options = {}) {
  const response = await fetch(apiUrl(path), {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });

  if (!response.ok) {
    let body = {};
    try {
      body = await response.json();
    } catch {
      // Non-JSON error body.
    }
    throw new ApiError(body.message || `Request failed with status ${response.status}.`, response.status, body.retryAfterSeconds);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

export const agentApi = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined }),
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (path) => request(path, { method: 'DELETE' })
};

export async function uploadSources(projectId, files) {
  const form = new FormData();
  [...files].forEach((file) => form.append('files', file));
  const response = await fetch(apiUrl(`/api/agent/projects/${projectId}/sources/upload`), { method: 'POST', credentials: 'include', body: form });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(body.message || 'Source upload failed.', response.status);
  }
  return response.json();
}

export async function importProject(file, metadata) {
  const form = new FormData();
  form.append('file', file);
  form.append('metadata', JSON.stringify(metadata));
  const response = await fetch(apiUrl('/api/agent/projects/import'), { method: 'POST', credentials: 'include', body: form });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(body.message || 'Project import failed.', response.status);
  }
  return response.json();
}

export async function downloadProjectDocx(projectId) {
  const response = await fetch(apiUrl(`/api/agent/projects/${projectId}/export/docx`), { credentials: 'include' });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(body.message || 'Could not build the document.', response.status);
  }
  return { blob: await response.blob(), fileName: response.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/)?.[1] || 'suduq-project.docx' };
}

/** Streams NDJSON (used for the agent chat endpoint). */
export async function streamAgentChat(projectId, payload, { signal, onEvent } = {}) {
  const response = await fetch(apiUrl(`/api/agent/projects/${projectId}/agent`), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal
  });

  if (!response.ok || !response.body) {
    let body = {};
    try {
      body = await response.json();
    } catch {
      // ignore
    }
    throw new ApiError(body.message || 'The agent request failed.', response.status, body.retryAfterSeconds);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let final = null;

  const consume = (line) => {
    if (!line.trim()) return;
    const parsed = JSON.parse(line);
    if (parsed.type === 'final') {
      final = parsed;
    } else if (parsed.type === 'error') {
      throw new ApiError(parsed.message, 502);
    } else {
      onEvent?.(parsed);
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) consume(line);
  }

  if (buffer.trim()) consume(buffer);

  if (!final) {
    throw new ApiError('The connection ended before the agent finished.', 502);
  }

  return final;
}

export { ApiError };
