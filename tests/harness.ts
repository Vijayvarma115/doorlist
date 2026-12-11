import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import type { AddressInfo } from 'node:net';
import { openDatabase } from '../server/db.ts';
import { createApp } from '../server/app.ts';

export async function fixture(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), 'doorlist-'));
  const file = join(directory, 'tickets.sqlite');
  const db = openDatabase(file);
  let now = Date.parse('2030-01-01T10:00:00Z');
  const server = createApp(db, () => now).listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    rmSync(directory, { recursive: true, force: true });
  });
  async function request(
    method: string,
    path: string,
    body?: unknown,
    token?: string,
    headers = {},
  ) {
    const res = await fetch(url + '/api' + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  }
  async function account(email = 'fan@example.test', admin = false) {
    const result = await request('POST', '/auth/register', { email, password: 'doorlist-visitor' });
    if (admin) db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
    return result.body.token as string;
  }
  return {
    db,
    file,
    request,
    account,
    advance: (value: string) => {
      now = Date.parse(value);
    },
  };
}
export const concert = {
  code: 'ECHO-01',
  name: 'Echo Room',
  venue: 'The Loft',
  category: 'Concert',
  startsAt: '2030-01-06T18:30:00Z',
  price: 199.99,
  seats: 3,
};
