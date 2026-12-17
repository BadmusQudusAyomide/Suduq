// Shared with the paraphraser and the project agent's rewrite-selection tool:
// masks citations/numbers/URLs/code/quotes before sending text to the model,
// then verifies they all came back unchanged before trusting the rewrite.

export const PROTECTED_PATTERNS = [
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

export function maskProtectedSpans(text) {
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

export function restoreProtectedSpans(text, placeholders) {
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

export const PLACEHOLDER_INSTRUCTION =
  'The text may contain placeholder tokens that look like {{PH0}}, {{PH1}}, and so on. Copy every placeholder token exactly as written, including the braces and the number, without translating, modifying, splitting, or removing it.';
