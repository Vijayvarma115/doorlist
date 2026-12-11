import React, { useState } from 'react';
import { api, longDate, money } from './api';
import { Alert, Empty, Field, Modal } from './ui';
import { useList } from './useList';

function localTime(value) {
  if (!value) return '';
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function Editor({ action, onClose, refresh, notify }) {
  const { kind, event = {} } = action,
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const title = {
    create: 'Add an event',
    edit: 'Edit event',
    seats: 'Add seats',
    delete: 'Delete event',
  }[kind];
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    let path = '/events',
      method = 'POST',
      body;
    if (kind !== 'create') path += '/' + event.id;
    if (kind === 'delete') method = 'DELETE';
    else if (kind === 'seats') {
      path += '/add-seats';
      body = { seats: Number(data.seats) };
    } else {
      if (kind === 'edit') method = 'PUT';
      body = {
        ...data,
        startsAt: new Date(data.startsAt).toISOString(),
        seats: Number(data.seats),
        price: Number(data.price),
        version: event.version,
      };
    }
    try {
      await api(path, { method, body });
      onClose();
      refresh();
      notify(
        {
          create: 'Event added.',
          edit: 'Event updated.',
          seats: 'Seats added.',
          delete: 'Event deleted.',
        }[kind],
      );
    } catch (err) {
      setError(err.message);
      refresh();
    } finally {
      setBusy(false);
    }
  }
  const editing = kind === 'edit' || kind === 'create';
  return (
    <Modal {...{ title, onClose, busy }}>
      <form onSubmit={submit} className="form-stack">
        {editing ? (
          <>
            <Field
              label="Event name"
              name="name"
              defaultValue={event.name}
              required
              maxLength={140}
            />
            <div className="form-pair">
              <Field
                label="Event code"
                name="code"
                defaultValue={event.code}
                required
                maxLength={140}
              />
              <Field
                label="Category"
                name="category"
                list="admin-genres"
                defaultValue={event.category}
                required
                maxLength={140}
              />
            </div>
            <datalist id="admin-genres">
              {['Concert', 'Conference', 'Sports', 'Theatre', 'Workshop'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </datalist>
            <Field label="Venue" name="venue" defaultValue={event.venue} required maxLength={140} />
            <Field
              label="Start date and time (local)"
              name="startsAt"
              type="datetime-local"
              defaultValue={localTime(event.startsAt)}
              required
            />
            <div className="form-pair">
              <Field
                label="Ticket price (₹)"
                name="price"
                type="number"
                min="0"
                max="1000000"
                step=".01"
                defaultValue={event.price}
                required
              />
              <Field
                label="Available seats"
                name="seats"
                type="number"
                min="0"
                max="1000000"
                defaultValue={event.seats}
                required
              />
            </div>
          </>
        ) : kind === 'seats' ? (
          <>
            <p>
              <strong>{event.name}</strong> has {event.seats} seats available.
            </p>
            <Field label="Seats to add" type="number" name="seats" min="1" max="1000000" required />
          </>
        ) : (
          <p>
            Remove <strong>{event.name}</strong> from the programme? Events with confirmed bookings
            must be retained.
          </p>
        )}
        <Alert>{error}</Alert>
        <button className="button primary" disabled={busy}>
          {busy
            ? 'Saving…'
            : {
                create: 'Create event',
                edit: 'Save changes',
                seats: 'Add seats',
                delete: 'Confirm deletion',
              }[kind]}
        </button>
      </form>
    </Modal>
  );
}
export function Admin({ revision, refresh, notify }) {
  const { items, error } = useList('/admin/events', revision);
  const [action, setAction] = useState(null);
  return (
    <main id="main" className="shell page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">
            <i /> ORGANISER DESK
          </p>
          <h1>
            Box office<span>.</span>
          </h1>
        </div>
        <button className="button primary" onClick={() => setAction({ kind: 'create' })}>
          Add event
        </button>
      </div>
      <Alert>{error}</Alert>
      {error && (
        <button className="button outline" onClick={refresh}>
          Try again
        </button>
      )}
      {!items && !error && <p role="status">Loading events…</p>}
      {items?.length === 0 && <Empty title="Add your first event" />}
      <div className="admin-list">
        {items?.map((event) => (
          <article key={event.id} className="admin-row">
            <div>
              <span className="eyebrow">
                {event.code} / {event.category}
              </span>
              <h3>{event.name}</h3>
              <p>
                {event.venue} · {longDate(event.startsAt)}
              </p>
            </div>
            <div className="admin-inventory">
              <b>{money(event.price)}</b>
              <small>{event.seats} seats left</small>
            </div>
            <div className="row-actions">
              {['edit', 'seats', 'delete'].map((kind) => (
                <button
                  className="button outline"
                  key={kind}
                  onClick={() => setAction({ kind, event })}
                >
                  {{ edit: 'Edit', seats: 'Add seats', delete: 'Delete' }[kind]}
                </button>
              ))}
            </div>
          </article>
        ))}
      </div>
      {action && <Editor {...{ action, refresh, notify }} onClose={() => setAction(null)} />}
    </main>
  );
}
