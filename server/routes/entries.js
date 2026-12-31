import { Router } from 'express';
import { HUB_ULB, TICKS } from '../../shared/config.js';
import { canApprove, canCheck } from '../../shared/access.js';
import { findItem, mustRecord } from '../access.js';
import { bad, denied, log, missing, oneOf, text } from '../lib.js';

const ANSWERS = ['yes', 'not_yet', 'na'];
const SAY = { yes: 'Yes', no: 'No', not_yet: 'Not yet', na: 'Not applicable' };

const SELECT = `SELECT e.*, r.name AS recorded_name, r.role AS recorded_role, c.name AS checked_name, a.name AS approved_name
  FROM entries e LEFT JOIN users r ON r.id = e.recorded_by LEFT JOIN users c ON c.id = e.checked_by
  LEFT JOIN users a ON a.id = e.approved_by`;

export function entryRoutes(db) {
  const r = Router();

  // Everything about one item: its tick-boxes, files and history.
  r.get('/items/:type/:id', async (req, res) => {
    const { type, id } = req.params;
    const item = await findItem(db.q, type, id);
    const [entries, files, history] = await Promise.all([
      db.q(`${SELECT} WHERE e.item_type = $1 AND e.item_id = $2`, [type, id]),
      db.q(
        `SELECT f.id, f.key, f.original_name, f.mime, f.uploaded_at, u.name AS by_name FROM files f
         LEFT JOIN users u ON u.id = f.uploaded_by WHERE item_type = $1 AND item_id = $2 ORDER BY f.id`, [type, id]),
      db.q(
        `SELECT h.text, h.at, u.name AS by_name FROM history h LEFT JOIN users u ON u.id = h.user_id
         WHERE item_type = $1 AND item_id = $2 ORDER BY h.id DESC LIMIT 100`, [type, id]),
    ]);
    res.json({ ...item, entries, files, history });
  });

  // Record a tick-box or a check answer.
  r.put('/items/:type/:id/entries/:key', async (req, res) => {
    const { type, id, key } = req.params;
    const out = await db.tx(async (q) => {
      const item = await findItem(q, type, id);
      mustRecord(req.user, item.ulb);
      let label = 'Answer';
      let value;
      if (item.kind === 'check') {
        if (key !== 'answer') throw missing();
        value = oneOf(req.body?.value, ANSWERS, 'Answer');
      } else {
        const tick = TICKS[item.kind]?.find((t) => t.key === key);
        if (!tick) throw missing();
        label = tick.label;
        value = oneOf(req.body?.value, ['yes', 'no'], label);
      }
      const comment = text(req.body?.comment, 'Comment', { max: 2000 });
      if (value === 'na' && !comment) throw bad('Say in the comment why this does not apply.');
      const [old] = await q('SELECT * FROM entries WHERE item_type=$1 AND item_id=$2 AND key=$3', [type, id, key]);
      if (old && old.value === value && old.comment === comment && old.status !== 'returned') return old;
      if (!old && value === 'no' && !comment) return null;
      // An entry made by the PIU itself goes straight to the PDMC.
      const byPiu = req.user.role === 'piu';
      const [row] = await q(
        `INSERT INTO entries (item_type, item_id, key, ulb, value, comment, status, recorded_by, checked_by, checked_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, CASE WHEN $9::int IS NULL THEN NULL ELSE now() END)
         ON CONFLICT (item_type, item_id, key) DO UPDATE SET value=$5, comment=$6, status=$7, recorded_by=$8, recorded_at=now(),
           checked_by=$9, checked_at=CASE WHEN $9::int IS NULL THEN NULL ELSE now() END,
           approved_by=NULL, approved_at=NULL, return_reason='' RETURNING *`,
        [type, id, key, item.ulb, value, comment, byPiu ? 'checked' : 'recorded', req.user.id, byPiu ? req.user.id : null],
      );
      await log(q, type, id, req.user.id, `${label}: ${SAY[value]}${comment ? `. ${comment}` : ''}`);
      return row;
    });
    res.json(out);
  });

  // PIU checks, PDMC approves; either can return with a reason.
  r.post('/entries/:id/decide', async (req, res) => {
    const action = oneOf(req.body?.action, ['pass', 'return'], 'Decision');
    const reason = text(req.body?.reason, 'Reason', { max: 1000, required: action === 'return' });
    const row = await db.tx(async (q) => {
      const [e] = await q('SELECT * FROM entries WHERE id = $1 FOR UPDATE', [Number(req.params.id) || 0]);
      if (!e) throw missing();
      if (req.body?.recorded_at && new Date(req.body.recorded_at).getTime() !== new Date(e.recorded_at).getTime())
        throw bad('This entry has changed since you opened it. Look at it again first.');
      const piuTurn = e.status === 'recorded' && canCheck(req.user, e.ulb);
      const pdmcTurn = e.status === 'checked' && canApprove(req.user);
      if (!piuTurn && !pdmcTurn) throw denied('This entry is not waiting for you.');
      if (e.recorded_by === req.user.id) throw denied('You recorded this, so another officer must decide.');
      // A "yes" passes only with proof: a photo or a document added to the same tick-box.
      if (action === 'pass' && e.value === 'yes') {
        const [{ n }] = await q('SELECT count(*)::int AS n FROM files WHERE item_type=$1 AND item_id=$2 AND key=$3', [e.item_type, e.item_id, e.key]);
        if (!n) throw bad('No proof has been added yet. Ask for it, or return this entry.');
      }
      const label = e.key === 'answer' ? 'Answer' : Object.values(TICKS).flat().find((t) => t.key === e.key)?.label || e.key;
      const by = req.user.id;
      let out;
      if (action === 'return') {
        [out] = await q(`UPDATE entries SET status='returned', return_reason=$2 WHERE id=$1 RETURNING *`, [e.id, reason]);
        await log(q, e.item_type, e.item_id, by, `${label}: returned. ${reason}`);
      } else if (piuTurn) {
        [out] = await q(`UPDATE entries SET status='checked', checked_by=$2, checked_at=now() WHERE id=$1 RETURNING *`, [e.id, by]);
        await log(q, e.item_type, e.item_id, by, `${label}: checked by the PIU`);
      } else {
        [out] = await q(`UPDATE entries SET status='approved', approved_by=$2, approved_at=now() WHERE id=$1 RETURNING *`, [e.id, by]);
        await log(q, e.item_type, e.item_id, by, `${label}: approved by the PDMC`);
      }
      return out;
    });
    res.json(row);
  });

  // What is waiting for the signed-in person.
  r.get('/todo', async (req, res) => {
    const u = req.user;
    let where = `e.status = 'returned' AND e.recorded_by = $1`;
    const params = [u.id];
    if (u.role === 'piu') {
      where = `(${where}) OR (e.status = 'recorded' AND e.recorded_by <> $1 AND (e.ulb = $2 OR (e.ulb IS NULL AND $2 = '${HUB_ULB}')))`;
      params.push(u.ulb);
    } else if (u.role === 'pdmc') where = `(${where}) OR e.status = 'checked'`;
    const rows = await db.q(`${SELECT} WHERE ${where} ORDER BY e.recorded_at LIMIT 200`, params);
    res.json(await Promise.all(rows.map(async (e) => {
      const item = await findItem(db.q, e.item_type, e.item_id).catch(() => ({ title: 'Removed item' }));
      return { ...e, title: item.title, kind: item.kind };
    })));
  });
  return r;
}
