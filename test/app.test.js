import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { change, stageOf } from '../shared/config.js';
import { start } from './helper.js';

let app, base, call, cookies;
const camera = { kind: 'camera', code: 'SRP-CAM-1', place: 'Bus stand', area: 'Ward 1', lat: 17.15, lng: 79.62, origin: 'New', camera_type: 'PTZ', purposes: ['Traffic'], comment: '' };

before(async () => {
  app = await start();
  ({ base, call, cookies } = app);
});
after(() => app.stop());

test('stages count only when the earlier ones are done', () => {
  const yes = { value: 'yes', status: 'recorded' };
  assert.equal(stageOf('pole', false, {}), 'suggested');
  assert.equal(stageOf('pole', true, { working: yes }), 'planned');
  assert.equal(stageOf('pole', true, { foundation: yes, erected: yes }), 'erected');
  assert.equal(stageOf('camera', false, { installed: { value: 'yes', status: 'returned' } }), 'planned');
});

test('improvement is worked out carefully', () => {
  assert.deepEqual(change(12, 10, false), { diff: 2, points: false, pct: 20 });
  assert.deepEqual(change(13.5, 12, false), { diff: 1.5, points: false, pct: 12.5 });
  assert.deepEqual(change(70, 60, true), { diff: 10, points: true, pct: null });
  assert.equal(change(5, 0, false).pct, null);
  assert.equal(change(null, 10, false), null);
});

test('nothing is readable without signing in, and other sites cannot write', async () => {
  assert.equal((await call('', 'GET', '/points')).status, 401);
  const r = await fetch(`${base}/api/points`, { method: 'POST', headers: { cookie: cookies.admin } });
  assert.equal(r.status, 403);
});

test('the ULB is found from the position', async () => {
  const made = await call('brihaspati', 'POST', '/points', camera);
  assert.equal(made.status, 201);
  const p = (await call('viewer', 'GET', '/points')).body.find((x) => x.code === 'SRP-CAM-1');
  assert.equal(p.ulb, 'SRP');
  assert.equal((await call('brihaspati', 'POST', '/points', camera)).body.error, 'This ID is already used by another point.');
  assert.match((await call('brihaspati', 'POST', '/points', { ...camera, code: 'X', lat: 79.62, lng: 17.15 })).body.error, /swapped/);
  assert.match((await call('brihaspati', 'POST', '/points', { ...camera, code: 'X', lat: 10 })).body.error, /outside all 26/);
  assert.match((await call('brihaspati', 'POST', '/points', { ...camera, code: 'X', lat: '' })).body.error, /must be a number/);
  assert.equal((await call('viewer', 'POST', '/points', { ...camera, code: 'X' })).status, 403);
  assert.equal((await call('piu.khammam', 'POST', '/points', { ...camera, code: 'X' })).status, 403);
});

test('an entry passes the PIU and then the PDMC', async () => {
  const p = (await call('admin', 'GET', '/points')).body.find((x) => x.code === 'SRP-CAM-1');
  const url = `/items/point/${p.id}/entries/installed`;
  const e = (await call('brihaspati', 'PUT', url, { value: 'yes', comment: 'Done' })).body;
  assert.equal(e.status, 'recorded');
  const decide = (who, body) => call(who, 'POST', `/entries/${e.id}/decide`, body);
  for (const who of ['pdmc', 'brihaspati', 'admin', 'piu.khammam']) assert.equal((await decide(who, { action: 'pass' })).status, 403);
  assert.equal((await call('piu.suryapet', 'GET', '/todo')).body.length, 1);
  assert.equal((await decide('piu.suryapet', { action: 'return' })).status, 400);
  assert.match((await decide('piu.suryapet', { action: 'pass' })).body.error, /No proof/);
  const proof = new FormData();
  proof.set('key', 'installed');
  proof.set('file', new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])]), 'installed.jpg');
  assert.equal((await call('brihaspati', 'POST', `/items/point/${p.id}/files`, proof)).status, 201);
  assert.equal((await decide('piu.suryapet', { action: 'pass' })).body.status, 'checked');
  assert.equal((await decide('piu.suryapet', { action: 'pass' })).status, 403);
  assert.equal((await decide('pdmc', { action: 'return', reason: 'Photo is not clear' })).body.status, 'returned');
  assert.equal((await call('brihaspati', 'GET', '/todo')).body[0].return_reason, 'Photo is not clear');
  assert.equal((await call('admin', 'GET', '/overview')).body.ulbs.SRP.cameras.installed.recorded, 0);
  assert.equal((await call('brihaspati', 'PUT', url, { value: 'yes', comment: 'Done' })).body.status, 'recorded');
  await decide('piu.suryapet', { action: 'pass' });
  assert.equal((await decide('pdmc', { action: 'pass' })).body.status, 'approved');
  assert.deepEqual((await call('admin', 'GET', '/overview')).body.ulbs.SRP.cameras.installed, { recorded: 1, approved: 1 });
  // Changing an approved entry sends it through both steps again.
  assert.equal((await call('brihaspati', 'PUT', url, { value: 'yes', comment: 'New comment' })).body.status, 'recorded');
  // The PIU's own entry goes straight to the PDMC.
  assert.equal((await call('piu.suryapet', 'PUT', `/items/point/${p.id}/entries/connected`, { value: 'yes' })).body.status, 'checked');
});

