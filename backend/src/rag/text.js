export function estimateTokens(text) {
  return Math.max(1, Math.ceil(String(text || '').trim().split(/\s+/).filter(Boolean).length * 1.3));
}

export function cleanPageText(input) {
  let text = String(input || '').replace(/\r\n?/g, '\n');
  text = text.replace(/([A-Za-z])-[ \t]*\n[ \t]*(?=[a-z])/g, '$1');
  text = text.replace(/[ \t]+/g, ' ').replace(/[ \t]*\n[ \t]*/g, '\n');
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length >= 5) {
    const counts = new Map();
    for (const line of lines) counts.set(line, (counts.get(line) || 0) + 1);
    text = lines.filter((line) => (counts.get(line) || 0) < 3 && !/^\s*(page\s+)?\d+\s*$/i.test(line)).join('\n');
  } else {
    text = lines.filter((line) => !/^\s*(page\s+)?\d+\s*$/i.test(line)).join('\n');
  }
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

export function chunkPages(pages, { targetTokens = 650, overlapTokens = 80 } = {}) {
  const chunks = [];
  let current = [];
  let currentTokens = 0;
  const flush = () => {
    if (!current.length) return;
    const text = current.map((part) => part.text).join('\n\n').trim();
    if (text) chunks.push({ pageStart: current[0].page, pageEnd: current.at(-1).page, text, tokenEstimate: estimateTokens(text) });
    const tail = text.split(/\s+/).slice(-overlapTokens).join(' ');
    current = tail ? [{ page: current.at(-1).page, text: tail }] : [];
    currentTokens = estimateTokens(tail);
  };
  for (const page of pages) {
    const paragraphs = page.text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    for (const paragraph of paragraphs) {
      const tokens = estimateTokens(paragraph);
      if (current.length && currentTokens + tokens > targetTokens) flush();
      if (tokens > targetTokens) {
        const words = paragraph.split(/\s+/);
        for (let i = 0; i < words.length; i += targetTokens) {
          const part = words.slice(i, i + targetTokens).join(' ');
          if (current.length) flush();
          current = [{ page: page.page, text: part }];
          currentTokens = estimateTokens(part);
          flush();
        }
      } else {
        current.push({ page: page.page, text: paragraph });
        currentTokens += tokens;
      }
    }
  }
  flush();
  return chunks.map((chunk, index) => ({ ...chunk, chunkIndex: index }));
}

export function extractMetadata(pages) {
  const first = pages.slice(0, 3).map((p) => p.text).join('\n');
  const doi = first.match(/\b10\.\d{4,9}\/[\w.()/:;-]+/i)?.[0]?.replace(/[.,]$/, '') || null;
  const year = first.match(/\b(19|20)\d{2}\b/)?.[0];
  const firstLine = pages[0]?.text.split('\n').map((v) => v.trim()).find((v) => v.length > 8 && v.length < 240);
  return { title: firstLine || 'Untitled source', authors: [], year: year ? Number(year) : null, doi };
}
