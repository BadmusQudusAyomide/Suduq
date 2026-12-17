// Deterministic citation formatting — never delegated to the LLM, so citations
// are always exactly reproducible from the reference's stored fields.

export const SUPPORTED_STYLES = ['apa7', 'harvard', 'ieee', 'mla', 'chicago'];
export const FULLY_IMPLEMENTED_STYLES = ['apa7'];

function splitName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/);

  if (parts.length === 1) {
    return { given: '', family: parts[0] || '' };
  }

  const family = parts.pop();
  return { given: parts.join(' '), family };
}

function initials(given) {
  return given
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => `${part[0].toUpperCase()}.`)
    .join(' ');
}

function formatAuthorApa(fullName) {
  const { given, family } = splitName(fullName);
  return given ? `${family}, ${initials(given)}` : family;
}

function joinWithAmpersand(list) {
  if (list.length <= 1) {
    return list.join('');
  }

  return `${list.slice(0, -1).join(', ')}, & ${list[list.length - 1]}`;
}

function apa7InText(reference) {
  const authors = reference.authors || [];
  const year = reference.year || 'n.d.';

  if (!authors.length) {
    return `(${reference.title || 'Untitled'}, ${year})`;
  }

  const families = authors.map((name) => splitName(name).family);

  if (families.length === 1) {
    return `(${families[0]}, ${year})`;
  }

  if (families.length === 2) {
    return `(${families[0]} & ${families[1]}, ${year})`;
  }

  return `(${families[0]} et al., ${year})`;
}

function apa7Bibliography(reference) {
  const authors = reference.authors || [];
  const authorStr = authors.length ? joinWithAmpersand(authors.map(formatAuthorApa)) : reference.title;
  const year = reference.year ? `(${reference.year}).` : '(n.d.).';
  const title = reference.title ? `${reference.title}.` : '';
  const container = reference.containerTitle ? `${reference.containerTitle}.` : '';
  const url = reference.doi ? `https://doi.org/${reference.doi}` : reference.url || '';

  return [authorStr && `${authorStr}`, year, title, container, url].filter(Boolean).join(' ').trim();
}

const FORMATTERS = {
  apa7: { inText: apa7InText, bibliography: apa7Bibliography }
};

function notImplemented(style) {
  throw new Error(
    `The "${style}" citation style is not implemented yet. Only ${FULLY_IMPLEMENTED_STYLES.join(', ')} ` +
      'is fully supported right now; the reference data model and style list are ready for the rest.'
  );
}

export function formatInText(reference, style = 'apa7') {
  const formatter = FORMATTERS[style];

  if (!formatter) {
    notImplemented(style);
  }

  return formatter.inText(reference);
}

export function formatBibliographyEntry(reference, style = 'apa7') {
  const formatter = FORMATTERS[style];

  if (!formatter) {
    notImplemented(style);
  }

  return formatter.bibliography(reference);
}

export function formatBibliography(references, style = 'apa7') {
  return [...references]
    .sort((a, b) => (a.authors?.[0] || a.title || '').localeCompare(b.authors?.[0] || b.title || ''))
    .map((reference) => formatBibliographyEntry(reference, style));
}
