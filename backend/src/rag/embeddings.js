import { RAG_CONFIG } from './config.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function embeddingsAvailable() {
  return Boolean(RAG_CONFIG.embeddingProvider && RAG_CONFIG.embeddingKey);
}

function providerName() {
  return RAG_CONFIG.embeddingProvider.toLowerCase();
}

async function embedBatchOpenAI(texts) {
  const response = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RAG_CONFIG.embeddingKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: RAG_CONFIG.embeddingModel, input: texts, dimensions: RAG_CONFIG.embeddingDim })
  });
  if (!response.ok) {
    const retryAfter = Number(response.headers.get('retry-after'));
    const error = new Error(`Embedding provider returned ${response.status}.`);
    error.retryAfter = Number.isFinite(retryAfter) ? retryAfter * 1000 : null;
    throw error;
  }
  return (await response.json()).data.sort((a, b) => a.index - b.index).map((item) => item.embedding);
}

async function embedBatchGemini(texts, taskType) {
  const model = RAG_CONFIG.embeddingModel.replace(/^models\//, '');
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents`,
    {
      method: 'POST',
      headers: { 'x-goog-api-key': RAG_CONFIG.embeddingKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: texts.map((text) => ({
          model: `models/${model}`,
          content: { parts: [{ text }] },
          taskType,
          outputDimensionality: RAG_CONFIG.embeddingDim
        }))
      })
    }
  );
  if (!response.ok) {
    const retryAfter = Number(response.headers.get('retry-after'));
    const error = new Error(`Embedding provider returned ${response.status}.`);
    error.retryAfter = Number.isFinite(retryAfter) ? retryAfter * 1000 : null;
    throw error;
  }
  const data = await response.json();
  const embeddings = data.embeddings?.map((item) => item.values);
  if (!embeddings || embeddings.length !== texts.length || embeddings.some((item) => !Array.isArray(item))) {
    throw new Error('Gemini embedding provider returned an invalid response.');
  }
  if (embeddings.some((item) => item.length !== RAG_CONFIG.embeddingDim)) {
    throw new Error(`Gemini returned an unexpected embedding dimension; expected ${RAG_CONFIG.embeddingDim}.`);
  }
  return embeddings;
}

export async function embedTexts(texts, { taskType = 'RETRIEVAL_DOCUMENT' } = {}) {
  if (!embeddingsAvailable()) return null;
  const provider = providerName();
  const embedBatch = ['gemini', 'google', 'google-gemini'].includes(provider)
    ? (batch) => embedBatchGemini(batch, taskType)
    : provider === 'openai'
      ? embedBatchOpenAI
      : null;
  if (!embedBatch) throw new Error(`Unsupported embeddings provider: ${RAG_CONFIG.embeddingProvider}`);
  const output = [];
  const batchSize = Number(process.env.EMBEDDINGS_BATCH_SIZE) || 64;
  for (let start = 0; start < texts.length; start += batchSize) {
    const batch = texts.slice(start, start + batchSize);
    let lastError;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        output.push(...await embedBatch(batch));
        lastError = null;
        break;
      } catch (error) {
        lastError = error;
        await sleep(error.retryAfter || 500 * (2 ** attempt));
      }
    }
    if (lastError) throw lastError;
  }
  return output;
}

export function toPgVector(values) {
  return values ? `[${values.join(',')}]` : null;
}
