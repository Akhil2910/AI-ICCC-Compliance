import { useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapLibre, Marker, NavigationControl, Popup, ScaleControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { STAGES } from '../../shared/config.js';
import { STREETS_CREDIT, addStreets, showStreets } from './streets.js';
import { drawOverlays, outside, stateBox } from './overlays.js';
import { googleSession, googleTiles, googleCredit } from './google.js';

setWorkerUrl(workerUrl);

const EOX = {
  tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'],
  credit: 'Satellite: Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016)',
};

const box = (ring) => ring.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [180, 90, -180, -90]);
const boxOf = (features) => box(features.flatMap((f) => f.geometry.coordinates[0]));

// Poles are diamonds and cameras are circles, so the two differ by shape and not only by colour.
function drawIcon(kind, color, hollow) {
  const size = 44;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.beginPath();
  if (kind === 'pole') {
    for (const [x, y] of [[22, 4], [40, 22], [22, 40], [4, 22]]) g.lineTo(x, y);
    g.closePath();
  } else g.arc(22, 22, 14, 0, 7);
  g.fillStyle = hollow ? 'rgba(20,23,60,.55)' : color;
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = '#fff';
  g.stroke();
  if (hollow) {
    g.lineWidth = 2;
    g.strokeStyle = color;
    g.stroke();
  }
  return g.getImageData(0, 0, size, size);
}

