import { useState } from 'react';
import { api } from './api.js';
import { ErrorLine, Field, useSave } from './ui.jsx';

export function Settings({ config, onChange }) {
  const [key, setKey] = useState(config.google_maps_key);
  const [saved, setSaved] = useState(false);
  const google = useSave();
  const samples = useSave();
  const save = (e) => {
    e.preventDefault();
    google.run(async () => {
      await api('PUT', '/settings/google', { key: key.trim() });
      setSaved(true);
      onChange();
    });
  };
  return (
    <main className="page narrow">
      <h1>Settings</h1>
      <form className="card-form" onSubmit={save}>
        <h2>Google satellite pictures</h2>
        <p>Google asks for a key before it shows its satellite pictures in another app. Until a key is saved, the map uses a free but coarse picture from Sentinel-2.</p>
        <ol>
          <li>In Google Cloud Console, make a project with billing turned on.</li>
          <li>Turn on the "Map Tiles API".</li>
          <li>Make an API key. Allow only this site's address and only the Map Tiles API.</li>
          <li>Paste the key here.</li>
        </ol>
        <Field label="Google Maps key"><input autoComplete="off" spellCheck={false} value={key} onChange={(e) => { setKey(e.target.value); setSaved(false); }} /></Field>
        <ErrorLine>{google.error}</ErrorLine>
        <div className="row"><button className="primary" disabled={google.busy}>Save key</button>{saved && <span className="quiet">Saved. Open the map to see it.</span>}</div>
      </form>
      <section className="card-form">
        <h2>Sample records</h2>
        {config.samples ? (
          <>
            <p>{config.samples} made-up cameras and one made-up AI result are there to try the screens. They are marked "Sample" and left out of every count.</p>
            <ErrorLine>{samples.error}</ErrorLine>
            <button disabled={samples.busy} onClick={() => samples.run(async () => { await api('DELETE', '/samples'); await onChange(); })}>Remove the sample records</button>
          </>
        ) : <p className="quiet">The sample records have been removed.</p>}
      </section>
    </main>
  );
}
