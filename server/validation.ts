import { ApiError } from './http.ts';

export function integer(value: unknown, field: string, minimum = 1) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > 1000000)
    throw new ApiError(400, field + ' must be a whole number from ' + minimum + ' to 1,000,000.');
  return value;
}
function label(value: unknown, field: string) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 140)
    throw new ApiError(400, field + ' must contain 1 to 140 characters.');
  return value.trim();
}
export function cents(value: unknown) {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1000000 ||
    !/^\d+(\.\d{1,2})?$/.test(String(value))
  )
    throw new ApiError(
      400,
      'Price must be between 0 and 1,000,000 with at most two decimal places.',
    );
  return Math.round(value * 100);
}
export function instant(value: unknown) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    !validDay(value.slice(0, 10))
  )
    throw new ApiError(400, 'Use a valid ISO date and time with a timezone.');
  return Date.parse(value);
}
function validDay(day: string) {
  const epoch = Date.parse(day + 'T00:00:00Z');
  return Number.isFinite(epoch) && new Date(epoch).toISOString().slice(0, 10) === day;
}
export function dateBound(value: string, end: boolean) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) && validDay(value))
    return Date.parse(value + (end ? 'T23:59:59.999Z' : 'T00:00:00Z'));
  return instant(value);
}
export function eventFields(body: Record<string, unknown> = {}) {
  return {
    code: label(body.code, 'Code').toUpperCase(),
    name: label(body.name, 'Name'),
    venue: label(body.venue, 'Venue'),
    category: label(body.category, 'Category'),
    starts: instant(body.startsAt),
    price: cents(body.price),
    seats: integer(body.seats, 'Seats', 0),
  };
}
