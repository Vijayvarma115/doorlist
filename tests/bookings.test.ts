import test from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/db.ts';
import { fixture, concert } from './harness.ts';

async function boxOffice(t: TestContext) {
  const f = await fixture(t);
  const admin = await f.account('venue@example.test', true),
    fan = await f.account();
  const result = await f.request('POST', '/events', concert, admin);
  const path = '/events/' + result.body.id;
  const book = (tickets: unknown, token = fan) =>
    f.request('POST', path + '/book', { tickets }, token);
  const cancel = (id: number, token = fan) =>
    f.request('POST', '/bookings/' + id + '/cancel', {}, token);
  const available = async () => (await f.request('GET', '/events', undefined, fan)).body[0].seats;
  return { ...f, admin, fan, path, book, cancel, available };
}

test('a confirmed booking records the purchase price, owner, time and quantity on disk', async (t) => {
  const f = await boxOffice(t);
  const b = await f.book(2);
  assert.equal(b.status, 201);
  assert.equal(b.body.status, 'confirmed');
  assert.equal(b.body.tickets, 2);
  assert.equal(b.body.totalPrice, 399.98);
  assert.equal(b.body.unitPrice, 199.99);
  assert.equal(b.body.bookedAt, '2030-01-01T10:00:00.000Z');
  assert.equal(await f.available(), 1);
  await f.request('PUT', f.path, { ...concert, price: 300, seats: 1 }, f.admin);
  const mine = (await f.request('GET', '/bookings/me', undefined, f.fan)).body;
  assert.equal(mine[0].totalPrice, 399.98);
  assert.equal(mine[0].event.code, concert.code);
  assert.deepEqual((await f.request('GET', '/bookings/me', undefined, f.admin)).body, []);
  const reopened = openDatabase(f.file);
  try {
    assert.equal(reopened.prepare('SELECT COUNT(*) AS n FROM bookings').get()!.n, 1);
  } finally {
    reopened.close();
  }
});

test('invalid counts, sold-out events and bookings at start time never consume inventory', async (t) => {
  const f = await boxOffice(t);
  for (const tickets of [0, -1, 1.1, '1', true, null, 4]) {
    const r = await f.book(tickets);
    assert.ok([400, 409].includes(r.status));
    assert.ok(r.body.error);
    assert.equal(await f.available(), 3);
  }
  assert.equal((await f.request('POST', f.path + '/book', { tickets: 1 })).status, 401);
  assert.equal((await f.book(3)).status, 201);
  assert.equal((await f.book(1)).status, 409);
  await f.request('POST', f.path + '/add-seats', { seats: 2 }, f.admin);
  f.advance(concert.startsAt);
  assert.equal((await f.book(1)).status, 409);
  assert.equal(f.db.prepare('SELECT seats FROM events').get()!.seats, 2);
});

test('only the owner can cancel, exactly once, before the event starts', async (t) => {
  const f = await boxOffice(t);
  const booking = (await f.book(2)).body;
  assert.equal((await f.cancel(booking.id, f.admin)).status, 403);
  assert.equal(await f.available(), 1);
  const cancelled = await f.cancel(booking.id);
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.status, 'cancelled');
  assert.equal((await f.cancel(booking.id)).status, 409);
  assert.equal(await f.available(), 3);
  const another = (await f.book(1)).body;
  f.advance(concert.startsAt);
  assert.equal((await f.cancel(another.id)).status, 409);
  assert.equal(f.db.prepare('SELECT seats FROM events').get()!.seats, 2);
});

test('event deletion protects confirmed tickets and preserves cancelled receipts', async (t) => {
  const f = await boxOffice(t);
  const b = (await f.book(1)).body;
  assert.equal((await f.request('DELETE', f.path, undefined, f.admin)).status, 409);
  await f.cancel(b.id);
  assert.equal((await f.request('DELETE', f.path, undefined, f.admin)).status, 204);
  assert.equal(
    (await f.request('GET', '/bookings/me', undefined, f.fan)).body[0].event.name,
    concert.name,
  );
  assert.equal((await f.book(1)).status, 404);
});

test('concurrent last-seat requests yield one ticket and one conflict', async (t) => {
  const f = await boxOffice(t);
  await f.book(2);
  const sales = await Promise.all([f.book(1), f.book(1, f.admin)]);
  assert.deepEqual(sales.map((s) => s.status).sort(), [201, 409]);
  assert.equal(await f.available(), 0);
  assert.equal(f.db.prepare('SELECT SUM(tickets) AS n FROM bookings').get()!.n, 3);
});

test('stale organiser edits cannot overwrite seats sold since the form opened', async (t) => {
  const f = await boxOffice(t);
  const [original] = (await f.request('GET', '/events', undefined, f.admin)).body;
  await f.book(2);
  assert.equal(
    (await f.request('PUT', f.path, { ...original, name: 'New title' }, f.admin)).status,
    409,
  );
  assert.equal(await f.available(), 1);
});

test('a retried confirmation returns the original ticket, and a changed request conflicts', async (t) => {
  const f = await boxOffice(t);
  const send = (tickets: number) =>
    f.request('POST', f.path + '/book', { tickets }, f.fan, { 'Idempotency-Key': 'one-click' });
  const first = await send(1),
    retry = await send(1);
  assert.equal(first.status, 201);
  assert.equal(retry.status, 200);
  assert.equal(first.body.id, retry.body.id);
  assert.equal((await send(2)).status, 409);
  assert.equal(await f.available(), 2);
});
