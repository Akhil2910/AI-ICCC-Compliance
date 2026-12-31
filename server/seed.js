import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { HUB_ULB } from '../shared/config.js';
import { hashPassword, readData } from './lib.js';

// One PIU login for each ULB, such as piu.kodad@iccc.local.
const PIUS = readData('ulbs.geojson').features.map(({ properties: u }) => [
  `piu.${u.name.replace('Greater ', '').replace(/\W/g, '').toLowerCase()}@iccc.local`,
  u.code === HUB_ULB ? `PIU ${u.name} (hub)` : `PIU ${u.name}`, 'piu', u.code,
]);
const USERS = [
  ['admin@iccc.local', 'Administrator', 'admin', null],
  ['brihaspati@iccc.local', 'Brihaspati Site Engineer', 'contractor', null],
  ['pdmc@iccc.local', 'PDMC Officer', 'pdmc', null],
  ['viewer@iccc.local', 'Viewer', 'viewer', null],
  ...PIUS,
];

// Fills an empty database once. Returns the first password when it had to make one.
export async function seed(db, password) {
  const [{ n }] = await db.q('SELECT count(*)::int AS n FROM users');
  if (n) return null;
  const made = password ? null : crypto.randomBytes(9).toString('base64url');
  const hashes = await Promise.all(USERS.map(() => hashPassword(password || made)));
  await db.tx(async (q) => {
    for (const [i, u] of USERS.entries())
      await q('INSERT INTO users (email, name, role, ulb, password_hash) VALUES ($1,$2,$3,$4,$5)', [...u, hashes[i]]);
    for (const s of readData('software.json'))
      await q('INSERT INTO software (code, kind, name, description) VALUES ($1,$2,$3,$4)', [s.code, s.kind, s.name, s.description]);
    for (const p of readData('suggested-poles-suryapet.json'))
      await q(`INSERT INTO points (code, kind, ulb, place, area, lat, lng, comment) VALUES ($1,'pole','SRP',$2,$3,$4,$5,$6)`,
        [p.code, p.place, p.area, p.lat, p.lng, `Suggested from map data, not surveyed. ${p.why}`]);
    // Made-up records to try the screens with. They carry a "Sample" mark and are left out of every count.
    const samples = [
      ['SAMPLE-CAM-1', 'Sample camera 1', 17.1498, 79.6215, 'Existing', 'Box', ['Traffic']],
      ['SAMPLE-CAM-2', 'Sample camera 2', 17.1452, 79.6192, 'New', 'PTZ', ['Traffic', 'Public safety']],
      ['SAMPLE-CAM-3', 'Sample camera 3', 17.1411, 79.6129, 'New', 'Dome', ['Waste']],
    ];
    for (const [code, place, lat, lng, origin, type, purposes] of samples)
      await q(`INSERT INTO points (code, kind, ulb, place, area, lat, lng, origin, camera_type, purposes, comment, is_sample)
        VALUES ($1,'camera','SRP',$2,'Sample area',$3,$4,$5,$6,$7,'Made up, for trying the screens.',TRUE)`,
        [code, place, lat, lng, origin, type, JSON.stringify(purposes)]);
    const [rev] = await q(`SELECT id FROM software WHERE code = 'E1'`);
    const [m] = await q(
      `INSERT INTO ai_measures (software_id, name, unit, direction, ulb, baseline, baseline_period, baseline_comment, is_sample)
       VALUES ($1,'Sample: property tax collected','Rs crore','up','SRP',10,'Year before the AI','Made-up figures',TRUE) RETURNING id`, [rev.id]);
    await q(`INSERT INTO ai_values VALUES ($1,1,12,'Made-up figure'), ($1,2,13.5,'Made-up figure')`, [m.id]);
  });
  return made;
}

// Version 1.0.0 had PIU logins for two ULBs only. Gives an older database the missing ones, with the password of the
// starting login of Khammam. Does nothing once that login is switched off, or when a ULB already has a PIU.
export async function addMissingPius(db) {
  for (const [email, name, role, ulb] of PIUS)
    await db.q(`INSERT INTO users (email, name, role, ulb, password_hash)
      SELECT $1, $2, $3, $4, password_hash FROM users
      WHERE email = 'piu.khammam@iccc.local' AND active AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'piu' AND ulb = $4)
      ON CONFLICT DO NOTHING`, [email, name, role, ulb]);
}

// Leaves a password that the app made in a file, so nobody has to copy it from the window.
export function savePassword(storage, password, emails = USERS.map(([email]) => email)) {
  fs.mkdirSync(storage, { recursive: true });
  const file = path.join(storage, 'PASSWORD.txt');
  fs.writeFileSync(file, `Password for all of these logins:\r\n\r\n${password}\r\n\r\n${emails.join('\r\n')}\r\n\r\nNote it down, then delete this file.\r\n`, { mode: 0o600 });
  return file;
}