test('checks: scope, automatic counts and the reason for "not applicable"', async () => {
  assert.equal((await call('piu.suryapet', 'PUT', '/items/check/1:SRP/entries/answer', { value: 'na' })).status, 400);
  assert.equal((await call('piu.suryapet', 'PUT', '/items/check/1:SRP/entries/answer', { value: 'yes' })).status, 200);
  assert.equal((await call('piu.suryapet', 'PUT', '/items/check/5/entries/answer', { value: 'yes' })).status, 403);
  assert.equal((await call('piu.khammam', 'PUT', '/items/check/5/entries/answer', { value: 'yes' })).status, 200);
  assert.equal((await call('admin', 'PUT', '/items/check/9/entries/answer', { value: 'yes' })).status, 400);
  const checks = (await call('viewer', 'GET', '/checks?ulb=SRP')).body;
  assert.equal(checks.length, 16);
  assert.equal(checks[0].answer.value, 'yes');
  assert.equal(checks[0].tally.yes, 1);
  assert.deepEqual(checks[8].bars[0], { label: 'Poles working', recorded: 0, approved: 0, target: 200 });
  assert.equal(checks[9].bars[0].recorded, 1);
  assert.equal(checks[9].bars[0].approved, 0);
});

test('AI values: baseline changes need a reason and samples never count', async () => {
  const e2 = (await call('admin', 'GET', '/software')).body.find((s) => s.code === 'E2');
  const m = (await call('admin', 'POST', `/software/${e2.id}/measures`, { name: 'Time to clear a jam', unit: 'minutes', direction: 'down', baseline: 40, baseline_period: '2026-27' })).body;
  assert.equal((await call('admin', 'PUT', `/measures/${m.id}/values/1`, { value: 30 })).status, 200);
  assert.equal((await call('admin', 'PUT', `/measures/${m.id}/values/2`, { value: 'abc' })).status, 400);
  assert.equal((await call('admin', 'PUT', `/measures/${m.id}/baseline`, { baseline: 45 })).status, 400);
  assert.equal((await call('admin', 'PUT', `/measures/${m.id}/baseline`, { baseline: 45, reason: 'Recount' })).status, 200);
  const h = (await call('admin', 'GET', `/items/measure/${m.id}`)).body.history;
  assert.match(h[0].text, /from 40 to 45/);
  assert.equal((await call('admin', 'DELETE', '/samples')).status, 200);
  assert.equal((await call('admin', 'GET', '/points')).body.filter((p) => p.is_sample).length, 0);
});

test('street tiles exist inside the ULBs only', async () => {
  const get = (t) => fetch(`${base}/osm/${t}.pbf`);
  const inside = await get('14/11815/7399'); // Suryapet town
  assert.equal(inside.status, 200);
  assert.ok((await inside.arrayBuffer()).byteLength > 1000);
  assert.equal((await get('14/11700/7399')).status, 204);
});

