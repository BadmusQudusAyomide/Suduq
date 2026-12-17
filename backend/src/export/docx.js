import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  TextRun
} from 'docx';

function paragraphsFromText(text) {
  const parts = String(text || '').replace(/\r\n?/g, '\n').split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
  return parts.length ? parts : [''];
}

function safeFileName(value) {
  return String(value || 'suduq-project').replace(/[^a-z0-9 _-]/gi, '').trim().replace(/\s+/g, '_') || 'suduq-project';
}

export async function buildProjectDocx({ project, chapters, references }) {
  const children = [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 2400, after: 500 }, children: [new TextRun({ text: project.institution || 'Suduq Project', bold: true, size: 28 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 500 }, children: [new TextRun({ text: project.department || '', bold: true, size: 24 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 700 }, children: [new TextRun({ text: project.title, bold: true, size: 32 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new TextRun({ text: 'Academic project document', size: 24 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 2400 }, children: [new TextRun({ text: project.deadline ? `Deadline: ${project.deadline}` : '', size: 22 })] }),
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({ text: 'Contents', heading: HeadingLevel.HEADING_1 }),
    ...chapters.map((chapter, index) => new Paragraph({ text: `${index + 1}. ${chapter.title}`, spacing: { after: 100 } })),
    new Paragraph({ text: 'References', spacing: { before: 300 } }),
    new Paragraph({ children: [new PageBreak()] })
  ];

  chapters.forEach((chapter, index) => {
    children.push(new Paragraph({ text: chapter.title, heading: HeadingLevel.HEADING_1, pageBreakBefore: index > 0 }));
    paragraphsFromText(chapter.content_text).forEach((text) => {
      children.push(new Paragraph({ text, spacing: { after: 180, line: 300 } }));
    });
  });

  if (references.length) {
    children.push(new Paragraph({ text: 'References', heading: HeadingLevel.HEADING_1, pageBreakBefore: true }));
    references
      .slice()
      .sort((a, b) => (a.authors?.[0] || a.title || '').localeCompare(b.authors?.[0] || b.title || ''))
      .forEach((reference) => {
        const authors = Array.isArray(reference.authors) ? reference.authors.join(', ') : '';
        const year = reference.year ? ` (${reference.year}).` : '.';
        const link = reference.doi ? ` https://doi.org/${reference.doi}` : reference.url ? ` ${reference.url}` : '';
        children.push(new Paragraph({ text: `${authors || reference.title || 'Untitled'}${year} ${reference.title || ''}.${link}`.replace(/\s+/g, ' ').trim(), indent: { hanging: 500 }, spacing: { after: 160 } }));
      });
  }

  const document = new Document({ sections: [{ properties: {}, children }] });
  return { buffer: await Packer.toBuffer(document), fileName: `${safeFileName(project.title)}.docx` };
}
