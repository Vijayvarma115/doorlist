import { openDatabase } from './db.ts';
import { databaseFile } from './config.ts';

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Usage: npm run admin -- attendee@example.com');
  process.exit(1);
}
const db = openDatabase(databaseFile);
try {
  const changed = db.prepare("UPDATE users SET role='admin' WHERE email=?").run(email);
  if (!changed.changes) {
    console.error('Register this email in the app first.');
    process.exitCode = 1;
  } else console.log('Organiser access enabled. Refresh the app.');
} finally {
  db.close();
}
