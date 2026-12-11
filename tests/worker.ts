import type { AddressInfo } from 'node:net';
import { createApp } from '../server/app.ts';
import { openDatabase } from '../server/db.ts';

const db = openDatabase(process.argv[2]);
process.on('disconnect', () => process.exit(0));
const server = createApp(db, () => Date.parse('2030-01-01T10:00:00Z')).listen(
  0,
  '127.0.0.1',
  () => {
    process.send?.('http://127.0.0.1:' + (server.address() as AddressInfo).port);
  },
);
