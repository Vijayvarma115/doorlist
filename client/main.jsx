import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, getSession, saveSession, ticketNumber } from './api';
import { Auth } from './Auth';
import { Discover } from './Discover';
import { Bookings, Checkout } from './Bookings';
import { Admin } from './Admin';
import { Alert, Brand } from './ui';
import './style.css';

function App() {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(!!getSession());
  const [page, setPage] = useState(location.hash.slice(1) || 'programme'),
    [revision, setRevision] = useState(0);
  const [now, setNow] = useState(Date.now),
    [checkout, setCheckout] = useState(null),
    [notice, notify] = useState('');
  const [authMessage, setAuthMessage] = useState(''),
    [recover, setRecover] = useState('');
  function refresh() {
    setRevision((n) => n + 1);
  }
  useEffect(() => {
    if (getSession())
      api('/auth/me')
        .then(setUser)
        .catch((err) => {
          if (getSession()) setRecover(err.message);
        })
        .finally(() => setLoading(false));
    function ended() {
      setAuthMessage('Your session ended. Sign in to continue.');
      setUser(null);
      setCheckout(null);
      notify('');
    }
    function move() {
      setPage(location.hash.slice(1) || 'programme');
      window.scrollTo(0, 0);
    }
    window.addEventListener('session-ended', ended);
    window.addEventListener('hashchange', move);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.removeEventListener('session-ended', ended);
      window.removeEventListener('hashchange', move);
      clearInterval(timer);
    };
  }, []);
  function signIn(account) {
    setUser(account);
    setAuthMessage('');
    location.hash = 'programme';
  }
  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      saveSession(null);
      setUser(null);
      setAuthMessage('');
      setCheckout(null);
      notify('');
      location.hash = 'programme';
    } catch (err) {
      notify(err.message);
    }
  }
  if (loading)
    return (
      <main className="shell page" role="status">
        Opening the box office…
      </main>
    );
  if (recover)
    return (
      <main className="shell page">
        <Alert>{recover}</Alert>
        <button className="button dark" onClick={() => location.reload()}>
          Try again
        </button>
      </main>
    );
  if (!user) return <Auth onUser={signIn} initialMessage={authMessage} />;
  const tabs = [
    ['programme', 'Programme'],
    ['bookings', 'My bookings'],
    ...(user.role === 'admin' ? [['admin', 'Box office']] : []),
  ];
  const active = tabs.some(([key]) => key === page) ? page : 'programme';
  const shared = { revision, refresh, now, notify };
  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          const m = document.getElementById('main');
          m.tabIndex = -1;
          m.focus();
        }}
      >
        Skip to content
      </a>
      <header className="masthead">
        <div className="mast-inner shell">
          <a aria-label="Doorlist home" href="#programme">
            <Brand />
          </a>
          <nav aria-label="Main navigation">
            {tabs.map(([key, label]) => (
              <a key={key} href={'#' + key} aria-current={active === key ? 'page' : undefined}>
                {label}
              </a>
            ))}
          </nav>
          <button className="sign-out" title={user.email} onClick={logout}>
            Sign out
          </button>
        </div>
      </header>
      {notice && (
        <div className="shell">
          <div className="notice" role="status">
            {notice}
            <button aria-label="Dismiss notification" onClick={() => notify('')}>
              ×
            </button>
          </div>
        </div>
      )}
      {active === 'bookings' ? (
        <Bookings {...shared} />
      ) : active === 'admin' ? (
        <Admin {...shared} />
      ) : (
        <Discover {...shared} onBook={setCheckout} />
      )}
      <footer className="shell footer">
        <Brand />
        <span className="mono">Independent box office</span>
      </footer>
      {checkout && (
        <Checkout
          event={checkout}
          {...{ now, refresh }}
          onClose={() => setCheckout(null)}
          onBooked={(b) => {
            setCheckout(null);
            refresh();
            notify('Booking confirmed · ' + ticketNumber(b.id));
            location.hash = 'bookings';
          }}
        />
      )}
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
