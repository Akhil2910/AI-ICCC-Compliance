import { canRecord } from '../shared/access.js';
import { CHECKS, ULBS, bad, denied, missing } from './lib.js';

export function mustRecord(user, ulb) {
  if (!canRecord(user, ulb)) throw denied();
}
export function mustBeAdmin(user) {
  if (user.role !== 'admin') throw denied('Only the administrator can do this.');
}

// Finds what an entry or a file belongs to: { kind, ulb, title }.
export async function findItem(q, type, id) {
  const n = /^\d{1,9}$/.test(id) ? Number(id) : null;
  if (type === 'point' && n) {
    const [p] = await q('SELECT kind, ulb, code, place FROM points WHERE id = $1', [n]);
    if (p) return { kind: p.kind, ulb: p.ulb, title: `${p.code} ${p.place}` };
  } else if (type === 'software' && n) {
    const [s] = await q('SELECT kind, name FROM software WHERE id = $1', [n]);
    if (s) return { kind: s.kind, ulb: null, title: s.name };
  } else if (type === 'network' && n) {
    const [s] = await q('SELECT name, ulb FROM network_links WHERE id = $1', [n]);
    if (s) return { kind: 'network', ulb: s.ulb, title: s.name };
  } else if (type === 'measure' && n) {
    const [m] = await q('SELECT name, ulb FROM ai_measures WHERE id = $1', [n]);
    if (m) return { kind: 'measure', ulb: m.ulb, title: m.name };
  } else if (type === 'report' && n) {
    const [m] = await q('SELECT title FROM reports WHERE id = $1', [n]);
    if (m) return { kind: 'report', ulb: null, title: m.title };
  } else if (type === 'ulb') {
    const u = ULBS.find((x) => x.code === id);
    if (u) return { kind: 'ulb', ulb: u.code, title: u.name };
  } else if (type === 'check') {
    const [no, code = null] = id.split(':');
    const c = CHECKS.find((x) => String(x.no) === no);
    if (c) {
      if (c.scope === 'auto') throw bad('This check fills itself from the works records.');
      if (c.scope === 'project' ? code : !ULBS.some((u) => u.code === code)) throw missing();
      return { kind: 'check', ulb: code, title: `Check ${c.no}: ${c.reform}` };
    }
  }
  throw missing();
}
