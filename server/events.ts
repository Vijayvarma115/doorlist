import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { adminOnly } from './auth.ts';
import type { Clock } from './auth.ts';
import { ApiError } from './http.ts';
import { eventFields, integer } from './validation.ts';

import { eventView, listUpcoming } from './catalogue.ts';
export function activeEvent(db: DatabaseSync, id: string) {
  const row = db.prepare('SELECT * FROM events WHERE id = ? AND archived = 0').get(id);
  if (!row) throw new ApiError(404, 'Event not found.');
  return row;
}
function ensureCodeFree(db: DatabaseSync, code: string, id = '') {
  if (db.prepare('SELECT 1 FROM events WHERE code = ? AND id != ?').get(code, id))
    throw new ApiError(409, 'This event code is already in use.');
}
export function eventRoutes(db: DatabaseSync, now: Clock) {
  const router = Router();
  router.get(['/', '/search'], (req, res) => {
    res.json(listUpcoming(db, req.query, now()));
  });
  router.post('/', adminOnly, (req, res) => {
    const e = eventFields(req.body ?? {});
    ensureCodeFree(db, e.code);
    const row = db
      .prepare(
        'INSERT INTO events(code,name,venue,category,starts_at,price_cents,seats) VALUES (?,?,?,?,?,?,?) RETURNING *',
      )
      .get(e.code, e.name, e.venue, e.category, e.starts, e.price, e.seats)!;
    res.status(201).json(eventView(row));
  });
  router.put('/:id', adminOnly, (req, res) => {
    const e = eventFields(req.body ?? {});
    const id = String(req.params.id);
    const current = activeEvent(db, id);
    ensureCodeFree(db, e.code, id);
    const version = req.body.version ?? current.version;
    if (!Number.isSafeInteger(version) || version < 1)
      throw new ApiError(400, 'Version must be a positive integer.');
    const row = db
      .prepare(
        `UPDATE events SET code=?,name=?,venue=?,category=?,starts_at=?,price_cents=?,seats=?,version=version+1
      WHERE id=? AND version=? AND archived=0 RETURNING *`,
      )
      .get(e.code, e.name, e.venue, e.category, e.starts, e.price, e.seats, id, version);
    if (!row)
      throw new ApiError(409, 'Inventory changed. Reopen the editor to load the latest seats.');
    res.json(eventView(row));
  });
  router.post('/:id/add-seats', adminOnly, (req, res) => {
    const id = String(req.params.id);
    const n = integer(req.body?.seats, 'Seats');
    activeEvent(db, id);
    const row = db
      .prepare(
        'UPDATE events SET seats=seats+?,version=version+1 WHERE id=? AND archived=0 AND seats+? <= 1000000 RETURNING *',
      )
      .get(n, id, n);
    if (!row) throw new ApiError(400, 'Available seats cannot exceed 1,000,000.');
    res.json(eventView(row));
  });
  router.delete('/:id', adminOnly, (req, res) => {
    const id = String(req.params.id);
    activeEvent(db, id);
    const removed = db
      .prepare(
        `UPDATE events SET archived=1 WHERE id=? AND archived=0
      AND NOT EXISTS (SELECT 1 FROM bookings WHERE event_id=? AND status='confirmed')`,
      )
      .run(id, id);
    if (!removed.changes)
      throw new ApiError(409, 'This event has confirmed tickets and cannot be deleted.');
    res.sendStatus(204);
  });
  return router;
}
