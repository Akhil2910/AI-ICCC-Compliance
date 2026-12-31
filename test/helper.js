// Starts the whole app with an empty database for a test file.
// With TEST_DATABASE_URL set, the tests use that PostgreSQL server, in a schema of their own that is removed afterwards.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';

export const WHO = ['admin', 'brihaspati', 'piu.suryapet', 'piu.khammam', 'pdmc', 'viewer'];
export const jpg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2])]);

export async function start() {
  const files = fs.mkdtempSync(path.join(os.tmpdir(), 'iccc-'));
  let url = process.env.TEST_DATABASE_URL;
  let clean = async () => {};
  if (url) {
    const { default: pg } = await import('pg');
    const schema = `test_${crypto.randomBytes(6).toString('hex')}`;
    const run = async (sql) => {
      const c = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
      await c.connect();
      await c.query(sql);
      await c.end();
    };
    await run(`CREATE SCHEMA ${schema}`);
    clean = () => run(`DROP SCHEMA ${schema} CASCADE`);
    url += `${url.includes('?') ? '&' : '?'}options=${encodeURIComponent(`-c search_path=${schema}`)}`;
  }
  const db = await openDb({ url });
  await seed(db, 'test-pass-123');
  const server = createApp(db, { uploadDir: files }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const cookies = {};
  // call('pdmc', 'GET', '/points') answers { status, headers, body }. An empty name means signed out.
  const call = async (who, method, to, body) => {
    const form = body instanceof FormData;
    const res = await fetch(`${base}/api${to}`, {
      method,
      headers: { cookie: cookies[who] || '', 'X-App': 'iccc', ...(body && !form ? { 'content-type': 'application/json' } : {}) },
      body: form ? body : body && JSON.stringify(body),
    });
    const json = (res.headers.get('content-type') || '').includes('json');
    return { status: res.status, headers: res.headers, body: json ? await res.json() : await res.arrayBuffer() };
  };
  const signIn = async (who) => {
    const r = await call('', 'POST', '/login', { email: `${who}@iccc.local`, password: 'test-pass-123' });
    cookies[who] = r.headers.get('set-cookie').split(';')[0];
  };
  await Promise.all(WHO.map(signIn));
  const addFile = (who, item, key = '', blob = jpg(), name = 'photo.jpg') => {
    const form = new FormData();
    form.set('key', key);
    form.set('file', blob, name);
    return call(who, 'POST', `/items/${item}/files`, form);
  };
  const stop = async () => {
    server.closeAllConnections();
    server.close();
    await db.close();
    await clean();
    fs.rmSync(files, { recursive: true, force: true });
  };
  return { base, db, call, signIn, addFile, cookies, stop };
}
