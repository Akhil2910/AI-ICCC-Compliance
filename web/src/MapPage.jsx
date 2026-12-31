import { useEffect, useMemo, useState } from 'react';
import { canRecord } from '../../shared/access.js';
import { STAGES, TARGETS, TICKS } from '../../shared/config.js';
import { go } from './App.jsx';
import { Item } from './Item.jsx';
import { LayersPanel } from './LayersPanel.jsx';
import { MapView } from './MapView.jsx';
import { PointForm } from './PointForm.jsx';
import { PointPanel } from './PointPanel.jsx';
import { get } from './api.js';
import { Bar, ErrorLine, useLoad } from './ui.jsx';

const BACKGROUNDS = [
  ['google', 'Google satellite'],
  ['streets', 'Satellite with streets'],
  ['map', 'Street map'],
  ['satellite', 'Satellite only'],
];

export function MapPage({ user, ulbs, config, ulb: wanted, pointId, onEntry }) {
  const points = useLoad('/points');
  const network = useLoad('/network');
  const overview = useLoad('/overview');
  const [layers, setLayers] = useState({ poles: true, cameras: true, network: true, roads: true });
  const google = Boolean(config.google_maps_key);
  const [chosen, setChosen] = useState(() => localStorage.getItem('background'));
  const base = BACKGROUNDS.some(([k]) => k === chosen && (google || k !== 'google')) ? chosen : google ? 'google' : 'streets';
  const setBase = (k) => {
    localStorage.setItem('background', k);
    setChosen(k);
  };
  const over = useOverlays();
  const [form, setForm] = useState(null); // the point being added or changed
  const [picking, setPicking] = useState(false);

  const info = ulbs.features.map((f) => f.properties);
  const ulb = info.find((u) => u.code === wanted) || null;
  const list = points.data || [];
  const point = list.find((p) => p.id === pointId) || null;
  const picked = useMemo(() => (form ? { lat: parseFloat(form.lat), lng: parseFloat(form.lng) } : null), [form?.lat, form?.lng]);

  // Others may have added or changed points since this page was opened: look again when the person comes back
  // to it, and when a link leads to a point that is not in the list yet.
  useEffect(() => {
    const again = () => {
      points.reload();
      overview.reload();
    };
    addEventListener('focus', again);
    return () => removeEventListener('focus', again);
  }, [points.reload, overview.reload]);
  useEffect(() => {
    if (pointId && points.data && !point) points.reload();
  }, [pointId]);

  const refresh = () => {
    points.reload();
    overview.reload();
    onEntry();
  };
  const closeForm = () => {
    setForm(null);
    setPicking(false);
  };
  const add = (kind) => {
    setForm({ kind, code: '', place: '', area: '', lat: '', lng: '', origin: 'New', camera_type: 'Box', purposes: [], certificate: '', units: [], comment: '' });
    setPicking(true);
  };

  let panel;
  if (form) {
    panel = (
      <PointForm form={form} set={setForm} picking={picking} setPicking={setPicking} onCancel={closeForm}
        onSaved={async (id) => {
          await Promise.all([points.reload(), overview.reload()]);
          closeForm();
          go('map', ulb?.code || point?.ulb || 'all', id);
        }} />
    );
  } else if (point) {
    panel = (
      <PointPanel key={point.id} user={user} point={point} ulb={info.find((u) => u.code === point.ulb)} onChange={refresh}
        onBack={() => go('map', point.ulb)} onEdit={() => setForm({ ...point })} />
    );
  } else if (ulb) {
    panel = <UlbPanel user={user} ulb={ulb} points={list.filter((p) => p.ulb === ulb.code)} links={(network.data || []).filter((n) => n.ulb === ulb.code)} count={overview.data?.ulbs[ulb.code]} onAdd={add} onChange={refresh} />;
  } else if (wanted === 'layers') {
    panel = <LayersPanel user={user} list={over.list} onChange={over.reload} />;
  } else panel = <AllPanel info={info} data={overview.data} />;

  return (
    <div className="map-page">
      <aside aria-label="Details">
        <ErrorLine>{points.error || overview.error || network.error || over.error}</ErrorLine>
        {pointId && points.data && !point && !form && <p className="warn">This point does not exist any more.</p>}
        {panel}
      </aside>
      <div className="map-side">
        {over.state && <MapView ulbs={ulbs} points={list} network={network.data || []} ulb={point?.ulb || ulb?.code || null} point={form ? null : point} layers={layers} base={base} state={over.state} overlays={over.shown}
          picked={picked} picking={picking} googleKey={config.google_maps_key}
          onUlb={(code) => !form && go('map', code)} onPoint={(id) => !form && go('map', list.find((p) => p.id === id).ulb, id)}
          onPick={(p) => {
            setForm((f) => f && { ...f, lat: String(p.lat), lng: String(p.lng) });
            setPicking(false);
          }} />}
        <Legend layers={layers} set={setLayers} base={base} setBase={setBase} google={google} over={over} />
      </div>
    </div>
  );
}

