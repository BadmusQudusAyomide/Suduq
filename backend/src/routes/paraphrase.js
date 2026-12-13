import { Router } from 'express';

const router = Router();

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MAX_WORDS = 5000;
const MAX_CHUNK_CHARS = 1500;
const MAX_RETRIES = 3;
const MAX_KEEP_WORDS = 30;
const CHUNK_DELAY_MS = 250;
const SAFE_CHUNK_TOKENS = 900;
const MAX_SENTENCE_CHARS = 1000;

const RATE_LIMIT_WINDOW_MS = (Number(process.env.PARAPHRASE_RATE_WINDOW_MIN) || 10) * 60 * 1000;
const RATE_LIMIT_MAX = Number(process.env.PARAPHRASE_RATE_LIMIT) || 20;
const ALT_RATE_LIMIT_MAX = Number(process.env.PARAPHRASE_ALT_RATE_LIMIT) || 40;
const RATE_LIMIT_CLEANUP_MS = 5 * 60 * 1000;
const rateLimitStore = new Map();

const MAX_CONCURRENT_JOBS = Number(process.env.PARAPHRASE_MAX_CONCURRENT) || 3;
let activeJobs = 0;

const stats = {
  startedAt: Date.now(),
  completedRewrites: 0,
  alternativeRequests: 0,
  fallbackUsed: 0,
  failures: 0,
  rateLimited: 0,
  busyRejections: 0
};

const VALID_MODES = ['standard', 'fluent', 'formal', 'simple', 'shorten', 'expand'];
const VALID_STRENGTHS = ['light', 'medium', 'heavy'];
const VALID_TONES = ['neutral', 'academic', 'casual', 'professional', 'creative'];

const modeInstructions = {
  standard: 'Rewrite the text with clearer phrasing while keeping the same tone and meaning.',
  fluent: 'Rewrite the text so it reads more naturally and fluently, smoothing over awkward phrasing.',
  formal: 'Rewrite the text in a more formal, professional register.',
  simple: 'Rewrite the text using simpler words and shorter sentences, as plainly as possible.',
  shorten: 'Rewrite the text to be noticeably more concise, cutting redundancy while keeping all key information.',
  expand: 'Rewrite the text with additional clarifying detail and elaboration, without padding or repeating yourself.'
};

const strengthInstructions = {
  light: 'Make only light, minimal changes to wording. Keep sentence structure and order mostly intact.',
  medium: 'Make moderate changes to wording and sentence structure where it improves the writing.',
  heavy: 'Make substantial changes to wording, sentence structure, and paragraph flow, while keeping the meaning intact.'
};

const toneInstructions = {
  neutral: 'Keep a neutral, balanced tone.',
  academic: 'Use an academic tone: precise, measured, and free of casual language or contractions.',
  casual: 'Use a casual, conversational tone, as if talking to a friend.',
  professional: 'Use a professional, business-appropriate tone.',
  creative: 'Use a more creative, expressive tone where it fits, without changing the facts.'
};

const fewShotExamples = {
  standard: [
    ['The meeting was postponed because the manager was sick.', 'Because the manager fell ill, the team pushed the meeting back.'],
    ['We need more data before we can decide.', 'A decision will need more data first.']
  ],
  fluent: [
    ['He very quickly ran to the the store to buy some, some milk.', 'He hurried to the store for milk.'],
    ['The project it was finished on time and under under budget.', 'The project finished on time and under budget.']
  ],
  formal: [
    ["We can't finish this by Friday.", 'This cannot be completed by Friday.'],
    ['Thanks for getting back to me so fast.', 'Thank you for your prompt response.']
  ],
  simple: [
    ['The organization implemented a comprehensive strategy to mitigate operational risks.', 'The company made a plan to lower its risks.'],
    ['Utilize the provided documentation to ascertain the correct procedure.', 'Use the guide to find the right steps.']
  ],
  shorten: [
    [
      'In order to be able to complete the task, it is necessary for us to gather all of the required materials first.',
      'To finish the task, gather the materials first.'
    ],
    ['Due to the fact that it was raining, the event was cancelled.', 'The event was cancelled because of rain.']
  ],
  expand: [
    ['The cat sat on the mat.', 'The small cat settled quietly onto the worn mat, looking content in the afternoon light.'],
    ['She finished the report.', 'She finished the report, reviewing every section twice before sending it to the team.']
  ]
};

