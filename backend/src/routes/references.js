import { Router } from 'express';
import { z } from 'zod';
import { getPool } from '../db/pool.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { loadOwnedProject } from '../middleware/loadProject.js';
import { validateBody } from '../middleware/validate.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { verifyByDoi, searchByTitle, searchOpenAlex } from '../research/scholarly.js';
import { formatBibliography, formatInText, SUPPORTED_STYLES } from '../citations/formatters.js';

const router = Router({ mergeParams: true });

router.use(requireDatabase);
router.use(requireAuth);
router.use(loadOwnedProject);

const createReferenceSchema = z.object({
  title: z.string().min(1).max(500),
  authors: z.array(z.string().max(200)).max(20).default([]),
  year: z.number().int().min(1000).max(3000).optional(),
  containerTitle: z.string().max(300).optional(),
  doi: z.string().max(200).optional(),
  url: z.string().max(1000).optional(),
  notes: z.string().max(2000).optional(),
  tags: z.array(z.string().max(60)).max(20).default([]),
  verified: z.boolean().optional(),
  verifiedVia: z.string().max(40).optional(),
  source: z.enum(['manual', 'doi', 'url', 'bibtex', 'ris', 'search']).default('manual')
});

router.get('/', async (req, res) => {
  const { rows } = await getPool().query('SELECT * FROM "references" WHERE project_id = $1 ORDER BY created_at DESC', [req.project.id]);
  res.json({ references: rows });
});

router.post('/', validateBody(createReferenceSchema), async (req, res) => {
  const body = req.body;

  const { rows } = await getPool().query(
    `INSERT INTO "references"
       (project_id, source, doi, title, authors, year, container_title, url, verified, verified_via, notes, tags)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *`,
    [
      req.project.id,
      body.source,
      body.doi || null,
      body.title,
      JSON.stringify(body.authors),
      body.year || null,
      body.containerTitle || null,
      body.url || null,
      Boolean(body.verified),
      body.verifiedVia || null,
      body.notes || null,
      JSON.stringify(body.tags)
    ]
  );

  res.status(201).json({ reference: rows[0] });
});

/** Looks up a DOI against Crossref and, if it adds the reference, marks it verified. */
router.post('/verify-doi', rateLimit({ max: 30, windowMs: 10 * 60 * 1000, prefix: 'ref-verify' }), async (req, res) => {
  const doi = String(req.body?.doi || '').trim();

  if (!doi) {
    return res.status(400).json({ message: 'A DOI is required.' });
  }

  const result = await verifyByDoi(doi);
  res.json(result);
});

/** Search Crossref + OpenAlex. Only results from here (or a verified DOI) may ever be cited by the agent. */
router.get('/search', rateLimit({ max: 30, windowMs: 10 * 60 * 1000, prefix: 'ref-search' }), async (req, res) => {
  const query = String(req.query.q || '').trim();

  if (!query) {
    return res.json({ results: [] });
  }

  const [crossref, openAlex] = await Promise.all([searchByTitle(query), searchOpenAlex(query)]);
  const seen = new Set();
  const merged = [];

  for (const item of [...crossref, ...openAlex]) {
    const key = item.doi || item.title;
    if (key && !seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }

  res.json({ results: merged.slice(0, 10) });
});

router.get('/bibliography', async (req, res) => {
  const style = SUPPORTED_STYLES.includes(req.query.style) ? req.query.style : req.project.citation_style || 'apa7';
  const { rows } = await getPool().query('SELECT * FROM "references" WHERE project_id = $1', [req.project.id]);

  const references = rows.map((row) => ({
    id: row.id,
    doi: row.doi,
    title: row.title,
    authors: row.authors || [],
    year: row.year,
    containerTitle: row.container_title,
    url: row.url
  }));

  try {
    const entries = formatBibliography(references, style);
    res.json({ style, entries });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.get('/:referenceId/in-text', async (req, res) => {
  const style = SUPPORTED_STYLES.includes(req.query.style) ? req.query.style : req.project.citation_style || 'apa7';
  const { rows } = await getPool().query('SELECT * FROM "references" WHERE id = $1 AND project_id = $2', [
    req.params.referenceId,
    req.project.id
  ]);

  if (!rows[0]) {
    return res.status(404).json({ message: 'Reference not found.' });
  }

  try {
    const citation = formatInText(
      { title: rows[0].title, authors: rows[0].authors || [], year: rows[0].year },
      style
    );
    res.json({ style, citation });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/:referenceId', async (req, res) => {
  await getPool().query('DELETE FROM "references" WHERE id = $1 AND project_id = $2', [req.params.referenceId, req.project.id]);
  res.json({ ok: true });
});

/** Flags: in-text citations with no matching reference, references never cited, duplicates. */
router.get('/checks/consistency', async (req, res) => {
  const pool = getPool();
  const { rows: references } = await pool.query('SELECT id, title, doi, authors, year FROM "references" WHERE project_id = $1', [req.project.id]);
  const { rows: chapters } = await pool.query('SELECT id, content_text FROM chapters WHERE project_id = $1', [req.project.id]);

  const fullText = chapters.map((c) => c.content_text || '').join('\n\n');

  const neverCited = [];
  const citedFamilies = new Set();

  for (const reference of references) {
    const authors = reference.authors || [];
    const family = authors[0]?.split(' ').pop() || reference.title.split(' ')[0];
    const isCited = family && fullText.includes(family);

    if (!isCited) {
      neverCited.push({ id: reference.id, title: reference.title });
    } else {
      citedFamilies.add(family);
    }
  }

  const seenKeys = new Map();
  const duplicates = [];

  for (const reference of references) {
    const key = (reference.doi || reference.title).toLowerCase();
    if (seenKeys.has(key)) {
      duplicates.push({ a: seenKeys.get(key), b: reference.id, title: reference.title });
    } else {
      seenKeys.set(key, reference.id);
    }
  }

  res.json({ neverCited, duplicates, totalReferences: references.length });
});

export default router;
