import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const schema = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

// The built-in database is damaged if two programs open it together, so the first one holds a lock.
// The system frees the lock when the program ends, even after a crash. (Windows and Linux; there is no lock on macOS.)
async function lock(dir) {
  const name = `iccc-${crypto.createHash('sha256').update(path.resolve(dir).toLowerCase()).digest('hex').slice(0, 24)}`;
  const address = { win32: `\\\\.\\pipe\\${name}`, linux: `\0${name}` }[process.platform];
  if (!address) return () => {};
  const holder = net.createServer((c) => c.destroy());
  await new Promise((ok, fail) => holder.once('error', fail).listen(address, ok)).catch((e) => {
    throw e.code === 'EADDRINUSE' || e.code === 'EACCES' ? new Error('The app is already running. Stop it first.') : e;
  });
  holder.unref();
  return () => holder.close();
}

// With DATABASE_URL the app uses a PostgreSQL server.
// Without it, the app keeps a small PostgreSQL database in a folder, so nothing has to be installed.
export async function openDb({ url, dir }) {
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url });
    await pool.query(schema);
    return {
      q: async (text, params) => (await pool.query(text, params)).rows,
      tx: async (fn) => {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const out = await fn(async (text, params) => (await c.query(text, params)).rows);
          await c.query('COMMIT');
          return out;
        } catch (e) {
          await c.query('ROLLBACK');
          throw e;
        } finally {
          c.release();
        }
      },
      close: () => pool.end(),
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const unlock = dir ? await lock(dir) : () => {};
  if (dir) fs.mkdirSync(path.dirname(dir), { recursive: true });
  const db = await PGlite.create(dir || undefined);
  await db.exec(schema);
  return {
    q: async (text, params) => (await db.query(text, params)).rows,
    tx: (fn) => db.transaction((t) => fn(async (text, params) => (await t.query(text, params)).rows)),
    close: async () => {
      await db.close();
      unlock();
    },
  };
}
