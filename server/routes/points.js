import { Router } from 'express';
import { CAMERA_ORIGINS, CAMERA_PURPOSES, CAMERA_TYPES, POLE_UNITS, isApproved, stageOf } from '../../shared/config.js';
import { canApprovePlace } from '../../shared/access.js';
import { mustBeAdmin, mustRecord } from '../access.js';
import { ULBS, bad, denied, log, missing, number, oneOf, someOf, text, ulbAt } from '../lib.js';

const ULB_NAME = Object.fromEntries(ULBS.map((u) => [u.code, u.name]));

export const POINTS_SQL = `SELECT p.*, COALESCE(e.ticks, '{}'::jsonb) AS ticks, COALESCE(f.photos, 0)::int AS photos FROM points p
  LEFT JOIN (SELECT item_id, jsonb_object_agg(key, jsonb_build_object('value', value, 'status', status)) AS ticks
    FROM entries WHERE item_type = 'point' GROUP BY item_id) e ON e.item_id = p.id::text
  LEFT JOIN (SELECT item_id, count(*) AS photos FROM files WHERE item_type = 'point' GROUP BY item_id) f ON f.item_id = p.id::text`;

// stage: as recorded. approved_stage: only what passed both the PIU and the PDMC.
export const withStage = (p) => ({
  ...p,
  stage: stageOf(p.kind, p.site_approved, p.ticks),
  approved_stage: stageOf(p.kind, p.site_approved, p.ticks, isApproved),
});

function read(body, kind) {
  const lat = number(body.lat, 'Latitude');
  const lng = number(body.lng, 'Longitude');
  const ulb = ulbAt(lng, lat);
  if (!ulb) {
    if (ulbAt(lat, lng)) throw bad('Latitude and longitude look swapped. Latitude is about 17 or 18, longitude about 79 or 80.');
    throw bad('This position is outside all 26 ULB boundaries.');
  }
  const camera = kind === 'camera';
  return {
    code: text(body.code, 'ID', { required: true, max: 40 }).toUpperCase(),
    ulb, lat, lng,
    place: text(body.place, 'Place name', { required: true, max: 200 }),
    area: text(body.area, 'Area', { required: true, max: 200 }),
    origin: camera ? oneOf(body.origin, CAMERA_ORIGINS, 'Existing or new') : null,
    camera_type: camera ? oneOf(body.camera_type, CAMERA_TYPES, 'Type of camera') : null,
    purposes: JSON.stringify(camera ? someOf(body.purposes, CAMERA_PURPOSES, 'Purpose') : []),
    certificate: camera ? text(body.certificate, 'Certificate', { max: 200 }) : '',
    units: JSON.stringify(camera ? [] : someOf(body.units, POLE_UNITS, 'Units fitted')),
    comment: text(body.comment, 'Comment', { max: 2000 }),
  };
}
const COLS = ['code', 'ulb', 'place', 'area', 'lat', 'lng', 'origin', 'camera_type', 'purposes', 'certificate', 'units', 'comment'];
const LABELS = { code: 'ID', place: 'Place name', area: 'Area', lat: 'Latitude', lng: 'Longitude', origin: 'Existing or new', camera_type: 'Type', purposes: 'Purpose', certificate: 'Certificate', units: 'Units fitted', comment: 'Comment', ulb: 'ULB' };

const unique = async (work) => {
  try {
    return await work();
  } catch (e) {
    if (e.code === '23505') throw bad('This ID is already used by another point.');
    throw e;
  }
};

export function pointRoutes(db) {
  const r = Router();

  r.get('/points', async (_req, res) => {
    res.json((await db.q(`${POINTS_SQL} ORDER BY p.code`)).map(withStage));
  });

  r.get('/network', async (_req, res) => {
    res.json(await db.q('SELECT * FROM network_links ORDER BY name'));
  });

  r.post('/points', async (req, res) => {
    const kind = oneOf(req.body?.kind, ['pole', 'camera'], 'Kind');
    const p = read(req.body, kind);
    mustRecord(req.user, p.ulb);
    const id = await unique(() => db.tx(async (q) => {
      const [row] = await q(
        `INSERT INTO points (kind, created_by, ${COLS.join(', ')}) VALUES ($1, $2, ${COLS.map((_, i) => `$${i + 3}`).join(', ')}) RETURNING id`,
        [kind, req.user.id, ...COLS.map((c) => p[c])],
      );
      await log(q, 'point', row.id, req.user.id, `Added in ${ULB_NAME[p.ulb]}`);
      return row.id;
    }));
    res.status(201).json({ id });
  });

  r.put('/points/:id', async (req, res) => {
    const id = Number(req.params.id) || 0;
    await unique(() => db.tx(async (q) => {
      const [old] = await q('SELECT * FROM points WHERE id = $1', [id]);
      if (!old) throw missing();
      const p = read(req.body, old.kind);
      mustRecord(req.user, old.ulb);
      mustRecord(req.user, p.ulb);
      const changed = COLS.filter((c) => (typeof old[c] === 'object' && old[c] ? JSON.stringify(old[c]) : old[c]) !== p[c]);
      if (!changed.length) return;
      await q(`UPDATE points SET ${COLS.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1`, [id, ...COLS.map((c) => p[c])]);
      if (p.ulb !== old.ulb) await q(`UPDATE entries SET ulb = $2 WHERE item_type = 'point' AND item_id = $1`, [String(id), p.ulb]);
      // Moving an approved pole needs NIUM's approval of the place again.
      if (old.site_approved && req.user.role !== 'admin' && (changed.includes('lat') || changed.includes('lng')))
        await q('UPDATE points SET site_approved = FALSE WHERE id = $1', [id]);
      const show = (v) => (Array.isArray(v) ? v.join(', ') : v === null || v === '' ? 'blank' : v);
      const after = { ...p, purposes: JSON.parse(p.purposes), units: JSON.parse(p.units) };
      await log(q, 'point', id, req.user.id, `Changed ${changed.map((c) => `${LABELS[c]} from ${show(old[c])} to ${show(after[c])}`).join('; ')}`);
    }));
    res.json({ ok: true });
  });

  // A suggested pole place becomes a planned one only when NIUM approves it.
  r.post('/points/:id/site', async (req, res) => {
    if (!canApprovePlace(req.user)) throw denied('Only NIUM approves a pole place.');
    const approved = req.body?.approved === true;
    const id = Number(req.params.id) || 0;
    const rows = await db.q(`UPDATE points SET site_approved = $2 WHERE id = $1 AND kind = 'pole' RETURNING id`, [id, approved]);
    if (!rows.length) throw missing();
    await log(db.q, 'point', id, req.user.id, approved ? 'Place approved by NIUM' : 'Place set back to suggested');
    res.json({ ok: true });
  });

  r.delete('/points/:id', async (req, res) => {
    mustBeAdmin(req.user);
    const id = Number(req.params.id) || 0;
    await db.tx(async (q) => {
      const [p] = await q('DELETE FROM points WHERE id = $1 RETURNING code, place', [id]);
      if (!p) throw missing();
      await q(`DELETE FROM entries WHERE item_type = 'point' AND item_id = $1`, [String(id)]);
      await log(q, 'point', id, req.user.id, `Deleted ${p.code} ${p.place}`);
    });
    res.json({ ok: true });
  });
  return r;
}
