import { strFromU8, unzipSync } from 'fflate';

const all = (el, name) => [...el.getElementsByTagNameNS('*', name)];
const child = (el, name) => [...el.children].find((c) => c.localName === name);
const said = (el, name) => child(el, name)?.textContent.trim() || '';

function corners(el) {
  const c = all(el, 'coordinates')[0]?.textContent.trim();
  if (!c) return [];
  return c.split(/\s+/).map((t) => t.split(',').slice(0, 2).map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite));
}
const closed = (line) => line.length > 3 && line[0][0] === line.at(-1)[0] && line[0][1] === line.at(-1)[1];

// The shapes of one placemark, also when they sit inside MultiGeometry.
function shapes(el) {
  const out = [];
  for (const p of all(el, 'Point')) if (corners(p)[0]) out.push({ type: 'Point', coordinates: corners(p)[0] });
  for (const l of all(el, 'LineString')) if (corners(l).length > 1) out.push({ type: 'LineString', coordinates: corners(l) });
  const areas = all(el, 'Polygon');
  for (const a of areas) {
    const outer = all(a, 'outerBoundaryIs')[0];
    const rings = [outer, ...all(a, 'innerBoundaryIs')].filter(Boolean).map(corners).filter((r) => r.length > 3);
    if (rings.length) out.push({ type: 'Polygon', coordinates: rings });
  }
  for (const r of all(el, 'LinearRing')) if (!r.closest('Polygon') && !areas.some((a) => a.contains(r)) && corners(r).length > 3) out.push({ type: 'Polygon', coordinates: [corners(r)] });
  return out;
}

function fromKml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This KML file is damaged and cannot be read.');
  const marks = all(doc, 'Placemark').map((el) => ({
    name: said(el, 'name'),
    description: said(el, 'description').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
    fields: Object.fromEntries([...all(el, 'SimpleData').map((d) => [d.getAttribute('name'), d.textContent.trim()]), ...all(el, 'Data').map((d) => [d.getAttribute('name'), d.textContent.trim()])]),
    shapes: shapes(el),
  })).filter((m) => m.shapes.length);
  if (!marks.length) throw new Error(all(doc, 'NetworkLink').length ? 'This KML only links to another file. Open it in Google Earth and save the layer itself as KML.' : 'No shapes were found in this file.');
  // Map software often leaves the name empty or the same everywhere, and keeps the real one in a field such as DISTRICT.
  const different = (list) => new Set(list.filter(Boolean)).size;
  if (marks.length > 1 && different(marks.map((m) => m.name)) < 2) {
    const fields = [...new Set(marks.flatMap((m) => Object.keys(m.fields)))].filter((f) => /name|dist|mandal|ward|ulb|label/i.test(f));
    const best = fields.map((f) => [f, different(marks.filter((m) => !/^[\d.]*$/.test(m.fields[f] || '')).map((m) => m.fields[f]))]).sort((a, b) => b[1] - a[1])[0];
    if (best?.[1] > 1) for (const m of marks) m.name = m.fields[best[0]] || m.name;
  }
  return { type: 'FeatureCollection', features: marks.flatMap((m) => m.shapes.map((geometry) => ({ type: 'Feature', properties: { name: m.name, description: m.description }, geometry }))) };
}

// Reads KML, KMZ or GeoJSON into GeoJSON.
export async function readLayerFile(file, { areas = false } = {}) {
  if (file.size > 60 * 1024 * 1024) throw new Error('The file is larger than 60 MB. Simplify it first.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let data;
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    let inside;
    try {
      inside = Object.entries(unzipSync(bytes, { filter: (f) => /\.kml$/i.test(f.name) && f.originalSize < 200 * 1024 * 1024 }));
    } catch {
      throw new Error('This KMZ file is damaged and cannot be read.');
    }
    if (!inside.length) throw new Error('This zip holds no KML file.');
    data = fromKml(strFromU8((inside.find(([n]) => n === 'doc.kml') || inside[0])[1]));
  } else {
    const text = new TextDecoder().decode(bytes).replace(/^\uFEFF/, '');
    if (text.trimStart().startsWith('{')) {
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error('This file is damaged and cannot be read.');
      }
      const label = (p) => p?.name ?? p?.Name ?? p?.NAME ?? Object.entries(p || {}).find(([k]) => /name|dist/i.test(k))?.[1] ?? '';
      if (Array.isArray(data.features)) data.features = data.features.filter((f) => f?.geometry).map((f) => ({ ...f, properties: { name: label(f.properties), description: '' } }));
    } else if (text.includes('<')) data = fromKml(text);
    else throw new Error('Choose a KML or KMZ file.');
  }
  // Boundaries are often drawn as closed lines. Treat those as areas.
  if (areas) for (const f of data.features || []) if (f.geometry.type === 'LineString' && closed(f.geometry.coordinates)) f.geometry = { type: 'Polygon', coordinates: [f.geometry.coordinates] };
  return data;
}
