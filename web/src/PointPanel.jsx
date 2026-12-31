import { useState } from 'react';
import { canApprovePlace, canRecord } from '../../shared/access.js';
import { STAGES, TICKS } from '../../shared/config.js';
import { api } from './api.js';
import { Item } from './Item.jsx';
import { ErrorLine, useSave } from './ui.jsx';

export function PointPanel({ user, point: p, ulb, onChange, onBack, onEdit }) {
  const { busy, error, run } = useSave();
  const [asking, setAsking] = useState(false);
  const stage = STAGES[p.kind].find((s) => s.key === p.stage);
  const site = () => run(async () => {
    await api('POST', `/points/${p.id}/site`, { approved: !p.site_approved });
    onChange();
  });
  const remove = () => run(async () => {
    await api('DELETE', `/points/${p.id}`);
    onBack();
    onChange();
  });
  const facts = [
    ['ID', p.code],
    ['Area', p.area],
    ['Position', <a key="g" href={`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`} target="_blank" rel="noreferrer">{p.lat}, {p.lng}</a>],
    ...(p.kind === 'camera'
      ? [['Existing or new', p.origin], ['Type', p.camera_type], ['Purpose', p.purposes.join(', ')], ...(p.origin === 'Existing' ? [] : [['Certificate', p.certificate || 'Not entered']])]
      : [['Units fitted', p.units.join(', ') || 'None entered']]),
    ['Comment', p.comment],
  ].filter(([, v]) => v);
  return (
    <>
      <button className="back" onClick={onBack}>{ulb.name}</button>
      <h1>{p.place}</h1>
      <p className="stage-now"><i className={`mark ${p.kind} ${p.stage}`} style={{ '--c': stage.color }} />{stage.label}{p.is_sample && <em>Sample</em>}</p>
      <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <div className="row">
        {canRecord(user, p.ulb) && <button onClick={onEdit}>Change details</button>}
        {p.kind === 'pole' && canApprovePlace(user) && <button className={p.site_approved ? '' : 'good'} disabled={busy} onClick={site}>{p.site_approved ? 'Set back to suggested' : 'Approve this place'}</button>}
        {user.role === 'admin' && !asking && <button onClick={() => setAsking(true)}>Delete</button>}
      </div>
      {asking && (
        <div className="decide">
          <p>Delete {p.code}? Its tick-boxes and approvals go too.</p>
          <div className="row"><button className="danger" disabled={busy} onClick={remove}>Delete</button><button onClick={() => setAsking(false)}>Keep it</button></div>
        </div>
      )}
      <ErrorLine>{error}</ErrorLine>
      <h2>Progress</h2>
      {p.kind === 'pole' && !p.site_approved && <p className="warn">NIUM has not approved this place yet.</p>}
      <Item user={user} type="point" id={p.id} ticks={TICKS[p.kind]} onChange={onChange} photoLabel="Add photo" />
    </>
  );
}
