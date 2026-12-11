import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { Clock } from './auth.ts';
import { activeEvent } from './events.ts';
import { ApiError } from './http.ts';
import { cents, integer } from './validation.ts';
import { transaction } from './db.ts';

const receipts = `SELECT b.*, e.code, e.name, e.venue, e.category, e.starts_at FROM bookings b JOIN events e ON b.event_id=e.id`;

function receipt(row: Record<string, unknown>) {
  return {
    id: row.id,
    tickets: row.tickets,
    userId: row.user_id,
    status: row.status,
    unitPrice: Number(row.unit_cents) / 100,
    totalPrice: Number(row.total_cents) / 100,
    bookedAt: new Date(Number(row.booked_at)).toISOString(),
    event: {
      id: row.event_id,
      code: row.code,
      name: row.name,
      venue: row.venue,
      category: row.category,
      startsAt: new Date(Number(row.starts_at)).toISOString(),
    },
  };
}
export function bookingRoutes(db: DatabaseSync, now: Clock) {
  const router = Router();
  router.post('/events/:id/book', (req, res) => {
    const tickets = integer(req.body?.tickets, 'Tickets');
    const key = req.get('Idempotency-Key');
    if (key !== undefined && !/^[a-zA-Z0-9_-]{1,100}$/.test(key))
      throw new ApiError(400, 'Invalid booking request key.');
    const result = transaction(db, () => {
      if (key) {
        const prior = db
          .prepare(
            receipts +
              ` JOIN booking_requests r ON r.booking_id=b.id
          WHERE r.user_id=? AND r.request_key=?`,
          )
          .get(res.locals.user.id, key);
        if (prior) {
          if (String(prior.event_id) !== req.params.id || prior.tickets !== tickets)
            throw new ApiError(409, 'This request key was already used for a different booking.');
          return { status: 200, booking: receipt(prior) };
        }
      }
      const timestamp = now();
      const event = activeEvent(db, String(req.params.id));
      if (Number(event.starts_at) <= timestamp)
        throw new ApiError(409, 'This event has already started.');
      if (
        req.body.expectedPrice !== undefined &&
        cents(req.body.expectedPrice) !== event.price_cents
      )
        throw new ApiError(409, 'The price has changed. Reopen checkout to review the new price.');
      if (Number(event.seats) < tickets)
        throw new ApiError(409, 'There are only ' + event.seats + ' seats available.');
      db.prepare('UPDATE events SET seats=seats-?, version=version+1 WHERE id=?').run(
        tickets,
        event.id,
      );
      const sale = db
        .prepare(
          `INSERT INTO bookings(user_id,event_id,tickets,unit_cents,total_cents,booked_at)
        VALUES (?,?,?,?,?,?)`,
        )
        .run(
          res.locals.user.id,
          event.id,
          tickets,
          event.price_cents,
          Number(event.price_cents) * tickets,
          timestamp,
        );
      if (key)
        db.prepare('INSERT INTO booking_requests VALUES (?,?,?)').run(
          res.locals.user.id,
          key,
          sale.lastInsertRowid,
        );
      return {
        status: 201,
        booking: receipt(db.prepare(receipts + ' WHERE b.id=?').get(sale.lastInsertRowid)!),
      };
    });
    res.status(result.status).json(result.booking);
  });
  router.get('/bookings/me', (_req, res) => {
    res.json(
      db
        .prepare(receipts + ' WHERE b.user_id=? ORDER BY b.booked_at DESC,b.id DESC')
        .all(res.locals.user.id)
        .map(receipt),
    );
  });
  router.post('/bookings/:id/cancel', (req, res) => {
    const result = transaction(db, () => {
      const row = db.prepare(receipts + ' WHERE b.id=?').get(String(req.params.id));
      if (!row) throw new ApiError(404, 'Booking not found.');
      if (row.user_id !== res.locals.user.id)
        throw new ApiError(403, 'Only the person who booked can cancel.');
      if (row.status === 'cancelled')
        throw new ApiError(409, 'This booking has already been cancelled.');
      if (Number(row.starts_at) <= now())
        throw new ApiError(409, 'The event has started. Cancellation has closed.');
      db.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(row.id);
      db.prepare('UPDATE events SET seats=seats+?,version=version+1 WHERE id=?').run(
        row.tickets,
        row.event_id,
      );
      return receipt({ ...row, status: 'cancelled' });
    });
    res.json(result);
  });
  return router;
}
