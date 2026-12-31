import express, { Router } from 'express';
import { canManageLayers } from '../../shared/access.js';
import { bad, denied, log, missing, readData, text } from '../lib.js';

const BUILT_IN = {
  districts: { name: 'Districts', color: '#ffffff', data: readData('districts.geojson') },
  state: { name: 'State boundary', color: '#ffffff', data: readData('state.geojson') },
};
const SOURCE = 'OpenStreetMap, December 2026';
const DEPTH = { Point: 0, MultiPoint: 1, LineString: 1, MultiLineString: 2, Polygon: 2, MultiPolygon: 3 };
const AREA = [77, 15.6, 81.5, 20.1]; // Telangana with a small margin
const MAX_SHAPES = 50_000;
const MAX_CORNERS = 1_000_000;

// Keeps only what the map needs: the shape, its name and its description.
function clean(input, slot) {
  if (input?.type !== 'FeatureCollection' || !Array.isArray(input.features) || !input.features.length) throw bad('No shapes were found in this file.');
  if (input.features.length > MAX_SHAPES) throw bad(`This file has more than ${MAX_SHAPES.toLocaleString('en-IN')} shapes. Split it into smaller files.`);
  let corners = 0;
  let inside = false;
  const walk = (c, depth) => {
    if (!Array.isArray(c)) throw bad('A shape in this file is damaged.');
    if (depth) return c.map((x) => walk(x, depth - 1));
    const [x, y] = c;
    if (typeof x !== 'number' || typeof y !== 'number' || !(Math.abs(x) <= 180) || !(Math.abs(y) <= 90)) throw bad('The positions are not latitude and longitude. Save the file again as KML in WGS 84.');
    if (++corners > MAX_CORNERS) throw bad('This file is too detailed. Simplify the lines and try again.');
    if (x >= AREA[0] && x <= AREA[2] && y >= AREA[1] && y <= AREA[3]) inside = true;
    return [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6];
  };
  const features = input.features.map((f) => {
    const type = f?.geometry?.type;
    if (!Object.hasOwn(DEPTH, type)) throw bad('A shape in this file is of an unknown kind.');
    return {
      type: 'Feature',
      properties: { name: String(f.properties?.name ?? '').slice(0, 200), description: String(f.properties?.description ?? '').slice(0, 500) },
      geometry: { type, coordinates: walk(f.geometry.coordinates, DEPTH[type]) },
    };
  });
  if (!inside) throw bad('Nothing in this file is in Telangana.');
  if (slot === 'state' && !features.some((f) => f.geometry.type.endsWith('Polygon'))) throw bad('The state boundary must be a closed area, not a line.');
  if (slot === 'districts' && !features.some((f) => /Polygon|Line/.test(f.geometry.type))) throw bad('District boundaries must be areas or lines, not points.');
  return { json: JSON.stringify({ type: 'FeatureCollection', features }), shapes: features.length };
}

const details = (b) => {
  const color = String(b.color || '');
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw bad('Choose a colour.');
  return [text(b.name, 'Name', { required: true, max: 80 }), color, b.show_names !== false];
};

export function layerRoutes(db) {
  const r = Router();
  const COLUMNS = 'l.id, l.slot, l.name, l.color, l.show_names, l.file_name, l.shapes, l.version, l.uploaded_at, u.name AS by_name';
  const manage = (req, _res, next) => {
    if (!canManageLayers(req.user)) throw denied();
    next();
  };
  const big = express.json({ limit: '40mb' });

  r.get('/map-layers', async (_req, res) => {
    const rows = await db.q(`SELECT ${COLUMNS} FROM map_layers l LEFT JOIN users u ON u.id = l.uploaded_by ORDER BY l.id`);
    const slots = Object.entries(BUILT_IN).map(([slot, b]) => {
      const own = rows.find((x) => x.slot === slot);
      return own ? { ...own, key: slot } : { key: slot, slot, id: null, name: b.name, color: b.color, show_names: slot === 'districts', file_name: SOURCE, shapes: b.data.features.length, version: 0 };
    });
    res.json([...slots, ...rows.filter((x) => !x.slot).map((x) => ({ ...x, key: String(x.id) }))]);
  });

  r.get('/map-layers/:key/data', async (req, res) => {
    const { key } = req.params;
    const slot = Object.hasOwn(BUILT_IN, key);
    const [row] = slot
      ? await db.q('SELECT data FROM map_layers WHERE slot = $1', [key])
      : await db.q('SELECT data FROM map_layers WHERE id = $1', [Number(key) || 0]);
    if (row) res.type('json').send(row.data);
    else if (slot) res.json(BUILT_IN[key].data);
    else throw missing();
  });

  // A new layer, or an own file in place of the districts or the state boundary.
  r.post('/map-layers', manage, big, async (req, res) => {
    const b = req.body || {};
    const slot = b.slot || null;
    if (slot && !Object.hasOwn(BUILT_IN, slot)) throw bad('Unknown layer.');
    const { json, shapes } = clean(b.data, slot);
    const file = text(b.file_name, 'File name', { required: true, max: 200 });
    const id = await db.tx(async (q) => {
      const [old] = slot ? await q('DELETE FROM map_layers WHERE slot = $1 RETURNING version', [slot]) : [];
      const [row] = await q(
        `INSERT INTO map_layers (slot, name, color, show_names, file_name, shapes, data, version, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [slot, ...details(b), file, shapes, json, (old?.version || 0) + 1, req.user.id]);
      await log(q, 'map', slot || row.id, req.user.id, `Map layer "${b.name}" uploaded from ${file}, ${shapes} shapes`);
      return row.id;
    });
    res.status(201).json({ id, key: slot || String(id) });
  });

  // Changes the name or colour, and the file too when a new one is sent.
  r.put('/map-layers/:id', manage, big, async (req, res) => {
    const id = Number(req.params.id) || 0;
    const b = req.body || {};
    await db.tx(async (q) => {
      const [old] = await q('SELECT slot FROM map_layers WHERE id = $1', [id]);
      if (!old) throw missing();
      await q('UPDATE map_layers SET name = $2, color = $3, show_names = $4 WHERE id = $1', [id, ...details(b)]);
      if (b.data) {
        const { json, shapes } = clean(b.data, old.slot);
        const file = text(b.file_name, 'File name', { required: true, max: 200 });
        await q('UPDATE map_layers SET data = $2, shapes = $3, file_name = $4, version = version + 1, uploaded_by = $5, uploaded_at = now() WHERE id = $1', [id, json, shapes, file, req.user.id]);
        await log(q, 'map', old.slot || id, req.user.id, `Map layer "${b.name}" replaced from ${file}, ${shapes} shapes`);
      }
    });
    res.json({ ok: true });
  });

  // Deleting an own district or state file brings back the one that comes with the app.
  r.delete('/map-layers/:id', manage, async (req, res) => {
    const [old] = await db.q('DELETE FROM map_layers WHERE id = $1 RETURNING slot, name', [Number(req.params.id) || 0]);
    if (!old) throw missing();
    await log(db.q, 'map', old.slot || req.params.id, req.user.id, `Map layer "${old.name}" deleted`);
    res.json({ ok: true });
  });
  return r;
}
