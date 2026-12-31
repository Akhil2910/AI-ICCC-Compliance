import { useCallback, useEffect, useRef, useState } from 'react';
import { get } from './api.js';

export function useLoad(url) {
  const [state, set] = useState({ data: null, error: '' });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const n = ++latest.current;
    try {
      const data = await get(url);
      if (n === latest.current) set({ data, error: '' });
    } catch (e) {
      if (n === latest.current) set((s) => ({ data: s.data, error: e.message }));
    }
  }, [url]);
  useEffect(() => {
    set({ data: null, error: '' });
    reload();
  }, [reload]);
  return { ...state, reload };
}

// Runs a save, keeps the button disabled meanwhile and shows what went wrong.
export function useSave() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work) => {
    setBusy(true);
    setError('');
    try {
      await work();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

export const ErrorLine = ({ children }) => (children ? <p className="error" role="alert">{children}</p> : null);

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Choices({ label, options, value, onChange }) {
  const flip = (o) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
  return (
    <fieldset className="choices">
      <legend>{label}</legend>
      {options.map((o) => (
        <label key={o} className={value.includes(o) ? 'on' : ''}>
          <input type="checkbox" checked={value.includes(o)} onChange={() => flip(o)} />
          {o}
        </label>
      ))}
    </fieldset>
  );
}

const STATUS = {
  recorded: ['Waiting for PIU', 'wait'],
  checked: ['Waiting for PDMC', 'wait'],
  approved: ['Approved', 'ok'],
  returned: ['Returned', 'bad'],
};
export function Status({ status }) {
  if (!STATUS[status]) return null;
  const [text, tone] = STATUS[status];
  return <span className={`status ${tone}`}>{text}</span>;
}

export function Bar({ label, recorded, approved, target }) {
  const pct = (n) => `${Math.min(100, (n / target) * 100)}%`;
  return (
    <div className="bar">
      <div className="bar-top">
        <span>{label}</span>
        <span><b>{approved.toLocaleString('en-IN')}</b> of {target.toLocaleString('en-IN')} approved</span>
      </div>
      <div className="bar-line"><i style={{ width: pct(recorded) }} /><b style={{ width: pct(approved) }} /></div>
      {recorded > approved && <small>{(recorded - approved).toLocaleString('en-IN')} more recorded, waiting for approval</small>}
    </div>
  );
}
