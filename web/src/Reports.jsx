import { useState } from 'react';
import { canAddReport } from '../../shared/access.js';
import { api, day } from './api.js';
import { ErrorLine, Field, useLoad, useSave } from './ui.jsx';

const today = () => new Date().toLocaleDateString('en-CA');

export function Reports({ user }) {
  const { data, error, reload } = useLoad('/reports');
  const [f, set] = useState(null);
  const [file, setFile] = useState(null);
  const save = useSave();
  const may = canAddReport(user);
  const put = (k) => (e) => set({ ...f, [k]: e.target.value });
  const submit = (e) => {
    e.preventDefault();
    save.run(async () => {
      const id = f.id || (await api('POST', '/reports', f)).id;
      set({ ...f, id }); // if the file fails, trying again does not add the report twice
      const form = new FormData();
      form.set('file', file);
      await api('POST', `/items/report/${id}/files`, form);
      set(null);
      setFile(null);
      reload();
    });
  };
  return (
    <main className="page narrow">
      <div className="page-head"><h1>Reports and documents</h1>{may && !f && data && <button className="primary" onClick={() => set({ kind: '', title: '', report_date: today(), comment: '' })}>Add a report</button>}</div>
      <ErrorLine>{error}</ErrorLine>
      {f && (
        <form className="card-form" onSubmit={submit}>
          <div className="two">
            <Field label="Kind"><select required value={f.kind} onChange={put('kind')}><option value="" disabled>Choose</option>{data.kinds.map((k) => <option key={k}>{k}</option>)}</select></Field>
            <Field label="Date"><input type="date" required value={f.report_date} onChange={put('report_date')} /></Field>
          </div>
          <Field label="Title"><input required maxLength={200} value={f.title} onChange={put('title')} /></Field>
          <Field label="Comment"><textarea rows={2} value={f.comment} onChange={put('comment')} /></Field>
          <Field label="File (PDF or photo, up to 15 MB)"><input type="file" required accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files[0])} /></Field>
          <ErrorLine>{save.error}</ErrorLine>
          <div className="row"><button className="primary" disabled={save.busy}>Save</button><button type="button" onClick={() => set(null)}>Cancel</button></div>
        </form>
      )}
      {data && !data.reports.length && !f && <p className="quiet">No reports added yet.</p>}
      {data?.reports.map((r) => (
        <article key={r.id} className="report">
          <div><b>{r.title}</b><small>{r.kind}, {day(r.report_date)}. Added by {r.by_name}</small>{r.comment && <p>{r.comment}</p>}</div>
          {r.files?.map((x) => <a key={x.id} href={`/api/files/${x.id}`} target="_blank" rel="noreferrer">Open file</a>)}
        </article>
      ))}
    </main>
  );
}
