import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { getPool, withTransaction } from '../db/pool.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { loadOwnedProject } from '../middleware/loadProject.js';
import { validateBody } from '../middleware/validate.js';
import { getTemplate, listTemplates } from '../projects/templates.js';
import { extractDocxHtml, extractPages } from '../rag/extract.js';
import { enqueueSource } from '../rag/queue.js';
import { RAG_CONFIG } from '../rag/config.js';
import { buildProjectDocx } from '../export/docx.js';

const router = Router();
const importUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } });

router.use(requireDatabase);
router.use(requireAuth);

const createProjectSchema = z.object({
  title: z.string().min(1).max(300),
  level: z.string().max(50).optional(),
  department: z.string().max(200).optional(),
  institution: z.string().max(200).optional(),
  topic: z.string().max(500).optional(),
  citationStyle: z.enum(['apa7', 'harvard', 'ieee', 'mla', 'chicago']).default('apa7'),
  deadline: z.string().optional(),
  supervisorName: z.string().max(200).optional(),
  templateKey: z.string().max(60).default('blank'),
  existingChapters: z.array(z.object({
    title: z.string().min(1).max(300),
    content: z.string().max(300000)
  })).max(20).optional()
});

const updateProjectSchema = createProjectSchema.partial();

function sourceType(file) {
  const name = file.originalname.toLowerCase();
  return file.mimetype === 'application/pdf' || name.endsWith('.pdf') ? 'pdf'
    : file.mimetype.includes('wordprocessingml') || name.endsWith('.docx') ? 'docx'
      : file.mimetype === 'text/markdown' || name.endsWith('.md') ? 'md'
        : file.mimetype === 'text/plain' || name.endsWith('.txt') ? 'txt' : null;
}

function chaptersFromPages(pages, fallbackTitle) {
  const chapters = [];
  let current = null;
  const headingPattern = /^(chapter\s+(?:[0-9]+|[ivxlcdm]+)\b.*|(?:abstract|introduction|background|literature review|methodology|methods|results|discussion|conclusion|recommendations|references|appendix)\s*)$/i;
  for (const page of pages) {
    for (const line of page.text.split(/\n+/).map((item) => item.trim()).filter(Boolean)) {
      if (headingPattern.test(line) && line.length <= 180) {
        if (current?.content.trim()) chapters.push(current);
        current = { title: line, content: '' };
      } else if (!current) {
        current = { title: fallbackTitle, content: '' };
      }
      current.content += `${current.content ? '\n' : ''}${line}`;
    }
  }
  if (current?.content.trim()) chapters.push(current);
  return chapters.length ? chapters.slice(0, 20) : [{ title: fallbackTitle, content: '' }];
}

function plainTextFromHtml(value) {
  return String(value || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function readableDocxHtml(value) {
  let html = String(value || '');
  html = html.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_match, table) => {
    const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) => {
      const cells = [...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)]
        .map((cell) => plainTextFromHtml(cell[1]))
        .filter(Boolean);
      return cells.length ? `<p><strong>${cells.join(' | ')}</strong></p>` : '';
    }).join('');
    return rows ? `<p><strong>Table</strong></p>${rows}` : '';
  });
  return html
    .replace(/<([a-z0-9]+)[^>]*>/gi, (_match, tag) => `<${tag.toLowerCase()}>`)
    .replace(/<\/(?:div|section)>/gi, '')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .trim();
}

function chaptersFromDocxHtml(html, fallbackTitle) {
  const blocks = [];
  const blockPattern = /<(h[1-6]|p|li)>([\s\S]*?)<\/\1>/gi;
  for (const match of html.matchAll(blockPattern)) {
    const text = plainTextFromHtml(match[2]);
    if (text) blocks.push({ tag: match[1].toLowerCase(), html: `<${match[1].toLowerCase()}>${match[2]}</${match[1].toLowerCase()}>`, text });
  }
  const headingPattern = /^(chapter\s+(?:[0-9]+|[ivxlcdm]+)\b.*|(?:abstract|introduction|background|literature review|methodology|methods|results|discussion|conclusion|recommendations|references|appendix)\s*)$/i;
  const chapters = [];
  let current = null;
  for (const block of blocks) {
    if ((block.tag.startsWith('h') || headingPattern.test(block.text)) && block.text.length <= 180) {
      if (current?.text.trim()) chapters.push(current);
      current = { title: block.text, html: '', text: '' };
      continue;
    }
    if (!current) current = { title: fallbackTitle, html: '', text: '' };
    current.html += block.html;
    current.text += `${current.text ? '\n\n' : ''}${block.text}`;
  }
  if (current?.text.trim()) chapters.push(current);
  return chapters.length ? chapters.slice(0, 20) : [{ title: fallbackTitle, html: '', text: '' }];
}

