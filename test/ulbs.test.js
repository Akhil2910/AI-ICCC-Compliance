import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { addMissingPius } from '../server/seed.js';
import { start } from './helper.js';

let t;
before(async () => { t = await start(); });
after(() => t.stop());

const { features } = JSON.parse(fs.readFileSync(new URL('../data/ulbs.geojson', import.meta.url)));
const inRing = ([x, y], ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[x1, y1], [x2, y2]] = [ring[i], ring[j]];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
};
// Every ULB that a position lies in; two neighbours overlap a little.
const at = (p) => features.filter(({ geometry: g }) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).some((c) => inRing(p, c[0])));
// A position inside this ULB and no other.
function place(f) {
  const [xs, ys] = [0, 1].map((k) => f.geometry.coordinates.flat(f.geometry.type === 'Polygon' ? 1 : 2).map((p) => p[k]));
  const [w, e, s, n] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) {
    const p = [w + ((e - w) * i) / 20, s + ((n - s) * j) / 20];
    const found = at(p);
    if (found.length === 1 && found[0] === f) return p;
  }
}

test('in each of the 26 ULBs the contractor adds a pole and a camera, its own PIU checks and the PDMC approves', async () => {
  assert.equal(features.length, 26);
  for (const f of features) {
    const { code } = f.properties;
    const [piu] = await t.db.q(`SELECT email FROM users WHERE role = 'piu' AND ulb = $1`, [code]);
    const who = piu.email.replace('@iccc.local', '');
    await t.signIn(who);
    const [lng, lat] = place(f);
    for (const [kind, tick, more] of [['pole', 'foundation', {}], ['camera', 'installed', { origin: 'New', camera_type: 'Box', purposes: ['Traffic'] }]]) {
      const made = await t.call('brihaspati', 'POST', '/points', { kind, code: `${code}-${kind}`, lat, lng, place: 'Test', area: 'Test', ...more });
      assert.equal(made.status, 201, `${code} ${kind}: ${made.body.error}`);
      const item = `point/${made.body.id}`;
      const entry = await t.call('brihaspati', 'PUT', `/items/${item}/entries/${tick}`, { value: 'yes', comment: '' });
      assert.equal((await t.addFile('brihaspati', item, tick)).status, 201);
      const pass = (by) => t.call(by, 'POST', `/entries/${entry.body.id}/decide`, { action: 'pass', recorded_at: entry.body.recorded_at });
      if (code !== 'SRP') assert.equal((await pass('piu.suryapet')).status, 403, 'another PIU cannot check it');
      assert.equal((await pass(who)).status, 200);
      assert.equal((await pass('pdmc')).status, 200);
      const [saved] = await t.db.q('SELECT ulb, status FROM entries WHERE id = $1', [entry.body.id]);
      assert.deepEqual(saved, { ulb: code, status: 'approved' });
    }
  }
});

test('an older database gets the missing PIU logins, unless the starting logins are switched off', async () => {
  const count = async () => (await t.db.q(`SELECT count(*)::int AS n FROM users WHERE role = 'piu'`))[0].n;
  const dropKodad = () => t.db.q(`UPDATE users SET role = 'viewer', ulb = NULL, email = 'old' || id WHERE role = 'piu' AND ulb = 'KDD'`);
  await dropKodad();
  await addMissingPius(t.db);
  await addMissingPius(t.db);
  assert.equal(await count(), 26);
  await t.signIn('piu.kodad');
  await dropKodad();
  await t.db.q(`UPDATE users SET active = FALSE WHERE email = 'piu.khammam@iccc.local'`);
  await addMissingPius(t.db);
  assert.equal(await count(), 25);
});
