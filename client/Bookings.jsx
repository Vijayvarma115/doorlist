import React, { useState } from 'react';
import { api, date, longDate, money, ticketNumber } from './api';
import { Alert, Barcode, Empty, Field, Modal } from './ui';
import { useList } from './useList';

export function Checkout({ event, now, onClose, onBooked, refresh }) {
  const [tickets, setTickets] = useState('1'),
    [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const count = Number(tickets),
    valid = Number.isInteger(count) && count >= 1 && count <= event.seats;
  async function submit(e) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api('/events/' + event.id + '/book', {
        method: 'POST',
        key: requestKey,
        body: { tickets: count, expectedPrice: event.price },
      });
      onBooked(result);
    } catch (err) {
      setError(err.message);
      refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Book tickets" {...{ onClose, busy }}>
      <form onSubmit={submit} className="form-stack">
        <div className="summary-box">
          <span className="eyebrow">
            {event.category} / {event.code}
          </span>
          <h3>{event.name}</h3>
          <p>
            {longDate(event.startsAt)}
            <br />
            {event.venue}
          </p>
        </div>
        <Field
          label="Number of tickets"
          name="tickets"
          type="number"
          min="1"
          max={event.seats}
          required
          value={tickets}
          disabled={busy}
          onChange={(e) => {
            setTickets(e.target.value);
            setRequestKey(crypto.randomUUID());
          }}
        />
        <p className="subtle">
          {event.seats} available · {money(event.price)} per ticket
        </p>
        <div className="total">
          <span>Booking total</span>
          <b>{valid ? money((Math.round(event.price * 100) * count) / 100) : '—'}</b>
        </div>
        <Alert>{error}</Alert>
        <button
          className="button primary"
          disabled={busy || !valid || Date.parse(event.startsAt) <= now}
        >
          {busy ? 'Booking…' : 'Confirm booking'}
        </button>
      </form>
    </Modal>
  );
}
function Ticket({ b, now, onCancel }) {
  const cancellable = b.status === 'confirmed' && Date.parse(b.event.startsAt) > now;
  return (
    <article className={'pass ' + b.status}>
      <div className="pass-date">
        <span>{date(b.event.startsAt, { month: 'short' })}</span>
        <b>{date(b.event.startsAt, { day: '2-digit' })}</b>
        <span>{date(b.event.startsAt, { year: 'numeric' })}</span>
      </div>
      <div className="pass-content">
        <span className={'status ' + b.status}>{b.status}</span>
        <h3>{b.event.name}</h3>
        <p>
          {longDate(b.event.startsAt)} · {b.event.venue}
        </p>
        <p>
          {b.tickets} {b.tickets === 1 ? 'ticket' : 'tickets'} × {money(b.unitPrice)}{' '}
          <b>· {money(b.totalPrice)} total</b>
        </p>
        <small>Booked {longDate(b.bookedAt)}</small>
        {cancellable && (
          <button className="text-button" onClick={() => onCancel(b)}>
            Cancel booking
          </button>
        )}
      </div>
      <div className="pass-stub">
        <Barcode />
        <span>{ticketNumber(b.id)}</span>
      </div>
    </article>
  );
}
export function Bookings({ revision, refresh, now, notify }) {
  const { items, error } = useList('/bookings/me', revision);
  const [selected, setSelected] = useState(null),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState('');
  async function cancel() {
    setBusy(true);
    setProblem('');
    try {
      await api('/bookings/' + selected.id + '/cancel', { method: 'POST' });
      setSelected(null);
      refresh();
      notify('Booking cancelled. Seats returned to the programme.');
    } catch (err) {
      setProblem(err.message);
      refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <main id="main" className="shell page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">
            <i /> YOUR TICKET WALLET
          </p>
          <h1>
            My bookings<span>.</span>
          </h1>
        </div>
      </div>
      <Alert>{error}</Alert>
      {error && (
        <button className="button outline" onClick={refresh}>
          Try again
        </button>
      )}
      {!items && !error && <p role="status">Loading tickets…</p>}
      {items?.length === 0 && (
        <Empty title="Your first ticket goes here.">
          <a href="#programme" className="button dark">
            Browse the programme
          </a>
        </Empty>
      )}
      <div className="pass-list">
        {items?.map((b) => (
          <Ticket
            key={b.id}
            {...{ b, now }}
            onCancel={(item) => {
              setSelected(item);
              setProblem('');
            }}
          />
        ))}
      </div>
      {selected && (
        <Modal title="Cancel this booking?" onClose={() => setSelected(null)} busy={busy}>
          <p className="modal-copy">
            Return {selected.tickets} {selected.tickets === 1 ? 'ticket' : 'tickets'} for{' '}
            <strong>{selected.event.name}</strong> to the box office. This booking will be marked
            cancelled.
          </p>
          <Alert>{problem}</Alert>
          <div className="actions">
            <button className="button outline" disabled={busy} onClick={() => setSelected(null)}>
              Keep tickets
            </button>
            <button className="button primary" disabled={busy} onClick={cancel}>
              {busy ? 'Cancelling…' : 'Confirm cancellation'}
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
