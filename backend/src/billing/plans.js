// Single source of truth for pricing and credit costs.
// Change prices/costs here (or via env overrides below) without touching route code.

function envInt(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) ? value : fallback;
}

export const FREE_ACCESS_MODE = process.env.FREE_ACCESS_MODE === 'true';

export const PLANS = {
  free: {
    key: 'free',
    label: 'Free',
    priceNgn: 0,
    priceUsd: 0,
    billingPeriod: null,
    monthlyCredits: envInt('PLAN_FREE_CREDITS', 30),
    maxActiveProjects: 1,
    exportFooter: true,
    features: ['1 active project', 'Basic rewrites and outline help', 'References with low search limits', 'Exports include a small Suduq footer']
  },
  pro_monthly: {
    key: 'pro_monthly',
    label: 'Student Pro (monthly)',
    priceNgn: envInt('PLAN_PRO_MONTHLY_NGN', 2500),
    priceUsd: envInt('PLAN_PRO_MONTHLY_USD', 3),
    billingPeriod: 'monthly',
    monthlyCredits: envInt('PLAN_PRO_MONTHLY_CREDITS', 600),
    maxActiveProjects: null,
    exportFooter: false,
    features: ['Unlimited projects', 'Full chapter review and consistency checks', 'Viva prep and defense studio', 'DOCX/PDF export without footer', 'Version history', 'Priority model']
  },
  semester_pass: {
    key: 'semester_pass',
    label: 'Semester Pass (one-time, ~4 months)',
    priceNgn: envInt('PLAN_SEMESTER_NGN', 7000),
    priceUsd: envInt('PLAN_SEMESTER_USD', 8),
    billingPeriod: 'one_time_120_days',
    monthlyCredits: envInt('PLAN_SEMESTER_CREDITS', 2400),
    maxActiveProjects: null,
    exportFooter: false,
    features: ['Everything in Pro for ~4 months', 'One payment, no renewal to remember']
  }
};

export const CREDIT_PACKS = {
  small: {
    key: 'small',
    label: 'Small top-up',
    priceNgn: envInt('PACK_SMALL_NGN', 1000),
    priceUsd: envInt('PACK_SMALL_USD', 2),
    credits: envInt('PACK_SMALL_CREDITS', 200)
  },
  large: {
    key: 'large',
    label: 'Large top-up',
    priceNgn: envInt('PACK_LARGE_NGN', 3500),
    priceUsd: envInt('PACK_LARGE_USD', 5),
    credits: envInt('PACK_LARGE_CREDITS', 900)
  }
};

// Credit cost per agent action. Keep in one place so the UI's "what will this cost" hint
// and the server-side charge always agree.
export const CREDIT_COSTS = {
  rewrite_selection: envInt('CREDIT_COST_REWRITE', 1),
  sentence_alternatives: envInt('CREDIT_COST_ALTERNATIVES', 1),
  continue_section: envInt('CREDIT_COST_CONTINUE', 2),
  inline_comment_pass: envInt('CREDIT_COST_COMMENT_PASS', 3),
  chapter_review: envInt('CREDIT_COST_CHAPTER_REVIEW', 10),
  consistency_check: envInt('CREDIT_COST_CONSISTENCY', 15),
  abstract_generate: envInt('CREDIT_COST_ABSTRACT', 3),
  outline_generate: envInt('CREDIT_COST_OUTLINE', 3),
  coach_turn: envInt('CREDIT_COST_COACH_TURN', 1),
  timeline_plan: envInt('CREDIT_COST_TIMELINE', 2),
  viva_turn: envInt('CREDIT_COST_VIVA_TURN', 2),
  viva_questions: envInt('CREDIT_COST_VIVA_QUESTIONS', 5),
  defense_slides: envInt('CREDIT_COST_DEFENSE_SLIDES', 5),
  reference_verify: envInt('CREDIT_COST_REFERENCE_VERIFY', 0),
  chat_message: envInt('CREDIT_COST_CHAT', 1),
  source_answer: envInt('CREDIT_COST_SOURCE_ANSWER', 2),
  source_summary: envInt('CREDIT_COST_SOURCE_SUMMARY', 3),
  source_compare: envInt('CREDIT_COST_SOURCE_COMPARE', 3),
  source_claim_check: envInt('CREDIT_COST_SOURCE_CLAIM_CHECK', 2)
};

export const RAG_CONFIG = {
  embeddingProvider: process.env.EMBEDDINGS_PROVIDER || '',
  embeddingKey: process.env.EMBEDDINGS_API_KEY ||
    (['gemini', 'google', 'google-gemini'].includes((process.env.EMBEDDINGS_PROVIDER || '').toLowerCase())
      ? (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '')
      : ''),
  embeddingModel: process.env.EMBEDDINGS_MODEL || 'text-embedding-3-small',
  embeddingDim: envInt('EMBEDDINGS_DIM', 1536),
  maxUploadBytes: envInt('RAG_MAX_UPLOAD_BYTES', 15 * 1024 * 1024),
  maxPages: envInt('RAG_MAX_PAGES', 300),
  chunkTokens: envInt('RAG_CHUNK_TOKENS', 650),
  chunkOverlap: envInt('RAG_CHUNK_OVERLAP', 80),
  topK: envInt('RAG_TOP_K', 8),
  relevanceThreshold: Number(process.env.RAG_RELEVANCE_THRESHOLD) || 0.08,
  freeLimit: envInt('RAG_FREE_SOURCE_LIMIT', 5),
  paidLimit: envInt('RAG_PAID_SOURCE_LIMIT', 100)
};

export function getPlan(planKey) {
  return PLANS[planKey] || PLANS.free;
}

export function getCreditCost(action) {
  if (!(action in CREDIT_COSTS)) {
    throw new Error(`Unknown credit action: ${action}`);
  }

  return CREDIT_COSTS[action];
}

export const DAILY_HARD_CAP_PER_USER = envInt('CREDIT_DAILY_CAP_PER_USER', 200);
export const GLOBAL_DAILY_SPEND_CAP = envInt('CREDIT_GLOBAL_DAILY_CAP', 20000);
