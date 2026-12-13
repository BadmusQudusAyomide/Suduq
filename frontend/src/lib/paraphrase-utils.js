import { countText } from './text-utils';

const MAX_DIFF_CELLS = 4_000_000;

export function splitSentences(text) {
  const trimmed = text.trim();

  if (!trimmed) {
    return [];
  }

  return (trimmed.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || []).map((part) => part.trim()).filter(Boolean);
}

function countSyllables(word) {
  const normalized = word.toLowerCase().replace(/[^a-z]/g, '');

  if (!normalized) {
    return 1;
  }

  const matches = normalized.match(/[aeiouy]+/g);
  let count = matches ? matches.length : 1;

  if (normalized.endsWith('e') && count > 1) {
    count -= 1;
  }

  return Math.max(1, count);
}

export function computeReadability(text) {
  const { words: wordCount, sentences: sentenceCount } = countText(text);

  if (!wordCount || !sentenceCount) {
    return { score: 0, label: 'N/A' };
  }

  const words = text.trim().split(/\s+/).filter(Boolean);
  const syllables = words.reduce((sum, word) => sum + countSyllables(word), 0);
  const rawScore = 206.835 - 1.015 * (wordCount / sentenceCount) - 84.6 * (syllables / wordCount);
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  let label = 'Very difficult';
  if (score >= 90) label = 'Very easy';
  else if (score >= 70) label = 'Easy';
  else if (score >= 60) label = 'Fairly easy';
  else if (score >= 50) label = 'Standard';
  else if (score >= 30) label = 'Fairly difficult';

  return { score, label };
}

export function computeStats(text) {
  const { words, characters, sentences } = countText(text);
  const avgSentenceLength = sentences ? Math.round((words / sentences) * 10) / 10 : 0;

  return {
    words,
    characters,
    sentences,
    avgSentenceLength,
    readability: computeReadability(text)
  };
}

export function diffWords(oldText, newText) {
  const a = oldText.trim() ? oldText.trim().split(/\s+/) : [];
  const b = newText.trim() ? newText.trim().split(/\s+/) : [];
  const n = a.length;
  const m = b.length;

  if (n * m > MAX_DIFF_CELLS) {
    return null;
  }

  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));

  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const result = [];
  let i = 0;
  let j = 0;

  while (i < n && j < m) {
    if (a[i] === b[j]) {
      result.push({ type: 'equal', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'removed', text: a[i] });
      i += 1;
    } else {
      result.push({ type: 'added', text: b[j] });
      j += 1;
    }
  }

  while (i < n) {
    result.push({ type: 'removed', text: a[i] });
    i += 1;
  }

  while (j < m) {
    result.push({ type: 'added', text: b[j] });
    j += 1;
  }

  return result;
}
