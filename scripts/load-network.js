// Loads the lines of a KML file into the network layer.
// Stop the app first when it runs without a PostgreSQL server, then:
//   npm run load-network -- path/to/network.kml "Owner name"
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../server/db.js';
import { ulbAt } from '../server/lib.js';

const root = fileURLToPath(new URL('..', import.meta.url));
if (fs.existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));
const [file, owner = ''] = process.argv.slice(2);
if (!file) {
  console.error('Give the KML file: npm run load-network -- network.kml "Owner name"');
  process.exit(1);
}
const plain = (s) => s.replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
const kml = fs.readFileSync(file, 'utf8');
const links = [];
let outside = 0;
for (const [mark] of kml.matchAll(/<Placemark[\s>].*?<\/Placemark>/gs)) {
  const name = plain(mark.match(/<name>(.*?)<\/name>/s)?.[1] || '') || 'Unnamed link';
  for (const [, body] of mark.matchAll(/<LineString[\s>].*?<coordinates>(.*?)<\/coordinates>/gs)) {
    const line = body.trim().split(/\s+/).map((c) => c.split(',').slice(0, 2).map(Number));
    if (line.length < 2 || line.flat().some((n) => !Number.isFinite(n))) continue;
    const ulb = line.map(([x, y]) => ulbAt(x, y)).find(Boolean);
    if (ulb) links.push([name, ulb, owner, JSON.stringify(line)]);
    else outside += 1;
  }
}
const db = await openDb({ url: process.env.DATABASE_URL, dir: path.join(path.resolve(root, process.env.STORAGE_DIR || 'storage'), 'db') }).catch((e) => {
  console.error(e.message);
  process.exit(1);
});
await db.tx(async (q) => {
  for (const l of links) await q('INSERT INTO network_links (name, ulb, owner, coordinates) VALUES ($1,$2,$3,$4)', l);
});
await db.close();
console.log(`${links.length} lines loaded.${outside ? ` ${outside} skipped: no part of them is inside the 26 ULBs.` : ''}`);
