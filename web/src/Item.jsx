import { useEffect, useRef, useState } from 'react';
import { canApprove, canCheck, canRecord } from '../../shared/access.js';
import { api, dayTime } from './api.js';
import { ErrorLine, Status, useLoad, useSave } from './ui.jsx';

const ANSWERS = [['yes', 'Yes'], ['not_yet', 'Not yet'], ['na', 'Not applicable']];

// The tick-boxes, proof and history of one thing: a pole, a camera, an application, a check...
export function Item({ user, type, id, ticks, answer = false, onChange, photoLabel = 'Add photo or PDF' }) {
  const { data, error, reload } = useLoad(`/items/${type}/${id}`);
  const changed = () => {
    reload();
    onChange?.();
  };
  if (!data) return error ? <ErrorLine>{error}</ErrorLine> : <p className="quiet">Loading…</p>;
  const shared = { user, type, id, ulb: data.ulb, onChange: changed, photoLabel };
  const rows = answer ? [{ key: 'answer', label: 'Answer' }] : ticks;
  const loose = data.files.filter((f) => !rows.some((t) => t.key === f.key));
  return (
    <div className="item">
      <ErrorLine>{error}</ErrorLine>
      {rows.map((t, i) => {
        const before = rows.slice(0, i).find((x) => !['yes'].includes(data.entries.find((e) => e.key === x.key)?.value));
        return (
          <Entry key={t.key} {...shared} tick={t} answer={answer} entry={data.entries.find((e) => e.key === t.key)}
            files={data.files.filter((f) => f.key === t.key)} before={answer ? null : before} />
        );
      })}
      {loose.length > 0 && <Files files={loose} />}
      <details className="history">
        <summary>History ({data.history.length})</summary>
        <ul>
          {data.history.map((h, i) => (
            <li key={i}>{h.text}<small>{h.by_name || 'System'}, {dayTime(h.at)}</small></li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Entry({ user, type, id, ulb, tick, entry, files, before, answer, onChange, photoLabel }) {
  const start = entry?.value || (answer ? '' : 'no');
  const [value, setValue] = useState(start);
  const [comment, setComment] = useState(entry?.comment || '');
  const { busy, error, run } = useSave();
  useEffect(() => {
    setValue(start);
    setComment(entry?.comment || '');
  }, [entry?.recorded_at, entry?.value]);

  const may = canRecord(user, ulb);
  const dirty = value !== start || comment.trim() !== (entry?.comment || '');
  const again = entry?.status === 'returned' && value;
  const save = () => run(async () => {
    await api('PUT', `/items/${type}/${id}/entries/${tick.key}`, { value, comment });
    onChange();
  });

  return (
    <section className={`entry ${value === 'yes' ? 'done' : ''}`}>
      <div className="entry-head">
        {answer ? (
          <div className="segments" role="radiogroup" aria-label="Answer">
            {ANSWERS.map(([v, label]) => (
              <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? `on ${v}` : ''}
                disabled={!may || busy} onClick={() => setValue(v)}>{label}</button>
            ))}
          </div>
        ) : (
          <label className="tick">
            <input type="checkbox" checked={value === 'yes'} disabled={!may || busy} onChange={(e) => setValue(e.target.checked ? 'yes' : 'no')} />
            <span>{tick.label}</span>
          </label>
        )}
        <Status status={entry?.status} />
      </div>
      {value === 'yes' && before && <p className="warn">"{before.label}" is not ticked yet, so this stage is not counted.</p>}
      {entry?.status === 'returned' && <p className="warn">Returned: {entry.return_reason}</p>}
      {may ? (
        <textarea rows={1} aria-label={`Comment on ${tick.label}`} placeholder="Comment" value={comment} onChange={(e) => setComment(e.target.value)} />
      ) : entry?.comment ? <p className="said">{entry.comment}</p> : null}
      <Files files={files} />
      {value === 'yes' && !files.length && <p className="quiet">No proof added yet.</p>}
      <ErrorLine>{error}</ErrorLine>
      <div className="row">
        {may && (dirty || again) && <button className="primary" disabled={busy} onClick={save}>{again && !dirty ? 'Send again' : 'Save'}</button>}
        {may && <AddFile type={type} id={id} fileKey={tick.key} onAdded={onChange} label={photoLabel} />}
      </div>
      {dirty && entry?.status === 'approved' && <p className="quiet">Saving a change sends this through PIU and PDMC again.</p>}
      {entry && !dirty && <Decide user={user} ulb={ulb} entry={entry} onDone={onChange} />}
      {entry && <p className="who">{who(entry)}</p>}
    </section>
  );
}

function who(e) {
  const parts = [`Recorded by ${e.recorded_name}, ${dayTime(e.recorded_at)}`];
  if (e.checked_name && e.recorded_role !== 'piu' && e.status !== 'recorded') parts.push(`checked by ${e.checked_name}`);
  if (e.status === 'approved') parts.push(`approved by ${e.approved_name}`);
  return parts.join('; ');
}

export function Decide({ user, ulb, entry, onDone }) {
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState('');
  const { busy, error, run } = useSave();
  const piu = entry.status === 'recorded' && canCheck(user, ulb);
  const pdmc = entry.status === 'checked' && canApprove(user);
  if ((!piu && !pdmc) || entry.recorded_by === user.id) return null;
  const send = (action) => run(async () => {
    await api('POST', `/entries/${entry.id}/decide`, { action, reason, recorded_at: entry.recorded_at });
    onDone();
  });
  return (
    <div className="decide">
      {returning ? (
        <>
          <textarea rows={2} autoFocus aria-label="Reason for returning" placeholder="What has to be corrected?" value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="row">
            <button className="danger" disabled={busy || !reason.trim()} onClick={() => send('return')}>Return</button>
            <button disabled={busy} onClick={() => setReturning(false)}>Cancel</button>
          </div>
        </>
      ) : (
        <div className="row">
          <button className="good" disabled={busy} onClick={() => send('pass')}>{piu ? 'Mark as checked' : 'Approve'}</button>
          <button disabled={busy} onClick={() => setReturning(true)}>Return</button>
        </div>
      )}
      <ErrorLine>{error}</ErrorLine>
    </div>
  );
}

export function Files({ files }) {
  if (!files.length) return null;
  return (
    <div className="files">
      {files.map((f) => (
        <a key={f.id} href={`/api/files/${f.id}`} target="_blank" rel="noreferrer" title={f.original_name}>
          {f.mime.startsWith('image/') ? <img src={`/api/files/${f.id}`} alt={f.original_name} loading="lazy" /> : <span>PDF<br />{f.original_name}</span>}
        </a>
      ))}
    </div>
  );
}

export function AddFile({ type, id, fileKey = '', onAdded, label }) {
  const input = useRef(null);
  const { busy, error, run } = useSave();
  const pick = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const form = new FormData();
    form.set('key', fileKey);
    form.set('file', file);
    if (await run(() => api('POST', `/items/${type}/${id}/files`, form))) onAdded();
  };
  return (
    <>
      <button type="button" disabled={busy} onClick={() => input.current.click()}>{busy ? 'Adding…' : label}</button>
      <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf" onChange={pick} />
      <ErrorLine>{error}</ErrorLine>
    </>
  );
}
