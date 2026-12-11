import express from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { adminOnly, authenticate, authRoutes } from './auth.ts';
import { eventRoutes } from './events.ts';
import { eventView } from './catalogue.ts';
import { bookingRoutes } from './bookings.ts';
import { handleError } from './http.ts';

export function createApp(db: DatabaseSync, now = Date.now) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', express.json({ limit: '32kb' }), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/auth', authRoutes(db, now));
  app.use('/api', authenticate(db, now));
  app.get('/api/admin/events', adminOnly, (_req, res) => {
    res.json(
      db
        .prepare('SELECT * FROM events WHERE archived=0 ORDER BY starts_at,id')
        .all()
        .map(eventView),
    );
  });
  app.use('/api/events', eventRoutes(db, now));
  app.use('/api', bookingRoutes(db, now));
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Unknown API route.' });
  });
  app.use(handleError);
  return app;
}
