import { Router } from 'express';
import { mustRecord } from '../access.js';
import { ULBS, bad, log, missing, number, oneOf, text } from '../lib.js';

export function softwareRoutes(db) {
  const r = Router();

  r.get('/software', async (_req, res) => {
    const [items, measures, values] = await Promise.all([
      db.q(`SELECT s.*, COALESCE((SELECT jsonb_object_agg(key, jsonb_build_object('value', value, 'status', status)) FROM entries
              WHERE item_type = 'software' AND item_id = s.id::text), '{}'::jsonb) AS ticks FROM software s ORDER BY s.id`),
      db.q('SELECT * FROM ai_measures ORDER BY id'),
      db.q('SELECT * FROM ai_values ORDER BY measure_id, year'),
    ]);
    for (const m of measures) m.values = values.filter((v) => v.measure_id === m.id);
    res.json(items.map((s) => ({ ...s, measures: measures.filter((m) => m.software_id === s.id) })));
  });

  r.put('/software/:id', async (req, res) => {
    mustRecord(req.user, null);
    const id = Number(req.params.id) || 0;
    const b = req.body || {};
    const vals = [
      text(b.name, 'Name', { required: true, max: 200 }), text(b.description, 'What it does', { max: 1000 }),
      text(b.coverage, 'Where it runs', { max: 500 }), text(b.improves, 'What it should improve', { max: 500 }),
      text(b.comment, 'Comment', { max: 2000 }),
    ];
    const rows = await db.q('UPDATE software SET name=$2, description=$3, coverage=$4, improves=$5, comment=$6 WHERE id=$1 RETURNING id', [id, ...vals]);
    if (!rows.length) throw missing();
    await log(db.q, 'software', id, req.user.id, 'Details changed');
    res.json({ ok: true });
  });

  const measureBody = (b) => {
    const ulb = b.ulb || null;
    if (ulb && !ULBS.some((u) => u.code === ulb)) throw bad('Unknown ULB.');
    return {
      name: text(b.name, 'Measure', { required: true, max: 200 }),
      unit: text(b.unit, 'Unit', { required: true, max: 40 }),
      direction: oneOf(b.direction, ['up', 'down'], 'Better when'),
      ulb,
      baseline: number(b.baseline, 'Baseline'),
      baseline_period: text(b.baseline_period, 'Baseline period', { required: true, max: 100 }),
      baseline_comment: text(b.baseline_comment, 'Baseline comment', { max: 1000 }),
    };
  };

  r.post('/software/:id/measures', async (req, res) => {
    const id = Number(req.params.id) || 0;
    const m = measureBody(req.body || {});
    mustRecord(req.user, m.ulb);
    const [s] = await db.q(`SELECT id FROM software WHERE id = $1 AND kind = 'ai'`, [id]);
    if (!s) throw missing();
    const [row] = await db.q(
      `INSERT INTO ai_measures (software_id, name, unit, direction, ulb, baseline, baseline_period, baseline_comment)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, [id, ...Object.values(m)]);
    await log(db.q, 'measure', row.id, req.user.id, `Baseline set: ${m.baseline} ${m.unit} (${m.baseline_period})`);
    res.status(201).json(row);
  });

  const getMeasure = async (q, req) => {
    const [m] = await q('SELECT * FROM ai_measures WHERE id = $1', [Number(req.params.id) || 0]);
    if (!m) throw missing();
    mustRecord(req.user, m.ulb);
    return m;
  };

  // The baseline can change only with a reason, and the old value stays in the history.
  r.put('/measures/:id/baseline', async (req, res) => {
    await db.tx(async (q) => {
      const m = await getMeasure(q, req);
      const baseline = number(req.body?.baseline, 'Baseline');
      const reason = text(req.body?.reason, 'Reason for changing the baseline', { required: true, max: 1000 });
      await q('UPDATE ai_measures SET baseline = $2 WHERE id = $1', [m.id, baseline]);
      await log(q, 'measure', m.id, req.user.id, `Baseline changed from ${m.baseline} to ${baseline} ${m.unit}. ${reason}`);
    });
    res.json({ ok: true });
  });

  r.put('/measures/:id/values/:year', async (req, res) => {
    const year = Number(req.params.year);
    if (!Number.isInteger(year) || year < 1 || year > 15) throw bad('The year must be from 1 to 15.');
    await db.tx(async (q) => {
      const m = await getMeasure(q, req);
      const empty = req.body?.value == null || String(req.body.value).trim() === '';
      const comment = text(req.body?.comment, 'Comment', { max: 1000 });
      const [old] = await q('SELECT value FROM ai_values WHERE measure_id = $1 AND year = $2', [m.id, year]);
      if (empty) {
        if (!old) throw bad('Type a value for this year.');
        await q('DELETE FROM ai_values WHERE measure_id = $1 AND year = $2', [m.id, year]);
        await log(q, 'measure', m.id, req.user.id, `Year ${year}: ${old.value} removed`);
        return;
      }
      const value = number(req.body.value, 'Value');
      await q(`INSERT INTO ai_values VALUES ($1,$2,$3,$4) ON CONFLICT (measure_id, year) DO UPDATE SET value = $3, comment = $4`, [m.id, year, value, comment]);
      await log(q, 'measure', m.id, req.user.id, `Year ${year}: ${old ? `${old.value} changed to ` : ''}${value} ${m.unit}${comment ? `. ${comment}` : ''}`);
    });
    res.json({ ok: true });
  });
  return r;
}
