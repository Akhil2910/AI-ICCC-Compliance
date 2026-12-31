import { useState } from 'react';
import { api } from './api.js';
import logo from './nium-logo.png';
import { ErrorLine, Field, useSave } from './ui.jsx';

export function Login({ onDone }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useSave();
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      await api('POST', '/login', { email, password });
      await onDone();
    });
  };
  return (
    <main className="login">
      <form onSubmit={submit}>
        <img src={logo} alt="National Institute of Urban Management" />
        <h1>AI-ICCC Khammam</h1>
        <p>Compliance and works monitoring for 26 Urban Local Bodies</p>
        <Field label="Email"><input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <ErrorLine>{error}</ErrorLine>
        <button className="primary" disabled={busy}>Sign in</button>
      </form>
    </main>
  );
}
