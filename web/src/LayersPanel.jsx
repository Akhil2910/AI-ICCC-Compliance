import { useRef, useState } from 'react';
import { canManageLayers } from '../../shared/access.js';
import { api, day } from './api.js';
import { readLayerFile } from './kml.js';
import { ErrorLine, Field, useSave } from './ui.jsx';

const COLORS = ['#ff5da2', '#22d3ee', '#a3e635', '#ff9f43', '#c084fc', '#ffffff'];

export function LayersPanel({ user, list, onChange }) {
  const [open, setOpen] = useState(null); // 'new', or the key of the layer being changed
  const may = canManageLayers(user);
  const done = () => {
    setOpen(null);
    onChange();
  };
  const own = list.filter((l) => !l.slot);
  const row = (l) => (open === l.key ? <LayerForm key={l.key} layer={l} onDone={done} onCancel={() => setOpen(null)} />
    : <LayerRow key={l.key} layer={l} may={may} onEdit={() => setOpen(l.key)} onDone={done} />);
  return (
    <>
      <a className="back" href="#/map">All ULBs</a>
      <h1>Map layers</h1>
      <h2>Boundaries</h2>
      {list.filter((l) => l.slot).map(row)}
      <h2>Uploaded layers</h2>
      {!own.length && open !== 'new' && <p className="quiet">None yet. {may ? 'Add any KML: wards, roads, fibre routes, sites.' : ''}</p>}
      {own.map(row)}
      {may && (open === 'new' ? <LayerForm color={COLORS[own.length % COLORS.length]} onDone={done} onCancel={() => setOpen(null)} />
        : <button className="primary full" onClick={() => setOpen('new')}>Upload a KML</button>)}
    </>
  );
}

function LayerRow({ layer: l, may, onEdit, onDone }) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useSave();
  const remove = () => run(async () => {
    await api('DELETE', `/map-layers/${l.id}`);
    onDone();
  });
  return (
    <section className="layer">
      <div><i className="swatch" style={{ background: l.color }} /><b>{l.name}</b></div>
      <small>{l.shapes.toLocaleString('en-IN')} {l.shapes === 1 ? 'shape' : 'shapes'}. {l.id ? `${l.file_name}, added by ${l.by_name}, ${day(l.uploaded_at)}` : `Comes with the app (${l.file_name})`}</small>
      {may && !asking && (
        <div className="row">
          <button onClick={onEdit}>{l.id ? 'Change or replace' : 'Replace with my KML'}</button>
          {l.id && <button onClick={() => setAsking(true)}>{l.slot ? 'Go back to the first file' : 'Delete'}</button>}
        </div>
      )}
      {asking && (
        <div className="decide">
          <p>{l.slot ? 'Your file is removed and the one that came with the app is shown again.' : `Delete "${l.name}" from the map for everyone?`}</p>
          <div className="row"><button className="danger" disabled={busy} onClick={remove}>{l.slot ? 'Go back' : 'Delete'}</button><button onClick={() => setAsking(false)}>Keep it</button></div>
        </div>
      )}
      <ErrorLine>{error}</ErrorLine>
    </section>
  );
}

function LayerForm({ layer, color, onDone, onCancel }) {
  const [f, set] = useState({ name: layer?.name || '', color: layer?.color || color, show_names: layer?.show_names ?? true });
  const [found, setFound] = useState(null); // { file_name, data }
  const input = useRef(null);
  const file = useSave();
  const save = useSave();
  const pick = (e) => {
    const chosen = e.target.files[0];
    setFound(null);
    if (!chosen) return;
    file.run(async () => {
      const data = await readLayerFile(chosen, { areas: Boolean(layer?.slot) });
      if (!data.features?.length) throw new Error('No shapes were found in this file.');
      setFound({ file_name: chosen.name, data });
      set((x) => ({ ...x, name: x.name || chosen.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') }));
    });
  };
  const submit = (e) => {
    e.preventDefault();
    save.run(async () => {
      if (layer?.id) await api('PUT', `/map-layers/${layer.id}`, { ...f, ...found });
      else await api('POST', '/map-layers', { ...f, ...found, slot: layer?.slot });
      onDone();
    });
  };
  const names = found && [...new Set(found.data.features.map((x) => x.properties.name).filter(Boolean))];
  return (
    <form className="card-form" onSubmit={submit}>
      <Field label={layer?.id ? 'New file (leave empty to keep the present one)' : 'KML or KMZ file'}>
        <input ref={input} type="file" accept=".kml,.kmz,.geojson,.json" required={!layer?.id} onChange={pick} />
      </Field>
      {file.busy && <p className="quiet">Reading the file…</p>}
      <ErrorLine>{file.error}</ErrorLine>
      {found && <p className="quiet">{found.data.features.length.toLocaleString('en-IN')} shapes found{names.length ? `, such as ${names.slice(0, 3).join(', ')}` : ', without names'}.</p>}
      <Field label="Name on the map list"><input required maxLength={80} value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></Field>
      <fieldset className="colors">
        <legend>Colour</legend>
        {[...new Set([...COLORS, f.color])].map((c) => <label key={c} style={{ background: c }}><input type="radio" name="color" aria-label={c} checked={f.color === c} onChange={() => set({ ...f, color: c })} /></label>)}
      </fieldset>
      <label className="tick small"><input type="checkbox" checked={f.show_names} onChange={(e) => set({ ...f, show_names: e.target.checked })} /><span>Show names on the map</span></label>
      <ErrorLine>{save.error}</ErrorLine>
      <div className="row"><button className="primary" disabled={save.busy || file.busy || (!layer?.id && !found)}>{save.busy ? 'Saving…' : 'Save'}</button><button type="button" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}
