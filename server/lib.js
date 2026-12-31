import crypto from 'node:crypto';
import fs from 'node:fs';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const bad = (m) => new HttpError(400, m);
export const denied = (m = 'Your login cannot do this.') => new HttpError(403, m);
export const missing = (m = 'Not found.') => new HttpError(404, m);

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 32);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}
export async function checkPassword(password, stored) {
  const [salt, key] = stored.split(':');
  const got = await scrypt(password, Buffer.from(salt, 'hex'), 32);
  return crypto.timingSafeEqual(got, Buffer.from(key, 'hex'));
}
export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export const readData = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));

export const ulbGeo = readData('ulbs.geojson');
export const ULBS = ulbGeo.features.map((f) => f.properties);
export const CHECKS = readData('checks.json');

export function ulbAt(lng, lat) {
  for (const f of ulbGeo.features) if (inRing(lng, lat, f.geometry.coordinates[0])) return f.properties.code;
  return null;
}
function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function text(v, label, { required = false, max = 500 } = {}) {
  const s = v == null ? '' : String(v).trim();
  if (required && !s) throw bad(`${label} is needed.`);
  if (s.length > max) throw bad(`${label} is too long (at most ${max} characters).`);
  return s;
}
export function number(v, label) {
  const n = typeof v === 'number' ? v : v == null || String(v).trim() === '' ? NaN : Number(v);
  if (!Number.isFinite(n)) throw bad(`${label} must be a number.`);
  return n;
}
export function oneOf(v, list, label) {
  if (!list.includes(v)) throw bad(`${label}: choose one from the list.`);
  return v;
}
export function someOf(v, list, label) {
  if (!Array.isArray(v)) return [];
  for (const x of v) oneOf(x, list, label);
  return [...new Set(v)];
}
export const log = (q, type, id, userId, line) =>
  q('INSERT INTO history (item_type, item_id, text, user_id) VALUES ($1,$2,$3,$4)', [type, String(id), line, userId]);