// The boundaries and uploaded layers: which exist, which are switched on, and their shapes.
function useOverlays() {
  const { data, error, reload } = useLoad('/map-layers');
  const [off, setOff] = useState(() => JSON.parse(localStorage.getItem('layers-off') || '[]'));
  const [shapes, setShapes] = useState({});
  const [failed, setFailed] = useState('');
  const list = data || [];
  const id = (l) => `${l.key}:${l.id}:${l.version}`;
  const wanted = list.filter((l) => l.slot === 'state' || !off.includes(l.key));
  useEffect(() => {
    for (const l of wanted.filter((x) => !shapes[id(x)]))
      get(`/map-layers/${l.key}/data`).then((s) => setShapes((old) => ({ ...old, [id(l)]: s })), (e) => setFailed(e.message));
  }, [data, off]);
  const flip = (key) => {
    const next = off.includes(key) ? off.filter((k) => k !== key) : [...off, key];
    localStorage.setItem('layers-off', JSON.stringify(next));
    setOff(next);
  };
  const state = list.find((l) => l.slot === 'state');
  const shown = useMemo(() => list.filter((l) => !off.includes(l.key) && shapes[id(l)]).map((l) => ({ ...l, data: shapes[id(l)] })), [data, off, shapes]);
  return { list, off, flip, reload, shown, state: state && shapes[id(state)], error: error || failed };
}

function Legend({ layers, set, base, setBase, google, over }) {
  const flip = (k) => set({ ...layers, [k]: !layers[k] });
  const Row = ({ k, children }) => <label><input type="checkbox" checked={layers[k]} onChange={() => flip(k)} />{children}</label>;
  return (
    <details className="legend" open={innerWidth > 800}>
      <summary>Layers</summary>
      <Row k="poles">Smart poles</Row>
      {layers.poles && <Keys kind="pole" />}
      <Row k="cameras">Cameras</Row>
      {layers.cameras && <Keys kind="camera" />}
      <Row k="network"><i className="line" />Network</Row>
      {over.list.map((l) => <label key={l.key}><input type="checkbox" checked={!over.off.includes(l.key)} onChange={() => over.flip(l.key)} /><i className="swatch" style={{ background: l.color }} />{l.name}</label>)}
      <a href="#/map/layers">Upload or change KML layers</a>
      <fieldset>
        <legend>Background</legend>
        {BACKGROUNDS.filter(([k]) => google || k !== 'google').map(([k, label]) => (
          <label key={k}><input type="radio" name="background" checked={base === k} onChange={() => setBase(k)} />{label}</label>
        ))}
        {base === 'google' && <Row k="roads">Road names</Row>}
      </fieldset>
    </details>
  );
}
const Keys = ({ kind }) => (
  <ul>
    {STAGES[kind].map((s) => <li key={s.key}><i className={`mark ${kind} ${s.key}`} style={{ '--c': s.color }} />{s.label}</li>)}
  </ul>
);

