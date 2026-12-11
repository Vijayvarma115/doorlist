import test from 'node:test';
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { fixture, concert } from './harness.ts';

test('a receipt-write failure rolls back the seat movement', async (t) => {
  const { db, request, account } = await fixture(t);
  const admin = await account('owner@example.test', true);
  const e = (await request('POST', '/events', concert, admin)).body;
  db.exec(
    "CREATE TRIGGER fail_receipt BEFORE INSERT ON bookings BEGIN SELECT RAISE(ABORT, 'simulated write failure'); END",
  );
  const logged = t.mock.method(console, 'error', () => {});
  assert.equal(
    (await request('POST', '/events/' + e.id + '/book', { tickets: 2 }, admin)).status,
    500,
  );
  assert.equal(db.prepare('SELECT seats FROM events').get()!.seats, 3);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM bookings').get()!.n, 0);
  assert.equal(logged.mock.callCount(), 1);
});

test('two independent Node processes sharing one SQLite file cannot sell the final seat twice', async (t) => {
  const { account, request, file, db } = await fixture(t);
  const admin = await account('owner@example.test', true);
  const e = (await request('POST', '/events', { ...concert, seats: 1 }, admin)).body;
  const workers: ReturnType<typeof fork>[] = [];
  const start = async () => {
    const child = fork(new URL('./worker.ts', import.meta.url), [file], { silent: true });
    workers.push(child);
    const started = await Promise.race([
      once(child, 'message').then(([address]) => String(address)),
      once(child, 'exit').then(([code]) => {
        throw new Error('Worker exited with ' + code);
      }),
    ]);
    return started;
  };
  try {
    const addresses = await Promise.all([start(), start()]);
    const results = await Promise.all(
      addresses.map((address) =>
        fetch(address + '/api/events/' + e.id + '/book', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + admin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ tickets: 1 }),
        }),
      ),
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM bookings').get()!.n, 1);
    assert.equal(db.prepare('SELECT seats FROM events').get()!.seats, 0);
  } finally {
    await Promise.all(
      workers.map(async (child) => {
        if (child.exitCode !== null || child.signalCode !== null) return;
        const stopped = once(child, 'exit');
        child.kill();
        await stopped;
      }),
    );
  }
});
