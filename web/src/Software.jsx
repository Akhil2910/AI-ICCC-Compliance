import { useState } from 'react';
import { canRecord } from '../../shared/access.js';
import { TARGETS, TICKS, change, isDone } from '../../shared/config.js';
import { api, num } from './api.js';
import { AddFile, Files, Item } from './Item.jsx';
import { Bar, ErrorLine, Field, useLoad, useSave } from './ui.jsx';

const GROUPS = [['application', 'Applications'], ['ai', 'AI functions'], ['centre', 'Command centres']];

export function Software({ user, ulbs, id, onEntry }) {
  const { data, error, reload } = useLoad('/software');
  const overview = useLoad('/overview');
  if (!data) return <main className="page">{error ? <ErrorLine>{error}</ErrorLine> : <p className="quiet">Loading…</p>}</main>;
  const open = data.find((s) => s.id === id);
  const changed = () => {
    reload();
    overview.reload();
    onEntry();
  };
  const o = overview.data?.software;
  return (
    <main className={`page split ${open ? 'has-open' : ''}`}>
      <div className="list">
        <h1>Software</h1>
        {o && (
          <div className="bars">
            <Bar label="Applications in use" {...o.application.in_use} target={TARGETS.applications} />
            <Bar label="AI functions in use" {...o.ai.in_use} target={TARGETS.ai} />
          </div>
        )}
        {GROUPS.map(([kind, title]) => (
          <section key={kind}>
            <h2>{title}</h2>
            {data.filter((s) => s.kind === kind).map((s) => (
              <a key={s.id} href={`#/software/${s.id}`} className={`soft ${s.id === id ? 'on' : ''}`} aria-current={s.id === id || undefined}>
                <span>{s.name}</span>
                {TICKS[kind].map((t) => <small key={t.key} className={isDone(s.ticks[t.key]) ? 'yes' : ''}>{t.label}</small>)}
              </a>
            ))}
          </section>
        ))}
      </div>
      <div className="detail">
        {open ? <Detail key={open.id} user={user} ulbs={ulbs} s={open} onChange={changed} /> : <p className="quiet empty">Choose an application, an AI function or a command centre from the list.</p>}
      </div>
    </main>
  );
}

function Detail({ user, ulbs, s, onChange }) {
  const [edit, setEdit] = useState(null);
  const [adding, setAdding] = useState(false);
  const { busy, error, run } = useSave();
  const may = canRecord(user, null);
  const put = (k) => (e) => setEdit({ ...edit, [k]: e.target.value });
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      await api('PUT', `/software/${s.id}`, edit);
      onChange();
      setEdit(null);
    });
  };
  const facts = [['What it does', s.description], [s.kind === 'application' ? 'ULBs covered' : 'Where it runs', s.kind === 'centre' ? '' : s.coverage || 'Not entered'], ['What it should improve', s.kind === 'ai' ? s.improves || 'Not entered' : ''], ['Comment', s.comment]].filter(([, v]) => v);
  return (
    <>
      <a className="back only-small" href="#/software">Software list</a>
      <h1>{s.name}</h1>
      {edit ? (
        <form onSubmit={save} className="card-form">
          <Field label="Name"><input required maxLength={200} value={edit.name} onChange={put('name')} /></Field>
          <Field label="What it does"><textarea rows={2} value={edit.description} onChange={put('description')} /></Field>
          {s.kind !== 'centre' && <Field label={s.kind === 'application' ? 'ULBs covered' : 'Where it runs'}><input value={edit.coverage} onChange={put('coverage')} /></Field>}
          {s.kind === 'ai' && <Field label="What it should improve"><input value={edit.improves} onChange={put('improves')} /></Field>}
          <Field label="Comment"><textarea rows={2} value={edit.comment} onChange={put('comment')} /></Field>
          <ErrorLine>{error}</ErrorLine>
          <div className="row"><button className="primary" disabled={busy}>Save</button><button type="button" onClick={() => setEdit(null)}>Cancel</button></div>
        </form>
      ) : (
        <>
          <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {may && <button onClick={() => setEdit({ ...s })}>Change details</button>}
        </>
      )}
      <h2>Progress</h2>
      <Item user={user} type="software" id={s.id} ticks={TICKS[s.kind]} onChange={onChange} photoLabel="Add screenshot or report" />
      {s.kind === 'ai' && (
        <>
          <h2>Results, year by year</h2>
          {!s.measures.length && !adding && <p className="quiet">No baseline entered yet. Add what this AI should improve and its value before the AI starts.</p>}
          {s.measures.map((m) => <Measure key={m.id} user={user} m={m} ulbs={ulbs} onChange={onChange} />)}
          {adding ? <NewMeasure user={user} ulbs={ulbs} softwareId={s.id} onDone={() => { setAdding(false); onChange(); }} onCancel={() => setAdding(false)} />
            : canRecord(user, user.ulb) && <button className="primary" onClick={() => setAdding(true)}>Add a measure and its baseline</button>}
        </>
      )}
    </>
  );
}