function checkRateLimit(key, max, windowMs) {
  const now = Date.now();
  const entry = rateLimitStore.get(key);

  if (!entry || now > entry.resetAt) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (entry.count >= max) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }

  entry.count += 1;
  return { allowed: true };
}

setInterval(() => {
  const now = Date.now();

  for (const [key, entry] of rateLimitStore) {
    if (now > entry.resetAt) {
      rateLimitStore.delete(key);
    }
  }
}, RATE_LIMIT_CLEANUP_MS).unref();

function acquireSlot() {
  if (activeJobs >= MAX_CONCURRENT_JOBS) {
    return false;
  }

  activeJobs += 1;
  return true;
}

function releaseSlot() {
  activeJobs = Math.max(0, activeJobs - 1);
}

function countWords(text) {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
}

function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildSystemPrompt(mode, strength, tone, keepWords) {
  const parts = [
    'You are a careful paraphrasing assistant.',
    modeInstructions[mode],
    strengthInstructions[strength],
    toneInstructions[tone],
    'Preserve the original meaning. Never add new facts, claims, or numbers that are not in the source text.',
    'Preserve all facts, numbers, names, citations (such as (Author, 2020) or [1]), technical terms, and any code exactly as given.',
    'Keep the original language of the text.',
    'Vary sentence length and structure naturally, mixing short and long sentences.',
    'Avoid filler transitions and stacked connectors like "moreover", "furthermore", and "in conclusion". Avoid generic, templated phrasing.',
    'The text may contain placeholder tokens that look like {{PH0}}, {{PH1}}, and so on. Copy every placeholder token exactly as written, including the braces and the number, without translating, modifying, splitting, or removing it.'
  ];

  if (keepWords.length) {
    parts.push(`Keep these exact terms unchanged wherever they appear, in the same form: ${keepWords.join(', ')}.`);
  }

  parts.push('Output ONLY the rewritten text. Do not include any preface, explanation, labels, or commentary.');

  return parts.join(' ');
}

function buildBaseMessages(mode, strength, tone, keepWords) {
  const messages = [{ role: 'system', content: buildSystemPrompt(mode, strength, tone, keepWords) }];

  for (const [example, rewritten] of fewShotExamples[mode] || []) {
    messages.push({ role: 'user', content: example });
    messages.push({ role: 'assistant', content: rewritten });
  }

  return messages;
}

