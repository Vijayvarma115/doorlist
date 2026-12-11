import type { DatabaseSync } from 'node:sqlite';
import { ApiError } from './http.ts';
import { cents, dateBound } from './validation.ts';

export function eventView(row: Record<string, unknown>) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    startsAt: new Date(Number(row.starts_at)).toISOString(),
    price: Number(row.price_cents) / 100,
    seats: row.seats,
    version: row.version,
  };
}

export function listUpcoming(db: DatabaseSync, query: Record<string, unknown>, now: number) {
  function field(key: string) {
    const value = query[key];
    if (value === undefined) return '';
    if (typeof value !== 'string') throw new ApiError(400, 'Send a single value for ' + key + '.');
    return value.trim();
  }
  const from = field('dateFrom'),
    to = field('dateTo');
  const min = field('minPrice'),
    max = field('maxPrice');
  const bounds = {
    from: from ? dateBound(from, false) : Number.MIN_SAFE_INTEGER,
    to: to ? dateBound(to, true) : Number.MAX_SAFE_INTEGER,
    min: min ? cents(Number(min)) : 0,
    max: max ? cents(Number(max)) : Number.MAX_SAFE_INTEGER,
  };
  if (bounds.from > bounds.to || bounds.min > bounds.max)
    throw new ApiError(400, 'Range end must be at or after its start.');
  const rows = db
    .prepare(
      `
    SELECT * FROM events WHERE archived = 0 AND starts_at > $now
      AND starts_at BETWEEN $from AND $to AND price_cents BETWEEN $min AND $max
      AND instr(lower(name),lower($name)) > 0
      AND instr(lower(venue),lower($venue)) > 0
      AND instr(lower(category),lower($category)) > 0
    ORDER BY starts_at, id
  `,
    )
    .all({
      ...bounds,
      now,
      name: field('name'),
      venue: field('venue'),
      category: field('category'),
    });
  return rows.map(eventView);
}
