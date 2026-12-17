export function formatSourceCitation({ title, authors = [], year, pageStart, pageEnd }) {
  const author = authors[0] || title || 'Untitled source';
  const authorLabel = typeof author === 'string' ? author : author.family || author.name || title;
  const date = year ? ` ${year}` : '';
  const pages = pageStart === pageEnd ? `p. ${pageStart}` : `pp. ${pageStart}-${pageEnd}`;
  return `[${authorLabel}${date}, ${pages}]`;
}
