// Who may do what: every action that changes something, tried by every login.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { WHO, start } from './helper.js';

let app, call, addFile;
before(async () => {
  app = await start();
  ({ call, addFile } = app);
});
after(() => app.stop());

const srp = { kind: 'camera', place: 'Bus stand', area: 'Ward 1', lat: 17.15, lng: 79.62, origin: 'New', camera_type: 'PTZ', purposes: ['Traffic'], comment: '' };
const kmm = { ...srp, lat: 17.2473, lng: 80.1514 };
let n = 0;
const code = () => `T-${++n}`;
const area = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'A' }, geometry: { type: 'Polygon', coordinates: [[[79, 17], [79.1, 17], [79.1, 17.1], [79, 17]]] } }] };
const idOf = async (c) => (await call('admin', 'GET', '/points')).body.find((p) => p.code === c).id;
const app1 = async () => (await call('admin', 'GET', '/software')).body[0].id;
const ai = async () => (await call('admin', 'GET', '/software')).body.find((s) => s.kind === 'ai').id;

// Each action: a name, the logins that may do it, and how to do it.
const RECORD_SRP = ['admin', 'brihaspati', 'piu.suryapet'];
const RECORD_KMM = ['admin', 'brihaspati', 'piu.khammam'];
const ACTIONS = [
  ['add a point in Suryapet', RECORD_SRP, (w) => call(w, 'POST', '/points', { ...srp, code: code() })],
  ['add a point in Khammam', RECORD_KMM, (w) => call(w, 'POST', '/points', { ...kmm, code: code() })],
  ['move a Suryapet point to Khammam', ['admin', 'brihaspati'], async (w) => {
    const c = code();
    await call('admin', 'POST', '/points', { ...srp, code: c });
    return call(w, 'PUT', `/points/${await idOf(c)}`, { ...kmm, code: c });
  }],
  ['delete a point', ['admin'], async (w) => {
    const c = code();
    await call('admin', 'POST', '/points', { ...srp, code: c });
    return call(w, 'DELETE', `/points/${await idOf(c)}`);
  }],
  ['approve a pole place', ['admin', 'pdmc'], async (w) => call(w, 'POST', `/points/${await idOf('SP-SRP-01')}/site`, { approved: true })],
  ['tick a Suryapet pole', RECORD_SRP, async (w) => call(w, 'PUT', `/items/point/${await idOf('SP-SRP-01')}/entries/foundation`, { value: 'yes', comment: w })],
  ['add a photo to a Suryapet pole', RECORD_SRP, async (w) => addFile(w, `point/${await idOf('SP-SRP-01')}`, 'foundation')],
  ['tick "Connected" for Khammam', RECORD_KMM, (w) => call(w, 'PUT', '/items/ulb/KMM/entries/connected', { value: 'yes', comment: w })],
  ['tick an application', RECORD_KMM, async (w) => call(w, 'PUT', `/items/software/${await app1()}/entries/built`, { value: 'yes', comment: w })],
  ['change an application', RECORD_KMM, async (w) => call(w, 'PUT', `/software/${await app1()}`, { name: 'House tax', description: w })],
  ['answer a Suryapet check', RECORD_SRP, (w) => call(w, 'PUT', '/items/check/1:SRP/entries/answer', { value: 'not_yet', comment: w })],
  ['answer a project check', RECORD_KMM, (w) => call(w, 'PUT', '/items/check/5/entries/answer', { value: 'not_yet', comment: w })],
  ['add an AI measure for the project', RECORD_KMM, async (w) => call(w, 'POST', `/software/${await ai()}/measures`, { name: 'M', unit: '%', direction: 'up', baseline: 1, baseline_period: '2026' })],
  ['add an AI measure for Suryapet', RECORD_SRP, async (w) => call(w, 'POST', `/software/${await ai()}/measures`, { name: 'M', unit: '%', direction: 'up', ulb: 'SRP', baseline: 1, baseline_period: '2026' })],
  ['add a report', [...RECORD_KMM, 'pdmc'], (w) => call(w, 'POST', '/reports', { kind: 'Other', title: w, report_date: '2026-12-30' })],
  ['add the file of a report', [...RECORD_KMM, 'pdmc'], async (w) => {
    const { id } = (await call('admin', 'POST', '/reports', { kind: 'Other', title: 'R', report_date: '2026-12-30' })).body;
    return addFile(w, `report/${id}`);
  }],
  ['upload a map layer', ['admin', 'pdmc'], (w) => call(w, 'POST', '/map-layers', { name: w, color: '#ffffff', file_name: 'a.kml', data: area })],
  ['save the Google key', ['admin'], (w) => call(w, 'PUT', '/settings/google', { key: '' })],
  ['remove the samples', ['admin'], (w) => call(w, 'DELETE', '/samples')],
];
for (const [name, may, act] of ACTIONS)
  test(`only ${may.join(', ')}: ${name}`, async () => {
    for (const who of ['', ...WHO]) {
      const { status, body } = await act(who);
      if (!who) assert.equal(status, 401, 'signed out');
      else if (may.includes(who)) assert.ok(status < 300, `${who} got ${status} ${body.error}`);
      else assert.equal(status, 403, `${who} got ${status}`);
    }
  });

