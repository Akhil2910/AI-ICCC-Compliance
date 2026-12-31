// Draws the state mask, the boundaries and the uploaded layers.
const FONT = ['Inter Variable', 'sans-serif'];
const WORLD = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
const polygons = (f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : []);
const size = (ring) => Math.abs(ring.reduce((s, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return s + x * b - a * y; }, 0)) / 2;

export function stateBox(state) {
  let b = [180, 90, -180, -90];
  for (const f of state.features) for (const p of polygons(f)) for (const [x, y] of p[0]) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  return b;
}
// Everything except the state, to cover the picture outside it.
export const outside = (state) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [WORLD, ...state.features.flatMap((f) => polygons(f).map((p) => p[0]))] } });

// A place for the name of each area: the middle of the widest stretch inside its largest part.
function middle(f) {
  const ring = polygons(f).map((p) => p[0]).sort((a, b) => size(b) - size(a))[0];
  if (!ring) return null;
  const ys = ring.map((p) => p[1]);
  const [low, high] = [ys.reduce((a, b) => Math.min(a, b)), ys.reduce((a, b) => Math.max(a, b))];
  let best = null;
  for (const t of [0.5, 0.42, 0.58, 0.34, 0.66]) {
    const y = low + (high - low) * t;
    const cuts = [];
    ring.forEach(([x1, y1], i) => {
      const [x2, y2] = ring[(i + 1) % ring.length];
      if (y1 > y !== y2 > y) cuts.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
    });
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) if (!best || cuts[i + 1] - cuts[i] > best[2] * 1.15) best = [(cuts[i] + cuts[i + 1]) / 2, y, cuts[i + 1] - cuts[i]];
  }
  return best && [best[0], best[1]];
}

const sources = (key) => [`over-${key}`, `over-${key}-names`];

export function drawOverlays(m, drawn, layers, before) {
  for (const id of drawn) if (m.getLayer(id)) m.removeLayer(id);
  for (const s of Object.keys(m.getStyle().sources)) if (s.startsWith('over-')) m.removeSource(s);
  const ids = [];
  const add = (spec) => {
    m.addLayer(spec, before);
    ids.push(spec.id);
  };
  for (const { key, slot, color, show_names, data } of layers) {
    const [src, names] = sources(key);
    m.addSource(src, { type: 'geojson', data, tolerance: 0.2 });
    const line = ['!=', ['geometry-type'], 'Point'];
    if (!slot) add({ id: `${src}-fill`, type: 'fill', source: src, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': color, 'fill-opacity': 0.12 } });
    const wide = slot === 'state' ? 3.5 : slot ? 1.4 : 2.6;
    add({ id: `${src}-edge`, type: 'line', source: src, filter: line, paint: { 'line-color': '#14173c', 'line-opacity': 0.6, 'line-width': wide + 2.4 } });
    add({ id: `${src}-line`, type: 'line', source: src, filter: line, paint: { 'line-color': color, 'line-width': wide, ...(slot === 'districts' ? { 'line-dasharray': [4, 2] } : {}) } });
    if (!slot) add({ id: `${src}-dot`, type: 'circle', source: src, filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 5.5, 'circle-color': color, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } });
    if (!show_names) continue;
    m.addSource(names, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: data.features.filter((f) => f.properties.name).map((f) => {
        if (/Point|Line/.test(f.geometry.type)) return f;
        const at = middle(f);
        return at && { type: 'Feature', properties: f.properties, geometry: { type: 'Point', coordinates: at } };
      }).filter(Boolean) },
    });
    const text = { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': slot ? 12.5 : 12, 'text-max-width': 8 };
    const paint = { 'text-color': '#ffffff', 'text-halo-color': '#14173c', 'text-halo-width': 1.5 };
    add({ id: `${src}-name`, type: 'symbol', source: names, filter: ['==', ['geometry-type'], 'Point'], ...(slot ? { maxzoom: 11 } : {}), paint, layout: slot ? { ...text, 'text-letter-spacing': 0.08 } : { ...text, 'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': 0.8 } });
    add({ id: `${src}-line-name`, type: 'symbol', source: names, minzoom: 10, filter: ['==', ['geometry-type'], 'LineString'], paint, layout: { ...text, 'symbol-placement': 'line' } });
  }
  return ids;
}
