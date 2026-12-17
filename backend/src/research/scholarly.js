// Free, keyless scholarly metadata lookups. Used to verify references so the
// agent only ever cites sources that are confirmed to exist.

const CROSSREF_API = 'https://api.crossref.org/works';
const OPENALEX_API = 'https://api.openalex.org/works';
const UNPAYWALL_API = 'https://api.unpaywall.org/v2';

function contactEmail() {
  return process.env.SCHOLARLY_CONTACT_EMAIL || 'contact@suduq.app';
}

function normalizeDoi(value) {
  return String(value || '')
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:/i, '');
}

function mapCrossrefWork(work) {
  return {
    doi: work.DOI,
    title: Array.isArray(work.title) ? work.title[0] : work.title,
    authors: (work.author || []).map((a) => [a.given, a.family].filter(Boolean).join(' ')).filter(Boolean),
    year: work['published-print']?.['date-parts']?.[0]?.[0] || work['published-online']?.['date-parts']?.[0]?.[0] || null,
    containerTitle: Array.isArray(work['container-title']) ? work['container-title'][0] : work['container-title'],
    url: work.URL,
    source: 'crossref'
  };
}

function mapOpenAlexWork(work) {
  return {
    doi: work.doi ? normalizeDoi(work.doi) : null,
    title: work.title,
    authors: (work.authorships || []).map((a) => a.author?.display_name).filter(Boolean),
    year: work.publication_year || null,
    containerTitle: work.host_venue?.display_name || work.primary_location?.source?.display_name || null,
    url: work.doi || work.id,
    source: 'openalex'
  };
}

/** Verify a single DOI exists. Returns { verified: false } rather than throwing on a 404. */
export async function verifyByDoi(doi) {
  const normalized = normalizeDoi(doi);

  if (!normalized) {
    return { verified: false, reason: 'No DOI provided.' };
  }

  try {
    const response = await fetch(`${CROSSREF_API}/${encodeURIComponent(normalized)}`, {
      headers: { 'User-Agent': `SuduqProjectAgent/1.0 (mailto:${contactEmail()})` }
    });

    if (response.status === 404) {
      return { verified: false, reason: 'No work found for this DOI.' };
    }

    if (!response.ok) {
      return { verified: false, reason: `Crossref returned status ${response.status}.` };
    }

    const body = await response.json();
    return { verified: true, reference: mapCrossrefWork(body.message) };
  } catch (error) {
    return { verified: false, reason: error.message };
  }
}

export async function searchByTitle(query, { limit = 5 } = {}) {
  const trimmed = String(query || '').trim();

  if (!trimmed) {
    return [];
  }

  try {
    const url = `${CROSSREF_API}?query.bibliographic=${encodeURIComponent(trimmed)}&rows=${limit}`;
    const response = await fetch(url, {
      headers: { 'User-Agent': `SuduqProjectAgent/1.0 (mailto:${contactEmail()})` }
    });

    if (!response.ok) {
      return [];
    }

    const body = await response.json();
    return (body.message?.items || []).map(mapCrossrefWork);
  } catch {
    return [];
  }
}

/** OpenAlex as a secondary source — broader coverage, useful when Crossref has nothing. */
export async function searchOpenAlex(query, { limit = 5 } = {}) {
  const trimmed = String(query || '').trim();

  if (!trimmed) {
    return [];
  }

  try {
    const url = `${OPENALEX_API}?search=${encodeURIComponent(trimmed)}&per-page=${limit}&mailto=${encodeURIComponent(contactEmail())}`;
    const response = await fetch(url);

    if (!response.ok) {
      return [];
    }

    const body = await response.json();
    return (body.results || []).map(mapOpenAlexWork);
  } catch {
    return [];
  }
}

/** Looks up a free, legal full-text link for a DOI, if one exists. */
export async function findOpenAccessLink(doi) {
  const normalized = normalizeDoi(doi);

  if (!normalized) {
    return null;
  }

  try {
    const url = `${UNPAYWALL_API}/${encodeURIComponent(normalized)}?email=${encodeURIComponent(contactEmail())}`;
    const response = await fetch(url);

    if (!response.ok) {
      return null;
    }

    const body = await response.json();
    return body.best_oa_location?.url_for_pdf || body.best_oa_location?.url || null;
  } catch {
    return null;
  }
}
