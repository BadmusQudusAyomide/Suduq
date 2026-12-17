import { cleanPageText } from './text.js';

export async function extractDocxHtml(buffer) {
  const mammoth = await import('mammoth');
  const result = await mammoth.convertToHtml({ buffer });
  return result.value || '';
}

export async function extractPages(buffer, type) {
  if (type === 'txt' || type === 'md') {
    return [{ page: 1, text: cleanPageText(buffer.toString('utf8')) }];
  }
  if (type === 'docx') {
    const mammoth = await import('mammoth');
    const result = await mammoth.convertToHtml({ buffer });
    const text = cleanPageText(result.value
      .replace(/<tr[^>]*>/gi, '\n')
      .replace(/<\/(?:tr|p|h[1-6]|li|table)[^>]*>/gi, '\n')
      .replace(/<\/(?:td|th)[^>]*>/gi, ' | ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>'));
    const words = text.split(/\s+/);
    const pages = [];
    for (let i = 0; i < words.length; i += 650) pages.push({ page: pages.length + 1, text: words.slice(i, i + 650).join(' ') });
    return pages.length ? pages : [{ page: 1, text: '' }];
  }
  if (type === 'pdf') {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer), disableWorker: true }).promise;
    const pages = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push({ page: pageNumber, text: cleanPageText(content.items.map((item) => item.str).join(' ')) });
    }
    if (!pages.some((page) => page.text.trim())) throw new Error('This PDF looks scanned; OCR is not supported yet.');
    return pages;
  }
  throw new Error('Unsupported source type.');
}
