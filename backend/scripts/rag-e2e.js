import '../src/env.js';
import crypto from 'node:crypto';
import http from 'node:http';
import PDFDocument from 'pdfkit';
import { Document, Packer, Paragraph } from 'docx';
import app from '../src/app.js';
import { getPool } from '../src/db/pool.js';
import { signAccessToken } from '../src/auth/tokens.js';
import { resumeSourceQueue } from '../src/rag/queue.js';

function makePdf(pages) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: 'A4' }); const parts = [];
    doc.on('data', (part) => parts.push(part)); doc.on('end', () => resolve(Buffer.concat(parts)));
    pages.forEach((page, index) => { if (index) doc.addPage(); doc.fontSize(16).text(`Research page ${index + 1}`); doc.moveDown(); doc.fontSize(12).text(page); });
    doc.end();
  });
}

async function makeDocx() {
  const text = Array.from({ length: 150 }, (_, index) => `DOCX evidence sentence ${index + 1}: the intervention improved study completion by twelve percent.`).join(' ');
  return Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph(text)] }] }));
}

async function waitForSource(baseUrl, token, projectId, id, expected = null) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const response = await fetch(`${baseUrl}/api/agent/projects/${projectId}/sources/${id}`, { headers: { Cookie: `sq_access=${token}` } });
    const body = await response.json();
    if (body.source?.status === 'ready' || body.source?.status === 'failed') {
      if (expected && body.source.status !== expected) throw new Error(`Expected ${expected}, got ${body.source.status}: ${body.source.error_message}`);
      return body.source;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Timed out waiting for source processing.');
}

