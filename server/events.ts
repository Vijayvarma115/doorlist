import { Router } from 'express';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { adminOnly } from './auth.ts';
import type { Clock } from './auth.ts';
import { ApiError } from './http.ts';
import { cents, dateBound, eventFields, integer } from './validation.ts';

export function eventView(row: Record<string,unknown>) {
  return { id: row.id, code: row.code, name: row.name, venue: row.venue, category: row.category,
    startsAt: new Date(Number(row.starts_at)).toISOString(), price: Number(row.price_cents) / 100,
    seats: row.seats, version: row.version };
}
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
    const where = ['archived = 0', 'starts_at > ?'];
    const values: SQLInputValue[] = [now()];
    const query = req.query;
    function value(key: string) {
      if (query[key] === undefined || query[key] === '') return undefined;
      if (typeof query[key] !== 'string') throw new ApiError(400, 'Send a single value for ' + key + '.');
      return query[key] as string;
    }
    for (const key of ['name','venue','category']) {
      const text = value(key);
      if (text) { where.push('instr(lower(' + key + '), lower(?)) > 0'); values.push(text.trim()); }
    }
    let minDate = -Infinity, maxDate = Infinity, minPrice = 0, maxPrice = Infinity;
    for (const key of ['dateFrom','dateTo','minPrice','maxPrice']) {
      const raw = value(key);
      if (raw === undefined) continue;
      switch (key) {
        case 'dateFrom': minDate = dateBound(raw, false); where.push('starts_at >= ?'); values.push(minDate); break;
        case 'dateTo': maxDate = dateBound(raw, true); where.push('starts_at <= ?'); values.push(maxDate); break;
        case 'minPrice': minPrice = cents(Number(raw)); where.push('price_cents >= ?'); values.push(minPrice); break;
        case 'maxPrice': maxPrice = cents(Number(raw)); where.push('price_cents <= ?'); values.push(maxPrice); break;
      }
    }
    if (minDate > maxDate || minPrice > maxPrice) throw new ApiError(400, 'Range end must be at or after its start.');
    const rows = db.prepare('SELECT * FROM events WHERE ' + where.join(' AND ') + ' ORDER BY starts_at, id').all(...values);
    res.json(rows.map(eventView));
  });
  router.post('/', adminOnly, (req, res) => {
    const e = eventFields(req.body ?? {});
    ensureCodeFree(db, e.code);
    const row = db.prepare('INSERT INTO events(code,name,venue,category,starts_at,price_cents,seats) VALUES (?,?,?,?,?,?,?) RETURNING *')
      .get(e.code, e.name, e.venue, e.category, e.starts, e.price, e.seats)!;
    res.status(201).json(eventView(row));
  });
  router.put('/:id', adminOnly, (req, res) => {
    const e = eventFields(req.body ?? {});
    const id = String(req.params.id);
    const current = activeEvent(db, id);
    ensureCodeFree(db, e.code, id);
    const version = req.body.version ?? current.version;
    if (!Number.isSafeInteger(version) || version < 1) throw new ApiError(400, 'Version must be a positive integer.');
    const row = db.prepare(`UPDATE events SET code=?,name=?,venue=?,category=?,starts_at=?,price_cents=?,seats=?,version=version+1
      WHERE id=? AND version=? AND archived=0 RETURNING *`).get(e.code,e.name,e.venue,e.category,e.starts,e.price,e.seats,id,version);
    if (!row) throw new ApiError(409, 'Inventory changed. Reopen the editor to load the latest seats.');
    res.json(eventView(row));
  });
  router.post('/:id/add-seats', adminOnly, (req, res) => {
    const id = String(req.params.id);
    const n = integer(req.body?.seats, 'Seats');
    activeEvent(db, id);
    const row = db.prepare('UPDATE events SET seats=seats+?,version=version+1 WHERE id=? AND archived=0 AND seats+? <= 1000000 RETURNING *').get(n,id,n);
    if (!row) throw new ApiError(400, 'Available seats cannot exceed 1,000,000.');
    res.json(eventView(row));
  });
  router.delete('/:id', adminOnly, (req, res) => {
    const id = String(req.params.id);
    activeEvent(db, id);
    const removed = db.prepare(`UPDATE events SET archived=1 WHERE id=? AND archived=0
      AND NOT EXISTS (SELECT 1 FROM bookings WHERE event_id=? AND status='confirmed')`).run(id,id);
    if (!removed.changes) throw new ApiError(409, 'This event has confirmed tickets and cannot be deleted.');
    res.sendStatus(204);
  });
  return router;
}
