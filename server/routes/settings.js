import { Router } from 'express';
import { mustBeAdmin } from '../access.js';
import { bad, text } from '../lib.js';

export function settingsRoutes(db) {
  const r = Router();

  r.get('/config', async (req, res) => {
    const [k] = await db.q(`SELECT value FROM settings WHERE key = 'google_maps_key'`);
    const [s] = await db.q('SELECT count(*)::int AS n FROM points WHERE is_sample');
    // The Google key is used by the browser, so protect it in Google's console by allowing only this site's address.
    res.json({ user: req.user, google_maps_key: k?.value || '', samples: s.n });
  });

  r.put('/settings/google', async (req, res) => {
    mustBeAdmin(req.user);
    const key = text(req.body?.key, 'Key', { max: 200 });
    if (key && !/^[\w-]{20,}$/.test(key)) throw bad('This does not look like a Google Maps key.');
    await db.q(`INSERT INTO settings VALUES ('google_maps_key', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [key]);
    res.json({ ok: true });
  });

  r.delete('/samples', async (req, res) => {
    mustBeAdmin(req.user);
    await db.tx(async (q) => {
      const rows = await q('DELETE FROM points WHERE is_sample RETURNING id');
      for (const { id } of rows) await q(`DELETE FROM entries WHERE item_type = 'point' AND item_id = $1`, [String(id)]);
      await q('DELETE FROM ai_measures WHERE is_sample');
    });
    res.json({ ok: true });
  });
  return r;
}
