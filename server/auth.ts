import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import type { RequestHandler } from 'express';
import { ApiError } from './http.ts';

const deriveKey = promisify(scrypt);
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
export type User = { id: number; email: string; role: 'user' | 'admin' };
export type Clock = () => number;

async function hashPassword(password: string, salt: string) {
  return (await deriveKey(password, salt, 64)) as Buffer;
}

export function authenticate(db: DatabaseSync, now: Clock): RequestHandler {
  return (req, res, next) => {
    const match = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/);
    const user =
      match &&
      db
        .prepare(
          `SELECT u.id, u.email, u.role FROM users u
      JOIN sessions s ON s.user_id = u.id WHERE s.digest = ? AND s.expires_at > ?`,
        )
        .get(digest(match[1]), now());
    if (!user) throw new ApiError(401, 'Sign in to continue.');
    res.locals.user = user;
    res.locals.session = digest(match![1]);
    next();
  };
}

export const adminOnly: RequestHandler = (_req, res, next) => {
  if (res.locals.user.role !== 'admin')
    throw new ApiError(403, 'An organiser account is required.');
  next();
};

export function authRoutes(db: DatabaseSync, now: Clock) {
  const router = Router();
  function session(user: User) {
    const token = randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now());
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(
      digest(token),
      user.id,
      now() + 7 * 86400000,
    );
    return { token, user: { id: user.id, email: user.email, role: user.role } };
  }
  router.post('/register', async (req, res) => {
    const { email, password } = req.body ?? {};
    const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
      throw new ApiError(400, 'Enter a valid email address.');
    if (typeof password !== 'string' || password.length < 8 || password.length > 128)
      throw new ApiError(400, 'Use a password of 8 to 128 characters.');
    const salt = randomBytes(16).toString('hex');
    const key = await hashPassword(password, salt);
    const user = db
      .prepare(
        `INSERT INTO users(email,password_hash) VALUES (?,?) ON CONFLICT(email) DO NOTHING
      RETURNING id,email,role`,
      )
      .get(address, salt + '.' + key.toString('hex')) as User | undefined;
    if (!user) throw new ApiError(409, 'An account already uses that email.');
    res.status(201).json(session(user));
  });
  router.post('/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || password.length > 128)
      throw new ApiError(401, 'Incorrect email or password.');
    const user = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email.trim().toLowerCase()) as (User & { password_hash: string }) | undefined;
    const [salt, expected] = (user?.password_hash ?? 'doorlist-dummy.').split('.');
    const key = await hashPassword(password, salt);
    if (!user || !timingSafeEqual(key, Buffer.from(expected, 'hex')))
      throw new ApiError(401, 'Incorrect email or password.');
    res.json(session(user));
  });
  router.get('/me', authenticate(db, now), (_req, res) => {
    res.json(res.locals.user);
  });
  router.post('/logout', authenticate(db, now), (_req, res) => {
    db.prepare('DELETE FROM sessions WHERE digest = ?').run(res.locals.session);
    res.sendStatus(204);
  });
  return router;
}
