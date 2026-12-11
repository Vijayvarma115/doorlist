import React, { useState } from 'react';
import { api, saveSession } from './api';
import { Poster } from './Poster';
import { Alert, Barcode, Brand, Field } from './ui';

export function Auth({ onUser, initialMessage }) {
  const [register, setRegister] = useState(!initialMessage),
    [error, setError] = useState(initialMessage),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const result = await api('/auth/' + (register ? 'register' : 'login'), {
        method: 'POST',
        body,
      });
      saveSession(result.token);
      onUser(result.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="masthead">
        <div className="shell mast-inner">
          <Brand />
          <span className="mono">Independent box office</span>
        </div>
      </header>
      <main className="shell auth-layout">
        <section className="auth-print" aria-label="Doorlist event poster">
          <div className="print-top">
            <span>DOORLIST PRESENTS</span>
            <span>BOX OFFICE</span>
          </div>
          <h1>
            Doors
            <br />
            <em>open.</em>
          </h1>
          <div className="auth-art">
            <Poster />
          </div>
          <div className="print-foot">
            <span>Concerts / Theatre / More</span>
            <Barcode />
          </div>
        </section>
        <section className="auth-pane">
          <div className="eyebrow">
            <i /> THE BOX OFFICE
          </div>
          <h2>{register ? 'Get on the list.' : 'Welcome back.'}</h2>
          <p className="muted">
            {register
              ? 'Create an account to book local events and keep your tickets together.'
              : 'Sign in to book a show or find your tickets.'}
          </p>
          <form onSubmit={submit} className="form-stack">
            <Field
              label="Email address"
              type="email"
              name="email"
              placeholder="you@example.com"
              autoComplete="email"
              required
              maxLength={254}
            />
            <Field
              key={register ? 'new' : 'current'}
              label="Password"
              type="password"
              name="password"
              placeholder={register ? 'At least 8 characters' : 'Your password'}
              minLength={register ? 8 : 1}
              maxLength={128}
              autoComplete={register ? 'new-password' : 'current-password'}
              required
            />
            <Alert>{error}</Alert>
            <button className="button primary w-full" disabled={busy}>
              {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
            </button>
          </form>
          <p className="auth-switch">
            {register ? 'Already have an account?' : 'New to Doorlist?'}{' '}
            <button
              className="text-button"
              onClick={() => {
                setRegister(!register);
                setError('');
              }}
            >
              {register ? 'Sign in' : 'Create account'}
            </button>
          </p>
        </section>
      </main>
    </>
  );
}