router.get('/templates', (_req, res) => {
  res.json({ templates: listTemplates() });
});

router.post('/import', importUpload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose a PDF, DOCX, TXT, or Markdown document.' });
  const type = sourceType(req.file);
  if (!type) return res.status(415).json({ message: 'Only PDF, DOCX, TXT, and Markdown documents are supported.' });

  let metadata;
  try {
    metadata = JSON.parse(req.body.metadata || '{}');
  } catch {
    return res.status(400).json({ message: 'Invalid project details.' });
  }
  const parsed = createProjectSchema.pick({ title: true, level: true, department: true, institution: true, topic: true, citationStyle: true, deadline: true, supervisorName: true }).safeParse(metadata);
  if (!parsed.success) return res.status(400).json({ message: 'Add a valid project title and details before uploading.' });

  try {
    const pages = await extractPages(req.file.buffer, type);
    const fallbackTitle = metadata.title || req.file.originalname.replace(/\.[^.]+$/, '');
    const chapters = type === 'docx'
      ? chaptersFromDocxHtml(readableDocxHtml(await extractDocxHtml(req.file.buffer)), fallbackTitle)
      : chaptersFromPages(pages, fallbackTitle).map((chapter) => ({ ...chapter, html: chapter.content ? chapter.content.split(/\n{2,}/).map((part) => `<p>${part}</p>`).join('') : '' , text: chapter.content }));
    let sourceId;
    const project = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO projects (owner_id, title, level, department, institution, topic, citation_style, deadline, supervisor_name, template_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'imported') RETURNING *`,
        [req.user.id, metadata.title, metadata.level || null, metadata.department || null, metadata.institution || null, metadata.topic || null, metadata.citationStyle || 'apa7', metadata.deadline || null, metadata.supervisorName || null]
      );
      const created = rows[0];
      for (let index = 0; index < chapters.length; index += 1) {
        await client.query(
          `INSERT INTO chapters (project_id, position, title, guidance, content_json, content_text) VALUES ($1, $2, $3, $4, $5, $6)`,
          [created.id, index, chapters[index].title, 'Imported from the student\'s existing document. Review and continue developing this chapter.', JSON.stringify(chapters[index].html), chapters[index].text]
        );
      }
      const source = await client.query(
        `INSERT INTO source_documents (user_id, project_id, title, type, file_name, file_size, file_data, original_file_data, file_mime_type, status, embedding_model)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $7, $8, 'queued', $9) RETURNING id`,
        [req.user.id, created.id, metadata.title, type, req.file.originalname, req.file.size, req.file.buffer, req.file.mimetype, RAG_CONFIG.embeddingModel]
      );
      sourceId = source.rows[0].id;
      await client.query(
        `INSERT INTO activity_log (project_id, user_id, action, metadata) VALUES ($1, $2, 'project_imported', $3)`,
        [created.id, req.user.id, JSON.stringify({ fileName: req.file.originalname, chapterCount: chapters.length })]
      );
      return created;
    });
    enqueueSource(sourceId);
    return res.status(201).json({
      project,
      chapterCount: chapters.length,
      sourceId,
      reviewWarnings: ['Please review tables and complex layouts against the original document before editing.']
    });
  } catch (error) {
    return res.status(422).json({ message: error.message || 'Could not import this document.' });
  }
});

router.get('/', async (req, res) => {
  const { rows } = await getPool().query(
    `SELECT id, title, level, department, topic, citation_style, deadline, status, template_key, created_at, updated_at
     FROM projects WHERE owner_id = $1 AND status != 'deleted' ORDER BY updated_at DESC`,
    [req.user.id]
  );

  res.json({ projects: rows });
});

router.post('/', validateBody(createProjectSchema), async (req, res) => {
  const body = req.body;
  const template = getTemplate(body.templateKey);

  const project = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO projects (owner_id, title, level, department, institution, topic, citation_style, deadline, supervisor_name, template_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        req.user.id,
        body.title,
        body.level || null,
        body.department || null,
        body.institution || null,
        body.topic || null,
        body.citationStyle,
        body.deadline || null,
        body.supervisorName || null,
        template.key
      ]
    );

    const created = rows[0];

    const chapters = body.existingChapters?.length
      ? body.existingChapters.map((chapter) => ({ title: chapter.title, guidance: 'Imported existing work. Review and continue developing this chapter.', content: chapter.content }))
      : template.chapters.map((chapter) => ({ title: chapter.title, guidance: chapter.guidance || null, content: '' }));

    for (let i = 0; i < chapters.length; i += 1) {
      const chapter = chapters[i];
      await client.query(
        `INSERT INTO chapters (project_id, position, title, guidance, content_text) VALUES ($1, $2, $3, $4, $5)`,
        [created.id, i, chapter.title, chapter.guidance || null, chapter.content]
      );
    }

    await client.query(
      `INSERT INTO activity_log (project_id, user_id, action, metadata) VALUES ($1, $2, 'project_created', $3)`,
      [created.id, req.user.id, JSON.stringify({ templateKey: template.key })]
    );

    return created;
  });

  res.status(201).json({ project });
});

router.get('/:projectId', loadOwnedProject, async (req, res) => {
  const { rows } = await getPool().query(
    'SELECT id, position, title, guidance, status, word_goal, content_text, updated_at FROM chapters WHERE project_id = $1 ORDER BY position',
    [req.project.id]
  );

  res.json({ project: req.project, chapters: rows });
});

router.get('/:projectId/export/docx', loadOwnedProject, async (req, res) => {
  const pool = getPool();
  const [chapters, references] = await Promise.all([
    pool.query('SELECT title, content_text FROM chapters WHERE project_id = $1 ORDER BY position', [req.project.id]),
    pool.query('SELECT title, authors, year, doi, url FROM "references" WHERE project_id = $1', [req.project.id])
  ]);
  const { buffer, fileName } = await buildProjectDocx({ project: req.project, chapters: chapters.rows, references: references.rows });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.send(buffer);
});

router.patch('/:projectId', loadOwnedProject, validateBody(updateProjectSchema), async (req, res) => {
  const fields = req.body;
  const columns = {
    title: 'title',
    level: 'level',
    department: 'department',
    institution: 'institution',
    topic: 'topic',
    citationStyle: 'citation_style',
    deadline: 'deadline',
    supervisorName: 'supervisor_name'
  };

  const sets = [];
  const values = [];

  for (const [key, column] of Object.entries(columns)) {
    if (fields[key] !== undefined) {
      values.push(fields[key]);
      sets.push(`${column} = $${values.length}`);
    }
  }

  if (!sets.length) {
    return res.json({ project: req.project });
  }

  values.push(req.project.id);
  const { rows } = await getPool().query(
    `UPDATE projects SET ${sets.join(', ')}, updated_at = now() WHERE id = $${values.length} RETURNING *`,
    values
  );

  res.json({ project: rows[0] });
});

router.delete('/:projectId', loadOwnedProject, async (req, res) => {
  await getPool().query(`UPDATE projects SET status = 'deleted', updated_at = now() WHERE id = $1`, [req.project.id]);
  res.json({ ok: true });
});

/** Privacy feature: export everything we have for this project as plain JSON. */
router.get('/:projectId/export-data', loadOwnedProject, async (req, res) => {
  const pool = getPool();
  const projectId = req.project.id;

  const [chapters, references, comments, suggestions, tasks, notes] = await Promise.all([
    pool.query('SELECT * FROM chapters WHERE project_id = $1 ORDER BY position', [projectId]),
    pool.query('SELECT * FROM "references" WHERE project_id = $1', [projectId]),
    pool.query('SELECT * FROM comments WHERE project_id = $1', [projectId]),
    pool.query('SELECT * FROM suggestions WHERE project_id = $1', [projectId]),
    pool.query('SELECT * FROM tasks WHERE project_id = $1', [projectId]),
    pool.query('SELECT * FROM notes WHERE project_id = $1', [projectId])
  ]);

  res.json({
    project: req.project,
    chapters: chapters.rows,
    references: references.rows,
    comments: comments.rows,
    suggestions: suggestions.rows,
    tasks: tasks.rows,
    notes: notes.rows
  });
});

export default router;