test('everyone who is signed in can read everything, and nobody else', async () => {
  const pages = ['/config', '/ulbs', '/overview', '/checks', '/checks?ulb=SRP', '/points', '/network', '/software', '/todo', '/reports', '/map-layers', '/map-layers/state/data', '/items/ulb/SRP'];
  for (const to of pages) {
    assert.equal((await call('', 'GET', to)).status, 401, to);
    for (const who of WHO) assert.equal((await call(who, 'GET', to)).status, 200, `${who} ${to}`);
  }
});

test('each step belongs to the right officer', async () => {
  const tick = async (item, who) => {
    const e = (await call(who, 'PUT', `/items/${item}`, { value: 'yes', comment: String(++n) })).body;
    const [type, id, , key] = item.split('/');
    await addFile('admin', `${type}/${id}`, key);
    return e;
  };
  const cases = [
    [`point/${await idOf('SP-SRP-02')}/entries/foundation`, 'piu.suryapet'],
    ['ulb/KMM/entries/connected', 'piu.khammam'],
    [`software/${await app1()}/entries/in_use`, 'piu.khammam'], // project-wide things: the PIU of the hub
    ['check/16/entries/answer', 'piu.khammam'],
  ];
  for (const [item, piu] of cases) {
    const e = await tick(item, 'brihaspati');
    const pass = (who) => call(who, 'POST', `/entries/${e.id}/decide`, { action: 'pass', recorded_at: e.recorded_at });
    for (const who of WHO.filter((w) => w !== piu)) assert.equal((await pass(who)).status, 403, `${item} ${who}`);
    assert.equal((await pass(piu)).body.status, 'checked', item);
    for (const who of WHO.filter((w) => w !== 'pdmc')) assert.equal((await pass(who)).status, 403, `${item} ${who}`);
    assert.equal((await pass('pdmc')).body.status, 'approved', item);
  }
});

test('a decision on an entry that has changed meanwhile is refused', async () => {
  const to = `/items/point/${await idOf('SP-SRP-03')}/entries/foundation`;
  const old = (await call('brihaspati', 'PUT', to, { value: 'yes', comment: 'first' })).body;
  await new Promise((r) => setTimeout(r, 5));
  await call('brihaspati', 'PUT', to, { value: 'yes', comment: 'second' });
  const r = await call('piu.suryapet', 'POST', `/entries/${old.id}/decide`, { action: 'pass', recorded_at: old.recorded_at });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /has changed/);
});

test('wrong input is refused and never breaks the app', async () => {
  const p = `/items/point/${await idOf('SP-SRP-04')}`;
  const tries = [
    ['PUT', `${p}/entries/nothing`, { value: 'yes' }, 404],
    ['PUT', `${p}/entries/foundation`, { value: 'maybe' }, 400],
    ['PUT', `${p}/entries/foundation`, { value: 'yes', comment: 'x'.repeat(2001) }, 400],
    ['GET', '/items/point/99999999', null, 404],
    ['GET', `/items/point/${encodeURIComponent("1' OR 1=1")}`, null, 404],
    ['GET', '/items/secret/1', null, 404],
    ['GET', '/files/abc', null, 404],
    ['GET', '/map-layers/toString/data', null, 404],
    ['GET', '/checks?ulb=XXX', null, 400],
    ['POST', '/points', { ...srp, code: code(), kind: 'tower' }, 400],
    ['POST', '/points', { ...srp, code: code(), purposes: ['Spying'] }, 400],
    ['POST', '/points', null, 400],
    ['POST', '/entries/0/decide', { action: 'pass' }, 404],
    ['POST', '/reports', { kind: 'Other', title: 'x', report_date: '2026-02-31x' }, 400],
    ['PUT', '/items/check/9/entries/answer', { value: 'yes' }, 400],
    ['PUT', '/items/check/1/entries/answer', { value: 'yes' }, 404],
    ['GET', '/nowhere', null, 404],
  ];
  for (const [method, to, body, want] of tries) assert.equal((await call('admin', method, to, body)).status, want, `${method} ${to}`);
  const broken = await fetch(`${app.base}/api/points`, { method: 'POST', headers: { cookie: app.cookies.admin, 'X-App': 'iccc', 'content-type': 'application/json' }, body: '{"kind":' });
  assert.equal(broken.status, 400);
});

test('signing in: eight wrong tries lock the address for a while, and signing out ends the session', async () => {
  for (let i = 0; i < 8; i++) assert.equal((await call('', 'POST', '/login', { email: 'viewer@iccc.local', password: 'wrong' })).status, 401);
  assert.equal((await call('', 'POST', '/login', { email: 'viewer@iccc.local', password: 'test-pass-123' })).status, 429);
  assert.equal((await call('viewer', 'POST', '/logout')).status, 200);
  assert.equal((await call('viewer', 'GET', '/points')).status, 401);
});
