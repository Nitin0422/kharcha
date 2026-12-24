// A day is a whole number of days since 1 January 1970.
// The sheet turns each date into a Nepali one, and its table starts on this day.
export const FIRST_DAY = Date.UTC(2026, 3, 14) / 864e5;

export const weekday = (day) => (day + 4) % 7; // 0 = Sunday
export const toISO = (day) => new Date(day * 864e5).toISOString().slice(0, 10);
export const fromISO = (iso) => Date.parse(iso + 'T00:00:00Z') / 864e5;

// First day of the month that is `step` months away from the month containing `day`.
export function monthStart(day, step = 0) {
  const date = new Date(day * 864e5);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + step, 1) / 864e5;
}

export function today(now = new Date()) {
  return fromISO(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now));
}
