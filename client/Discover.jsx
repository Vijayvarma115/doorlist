import React, { useEffect, useState } from 'react';
import { api, date, longDate, money, shortDate } from './api';
import { Poster } from './Poster';
import { Alert, Barcode, Empty, Field } from './ui';

const blank = {
  name: '',
  venue: '',
  category: '',
  dateFrom: '',
  dateTo: '',
  minPrice: '',
  maxPrice: '',
};
const genres = ['Concert', 'Conference', 'Sports', 'Theatre', 'Workshop'];
function canBook(e, now) {
  return e.seats > 0 && Date.parse(e.startsAt) > now;
}
function Book({ e, now, onBook }) {
  const available = canBook(e, now);
  return (
    <button className="button primary" disabled={!available} onClick={() => onBook(e)}>
      {available ? 'Book tickets' : e.seats === 0 ? 'Sold out' : 'Event started'}
    </button>
  );
}
function EventCard({ e, now, onBook }) {
  return (
    <article className="event-card">
      <div className="card-art">
        <Poster category={e.category} />
        <span className="date-chip">{shortDate(e.startsAt)}</span>
      </div>
      <div className="card-body">
        <span className="eyebrow">{e.category}</span>
        <h3>{e.name}</h3>
        <p>{e.venue}</p>
        <p className="subtle">{longDate(e.startsAt)}</p>
        <div className="card-buy">
          <span>
            <b>{e.price ? money(e.price) : 'Free'}</b>
            <small>{e.seats} seats left</small>
          </span>
          <Book {...{ e, now, onBook }} />
        </div>
      </div>
    </article>
  );
}
function Featured({ e, now, onBook }) {
  return (
    <article className="feature">
      <div className="feature-copy">
        <div className="eyebrow">
          <i /> NEXT ON THE BILL <span className="genre">{e.category}</span>
        </div>
        <h2>{e.name}</h2>
        <div className="feature-meta">
          <b>{longDate(e.startsAt)}</b>
          <br />
          {e.venue}
        </div>
        <div className="feature-buy">
          <Book {...{ e, now, onBook }} />
          <span>
            <strong>{e.price ? money(e.price) : 'Free'}</strong>
            <small>{e.seats} seats left</small>
          </span>
        </div>
      </div>
      <div className="feature-art">
        <Poster category={e.category} />
        <span className="art-caption">{e.code}</span>
      </div>
      <div className="ticket-edge">
        <Barcode />
        <span>DOORLIST / BOX OFFICE</span>
      </div>
    </article>
  );
}
export function Discover({ now, revision, onBook }) {
  const [fields, setFields] = useState(blank),
    [applied, setApplied] = useState(blank),
    [open, setOpen] = useState(false);
  const [events, setEvents] = useState(null),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0);
  const filtered = Object.values(applied).some(Boolean);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(applied))
      if (v !== '') {
        // Date inputs refer to the attendee's local calendar day.
        params.set(
          k,
          k === 'dateFrom' || k === 'dateTo'
            ? new Date(v + (k === 'dateFrom' ? 'T00:00:00' : 'T23:59:59.999')).toISOString()
            : v,
        );
      }
    setError('');
    setEvents(null);
    api('/events/search?' + params, { signal: controller.signal })
      .then(setEvents)
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      });
    return () => controller.abort();
  }, [applied, revision, retry]);
  const change = (e) => setFields({ ...fields, [e.target.name]: e.target.value });
  function clear() {
    setFields(blank);
    setApplied(blank);
  }
  const featured = !filtered && events?.[0];
  const cards = featured ? events.slice(1) : events;
  return (
    <main id="main" className="shell page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">
            <i /> LIVE PROGRAMME
          </p>
          <h1>
            The programme<span>.</span>
          </h1>
        </div>
        <span className="issue-date mono">
          {date(now, { weekday: 'long', day: '2-digit', month: 'long' })}
        </span>
      </div>
      <form
        className="filter-bar"
        onSubmit={(e) => {
          e.preventDefault();
          setApplied({ ...fields });
        }}
      >
        <div className="filter-main">
          <label className="search-box">
            <span aria-hidden="true" className="magnifier" />
            <input
              aria-label="Event name"
              name="name"
              value={fields.name}
              onChange={change}
              placeholder="Search the programme"
            />
          </label>
          <button
            type="button"
            aria-expanded={open}
            className={'button outline ' + (open ? 'active' : '')}
            onClick={() => setOpen(!open)}
          >
            Filters
          </button>
          <button className="button dark">Search</button>
        </div>
        {open && (
          <div className="filter-grid">
            <Field label="Venue" name="venue" value={fields.venue} onChange={change} />
            <label className="field">
              Category
              <input
                name="category"
                list="genres"
                value={fields.category}
                onChange={change}
                placeholder="All categories"
              />
              <datalist id="genres">
                {genres.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </datalist>
            </label>
            <Field
              label="From date"
              type="date"
              name="dateFrom"
              value={fields.dateFrom}
              onChange={change}
            />
            <Field
              label="To date"
              type="date"
              name="dateTo"
              min={fields.dateFrom}
              value={fields.dateTo}
              onChange={change}
            />
            <Field
              label="Min price (₹)"
              type="number"
              min="0"
              step=".01"
              name="minPrice"
              value={fields.minPrice}
              onChange={change}
            />
            <Field
              label="Max price (₹)"
              type="number"
              min={fields.minPrice || 0}
              step=".01"
              name="maxPrice"
              value={fields.maxPrice}
              onChange={change}
            />
          </div>
        )}
      </form>
      {filtered && (
        <div className="filter-summary">
          Filtered programme{' '}
          <button className="text-button" onClick={clear}>
            Clear filters
          </button>
        </div>
      )}
      <Alert>{error}</Alert>
      {error && (
        <button className="button outline" onClick={() => setRetry(retry + 1)}>
          Try again
        </button>
      )}
      {!events && !error && <p role="status">Loading programme…</p>}
      {featured && <Featured e={featured} {...{ now, onBook }} />}
      {cards?.length > 0 && (
        <>
          <div className="section-heading">
            <h2>{filtered ? 'Search results' : 'Also on the bill'}</h2>
            <span className="mono">
              {cards.length} {cards.length === 1 ? 'event' : 'events'}
            </span>
          </div>
          <div className="event-grid">
            {cards.map((e) => (
              <EventCard key={e.id} {...{ e, now, onBook }} />
            ))}
          </div>
        </>
      )}
      {events?.length === 0 && (
        <Empty title={filtered ? 'No matching events' : 'The programme is quiet'}>
          {filtered ? (
            <button onClick={clear} className="text-button">
              Clear filters
            </button>
          ) : (
            <p>Upcoming events will appear here.</p>
          )}
        </Empty>
      )}
    </main>
  );
}