function AllPanel({ info, data }) {
  const [find, setFind] = useState('');
  if (!data) return <p className="quiet">Loading…</p>;
  const p = data.project;
  const shown = info.filter((u) => `${u.name} ${u.district}`.toLowerCase().includes(find.trim().toLowerCase()));
  const districts = [...new Set(shown.map((u) => u.district))].sort();
  return (
    <>
      <h1>All 26 ULBs</h1>
      <Bar label="Smart poles working" {...p.poles.working} target={TARGETS.poles} />
      <Bar label="Cameras working" {...p.cameras.working} target={TARGETS.cameras} />
      <Bar label="ULBs connected" {...p.connected} target={TARGETS.ulbs} />
      <input type="search" className="find" placeholder="Find a ULB" aria-label="Find a ULB" value={find} onChange={(e) => setFind(e.target.value)} />
      {!shown.length && <p className="quiet">No ULB with this name.</p>}
      {districts.map((d) => (
        <section key={d} className="district">
          <h2>{d}</h2>
          {shown.filter((u) => u.district === d).map((u) => {
            const c = data.ulbs[u.code];
            return (
              <a key={u.code} href={`#/map/${u.code}`}>
                <b>{u.name}</b>
                <span>{c.poles.total || c.cameras.total ? `${c.poles.total} poles, ${c.cameras.total} cameras` : 'Nothing added yet'}</span>
              </a>
            );
          })}
        </section>
      ))}
    </>
  );
}

function UlbPanel({ user, ulb, points, links, count, onAdd, onChange }) {
  const [tab, setTab] = useState('pole');
  const list = points.filter((p) => p.kind === tab);
  const may = canRecord(user, ulb.code);
  const poles = points.filter((p) => p.kind === 'pole');
  const cameras = points.filter((p) => p.kind === 'camera');
  return (
    <>
      <a className="back" href="#/map">All ULBs</a>
      <h1>{ulb.name}</h1>
      <p className="quiet">{ulb.type}, {ulb.district} district</p>
      {count && (
        <>
          <StageCount title="Smart poles" kind="pole" points={poles.filter((p) => !p.is_sample)} />
          <StageCount title="Cameras" kind="camera" points={cameras.filter((p) => !p.is_sample)} />
        </>
      )}
      <h2>Network</h2>
      <p className="quiet">{links.length ? `${links.length} ${links.length === 1 ? 'line' : 'lines'} on the map` : 'No network lines loaded for this ULB yet.'}</p>
      <Item user={user} type="ulb" id={ulb.code} ticks={TICKS.ulb} onChange={onChange} photoLabel="Add test report" />
      <a className="link" href={`#/checks/${ulb.code}`}>Compliance checks for {ulb.name}</a>
      <div className="segments wide" role="tablist">
        <button role="tab" aria-selected={tab === 'pole'} className={tab === 'pole' ? 'on' : ''} onClick={() => setTab('pole')}>Poles ({poles.length})</button>
        <button role="tab" aria-selected={tab === 'camera'} className={tab === 'camera' ? 'on' : ''} onClick={() => setTab('camera')}>Cameras ({cameras.length})</button>
      </div>
      {may && <button className="primary full" onClick={() => onAdd(tab)}>{tab === 'pole' ? 'Add a smart pole' : 'Add a camera'}</button>}
      <div className="points">
        {!list.length && <p className="quiet">{tab === 'pole' ? 'No smart poles added yet.' : 'No cameras added yet.'}</p>}
        {list.slice(0, 200).map((p) => (
          <a key={p.id} href={`#/map/${p.ulb}/${p.id}`}>
            <i className={`mark ${p.kind} ${p.stage}`} style={{ '--c': STAGES[p.kind].find((s) => s.key === p.stage).color }} />
            <span><b>{p.place}</b>{p.code}{p.is_sample && <em>Sample</em>}</span>
          </a>
        ))}
        {list.length > 200 && <p className="quiet">Showing the first 200. Zoom in on the map to open the others.</p>}
      </div>
    </>
  );
}

function StageCount({ title, kind, points }) {
  const stages = STAGES[kind].map((s) => ({ ...s, n: points.filter((p) => p.stage === s.key).length })).filter((s) => s.n);
  return (
    <section className="stages">
      <h2>{title}<span>{points.length}</span></h2>
      {points.length > 0 && <div className="stage-bar">{stages.map((s) => <i key={s.key} style={{ flex: s.n, background: s.color }} title={`${s.label}: ${s.n}`} />)}</div>}
      <p>{stages.length ? stages.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.label} <b>{s.n}</b></span>) : <span className="quiet">None yet</span>}</p>
    </section>
  );
}
