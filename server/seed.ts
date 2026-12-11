import { openDatabase, transaction } from './db.ts';
import { databaseFile } from './config.ts';

const programme = [
  {
    code: 'NS-001',
    name: 'Night Shift Listening Club',
    venue: 'The Sound Room, Bengaluru',
    category: 'Concert',
    days: 4,
    hour: 14,
    price: 450,
    seats: 36,
  },
  {
    code: 'FORM-02',
    name: 'Form & Function',
    venue: 'Assembly Hall, Bengaluru',
    category: 'Conference',
    days: 6,
    hour: 5,
    price: 250,
    seats: 60,
  },
  {
    code: 'RUN-03',
    name: 'The Sunday Relay',
    venue: 'Cubbon Park, Bengaluru',
    category: 'Sports',
    days: 9,
    hour: 1,
    price: 0,
    seats: 12,
  },
  {
    code: 'ACT-04',
    name: 'Between the Lines',
    venue: 'The Black Box, Bengaluru',
    category: 'Theatre',
    days: 11,
    hour: 13,
    price: 350,
    seats: 24,
  },
  {
    code: 'FM-005',
    name: 'Frequency Modulation',
    venue: 'The Sound Room, Bengaluru',
    category: 'Concert',
    days: 15,
    hour: 14,
    price: 600,
    seats: 0,
  },
  {
    code: 'INK-06',
    name: 'Small Press Social',
    venue: 'Paper House, Bengaluru',
    category: 'Workshop',
    days: 18,
    hour: 8,
    price: 180,
    seats: 18,
  },
];
const db = openDatabase(databaseFile);
try {
  const count = transaction(db, () => {
    const insert =
      db.prepare(`INSERT INTO events(code,name,venue,category,starts_at,price_cents,seats)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT(code) DO NOTHING`);
    let added = 0;
    for (const event of programme) {
      const date = new Date();
      date.setUTCDate(date.getUTCDate() + event.days);
      date.setUTCHours(event.hour, 30, 0, 0);
      added += Number(
        insert.run(
          event.code,
          event.name,
          event.venue,
          event.category,
          date.getTime(),
          event.price * 100,
          event.seats,
        ).changes,
      );
    }
    return added;
  });
  console.log('Added ' + count + ' sample events.');
} finally {
  db.close();
}
