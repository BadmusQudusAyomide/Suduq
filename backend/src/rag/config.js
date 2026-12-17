import { FREE_ACCESS_MODE, RAG_CONFIG } from '../billing/plans.js';

export { FREE_ACCESS_MODE, RAG_CONFIG };

export const ALLOWED_SOURCE_TYPES = new Map([
  ['application/pdf', 'pdf'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx'],
  ['text/plain', 'txt'],
  ['text/markdown', 'md']
]);

export function sourceLimitForPlan(planKey) {
  if (FREE_ACCESS_MODE) return RAG_CONFIG.paidLimit;
  return planKey && planKey !== 'free' ? RAG_CONFIG.paidLimit : RAG_CONFIG.freeLimit;
}