function Diff({ value, from, m }) {
  const d = change(value, from, m.unit === '%');
  if (!d) return <td />;
  const better = d.diff === 0 ? 'same' : (d.diff > 0) === (m.direction === 'up') ? 'better' : 'worse';
  const sign = (n) => (n > 0 ? `+${num(n)}` : num(n));
  return (
    <td className={better}>
      {sign(d.diff)}{d.points ? ' points' : ''}{d.pct != null && ` (${sign(d.pct)}%)`}
      <small>{better === 'same' ? 'No change' : better === 'better' ? 'Better' : 'Worse'}</small>
    </td>
  );
}

function Measure({ user, m, ulbs, onChange }) {
  const [edit, setEdit] = useState(null); // { year, value, comment } or { baseline, reason }
  const { busy, error, run, setError } = useSave();
  const log = useLoad(`/items/measure/${m.id}`);
  const may = canRecord(user, m.ulb);
  const by = Object.fromEntries(m.values.map((v) => [v.year, v]));
  const last = Math.max(0, ...m.values.map((v) => v.year));
  const years = Array.from({ length: Math.min(15, last + (may ? 1 : 0)) }, (_, i) => i + 1);
  const where = m.ulb ? ulbs.features.find((f) => f.properties.code === m.ulb)?.properties.name : 'Whole project';
  const start = (e) => {
    setError('');
    setEdit(e);
  };
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      if (edit.year) await api('PUT', `/measures/${m.id}/values/${edit.year}`, edit);
      else await api('PUT', `/measures/${m.id}/baseline`, edit);
      setEdit(null);
      onChange();
      log.reload();
    });
  };
  const files = log.data?.files || [];
  const form = (key, label, second, placeholder) => (
    <td colSpan={5}>
      <form className="inline" onSubmit={save}>
        <input autoFocus inputMode="decimal" aria-label={label} placeholder={m.unit} value={edit[key]} onChange={(e) => setEdit({ ...edit, [key]: e.target.value })} />
        <input aria-label={placeholder} placeholder={placeholder} value={edit[second]} onChange={(e) => setEdit({ ...edit, [second]: e.target.value })} />
        <button className="primary" disabled={busy}>Save</button>
        <button type="button" onClick={() => setEdit(null)}>Cancel</button>
      </form>
    </td>
  );
  return (
    <section className="measure">
      <h3>{m.name}{m.is_sample && <em>Sample</em>}</h3>
      <p className="quiet">{where}. In {m.unit}; {m.direction === 'up' ? 'higher' : 'lower'} is better.</p>
      <div className="scroll">
        <table>
          <thead><tr><th>Year</th><th>Value</th><th>From baseline</th><th>From year before</th><th>Proof and comment</th><th /></tr></thead>
          <tbody>
            <tr>
              <th>Baseline<small>{m.baseline_period}</small></th>
              {edit && !edit.year ? form('baseline', 'Baseline', 'reason', 'Reason for changing it') : (
                <>
                  <td><b>{num(m.baseline)}</b></td><td /><td />
                  <td>{m.baseline_comment}<Files files={files.filter((f) => f.key === '0')} /></td>
                  <td>{may && <button onClick={() => start({ baseline: String(m.baseline), reason: '' })}>Change</button>}</td>
                </>
              )}
            </tr>
            {years.map((y) => {
              const v = by[y];
              return (
                <tr key={y}>
                  <th>Year {y}</th>
                  {edit?.year === y ? form('value', `Value for year ${y}`, 'comment', 'Source, and anything else that moved it') : v ? (
                    <>
                      <td><b>{num(v.value)}</b></td>
                      <Diff value={v.value} from={m.baseline} m={m} />
                      <Diff value={v.value} from={y === 1 ? m.baseline : by[y - 1]?.value} m={m} />
                      <td>{v.comment}<Files files={files.filter((f) => f.key === String(y))} /></td>
                      <td className="acts">{may && <><button onClick={() => start({ year: y, value: String(v.value), comment: v.comment })}>Change</button><AddFile type="measure" id={m.id} fileKey={String(y)} label="Add proof" onAdded={log.reload} /></>}</td>
                    </>
                  ) : (
                    <>
                      <td colSpan={4} className="quiet">Not reported</td>
                      <td>{may && <button onClick={() => start({ year: y, value: '', comment: '' })}>Add value</button>}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ErrorLine>{error}</ErrorLine>
      {log.data?.history.length > 0 && (
        <details className="history"><summary>History ({log.data.history.length})</summary>
          <ul>{log.data.history.map((h, i) => <li key={i}>{h.text}<small>{h.by_name}</small></li>)}</ul>
        </details>
      )}
    </section>
  );
}

function NewMeasure({ user, ulbs, softwareId, onDone, onCancel }) {
  const whole = canRecord(user, null);
  const [f, set] = useState({ name: '', unit: '', direction: 'up', ulb: whole ? '' : user.ulb, baseline: '', baseline_period: '', baseline_comment: '' });
  const { busy, error, run } = useSave();
  const put = (k) => (e) => set({ ...f, [k]: e.target.value });
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      await api('POST', `/software/${softwareId}/measures`, f);
      onDone();
    });
  };
  const options = ulbs.features.map((x) => x.properties).filter((u) => canRecord(user, u.code)).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <form className="card-form" onSubmit={save}>
      <Field label="What is measured"><input required autoFocus placeholder="Property tax collected" value={f.name} onChange={put('name')} /></Field>
      <div className="two">
        <Field label="Unit" hint="Type % for a rate"><input required placeholder="Rs crore, days, %" value={f.unit} onChange={put('unit')} /></Field>
        <Field label="Better when"><select value={f.direction} onChange={put('direction')}><option value="up">Higher</option><option value="down">Lower</option></select></Field>
      </div>
      <Field label="For"><select value={f.ulb} onChange={put('ulb')}>{whole && <option value="">Whole project</option>}{options.map((u) => <option key={u.code} value={u.code}>{u.name}</option>)}</select></Field>
      <div className="two">
        <Field label="Baseline value"><input required inputMode="decimal" value={f.baseline} onChange={put('baseline')} /></Field>
        <Field label="Baseline period"><input required placeholder="April 2026 to March 2027" value={f.baseline_period} onChange={put('baseline_period')} /></Field>
      </div>
      <Field label="Comment"><input placeholder="Where the baseline comes from" value={f.baseline_comment} onChange={put('baseline_comment')} /></Field>
      <ErrorLine>{error}</ErrorLine>
      <div className="row"><button className="primary" disabled={busy}>Save</button><button type="button" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}
