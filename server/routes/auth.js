import crypto from 'node:crypto';
import { Router } from 'express';
import { HttpError, checkPassword, sha } from '../lib.js';

const DAYS = 7;
const COOKIE = 'iccc_session';

const readCookie = (req) =>
  (req.headers.cookie || '').split(';').map((s) => s.trim().split('=')).find(([k]) => k === COOKIE)?.[1];

// Puts the signed-in person on req.user.
export const whoIs = (db) => async (req, _res, next) => {
  const token = readCookie(req);
  if (token) {
    const [u] = await db.q(
      `SELECT u.id, u.email, u.name, u.role, u.ulb FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active`,
      [sha(token)],
    );
    req.user = u;
  }
  next();
};

export function authRoutes(db, { secureCookie }) {
  const r = Router();
  const tries = new Map(); // address + email -> { n, until }

  r.post('/login', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const who = `${req.ip}|${email}`;
    const t = tries.get(who);
    if (t && t.n >= 8 && t.until > Date.now()) throw new HttpError(429, 'Too many attempts. Try again in 10 minutes.');
    const [u] = await db.q('SELECT * FROM users WHERE email = $1 AND active', [email]);
    const ok = u && (await checkPassword(String(req.body?.password || ''), u.password_hash));
    if (!ok) {
      if (tries.size > 5000) tries.clear();
      tries.set(who, { n: (t && t.until > Date.now() ? t.n : 0) + 1, until: Date.now() + 600_000 });
      throw new HttpError(401, 'The email or password is not right.');
    }
    tries.delete(who);
    const token = crypto.randomBytes(32).toString('hex');
    await db.q('DELETE FROM sessions WHERE expires_at < now()');
    await db.q(`INSERT INTO sessions VALUES ($1, $2, now() + interval '${DAYS} days')`, [sha(token), u.id]);
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: secureCookie, maxAge: DAYS * 864e5, path: '/' });
    res.json({ ok: true });
  });

  r.post('/logout', async (req, res) => {
    const token = readCookie(req);
    if (token) await db.q('DELETE FROM sessions WHERE token_hash = $1', [sha(token)]);
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ ok: true });
  });
  return r;
}
