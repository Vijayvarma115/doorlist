const sessionKey = 'doorlist-token';
export const saveSession = (token) =>
  token ? sessionStorage.setItem(sessionKey, token) : sessionStorage.removeItem(sessionKey);
export const getSession = () => sessionStorage.getItem(sessionKey);

export async function api(path, { method = 'GET', body, key, signal } = {}) {
  const token = getSession();
  const res = await fetch('/api' + path, {
    method,
    signal,
    cache: 'no-store',
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return;
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 && token) {
      saveSession(null);
      window.dispatchEvent(new Event('session-ended'));
    }
    throw new Error(data.error || 'Could not complete the request.');
  }
  return data;
}
export const money = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
export const date = (value, options) =>
  new Intl.DateTimeFormat('en-IN', options).format(new Date(value));
export const longDate = (value) =>
  date(value, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
export const shortDate = (value) => date(value, { day: '2-digit', month: 'short' });
export const ticketNumber = (id) => 'DL-' + String(id).padStart(6, '0');
