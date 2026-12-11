import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, concert } from './harness.ts';

test('the catalogue requires login and only organisers can change it', async (t) => {
  const { account, request } = await fixture(t);
  const fan = await account();
  for (const path of ['/events', '/events/search'])
    assert.equal((await request('GET', path)).status, 401);
  for (const [method, path] of [
    ['POST', '/events'],
    ['PUT', '/events/1'],
    ['DELETE', '/events/1'],
    ['POST', '/events/1/add-seats'],
  ]) {
    assert.equal((await request(method, path, concert, fan)).status, 403);
  }
});

test('event codes are unique on create and update, and can be kept on an edit', async (t) => {
  const { account, request } = await fixture(t);
  const admin = await account('editor@example.test', true);
  const first = await request('POST', '/events', concert, admin);
  assert.equal(first.status, 201);
  assert.equal(first.body.price, 199.99);
  assert.equal(
    (await request('POST', '/events', { ...concert, code: ' echo-01 ' }, admin)).status,
    409,
  );
  const second = await request('POST', '/events', { ...concert, code: 'ECHO-02' }, admin);
  const path = '/events/' + second.body.id;
  assert.equal((await request('PUT', path, concert, admin)).status, 409);
  const edited = await request(
    'PUT',
    path,
    { ...concert, code: 'ECHO-02', venue: 'East Hall' },
    admin,
  );
  assert.equal(edited.body.venue, 'East Hall');
  assert.equal((await request('POST', path + '/add-seats', { seats: 4 }, admin)).body.seats, 7);
  assert.equal((await request('DELETE', path, undefined, admin)).status, 204);
  assert.equal((await request('POST', path + '/add-seats', { seats: 1 }, admin)).status, 404);
  assert.equal((await request('GET', '/events', undefined, admin)).body.length, 1);
});

test('search combines literal text, category, inclusive date and price bounds; catalogue is upcoming and chronological', async (t) => {
  const { account, request } = await fixture(t);
  const admin = await account('editor@example.test', true);
  for (const fields of [
    {},
    { code: 'RUN', name: 'Relay', category: 'Sports', price: 0, startsAt: '2030-01-04T17:00:00Z' },
    { code: 'OLD', startsAt: '2029-12-01T10:00:00Z' },
  ]) {
    assert.equal((await request('POST', '/events', { ...concert, ...fields }, admin)).status, 201);
  }
  const query = async (s: string) =>
    (await request('GET', '/events/search?' + s, undefined, admin)).body.map(
      (e: { code: string }) => e.code,
    );
  assert.deepEqual(await query(''), ['RUN', 'ECHO-01']);
  assert.deepEqual(
    await query(
      'name=cho&venue=LOF&category=concert&dateFrom=2030-01-06&dateTo=2030-01-06&minPrice=199.99&maxPrice=199.99',
    ),
    ['ECHO-01'],
  );
  for (const q of [
    'name=absent',
    'venue=elsewhere',
    'category=theatre',
    'dateFrom=2030-02-01',
    'dateTo=2030-01-02',
    'minPrice=200',
    'name=%25',
  ])
    assert.deepEqual(await query(q), []);
  assert.deepEqual(await query('maxPrice=0'), ['RUN']);
  for (const q of [
    'minPrice=-1',
    'maxPrice=nan',
    'dateFrom=tomorrow',
    'minPrice=20&maxPrice=10',
    'dateFrom=2030-02-01&dateTo=2030-01-01',
  ])
    assert.equal((await request('GET', '/events/search?' + q, undefined, admin)).status, 400);
});

test('invalid event, money and inventory values have actionable errors', async (t) => {
  const { account, request } = await fixture(t);
  const admin = await account('editor@example.test', true);
  for (const fields of [
    { code: ' ' },
    { name: '' },
    { venue: '' },
    { category: '' },
    { startsAt: 'tomorrow' },
    { price: -1 },
    { price: 1.234 },
    { seats: -1 },
    { seats: 1.5 },
  ]) {
    const result = await request('POST', '/events', { ...concert, ...fields }, admin);
    assert.equal(result.status, 400);
    assert.ok(result.body.error);
  }
  const { body } = await request('POST', '/events', concert, admin);
  for (const seats of [0, -1, 0.3, '2'])
    assert.equal(
      (await request('POST', '/events/' + body.id + '/add-seats', { seats }, admin)).status,
      400,
    );
  assert.equal((await request('GET', '/events', undefined, admin)).body[0].seats, 3);
});

test('malformed edit versions and impossible dates return clear client errors', async (t) => {
  const { account, request } = await fixture(t);
  const admin = await account('editor@example.test', true);
  const e = (await request('POST', '/events', concert, admin)).body;
  for (const version of [{}, -1, '1']) {
    const result = await request('PUT', '/events/' + e.id, { ...concert, version }, admin);
    assert.equal(result.status, 400);
  }
  for (const startsAt of ['2030-02-30T12:00:00Z', '2030-01-06T12:00:00'])
    assert.equal(
      (await request('PUT', '/events/' + e.id, { ...concert, startsAt }, admin)).status,
      400,
    );
});
