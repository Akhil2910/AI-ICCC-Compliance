// OpenStreetMap roads, water, buildings and names, kept with the app and cut to the ULB boundaries.
// Two looks: "streets" draws them over the satellite picture, "map" draws a plain street map inside each ULB.
export const STREETS_CREDIT = 'Streets: © OpenStreetMap contributors, Overture Maps Foundation';

const FONT = ['Inter Variable', 'sans-serif'];
const byZoom = (...stops) => ['interpolate', ['exponential', 1.6], ['zoom'], ...stops];
// Road classes: 1 highway, 2 primary, 3 secondary, 4 tertiary, 5 street, 6 service lane or track, 7 path.
const width = (extra = 0) => byZoom(
  10, ['match', ['get', 'r'], 1, 1.6, 2, 1.2, 0.8],
  14, ['+', extra, ['match', ['get', 'r'], 1, 4, 2, 3.4, 3, 3, 4, 2.4, 5, 1.5, 0.8]],
  18, ['+', extra * 2, ['match', ['get', 'r'], 1, 20, 2, 18, 3, 16, 4, 14, 5, 10, 6, 6, 3]],
);

const LAYERS = [
  ['paper', 'fill', null, { map: { 'fill-color': '#f4f1ea' } }],
  ['green', 'fill', 'green', { map: { 'fill-color': '#cfe5c2' } }],
  ['civic', 'fill', 'civic', { map: { 'fill-color': '#e9e1f0' } }],
  ['water', 'fill', 'water', { map: { 'fill-color': '#a9d0ea' }, streets: { 'fill-color': '#4aa3df', 'fill-opacity': 0.35 } }],
  ['stream', 'line', 'stream', { map: { 'line-color': '#8dbfe0', 'line-width': 1.6 }, streets: { 'line-color': '#7cc4f0', 'line-width': 1.4 } }],
  ['building', 'fill', 'building', { map: { 'fill-color': '#dcd6cb', 'fill-outline-color': '#c4bcae' } }],
  ['road-edge', 'line', 'road', { map: { 'line-color': '#b9b2a6', 'line-width': width(1.4) }, streets: { 'line-color': '#14173c', 'line-opacity': 0.55, 'line-width': width(1.6) } }],
  ['road', 'line', 'road', {
    map: { 'line-color': ['match', ['get', 'r'], 1, '#f2a65a', 2, '#f8cf7c', 3, '#fbe6a6', '#ffffff'], 'line-width': width() },
    streets: { 'line-color': ['match', ['get', 'r'], 1, '#ffc27a', 2, '#ffe0a0', 3, '#fff0c4', '#ffffff'], 'line-width': width() },
  }],
  ['rail', 'line', 'rail', { map: { 'line-color': '#6f6a75', 'line-width': 2, 'line-dasharray': [3, 2] }, streets: { 'line-color': '#f0eef5', 'line-width': 2, 'line-dasharray': [3, 2] } }],
];
const text = (dark, halo) => ({ 'text-color': dark, 'text-halo-color': halo, 'text-halo-width': 1.6 });
const NAMES = [
  ['road-name', 'road', ['has', 'n'], 14, { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-size': 12 }, '#4a4438'],
  ['road-number', 'road', ['has', 'f'], 11, { 'symbol-placement': 'line', 'symbol-spacing': 350, 'text-field': ['get', 'f'], 'text-size': 12 }, '#8a3d00'],
  ['water-name', 'water', ['has', 'n'], 13, { 'text-field': ['get', 'n'], 'text-size': 12 }, '#1f5f8b'],
  ['civic-name', 'civic', ['has', 'n'], 15, { 'text-field': ['get', 'n'], 'text-size': 11.5, 'text-max-width': 9 }, '#5c3f7a'],
  ['building-name', 'building', ['has', 'n'], 16, { 'text-field': ['get', 'n'], 'text-size': 11, 'text-max-width': 9 }, '#5b554a'],
  ['place-name', 'place', ['>', ['get', 'b'], 1], 12, { 'text-field': ['get', 'n'], 'text-size': 13, 'text-max-width': 8 }, '#2c2f45'],
];

export function addStreets(m, before) {
  m.addSource('osm', { type: 'vector', tiles: [`${location.origin}/osm/{z}/{x}/{y}.pbf`], minzoom: 10, maxzoom: 14, bounds: [79.08, 16.84, 80.87, 18.61] });
  const hidden = { visibility: 'none' };
  for (const [id, type, layer] of LAYERS)
    m.addLayer({
      id: `osm-${id}`, type, source: layer ? 'osm' : 'ulbs', ...(layer ? { 'source-layer': layer } : {}),
      layout: type === 'line' && id !== 'rail' ? { ...hidden, 'line-cap': 'round', 'line-join': 'round', ...(layer === 'road' ? { 'line-sort-key': ['-', 8, ['get', 'r']] } : {}) } : hidden,
    }, before);
  for (const [id, layer, filter, minzoom, layout] of NAMES)
    m.addLayer({ id: `osm-${id}`, type: 'symbol', source: 'osm', 'source-layer': layer, filter, minzoom, layout: { ...hidden, 'text-font': FONT, ...layout } }, before);
}

// look: "streets", "map" or null
export function showStreets(m, look) {
  const set = (id, paint) => {
    m.setLayoutProperty(`osm-${id}`, 'visibility', paint ? 'visible' : 'none');
    for (const [k, v] of Object.entries(paint || {})) m.setPaintProperty(`osm-${id}`, k, v);
  };
  for (const [id, , , paint] of LAYERS) set(id, look && paint[look]);
  for (const [id, , , , , color] of NAMES) set(id, look && (look === 'map' ? text(color, '#ffffff') : text('#ffffff', '#14173c')));
}