export function MapView({ ulbs, points, network, ulb, point, layers, base, state, overlays, picked, picking, googleKey, onUlb, onPoint, onPick }) {
  const el = useRef(null);
  const map = useRef(null);
  const labels = useRef([]);
  const pin = useRef(null);
  const on = useRef({});
  on.current = { onUlb, onPoint, onPick, picking, ulb };
  const [ready, setReady] = useState(false);
  const [credit, setCredit] = useState(EOX.credit);
  const [notice, setNotice] = useState('');
  const [google, setGoogle] = useState(false);

  const limit = useMemo(() => stateBox(state), [state]);
  const drawn = useRef([]);

  useEffect(() => {
    const m = new MapLibre({
      container: el.current,
      style: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe3ea' } }] },
      bounds: boxOf(ulbs.features),
      fitBoundsOptions: { padding: 40 },
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      maxZoom: 21,
      maxBounds: [[limit[0] - 0.8, limit[1] - 0.6], [limit[2] + 0.8, limit[3] + 0.6]],
    });
    map.current = m;
    m.touchZoomRotate.disableRotation();
    m.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    m.addControl(new ScaleControl(), 'bottom-right');
    const tip = new Popup({ closeButton: false, closeOnClick: false, offset: 14, className: 'tip' });

    m.on('load', () => {
      for (const kind of ['pole', 'camera'])
        for (const s of STAGES[kind]) m.addImage(`${kind}-${s.key}`, drawIcon(kind, s.color, s.key === 'suggested'), { pixelRatio: 2 });
      m.addSource('ulbs', { type: 'geojson', data: ulbs, promoteId: 'code' });
      m.addSource('outside', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-color': '#dfe3ea', 'fill-antialias': false } });
      m.addLayer({ id: 'ulb-fill', type: 'fill', source: 'ulbs', paint: { 'fill-color': '#ffffff', 'fill-opacity': 0 } });
      m.addLayer({ id: 'ulb-shadow', type: 'line', source: 'ulbs', paint: { 'line-color': '#14173c', 'line-width': 5, 'line-opacity': 0.5 } });
      m.addLayer({ id: 'ulb-line', type: 'line', source: 'ulbs', paint: { 'line-color': '#ffd95a', 'line-width': 2 } });
      m.addSource('network', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'network', type: 'line', source: 'network', paint: { 'line-color': '#22d3ee', 'line-width': 3 } });
      m.addSource('points', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'halo', type: 'circle', source: 'points', filter: ['==', ['get', 'id'], -1], paint: { 'circle-radius': 17, 'circle-color': '#ffffff', 'circle-opacity': 0.35, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } });
      const size = ['interpolate', ['linear'], ['zoom'], 9, 0.55, 14, 1, 18, 1.25];
      for (const kind of ['camera', 'pole'])
        m.addLayer({ id: kind, type: 'symbol', source: 'points', filter: ['==', ['get', 'kind'], kind], layout: { 'icon-image': ['concat', kind, '-', ['get', 'stage']], 'icon-size': size, 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
      addStreets(m, 'ulb-shadow');
      setReady(true);
    });
    m.on('click', (e) => {
      const h = on.current;
      if (h.picking) return h.onPick({ lat: +e.lngLat.lat.toFixed(6), lng: +e.lngLat.lng.toFixed(6) });
      const near = [[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]];
      const hit = m.queryRenderedFeatures(near, { layers: ['pole', 'camera'] })[0];
      if (hit) return h.onPoint(hit.properties.id);
      const area = m.queryRenderedFeatures(e.point, { layers: ['ulb-fill'] })[0];
      if (area && area.properties.code !== h.ulb) h.onUlb(area.properties.code);
    });
    m.on('mousemove', (e) => {
      if (on.current.picking) {
        m.getCanvas().style.cursor = 'crosshair';
        return tip.remove();
      }
      const layersReady = m.getLayer('pole');
      const hit = layersReady && m.queryRenderedFeatures(e.point, { layers: ['pole', 'camera'] })[0];
      const area = layersReady && m.queryRenderedFeatures(e.point, { layers: ['ulb-fill'] })[0];
      m.getCanvas().style.cursor = hit || (area && area.properties.code !== on.current.ulb) ? 'pointer' : '';
      if (hit) tip.setLngLat(hit.geometry.coordinates).setText(`${hit.properties.code}: ${hit.properties.place}`).addTo(m);
      else {
        const over = layersReady && m.queryRenderedFeatures(e.point, { layers: drawn.current.filter((id) => /over-\d+-(line|dot|fill)$/.test(id)) })[0];
        if (over?.properties.name) tip.setLngLat(e.lngLat).setText(over.properties.name).addTo(m);
        else tip.remove();
      }
    });
    const resize = new ResizeObserver(() => m.resize());
    resize.observe(el.current);
    return () => {
      resize.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);

  // Background picture: Google satellite when it is chosen and a key is saved, else the free Sentinel-2 picture.
  // Google does not allow its maps together with another map, so OpenStreetMap is never drawn over it.
  const wantGoogle = base === 'google' && Boolean(googleKey);
  useEffect(() => {
    if (ready) showStreets(map.current, base === 'streets' || base === 'map' ? base : null);
  }, [ready, base]);
  useEffect(() => {
    if (!ready) return undefined;
    const m = map.current;
    let live = true;
    let session = null;
    const put = (source) => {
      if (m.getLayer('sat')) m.removeLayer('sat');
      if (m.getSource('sat')) m.removeSource('sat');
      m.addSource('sat', { ...source, bounds: limit });
      m.addLayer({ id: 'sat', type: 'raster', source: 'sat' }, 'outside');
    };
    const free = () => {
      put({ type: 'raster', tiles: EOX.tiles, tileSize: 256, maxzoom: 14 });
      setCredit(EOX.credit);
      setGoogle(false);
    };
    const refresh = async () => {
      if (!session) return;
      const b = m.getBounds();
      const text = await googleCredit(googleKey, session, Math.round(m.getZoom()), b).catch(() => null);
      if (live && text) setCredit(text);
    };
    (async () => {
      if (!wantGoogle) {
        setNotice('');
        return free();
      }
      try {
        const got = await googleSession(googleKey, layers.roads);
        if (!live) return;
        session = got.session;
        put({ type: 'raster', tiles: [googleTiles(googleKey, session)], tileSize: got.tileWidth || 256, maxzoom: 20 });
        setGoogle(true);
        setNotice('');
        setCredit('');
        refresh();
      } catch (e) {
        if (!live) return;
        free();
        setNotice(`Google satellite could not be loaded: ${e.message}`);
      }
    })();
    m.on('moveend', refresh);
    return () => {
      live = false;
      m.off('moveend', refresh);
    };
  }, [ready, limit, wantGoogle, googleKey, wantGoogle && layers.roads]);

  // The map stays inside the state: the rest is covered, and the view cannot leave it.
  useEffect(() => {
    if (!ready) return;
    map.current.getSource('outside').setData(outside(state));
    map.current.setMaxBounds([[limit[0] - 0.8, limit[1] - 0.6], [limit[2] + 0.8, limit[3] + 0.6]]);
  }, [ready, state]);
  useEffect(() => {
    if (ready) drawn.current = drawOverlays(map.current, drawn.current, overlays, 'ulb-shadow');
  }, [ready, overlays]);

  useEffect(() => {
    if (!ready) return;
    map.current.getSource('points').setData({
      type: 'FeatureCollection',
      features: points.map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lng, p.lat] }, properties: { id: p.id, kind: p.kind, stage: p.stage, code: p.code, place: p.place } })),
    });
  }, [ready, points]);
  useEffect(() => {
    if (!ready) return;
    map.current.getSource('network').setData({
      type: 'FeatureCollection',
      features: network.map((n) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: n.coordinates }, properties: { id: n.id } })),
    });
  }, [ready, network]);
  useEffect(() => {
    if (!ready) return;
    const show = (id, yes) => map.current.setLayoutProperty(id, 'visibility', yes ? 'visible' : 'none');
    show('pole', layers.poles);
    show('camera', layers.cameras);
    show('network', layers.network);
  }, [ready, layers]);

  // Name labels are buttons, so a ULB can also be opened with the keyboard.
  useEffect(() => {
    if (!ready) return;
    labels.current.forEach((l) => l.marker.remove());
    labels.current = ulbs.features.map((f) => {
      const [a, b, c, d] = box(f.geometry.coordinates[0]);
      const { code, name, type } = f.properties;
      const button = document.createElement('button');
      button.className = `ulb-label ${type === 'Corporation' ? 'big' : ''} ${code === ulb ? 'open' : ''}`;
      button.textContent = name;
      button.onclick = (e) => {
        e.stopPropagation();
        if (!on.current.picking) on.current.onUlb(code);
      };
      return { code, first: code === ulb ? 0 : type === 'Corporation' ? 1 : 2, area: [a, b, c, d], button, marker: new Marker({ element: button, anchor: 'center' }).setLngLat([(a + c) / 2, d]).addTo(map.current) };
    }).sort((x, y) => x.first - y.first);
    const m = map.current;
    // Puts each name above, right, left or below its ULB, wherever it covers no other name.
    // One that fits nowhere is hidden until the map is closer.
    const arrange = () => {
      const taken = [];
      for (const { area: [a, b, c, d], button, marker } of labels.current) {
        const p = m.project([a, d]);
        const q = m.project([c, b]);
        const w = button.offsetWidth / 2 + 2;
        const h = button.offsetHeight / 2 + 1;
        const x = (p.x + q.x) / 2;
        const y = (p.y + q.y) / 2;
        const spots = [[x, p.y - h - 2], [q.x + w + 2, y], [p.x - w - 2, y], [x, q.y + h + 2]];
        const spot = spots.find(([sx, sy]) => !taken.some((t) => Math.abs(t[0] - sx) < t[2] + w && Math.abs(t[1] - sy) < t[3] + h));
        button.style.visibility = spot ? '' : 'hidden';
        if (!spot) continue;
        taken.push([...spot, w, h]);
        const from = m.project([(a + c) / 2, d]);
        marker.setOffset([spot[0] - from.x, spot[1] - from.y]);
      }
    };
    arrange();
    m.on('zoom', arrange);
    return () => m.off('zoom', arrange);
  }, [ready, ulbs, ulb]);

  useEffect(() => {
    if (!ready) return;
    const m = map.current;
    const f = ulbs.features.filter((x) => !ulb || x.properties.code === ulb);
    m.setPaintProperty('ulb-line', 'line-width', ulb ? ['case', ['==', ['get', 'code'], ulb], 4, 1.5] : 2);
    const wide = el.current.clientWidth > 700; // keep clear of the layer list
    m.fitBounds(boxOf(f), { padding: wide ? { top: 50, bottom: 50, left: 200, right: 60 } : 36, duration: 900 });
  }, [ready, ulb]);

  useEffect(() => {
    if (!ready) return;
    const m = map.current;
    m.setFilter('halo', ['==', ['get', 'id'], point?.id ?? -1]);
    if (point) m.easeTo({ center: [point.lng, point.lat], zoom: Math.max(m.getZoom(), 15.5), duration: 700 });
  }, [ready, point?.id]);

  useEffect(() => {
    pin.current?.remove();
    pin.current = null;
    if (!ready || !picked || !Number.isFinite(picked.lat) || !Number.isFinite(picked.lng) || Math.abs(picked.lat) > 85) return;
    pin.current = new Marker({ color: '#e5352b', draggable: true }).setLngLat([picked.lng, picked.lat]).addTo(map.current);
    pin.current.on('dragend', () => {
      const p = pin.current.getLngLat();
      on.current.onPick({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) });
    });
  }, [ready, picked?.lat, picked?.lng]);

  return (
    <div className={`map ${picking ? 'picking' : ''}`}>
      <div ref={el} className="map-canvas" />
      {notice && <p className="map-notice" role="alert">{notice}</p>}
      <div className="credit">
        {google && <b translate="no">Google Maps</b>}
        <span>{credit}</span>
        {base === 'streets' || base === 'map' ? <span>{STREETS_CREDIT}</span> : overlays.some((l) => l.slot && !l.id) && <span>Boundaries: © OpenStreetMap contributors</span>}
      </div>
    </div>
  );
}
