import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { canAddReport } from '../../shared/access.js';
import { findItem, mustBeAdmin, mustRecord } from '../access.js';
import { bad, denied, log, missing, oneOf, text } from '../lib.js';

const REPORT_KINDS = ['Letter of Acceptance', 'Agreement', 'Bank guarantee', 'Site survey report', 'Handover document', 'Monthly status report', 'Milestone completion report', 'Security clearance certificate', 'Other'];

// The type is read from the file itself, not from its name.
function sniff(b) {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return ['image/jpeg', '.jpg'];
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ['image/png', '.png'];
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return ['image/webp', '.webp'];
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return ['application/pdf', '.pdf'];
  return null;
}

export function fileRoutes(db, { uploadDir }) {
  const r = Router();
  fs.mkdirSync(uploadDir, { recursive: true });
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } }).single('file');

  r.post('/items/:type/:id/files', upload, async (req, res) => {
    const { type, id } = req.params;
    const item = await findItem(db.q, type, id);
    if (type !== 'report') mustRecord(req.user, item.ulb);
    else if (!canAddReport(req.user)) throw denied();
    if (!req.file) throw bad('Choose a file.');
    const kind = sniff(req.file.buffer);
    if (!kind) throw bad('Only photos (JPG, PNG, WebP) and PDF files can be added.');
    const stored = crypto.randomUUID() + kind[1];
    await fs.promises.writeFile(path.join(uploadDir, stored), req.file.buffer);
    const name = path.basename(Buffer.from(req.file.originalname, 'latin1').toString('utf8')).slice(0, 200);
    const [f] = await db.q(
      `INSERT INTO files (item_type, item_id, key, stored_name, original_name, mime, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [type, id, text(req.body?.key, 'Key', { max: 40 }), stored, name, kind[0], req.user.id]);
    await log(db.q, type, id, req.user.id, `File added: ${name}`);
    res.status(201).json(f);
  });

  r.get('/files/:id', async (req, res) => {
    const [f] = await db.q('SELECT * FROM files WHERE id = $1', [Number(req.params.id) || 0]);
    if (!f) throw missing();
    res.set({
      'Content-Type': f.mime,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(f.original_name)}`,
      'Cache-Control': 'private, max-age=3600',
    });
    fs.createReadStream(path.join(uploadDir, f.stored_name)).on('error', () => res.destroy()).pipe(res);
  });

  r.delete('/files/:id', async (req, res) => {
    mustBeAdmin(req.user);
    const [f] = await db.q('DELETE FROM files WHERE id = $1 RETURNING *', [Number(req.params.id) || 0]);
    if (!f) throw missing();
    await fs.promises.rm(path.join(uploadDir, f.stored_name), { force: true });
    await log(db.q, f.item_type, f.item_id, req.user.id, `File removed: ${f.original_name}`);
    res.json({ ok: true });
  });

  r.get('/reports', async (_req, res) => {
    const rows = await db.q(`SELECT r.id, r.kind, r.title, r.report_date::text AS report_date, r.comment, u.name AS by_name,
      (SELECT jsonb_agg(jsonb_build_object('id', f.id, 'name', f.original_name)) FROM files f WHERE f.item_type = 'report' AND f.item_id = r.id::text) AS files
      FROM reports r LEFT JOIN users u ON u.id = r.created_by ORDER BY r.report_date DESC, r.id DESC`);
    res.json({ kinds: REPORT_KINDS, reports: rows });
  });

  r.post('/reports', async (req, res) => {
    if (!canAddReport(req.user)) throw denied();
    const date = text(req.body?.report_date, 'Date', { required: true });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw bad('The date is not right.');
    const [row] = await db.q('INSERT INTO reports (kind, title, report_date, comment, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id', [
      oneOf(req.body?.kind, REPORT_KINDS, 'Kind of report'), text(req.body?.title, 'Title', { required: true, max: 200 }), date,
      text(req.body?.comment, 'Comment', { max: 2000 }), req.user.id]);
    res.status(201).json(row);
  });
  return r;
}
