// Google satellite pictures through the official Map Tiles API.
// https://developers.google.com/maps/documentation/tile/session_tokens
const HOST = 'https://tile.googleapis.com';

export async function googleSession(key, roads) {
  const store = `google-tiles-${roads ? 'roads' : 'plain'}-${key.slice(-6)}`;
  const saved = JSON.parse(sessionStorage.getItem(store) || 'null');
  if (saved && saved.expiry * 1000 > Date.now() + 3600_000) return saved;
  const res = await fetch(`${HOST}/v1/createSession?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mapType: 'satellite', language: 'en-IN', region: 'IN', ...(roads ? { layerTypes: ['layerRoadmap'] } : {}) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || `Google answered ${res.status}`);
  const got = { session: data.session, expiry: Number(data.expiry), tileWidth: data.tileWidth };
  sessionStorage.setItem(store, JSON.stringify(got));
  return got;
}

export const googleTiles = (key, session) => `${HOST}/v1/2dtiles/{z}/{x}/{y}?session=${encodeURIComponent(session)}&key=${encodeURIComponent(key)}`;

// Google asks every map to show who the picture belongs to for the area on screen.
export async function googleCredit(key, session, zoom, b) {
  const q = new URLSearchParams({ session, key, zoom, north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() });
  const res = await fetch(`${HOST}/tile/v1/viewport?${q}`);
  return res.ok ? (await res.json()).copyright : null;
}
