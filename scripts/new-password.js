// Gives the starting logins (…@iccc.local) one new password, when the first one was lost. Records are not touched.
// Stop the app first when it runs without a PostgreSQL server, then: npm run new-password
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../server/db.js';
import { hashPassword } from '../server/lib.js';
import { savePassword } from '../server/seed.js';

const root = fileURLToPath(new URL('..', import.meta.url));
if (fs.existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));
const storage = path.resolve(root, process.env.STORAGE_DIR || 'storage');
const db = await openDb({ url: process.env.DATABASE_URL, dir: path.join(storage, 'db') }).catch((e) => {
  console.error(e.message);
  process.exit(1);
});
const password = crypto.randomBytes(9).toString('base64url');
const users = await db.q(`SELECT id, email FROM users WHERE email LIKE '%@iccc.local' ORDER BY id`);
const hashes = await Promise.all(users.map(() => hashPassword(password)));
await db.tx(async (q) => {
  for (const [i, u] of users.entries()) {
    await q('UPDATE users SET password_hash = $2 WHERE id = $1', [u.id, hashes[i]]);
    await q('DELETE FROM sessions WHERE user_id = $1', [u.id]);
  }
});
await db.close();
if (!users.length) {
  console.error('There are no starting logins yet. Start the app once first.');
  process.exit(1);
}
console.log(`A new password is set. It is in this file: ${savePassword(storage, password, users.map((u) => u.email))}`);
