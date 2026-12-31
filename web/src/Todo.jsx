import { useEffect } from 'react';
import { TICKS } from '../../shared/config.js';
import { dayTime } from './api.js';
import { Decide } from './Item.jsx';
import { ErrorLine, Status, useLoad } from './ui.jsx';

const SAY = { yes: 'Yes', no: 'No', not_yet: 'Not yet', na: 'Not applicable' };
const link = (e) => ({ point: `#/map/${e.ulb}/${e.item_id}`, ulb: `#/map/${e.item_id}`, software: `#/software/${e.item_id}`, check: `#/checks/${e.item_id.split(':')[1] || ''}` })[e.item_type] || '#/map';

export function Todo({ user, onEntry }) {
  const { data, error, reload } = useLoad('/todo');
  useEffect(() => {
    addEventListener('focus', reload);
    return () => removeEventListener('focus', reload);
  }, [reload]);
  const done = () => {
    reload();
    onEntry();
  };
  return (
    <main className="page narrow">
      <h1>To do</h1>
      <ErrorLine>{error}</ErrorLine>
      {data && !data.length && <p className="quiet">Nothing is waiting for you.</p>}
      {data?.length === 200 && <p className="quiet">Showing the 200 oldest. More appear as you finish these.</p>}
      {data?.map((e) => (
        <article key={e.id} className="todo">
          <div className="entry-head"><a href={link(e)}>{e.title}</a><Status status={e.status} /></div>
          <p><b>{e.key === 'answer' ? 'Answer' : TICKS[e.kind]?.find((t) => t.key === e.key)?.label}: {SAY[e.value]}</b>{e.comment && ` ${e.comment}`}</p>
          {e.status === 'returned' && <p className="warn">Returned: {e.return_reason}</p>}
          <p className="who">Recorded by {e.recorded_name}, {dayTime(e.recorded_at)}. Open it to see the proof.</p>
          <Decide user={user} ulb={e.ulb} entry={e} onDone={done} />
        </article>
      ))}
    </main>
  );
}
