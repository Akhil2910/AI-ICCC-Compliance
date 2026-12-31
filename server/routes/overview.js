import { Router } from 'express';
import { TARGETS, TICKS, isApproved, isDone } from '../../shared/config.js';
import { CHECKS, ULBS, bad } from '../lib.js';
import { POINTS_SQL, withStage } from './points.js';

const pair = () => ({ recorded: 0, approved: 0 });
const pairs = (kind) => Object.fromEntries(TICKS[kind].map((t) => [t.key, pair()]));
const blank = () => ({
  poles: { total: 0, suggested: 0, ...pairs('pole') },
  cameras: { total: 0, existing: 0, uncertified: 0, ...pairs('camera') },
  connected: pair(),
});

// Counts for every ULB and for the project. Every count has two numbers: recorded, and approved by the PDMC.
// Sample points are never counted.
export async function summary(db) {
  const [points, entries, software] = await Promise.all([
    db.q(`${POINTS_SQL} WHERE NOT p.is_sample`),
    db.q(`SELECT item_type, item_id, key, value, status FROM entries WHERE item_type IN ('ulb','software')`),
    db.q('SELECT id, kind FROM software'),
  ]);
  const ulbs = Object.fromEntries(ULBS.map((u) => [u.code, blank()]));
  const project = blank();
  for (const p of points.map(withStage)) {
    const keys = TICKS[p.kind].map((t) => t.key);
    const recorded = keys.indexOf(p.stage);
    const approved = keys.indexOf(p.approved_stage);
    for (const s of [ulbs[p.ulb], project]) {
      const g = p.kind === 'pole' ? s.poles : s.cameras;
      g.total += 1;
      if (p.stage === 'suggested') g.suggested += 1;
      if (p.origin === 'Existing') g.existing += 1;
      if (p.kind === 'camera' && p.origin !== 'Existing' && !p.certificate) g.uncertified += 1;
      keys.forEach((k, i) => {
        if (i <= recorded) g[k].recorded += 1;
        if (i <= approved) g[k].approved += 1;
      });
    }
  }
  const kinds = Object.fromEntries(software.map((s) => [s.id, s.kind]));
  const soft = { application: pairs('application'), ai: pairs('ai'), centre: pairs('centre') };
  for (const e of entries) {
    if (!isDone(e)) continue;
    const targets = e.item_type === 'ulb' ? (ulbs[e.item_id] ? [ulbs[e.item_id].connected, project.connected] : []) : [soft[kinds[e.item_id]]?.[e.key]];
    for (const t of targets.filter(Boolean)) {
      t.recorded += 1;
      if (isApproved(e)) t.approved += 1;
    }
  }
  return { ulbs, project, software: soft };
}

export function overviewRoutes(db) {
  const r = Router();
  r.get('/overview', async (_req, res) => res.json(await summary(db)));

  // The 16 checks: project checks, plus the answers of one ULB when it is chosen.
  r.get('/checks', async (req, res) => {
    const ulb = req.query.ulb ? String(req.query.ulb) : null;
    if (ulb && !ULBS.some((u) => u.code === ulb)) throw bad('Unknown ULB.');
    const [s, entries, files] = await Promise.all([
      summary(db),
      db.q(`SELECT e.item_id, e.value, e.status, e.comment FROM entries e WHERE item_type = 'check'`),
      db.q(`SELECT item_id, count(*)::int AS n FROM files WHERE item_type = 'check' GROUP BY item_id`),
    ]);
    const answers = Object.fromEntries(entries.map((e) => [e.item_id, e]));
    const nFiles = Object.fromEntries(files.map((f) => [f.item_id, f.n]));
    const p = s.project;
    const bar = (label, count, target) => ({ label, ...count, target });
    const auto = {
      9: [bar('Poles working', p.poles.working, TARGETS.poles)],
      10: [
        bar('Cameras installed', p.cameras.installed, TARGETS.cameras),
        bar('Cameras connected', p.cameras.connected, TARGETS.cameras),
        bar('Cameras working', p.cameras.working, TARGETS.cameras),
      ],
      11: [bar('ULBs connected', p.connected, TARGETS.ulbs), bar('Command centres working', s.software.centre.working, TARGETS.centres)],
      12: [bar('Applications in use', s.software.application.in_use, TARGETS.applications), bar('AI functions in use', s.software.ai.in_use, TARGETS.ai)],
    };
    res.json(CHECKS.map((c) => {
      if (c.scope === 'auto') return { ...c, bars: auto[c.no], note: c.no === 10 && p.cameras.uncertified ? `${p.cameras.uncertified} new cameras have no certificate entered.` : '' };
      if (c.scope === 'ulb') {
        const all = ULBS.map((u) => answers[`${c.no}:${u.code}`]).filter((a) => a && a.status !== 'returned');
        c = { ...c, tally: { yes: all.filter((a) => a.value === 'yes').length, not_yet: all.filter((a) => a.value === 'not_yet').length, na: all.filter((a) => a.value === 'na').length } };
      }
      const id = c.scope === 'ulb' ? (ulb ? `${c.no}:${ulb}` : null) : String(c.no);
      return { ...c, item_id: id, answer: id ? answers[id] || null : null, files: id ? nFiles[id] || 0 : 0 };
    }));
  });
  return r;
}