const PROTECTED_PATTERNS = [
  /\[[0-9]{1,3}\]/g,
  /\([A-Z][\w.&'-]*(?:\s+(?:et al\.|&|and)\s+[A-Z][\w.&'-]*)*,\s*\d{4}[a-z]?\)/g,
  /\b[A-Z][a-z]+ \(\d{4}\)/g,
  /https?:\/\/[^\s)]+/g,
  /`[^`\n]+`/g,
  /"[^"\n]{1,200}"/g,
  /\d+(?:\.\d+)?\s?%/g,
  /\d+(?:\.\d+)?\s?(?:kg|g|mg|km\/h|km|m|cm|mm|ft|in|lbs?|mph|kph|hz|khz|mhz|ghz|ms|sec|secs|min|mins|hrs?|°c|°f|gb|mb|kb|tb)\b/gi,
  /\b\d{1,3}(?:,\d{3})+\b/g
];

function maskProtectedSpans(text) {
  const placeholders = [];
  let result = text;

  for (const pattern of PROTECTED_PATTERNS) {
    result = result.replace(pattern, (match) => {
      const token = `{{PH${placeholders.length}}}`;
      placeholders.push({ token, value: match });
      return token;
    });
  }

  return { masked: result, placeholders };
}

function restoreProtectedSpans(text, placeholders) {
  let result = text;
  let missing = false;

  for (const { token, value } of placeholders) {
    if (result.includes(token)) {
      result = result.split(token).join(value);
    } else {
      missing = true;
    }
  }

  return { text: result, missing };
}

async function callGroqWithRetry(initialPayload, apiKey, signal) {
  const fallbackModel = process.env.GROQ_FALLBACK_MODEL || 'openai/gpt-oss-20b';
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
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify(payload),
        signal
      });
    } catch (error) {
      if (error?.name === 'AbortError') {
        throw error;
      }
      if (attempt >= MAX_RETRIES) {
        throw new Error('Could not reach the paraphrasing service.');
      }
      await sleep(2 ** attempt * 500);
      attempt += 1;
      continue;
    }

    if (response.ok) {
      return response.json();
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
      throw new Error(detail || `Paraphrasing service returned status ${response.status}.`);
    }

    if (response.status === 429 && !usedFallback && payload.model !== fallbackModel) {
      payload = { ...payload, model: fallbackModel };
      usedFallback = true;
      stats.fallbackUsed += 1;
    }

    const retryAfterHeader = response.headers.get('retry-after');
    const retryAfterMs = retryAfterHeader ? Number(retryAfterHeader) * 1000 : NaN;
    const backoffMs = Number.isFinite(retryAfterMs) ? retryAfterMs : 2 ** attempt * 500;

    await sleep(backoffMs);
    attempt += 1;
  }
}

async function rewriteWithModel(messages, temperature, apiKey, signal) {
  const data = await callGroqWithRetry(
    {
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      temperature,
      reasoning_effort: 'low',
      max_completion_tokens: 2048,
      messages
    },
    apiKey,
    signal
  );

  const content = data?.choices?.[0]?.message?.content;

  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('The paraphrasing service returned an empty result.');
  }

  return content.trim();
}

async function rewriteChunkSafely(chunkText, baseMessages, temperature, apiKey, signal) {
  const { masked, placeholders } = maskProtectedSpans(chunkText);
  const messages = [...baseMessages, { role: 'user', content: masked }];

  if (!placeholders.length) {
    const rewritten = await rewriteWithModel(messages, temperature, apiKey, signal);
    return { text: rewritten, flagged: false };
  }

  let rewritten = await rewriteWithModel(messages, temperature, apiKey, signal);
  let { text: restored, missing } = restoreProtectedSpans(rewritten, placeholders);

  if (missing) {
    const stricterMessages = [...messages];
    stricterMessages[0] = {
      role: 'system',
      content: `${baseMessages[0].content} It is critical that every placeholder token such as {{PH0}} appears in your output exactly once, unchanged.`
    };

    try {
      rewritten = await rewriteWithModel(stricterMessages, Math.max(0.2, temperature - 0.2), apiKey, signal);
      ({ text: restored, missing } = restoreProtectedSpans(rewritten, placeholders));
    } catch {
      missing = true;
    }
  }

  if (missing) {
    return { text: chunkText, flagged: true };
  }

  return { text: restored, flagged: false };
}

function buildChunks(text, maxLen = MAX_CHUNK_CHARS) {
  const parts = text.split(/(\n{2,})/);
  const units = [];

  for (let i = 0; i < parts.length; i += 2) {
    units.push({ text: parts[i], trailing: parts[i + 1] || '' });
  }

  const chunks = [];
  let current = [];
  let currentLen = 0;

  for (const unit of units) {
    if (current.length && currentLen + unit.text.length > maxLen) {
      chunks.push(current);
      current = [];
      currentLen = 0;
    }

    current.push(unit);
    currentLen += unit.text.length;
  }

  if (current.length) {
    chunks.push(current);
  }

  return chunks.map((unitsInChunk) => ({
    text: unitsInChunk.map((unit) => unit.text).join('\n\n'),
    trailing: unitsInChunk[unitsInChunk.length - 1].trailing
  }));
}

function splitBySafeBudget(text, maxChars) {
  if (text.length <= maxChars) {
    return [text];
  }

  const mid = Math.floor(text.length / 2);
  let splitAt = text.lastIndexOf(' ', mid);

  if (splitAt <= 0) {
    splitAt = mid;
  }

  const first = text.slice(0, splitAt).trim();
  const second = text.slice(splitAt).trim();

  if (!first || !second) {
    return [text];
  }

  return [...splitBySafeBudget(first, maxChars), ...splitBySafeBudget(second, maxChars)];
}

function applyTokenBudget(chunks, baseMessages) {
  const overheadTokens = estimateTokens(JSON.stringify(baseMessages));
  const safeChunkChars = Math.max(200, (SAFE_CHUNK_TOKENS - overheadTokens) * 4);

  return chunks.flatMap((chunk) => {
    const pieces = splitBySafeBudget(chunk.text, safeChunkChars);

    return pieces.map((piece, index) => ({
      text: piece,
      trailing: index === pieces.length - 1 ? chunk.trailing : ''
    }));
  });
}

function sanitizeKeepWords(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  const cleaned = value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item && item.length <= 60);

  return [...new Set(cleaned)].slice(0, MAX_KEEP_WORDS);
}

router.get('/meta', (req, res) => {
  res.json({
    configured: Boolean(process.env.GROQ_API_KEY),
    modes: VALID_MODES,
    tones: VALID_TONES,
    strengths: VALID_STRENGTHS,
    limits: {
      maxWords: MAX_WORDS,
      maxKeepWords: MAX_KEEP_WORDS,
      rateLimit: {
        max: RATE_LIMIT_MAX,
        altMax: ALT_RATE_LIMIT_MAX,
        windowMinutes: RATE_LIMIT_WINDOW_MS / 60000
      }
    }
  });
});

router.get('/stats', (_req, res) => {
  res.json({
    uptimeSeconds: Math.round((Date.now() - stats.startedAt) / 1000),
    activeJobs,
    maxConcurrentJobs: MAX_CONCURRENT_JOBS,
    rateLimitEntries: rateLimitStore.size,
    completedRewrites: stats.completedRewrites,
    alternativeRequests: stats.alternativeRequests,
    fallbackUsed: stats.fallbackUsed,
    failures: stats.failures,
    rateLimited: stats.rateLimited,
    busyRejections: stats.busyRejections
  });
});

router.post('/', async (req, res) => {
  const rateResult = checkRateLimit(`rw:${req.ip}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS);

  if (!rateResult.allowed) {
    stats.rateLimited += 1;
    res.setHeader('Retry-After', String(rateResult.retryAfterSeconds));
    return res.status(429).json({
      message: 'Too many paraphrase requests. Please wait a few minutes and try again.',
      retryAfterSeconds: rateResult.retryAfterSeconds
    });
  }

  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    return res.status(500).json({ message: 'Paraphrasing is not configured on the server. Missing GROQ_API_KEY.' });
  }

  const { text, mode = 'standard', strength = 'medium', tone = 'neutral', keepWords } = req.body || {};
  const wantsStream = req.query.stream !== '0';

  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ message: 'Text is required.' });
  }

  if (!VALID_MODES.includes(mode)) {
    return res.status(400).json({ message: 'Invalid mode.' });
  }

  if (!VALID_STRENGTHS.includes(strength)) {
    return res.status(400).json({ message: 'Invalid strength.' });
  }

  if (!VALID_TONES.includes(tone)) {
    return res.status(400).json({ message: 'Invalid tone.' });
  }

  if (countWords(text) > MAX_WORDS) {
    return res.status(400).json({ message: `Text is too long. Please keep it under ${MAX_WORDS} words.` });
  }

  if (!acquireSlot()) {
    stats.busyRejections += 1;
    res.setHeader('Retry-After', '5');
    return res.status(503).json({
      message: 'The paraphraser is busy right now. Please try again in a moment.',
      retryAfterSeconds: 5
    });
  }

  const cleanKeepWords = sanitizeKeepWords(keepWords);
  const controller = new AbortController();
  let aborted = false;

  res.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
      controller.abort();
    }
  });

  const baseMessages = buildBaseMessages(mode, strength, tone, cleanKeepWords);
  const chunks = applyTokenBudget(buildChunks(text), baseMessages);
  const temperature = strength === 'light' ? 0.3 : 0.7;

  if (wantsStream) {
    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson');
    res.setHeader('Cache-Control', 'no-cache');
  }

  const rewrittenChunks = [];
  const flaggedChunks = [];

  try {
    for (let i = 0; i < chunks.length; i += 1) {
      if (aborted) {
        break;
      }

      const chunk = chunks[i];
      const { text: chunkOutput, flagged } = await rewriteChunkSafely(
        chunk.text,
        baseMessages,
        temperature,
        apiKey,
        controller.signal
      );

      const finalChunkText = chunkOutput + chunk.trailing;
      rewrittenChunks.push(finalChunkText);

      if (flagged) {
        flaggedChunks.push(i + 1);
      }

      if (wantsStream && !aborted) {
        res.write(
          `${JSON.stringify({ chunk: i + 1, total: chunks.length, text: finalChunkText, flagged })}\n`
        );
      }

      if (i < chunks.length - 1 && !aborted) {
        await sleep(CHUNK_DELAY_MS);
      }
    }

    if (aborted) {
      return res.end();
    }

    const output = rewrittenChunks.join('');
    stats.completedRewrites += 1;

    if (wantsStream) {
      res.write(`${JSON.stringify({ done: true, output, chunks: chunks.length, flaggedChunks })}\n`);
      return res.end();
    }

    return res.json({ output, chunks: chunks.length, flaggedChunks });
  } catch (error) {
    if (error?.name === 'AbortError' || aborted) {
      return res.end();
    }

    stats.failures += 1;
    console.error('Paraphrase request failed:', error.message);

    if (wantsStream && res.headersSent) {
      res.write(`${JSON.stringify({ error: 'Paraphrasing failed. Please try again shortly.' })}\n`);
      return res.end();
    }

    return res.status(502).json({ message: 'Paraphrasing failed. Please try again shortly.' });
  } finally {
    releaseSlot();
  }
});

