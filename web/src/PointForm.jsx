import { useState } from 'react';
import { CAMERA_ORIGINS, CAMERA_PURPOSES, CAMERA_TYPES, POLE_UNITS } from '../../shared/config.js';
import { api } from './api.js';
import { Choices, ErrorLine, Field, useSave } from './ui.jsx';

export function PointForm({ form, set, picking, setPicking, onCancel, onSaved }) {
  const { busy, error, run, setError } = useSave();
  const [locating, setLocating] = useState(false);
  const pole = form.kind === 'pole';
  const put = (k) => (e) => set({ ...form, [k]: e.target ? e.target.value : e });
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const made = form.id ? await api('PUT', `/points/${form.id}`, form) : await api('POST', '/points', form);
      await onSaved(form.id || made.id);
    });
  };
  const here = () => {
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        set((f) => f && { ...f, lat: coords.latitude.toFixed(6), lng: coords.longitude.toFixed(6) });
        setPicking(false);
        setLocating(false);
        if (coords.accuracy > 30) setError(`This location may be off by about ${Math.round(coords.accuracy)} m. Check it on the map.`);
      },
      () => {
        setLocating(false);
        setError('The location could not be read. Allow location for this site, or type the coordinates.');
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };
  return (
    <form onSubmit={save} className="point-form">
      <h1>{form.id ? `Change ${form.code}` : pole ? 'Add a smart pole' : 'Add a camera'}</h1>
      <fieldset className="where">
        <legend>Position</legend>
        <div className="row">
          <button type="button" className={picking ? 'on' : ''} aria-pressed={picking} onClick={() => setPicking(!picking)}>{picking ? 'Click the map now' : 'Pick on the map'}</button>
          {navigator.geolocation && <button type="button" disabled={locating} onClick={here}>{locating ? 'Finding…' : 'Use my location'}</button>}
        </div>
        <div className="two">
          <Field label="Latitude"><input inputMode="decimal" required placeholder="17.143930" value={form.lat} onChange={put('lat')} /></Field>
          <Field label="Longitude"><input inputMode="decimal" required placeholder="79.621370" value={form.lng} onChange={put('lng')} /></Field>
        </div>
        <small>The app finds the ULB from the position.</small>
      </fieldset>
      <Field label="ID"><input required maxLength={40} placeholder={pole ? 'SP-SRP-07' : 'SRP-CAM-0001'} value={form.code} onChange={put('code')} /></Field>
      <Field label="Place name"><input required maxLength={200} placeholder="Bus stand, main gate" value={form.place} onChange={put('place')} /></Field>
      <Field label="Area"><input required maxLength={200} placeholder="Ward, locality or road" value={form.area} onChange={put('area')} /></Field>
      {pole ? (
        <Choices label="Units fitted" options={POLE_UNITS} value={form.units} onChange={put('units')} />
      ) : (
        <>
          <div className="two">
            <Field label="Existing or new"><select value={form.origin} onChange={put('origin')}>{CAMERA_ORIGINS.map((o) => <option key={o}>{o}</option>)}</select></Field>
            <Field label="Type of camera"><select value={form.camera_type} onChange={put('camera_type')}>{CAMERA_TYPES.map((o) => <option key={o}>{o}</option>)}</select></Field>
          </div>
          <Choices label="Purpose it serves" options={CAMERA_PURPOSES} value={form.purposes} onChange={put('purposes')} />
          {form.origin !== 'Existing' && <Field label="STQC certificate number" hint="Needed for every new camera model before payment"><input maxLength={200} value={form.certificate} onChange={put('certificate')} /></Field>}
        </>
      )}
      <Field label="Comment"><textarea rows={3} maxLength={2000} value={form.comment} onChange={put('comment')} /></Field>
      <ErrorLine>{error}</ErrorLine>
      <div className="row sticky">
        <button className="primary" disabled={busy}>Save</button>
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
