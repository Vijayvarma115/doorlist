import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDatabase(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, venue TEXT NOT NULL,
      category TEXT NOT NULL, starts_at INTEGER NOT NULL, price_cents INTEGER NOT NULL CHECK(price_cents >= 0),
      seats INTEGER NOT NULL CHECK(seats >= 0), version INTEGER NOT NULL DEFAULT 1, archived INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS programme ON events(archived, starts_at);
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), event_id INTEGER NOT NULL REFERENCES events(id),
      tickets INTEGER NOT NULL CHECK(tickets >= 1), unit_cents INTEGER NOT NULL, total_cents INTEGER NOT NULL,
      booked_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed','cancelled'))
    );
    CREATE INDEX IF NOT EXISTS customer_receipts ON bookings(user_id,booked_at);
    CREATE INDEX IF NOT EXISTS event_sales ON bookings(event_id,status);
    CREATE TABLE IF NOT EXISTS booking_requests (
      user_id INTEGER NOT NULL REFERENCES users(id), request_key TEXT NOT NULL,
      booking_id INTEGER NOT NULL REFERENCES bookings(id), PRIMARY KEY(user_id, request_key)
    );
  `);
  return db;
}

// Take the write lock before reading inventory. A second connection waits for the whole sale.
export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const value = work();
    db.exec('COMMIT');
    return value;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
