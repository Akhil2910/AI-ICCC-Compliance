import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { HttpError, ulbGeo } from './lib.js';
import { authRoutes, whoIs } from './routes/auth.js';
import { entryRoutes } from './routes/entries.js';
import { fileRoutes } from './routes/files.js';
import { layerRoutes } from './routes/layers.js';
import { overviewRoutes } from './routes/overview.js';
import { pointRoutes } from './routes/points.js';
import { settingsRoutes } from './routes/settings.js';
import { softwareRoutes } from './routes/software.js';

const OSM = fileURLToPath(new URL('../data/osm', import.meta.url));
const DIST = fileURLToPath(new URL('../web/dist', import.meta.url));

export function createApp(db, { uploadDir, secureCookie = false, trustProxy = false }) {
  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      // Google's key check needs the site's address, so the origin is sent and nothing more.
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob: https://tile.googleapis.com https://tiles.maps.eox.at; connect-src 'self' https://tile.googleapis.com https://tiles.maps.eox.at; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    });
    next();
  });

  const api = express.Router();
  api.use((req, _res, next) => {
    // Other websites cannot send this header, so they cannot act with a signed-in person's session.
    if (req.method !== 'GET' && req.get('X-App') !== 'iccc') throw new HttpError(403, 'Request refused.');
    next();
  });
  // Uploaded map layers are large; their own route reads them after the sign-in check.
  const small = express.json({ limit: '200kb' });
  api.use((req, res, next) => (req.path.startsWith('/map-layers') ? next() : small(req, res, next)));
  api.use(authRoutes(db, { secureCookie }));
  api.use(whoIs(db), (req, _res, next) => {
    if (!req.user) throw new HttpError(401, 'Please sign in.');
    next();
  });
  api.get('/ulbs', (_req, res) => res.json(ulbGeo));
  for (const routes of [settingsRoutes, overviewRoutes, pointRoutes, entryRoutes, softwareRoutes, layerRoutes]) api.use(routes(db));
  api.use(fileRoutes(db, { uploadDir }));
  api.use(() => {
    throw new HttpError(404, 'Not found.');
  });

  app.use('/api', api);
  // OpenStreetMap tiles of the 26 ULBs. They are stored compressed; outside the ULBs there are none.
  app.use('/osm', express.static(OSM, { maxAge: '1d', setHeaders: (res) => res.set({ 'Content-Type': 'application/x-protobuf', 'Content-Encoding': 'gzip' }) }), (_req, res) => res.sendStatus(204));
  app.use(express.static(DIST));
  app.use((_req, res) => res.sendFile(path.join(DIST, 'index.html')));

  app.use((err, _req, res, _next) => {
    let status = err.status || 500;
    let message = err.message;
    if (err.code === 'LIMIT_FILE_SIZE') [status, message] = [400, 'The file is larger than 15 MB.'];
    if (err.type === 'entity.too.large') message = 'This file is too large. Simplify it and try again.';
    if (status >= 500) {
      console.error(err);
      message = 'Something went wrong. Please try again.';
    }
    res.status(status).json({ error: message });
  });
  return app;
}