router.post('/alternatives', async (req, res) => {
  const rateResult = checkRateLimit(`alt:${req.ip}`, ALT_RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS);

  if (!rateResult.allowed) {
    stats.rateLimited += 1;
    res.setHeader('Retry-After', String(rateResult.retryAfterSeconds));
    return res.status(429).json({
      message: 'Too many alternative requests. Please wait a few minutes and try again.',
      retryAfterSeconds: rateResult.retryAfterSeconds
    });
  }

  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    return res.status(500).json({ message: 'Paraphrasing is not configured on the server. Missing GROQ_API_KEY.' });
  }

  const { sentence, mode = 'standard', tone = 'neutral' } = req.body || {};

  if (typeof sentence !== 'string' || !sentence.trim()) {
    return res.status(400).json({ message: 'A sentence is required.' });
  }

  if (sentence.length > MAX_SENTENCE_CHARS) {
    return res.status(400).json({ message: 'That sentence is too long for alternatives.' });
  }

  if (!VALID_MODES.includes(mode)) {
    return res.status(400).json({ message: 'Invalid mode.' });
  }

  if (!VALID_TONES.includes(tone)) {
    return res.status(400).json({ message: 'Invalid tone.' });
  }

  if (!acquireSlot()) {
    stats.busyRejections += 1;
    res.setHeader('Retry-After', '5');
    return res.status(503).json({
      message: 'The paraphraser is busy right now. Please try again in a moment.',
      retryAfterSeconds: 5
    });
  }

  try {
    const baseMessages = buildBaseMessages(mode, 'heavy', tone, []);
    const results = await Promise.allSettled(
      [0, 1, 2].map(() => rewriteChunkSafely(sentence, baseMessages, 0.9, apiKey, undefined))
    );

    const alternatives = [
      ...new Set(
        results
          .filter((result) => result.status === 'fulfilled')
          .map((result) => result.value.text)
          .filter(Boolean)
      )
    ];

    if (!alternatives.length) {
      throw new Error('No alternatives were generated.');
    }

    stats.alternativeRequests += 1;
    return res.json({ alternatives });
  } catch (error) {
    stats.failures += 1;
    console.error('Paraphrase alternatives failed:', error.message);
    return res.status(502).json({ message: 'Could not generate alternatives right now.' });
  } finally {
    releaseSlot();
  }
});

export default router;