test('map layers: upload, replace, go back, and who may do it', async () => {
  const area = (x = 79.6, y = 17.1) => ({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'A', junk: 1 }, geometry: { type: 'Polygon', coordinates: [[[x, y], [x + 0.1, y], [x + 0.1, y + 0.1], [x, y]]] } }] });
  const body = { name: 'Wards', color: '#ff5da2', show_names: true, file_name: 'wards.kml', data: area() };
  const list = async () => (await call('viewer', 'GET', '/map-layers')).body;
  assert.deepEqual((await list()).map((l) => [l.key, l.shapes, l.id]), [['districts', 33, null], ['state', 1, null]]);
  assert.equal((await call('brihaspati', 'POST', '/map-layers', body)).status, 403);
  assert.equal((await call('', 'POST', '/map-layers', body)).status, 401);
  assert.match((await call('pdmc', 'POST', '/map-layers', { ...body, data: area(10, 50) })).body.error, /Telangana/);
  assert.match((await call('pdmc', 'POST', '/map-layers', { ...body, data: { type: 'FeatureCollection', features: [] } })).body.error, /No shapes/);
  assert.equal((await call('pdmc', 'POST', '/map-layers', { ...body, color: 'red;' })).status, 400);
  const made = (await call('pdmc', 'POST', '/map-layers', body)).body;
  const data = (await call('viewer', 'GET', `/map-layers/${made.key}/data`)).body;
  assert.deepEqual(data.features[0].properties, { name: 'A', description: '' });
  assert.equal((await call('admin', 'PUT', `/map-layers/${made.id}`, { ...body, name: 'Wards 2', data: undefined })).status, 200);
  assert.deepEqual((await list())[2].name, 'Wards 2');
  // An own district file takes the place of the first one, twice, and can be taken back.
  for (const n of [1, 2]) {
    const own = (await call('admin', 'POST', '/map-layers', { ...body, slot: 'districts' })).body;
    const [d] = await list();
    assert.deepEqual([d.id, d.shapes, d.version], [own.id, 1, n]);
  }
  assert.equal((await call('admin', 'DELETE', `/map-layers/${(await list())[0].id}`)).status, 200);
  assert.equal((await call('viewer', 'GET', '/map-layers/districts/data')).body.features.length, 33);
  const line = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[79, 17], [80, 18]] } }] };
  assert.match((await call('admin', 'POST', '/map-layers', { ...body, slot: 'state', data: line })).body.error, /closed area/);
  assert.equal((await call('admin', 'DELETE', `/map-layers/${made.id}`)).status, 200);
});

test('files: only real photos and PDFs', async () => {
  const p = (await call('admin', 'GET', '/points')).body[0];
  const send = (bytes, name) => {
    const f = new FormData();
    f.set('file', new Blob([bytes]), name);
    return call('brihaspati', 'POST', `/items/point/${p.id}/files`, f);
  };
  assert.equal((await send('<script>alert(1)</script>', 'photo.jpg')).status, 400);
  const ok = await send(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]), 'పోల్ photo.jpg');
  assert.equal(ok.status, 201);
  const got = await call('viewer', 'GET', `/files/${ok.body.id}`);
  assert.equal(got.headers.get('content-type'), 'image/jpeg');
  assert.equal((await call('', 'GET', `/files/${ok.body.id}`)).status, 401);
  assert.equal((await call('admin', 'GET', `/items/point/${p.id}`)).body.files[0].original_name, 'పోల్ photo.jpg');
});

test('only NIUM approves a pole place, and moving the pole asks again', async () => {
  const pole = (await call('admin', 'GET', '/points')).body.find((p) => p.kind === 'pole');
  assert.equal((await call('brihaspati', 'POST', `/points/${pole.id}/site`, { approved: true })).status, 403);
  assert.equal((await call('pdmc', 'POST', `/points/${pole.id}/site`, { approved: true })).status, 200);
  const get = async () => (await call('admin', 'GET', '/points')).body.find((p) => p.id === pole.id);
  assert.equal((await get()).stage, 'planned');
  assert.equal((await call('brihaspati', 'PUT', `/points/${pole.id}`, { ...pole, lat: pole.lat + 0.0005 })).status, 200);
  assert.equal((await get()).stage, 'suggested');
});