const pool = getPool();
const userId = crypto.randomUUID(); const projectId = crypto.randomUUID();
const chapterId = crypto.randomUUID();
let server;
try {
  await pool.query(`INSERT INTO users (id,email,password_hash) VALUES ($1,$2,'e2e')`, [userId, `rag-e2e-${userId}@test.invalid`]);
  await pool.query(`INSERT INTO projects (id,owner_id,title) VALUES ($1,$2,'RAG E2E')`, [projectId, userId]);
  await pool.query(`INSERT INTO chapters (id,project_id,position,title,content_text) VALUES ($1,$2,1,'Claims','The verified result is reported in the uploaded paper. The moon is made of cheese.')`, [chapterId, projectId]);
  server = http.createServer(app); await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  let baseUrl = `http://127.0.0.1:${server.address().port}`;
  const token = signAccessToken({ id: userId, email: `rag-e2e-${userId}@test.invalid`, role: 'user' });
  const form = new FormData();
  form.append('files', new Blob([await makePdf(['Page one contains the baseline result.', 'Page two contains the verified result and citation.'])], { type: 'application/pdf' }), 'real-multipage.pdf');
  form.append('files', new Blob([await makeDocx()], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'real-research.docx');
  const upload = await fetch(`${baseUrl}/api/agent/projects/${projectId}/sources/upload`, { method: 'POST', headers: { Cookie: `sq_access=${token}` }, body: form });
  if (upload.status !== 202) throw new Error(`Upload failed: ${await upload.text()}`);
  const uploaded = (await upload.json()).sources;
  const ready = [];
  for (const source of uploaded) ready.push(await waitForSource(baseUrl, token, projectId, source.id, 'ready'));
  const pdfSource = ready.find((source) => source.type === 'pdf');
  const docxSource = ready.find((source) => source.type === 'docx');
  const pdfPassages = await (await fetch(`${baseUrl}/api/agent/projects/${projectId}/sources/${pdfSource.id}/passages?pageStart=2&pageEnd=2`, { headers: { Cookie: `sq_access=${token}` } })).json();
  if (!pdfPassages.passages.some((passage) => passage.page_start <= 2 && passage.page_end >= 2 && /verified result/.test(passage.text))) throw new Error('PDF page citation check failed.');
  if (!(docxSource.page_count >= 2)) throw new Error(`DOCX pseudo-page check failed: ${docxSource.page_count}`);

  const summaryOne = await (await fetch(`${baseUrl}/api/agent/projects/${projectId}/sources/${pdfSource.id}/summary`, { headers: { Cookie: `sq_access=${token}` } })).json();
  const summaryTwo = await (await fetch(`${baseUrl}/api/agent/projects/${projectId}/sources/${pdfSource.id}/summary`, { headers: { Cookie: `sq_access=${token}` } })).json();
  if (summaryOne.cached !== false || summaryTwo.cached !== true) throw new Error('Summary cache behavior failed.');
  const factsOne = await (await fetch(`${baseUrl}/api/agent/projects/${projectId}/sources/${pdfSource.id}/facts`, { headers: { Cookie: `sq_access=${token}` } })).json();
  const factsTwo = await (await fetch(`${baseUrl}/api/agent/projects/${projectId}/sources/${pdfSource.id}/facts`, { headers: { Cookie: `sq_access=${token}` } })).json();
  if (factsOne.cached !== false || factsTwo.cached !== true) throw new Error('Facts cache behavior failed.');
  const claimCheck = await (await fetch(`${baseUrl}/api/agent/projects/${projectId}/sources/claim-check`, { method: 'POST', headers: { Cookie: `sq_access=${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ chapterId }) })).json();
  if (!claimCheck.claims.some((claim) => claim.verdict === 'supported') || !claimCheck.claims.some((claim) => claim.verdict === 'source_not_uploaded')) throw new Error(`Claim checker verdicts failed: ${claimCheck.claims.map((claim) => claim.verdict).join(',')}`);

  const scanned = new FormData(); scanned.append('files', new Blob([await makePdf([])], { type: 'application/pdf' }), 'scanned-no-text.pdf');
  const scannedUpload = await (await fetch(`${baseUrl}/api/agent/projects/${projectId}/sources/upload`, { method: 'POST', headers: { Cookie: `sq_access=${token}` }, body: scanned })).json();
  const scannedSource = await waitForSource(baseUrl, token, projectId, scannedUpload.sources[0].id, 'failed');
  if (!/scanned|OCR/i.test(scannedSource.error_message)) throw new Error(`Unexpected scanned PDF message: ${scannedSource.error_message}`);

  const resumeId = crypto.randomUUID();
  await pool.query(`INSERT INTO source_documents (id,user_id,project_id,title,type,file_name,file_size,file_data,status) VALUES ($1,$2,$3,'resume fixture','txt','resume.txt',20,$4,'processing')`, [resumeId, userId, projectId, Buffer.from('Restart recovery fact on page one.')]);
  await new Promise((resolve) => server.close(resolve));
  server = http.createServer(app); await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  await resumeSourceQueue();
  for (let attempt = 0; attempt < 80; attempt += 1) { const row = (await pool.query('SELECT status FROM source_documents WHERE id = $1', [resumeId])).rows[0]; if (row.status === 'ready') break; await new Promise((resolve) => setTimeout(resolve, 100)); }
  const resumed = (await pool.query('SELECT status FROM source_documents WHERE id = $1', [resumeId])).rows[0];
  if (resumed.status !== 'ready') throw new Error(`Restart resume failed: ${resumed.status}`);

  const deletedId = pdfSource.id;
  const deleted = await fetch(`${baseUrl}/api/agent/projects/${projectId}/sources/${deletedId}`, { method: 'DELETE', headers: { Cookie: `sq_access=${token}` } });
  if (deleted.status !== 204) throw new Error(`Delete failed: ${deleted.status}`);
  const chunkCount = (await pool.query('SELECT count(*)::int AS count FROM source_chunks WHERE document_id = $1', [deletedId])).rows[0].count;
  if (chunkCount !== 0) throw new Error('Cascade chunk deletion failed.');
  console.log('RAG E2E passed: real PDF, DOCX, scanned PDF error, restart resume, page citation, and deletion cascade.');
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.query('DELETE FROM users WHERE id = $1', [userId]);
  await pool.end();
}
