import test from 'node:test';
import assert from 'node:assert/strict';
import { concert, fixture } from './harness.ts';

test('organisers can manage past performances outside the public programme', async (t) => {
  const f = await fixture(t);
  const fan = await f.account(),
    admin = await f.account('owner@example.test', true);
  await f.request('POST', '/events', concert, admin);
  f.advance('2030-01-07T10:00:00Z');
  assert.equal((await f.request('GET', '/admin/events', undefined, fan)).status, 403);
  const list = await f.request('GET', '/admin/events', undefined, admin);
  assert.equal(list.status, 200);
  assert.equal(list.body[0].code, concert.code);
  assert.deepEqual((await f.request('GET', '/events', undefined, fan)).body, []);
});

test('a price change after opening checkout requires fresh consent', async (t) => {
  const f = await fixture(t);
  const admin = await f.account('owner@example.test', true);
  const e = (await f.request('POST', '/events', concert, admin)).body;
  const result = await f.request(
    'POST',
    '/events/' + e.id + '/book',
    { tickets: 1, expectedPrice: 150 },
    admin,
  );
  assert.equal(result.status, 409);
  assert.match(result.body.error, /price/i);
  assert.equal(f.db.prepare('SELECT seats FROM events').get()!.seats, 3);
});
