import { useCallback, useEffect, useState } from 'react';
import { ROLES } from '../../shared/config.js';
import { api, get } from './api.js';
import { Checks } from './Checks.jsx';
import { Login } from './Login.jsx';
import { MapPage } from './MapPage.jsx';
import { Reports } from './Reports.jsx';
import { Settings } from './Settings.jsx';
import { Software } from './Software.jsx';
import { Todo } from './Todo.jsx';
import logo from './nium-logo.png';

// The address after # names the page, for example #/map/SRP/12 or #/checks/SRP.
const readRoute = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
export const go = (...parts) => {
  location.hash = `/${parts.filter((p) => p != null).map(encodeURIComponent).join('/')}`;
};

export function App() {
  const [config, setConfig] = useState(null); // null: loading, false: signed out
  const [ulbs, setUlbs] = useState(null);
  const [todo, setTodo] = useState(0);
  const [route, setRoute] = useState(readRoute);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const c = await get('/config');
      const [u, t] = await Promise.all([get('/ulbs'), get('/todo')]);
      setUlbs(u);
      setTodo(t.length);
      setConfig(c);
      setError('');
    } catch (e) {
      if (e.status === 401) setConfig(false);
      else setError(e.message);
    }
  }, []);
  const countTodo = useCallback(() => get('/todo').then((t) => setTodo(t.length)).catch(() => {}), []);

  useEffect(() => {
    load();
    const hash = () => setRoute(readRoute());
    const out = () => setConfig(false);
    addEventListener('hashchange', hash);
    addEventListener('signed-out', out);
    addEventListener('focus', countTodo);
    return () => {
      removeEventListener('hashchange', hash);
      removeEventListener('signed-out', out);
      removeEventListener('focus', countTodo);
    };
  }, [load, countTodo]);

  if (error && !config) return <main className="page"><p className="error">{error}</p><button onClick={load}>Try again</button></main>;
  if (config === null) return <main className="page quiet">Loading…</main>;
  if (config === false) return <Login onDone={load} />;

  const { user } = config;
  const page = ['map', 'software', 'checks', 'reports', 'todo', 'settings'].includes(route[0]) ? route[0] : 'map';
  const tabs = [['map', 'Map'], ['software', 'Software'], ['checks', 'Checks'], ['reports', 'Reports'], ['todo', 'To do'], ...(user.role === 'admin' ? [['settings', 'Settings']] : [])];
  const signOut = () => api('POST', '/logout').finally(() => setConfig(false));
  const shared = { user, ulbs, onEntry: countTodo };

  return (
    <div className="shell">
      <header>
        <img src={logo} alt="National Institute of Urban Management" />
        <div className="title"><b>AI-ICCC Khammam</b><span>Compliance monitoring</span></div>
        <nav aria-label="Pages">
          {tabs.map(([key, label]) => (
            <a key={key} href={`#/${key}`} aria-current={page === key ? 'page' : undefined}>
              {label}{key === 'todo' && todo > 0 && <i>{todo === 200 ? '200+' : todo}</i>}
            </a>
          ))}
        </nav>
        <div className="me"><span><b>{user.name}</b>{ROLES[user.role]}</span><button onClick={signOut}>Sign out</button></div>
      </header>
      {page === 'map' && <MapPage {...shared} config={config} ulb={route[1]} pointId={Number(route[2]) || null} />}
      {page === 'software' && <Software {...shared} id={Number(route[1]) || null} />}
      {page === 'checks' && <Checks {...shared} ulb={route[1]} />}
      {page === 'reports' && <Reports {...shared} />}
      {page === 'todo' && <Todo {...shared} />}
      {page === 'settings' && user.role === 'admin' && <Settings config={config} onChange={load} />}
    </div>
  );
}
