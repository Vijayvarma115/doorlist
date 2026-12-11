import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './harness.ts';

test('register, sign back in, and access the protected account route', async (t) => {
  const { request, db } = await fixture(t);
  const login = { email: '  FAN@Example.test ', password: 'a-long-passphrase' };
  const created = await request('POST', '/auth/register', { ...login, role: 'admin' });
  assert.equal(created.status, 201);
  assert.equal(created.body.user.email, 'fan@example.test');
  assert.equal(created.body.user.role, 'user');
  assert.ok(created.body.token.length >= 32);
  assert.ok(!JSON.stringify(created.body).includes(login.password));
  const saved = db.prepare('SELECT password_hash FROM users').get()!;
  assert.notEqual(saved.password_hash, login.password);
  assert.equal((await request('POST', '/auth/register', login)).status, 409);
  const session = await request('POST', '/auth/login', login);
  assert.equal(session.status, 200);
  assert.notEqual(session.body.token, created.body.token);
  assert.equal(
    (await request('GET', '/auth/me', undefined, session.body.token)).body.email,
    'fan@example.test',
  );
});

test('bad credentials, invalid account fields, missing and expired tokens are rejected', async (t) => {
  const { request, advance, account } = await fixture(t);
  assert.equal(
    (await request('POST', '/auth/register', { email: 'bad', password: 'a' })).status,
    400,
  );
  const token = await account();
  assert.equal(
    (await request('POST', '/auth/login', { email: 'fan@example.test', password: 'incorrect' }))
      .status,
    401,
  );
  assert.equal((await request('GET', '/auth/me')).status, 401);
  assert.equal((await request('GET', '/auth/me', undefined, 'bad')).status, 401);
  advance('2030-02-01T00:00:00Z');
  assert.equal((await request('GET', '/auth/me', undefined, token)).status, 401);
});
