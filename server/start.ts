import express from 'express';
import { resolve } from 'node:path';
import { openDatabase } from './db.ts';
import { databaseFile } from './config.ts';
import { createApp } from './app.ts';

const db = openDatabase(databaseFile);
const app = createApp(db);
app.use(express.static(resolve('dist')));
app.get('/{*path}', (_req, res) => {
  res.sendFile(resolve('dist/index.html'));
});
const host = process.env.HOST || '127.0.0.1';
const server = app.listen(Number(process.env.PORT || 4173), host, () => {
  const address = server.address();
  if (address && typeof address !== 'string')
    console.log('Doorlist is listening at http://' + host + ':' + address.port);
});
function shutdown() {
  server.close(() => db.close());
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
