import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import express from 'express';
import { createApp } from '../server/app.ts';
import { openDatabase } from '../server/db.ts';
import { once } from 'node:events';

export default async function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'doorlist-browser-'));
  process.env.DATABASE_PATH = join(dir, 'test.sqlite');
  await import('../server/seed.ts');
  const db = openDatabase(process.env.DATABASE_PATH);
  const app = createApp(db);
  app.use(express.static(resolve('dist')));
  const port = Number(process.env.E2E_PORT || 4389);
  const server = app.listen(port, '127.0.0.1');
  await once(server, 'listening');
  const response = await fetch('http://127.0.0.1:' + port + '/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'organiser@example.test', password: 'local-test-account' }),
  });
  if (!response.ok) throw new Error('Could not prepare the isolated organiser fixture');
  db.prepare("UPDATE users SET role='admin' WHERE email='organiser@example.test'").run();
  return async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    rmSync(dir, { recursive: true, force: true });
  };
}
