import { useState } from 'react';
import { go } from './App.jsx';
import { Item } from './Item.jsx';
import { Bar, ErrorLine, Status, useLoad } from './ui.jsx';

const SAY = { yes: 'Yes', not_yet: 'Not yet', na: 'Not applicable' };

export function Checks({ user, ulbs, ulb: wanted, onEntry }) {
  const list = ulbs.features.map((f) => f.properties).sort((a, b) => a.name.localeCompare(b.name));
  const ulb = list.find((u) => u.code === (wanted || user.ulb)) || null;
  const { data, error, reload } = useLoad(`/checks${ulb ? `?ulb=${ulb.code}` : ''}`);
  const [open, setOpen] = useState(null);
  const changed = () => {
    reload();
    onEntry();
  };
  return (
    <main className="page checks">
      <div className="page-head">
        <div><h1>16 compliance checks</h1><p className="quiet">Each answer needs proof and passes the PIU and then the PDMC.</p></div>
        <label className="pick">Show answers for
          <select value={ulb?.code || ''} onChange={(e) => { setOpen(null); go('checks', e.target.value || 'all'); }}>
            <option value="">All ULBs, counted</option>
            {list.map((u) => <option key={u.code} value={u.code}>{u.name}</option>)}
          </select>
        </label>
      </div>
      <ErrorLine>{error}</ErrorLine>
      {!data && !error && <p className="quiet">Loading…</p>}
      <ol>
        {data?.map((c) => (
          <li key={c.no} className={open === c.no ? 'open' : ''}>
            <span className="no">{c.no}</span>
            <div>
              <h2>{c.reform}</h2>
              <p>{c.text}</p>
              <small>{c.scope === 'auto' ? 'Fills itself from the works records' : c.scope === 'project' ? 'Answered once for the project' : 'Answered for each ULB'}. {c.when !== 'Automatic' && `${c.when}. `}Proof: {c.proof.toLowerCase()}. Basis: {c.basis}.</small>
              {c.bars && <div className="bars">{c.bars.map((b) => <Bar key={b.label} {...b} />)}</div>}
              {c.note && <p className="warn">{c.note}</p>}
              {open === c.no && c.item_id && <Item user={user} type="check" id={c.item_id} answer onChange={changed} />}
            </div>
            <div className="now">
              {c.item_id && <><b className={c.answer?.value || 'none'}>{c.answer ? SAY[c.answer.value] : 'Not answered'}</b><Status status={c.answer?.status} />
                <button onClick={() => setOpen(open === c.no ? null : c.no)} aria-expanded={open === c.no}>{open === c.no ? 'Close' : 'Open'}</button></>}
              {c.scope === 'ulb' && !ulb && <span className="tally"><b>{c.tally.yes}</b> of 26 say yes</span>}
            </div>
          </li>
        ))}
      </ol>
      {!ulb && data && <p className="quiet">Choose a ULB above to answer its checks.</p>}
    </main>
  );
}
