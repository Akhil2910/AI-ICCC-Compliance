import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDb } from './db.js';
import { addMissingPius, savePassword, seed } from './seed.js';

const root = fileURLToPath(new URL('..', import.meta.url));
if (fs.existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));
const env = process.env;
const storage = path.resolve(root, env.STORAGE_DIR || 'storage');

if (!fs.existsSync(path.join(root, 'web/dist/index.html'))) {
  console.error('The web pages are not built yet. Run: npm run build');
  process.exit(1);
}
const db = await openDb({ url: env.DATABASE_URL, dir: path.join(storage, 'db') }).catch((e) => {
  console.error(e.message);
  process.exit(1);
});
const made = await seed(db, env.FIRST_PASSWORD);
if (made) console.log(`First start. The password for the starting logins is in this file: ${savePassword(storage, made)}`);
await addMissingPius(db);

const app = createApp(db, {
  uploadDir: path.join(storage, 'files'),
  secureCookie: env.HTTPS === 'yes',
  trustProxy: env.HTTPS === 'yes',
});
const port = Number(env.PORT) || 4310;
const host = env.HOST || '127.0.0.1';
const server = app.listen(port, host, (err) => {
  if (err) {
    console.error(err.code === 'EADDRINUSE' ? `Port ${port} is already in use. Set another PORT in .env.` : err);
    process.exit(1);
  }
  console.log(`Ready: http://${host === '127.0.0.1' ? 'localhost' : host}:${port}`);
});
const stop = () => {
  server.close(async () => {
    await db.close();
    process.exit(0);
  });
  server.closeAllConnections();
};
process.on('SIGTERM', stop);
// In a window, Ctrl+C is also "copy", so stopping takes two presses.
let pressed = 0;
process.on('SIGINT', () => {
  if (!process.stdout.isTTY || Date.now() - pressed < 5000) return stop();
  pressed = Date.now();
  console.log('Still running. To stop the app, press Ctrl+C again within 5 seconds.');
});
