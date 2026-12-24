// Nepali (Bikram Sambat) dates. A day is a whole number of days since 1 January 1970.
const MONTH_LENGTHS = {
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
  2085: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2087: [31, 31, 32, 31, 31, 31, 30, 29, 30, 30, 30, 30],
  2088: [30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2089: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2090: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
};
const FIRST_YEAR = 2083;
const FIRST_DAY = Date.UTC(2026, 3, 14) / 864e5; // 1 Baisakh 2083

export const MONTHS = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashoj',
  'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
export const MONTHS_NE = ['वैशाख', 'जेठ', 'असार', 'साउन', 'भदौ', 'असोज',
  'कात्तिक', 'मंसिर', 'पुस', 'माघ', 'फागुन', 'चैत'];

export const monthLength = (y, m) => MONTH_LENGTHS[y]?.[m - 1];
export const weekday = (day) => (day + 4) % 7; // 0 = Sunday
export const toISO = (day) => new Date(day * 864e5).toISOString().slice(0, 10);
export const fromISO = (iso) => Date.parse(iso + 'T00:00:00Z') / 864e5;
export const nepaliDigits = (n) => String(n).replace(/\d/g, (d) => '०१२३४५६७८९'[d]);

export function toBS(day) {
  let left = day - FIRST_DAY;
  if (left < 0) return null;
  for (let y = FIRST_YEAR; MONTH_LENGTHS[y]; y++) {
    for (let m = 1; m <= 12; m++) {
      const n = monthLength(y, m);
      if (left < n) return { y, m, d: left + 1 };
      left -= n;
    }
  }
  return null;
}

export function fromBS(y, m, d) {
  let day = FIRST_DAY;
  for (let yy = FIRST_YEAR; yy < y; yy++) day += MONTH_LENGTHS[yy].reduce((a, b) => a + b, 0);
  for (let mm = 1; mm < m; mm++) day += monthLength(y, mm);
  return day + d - 1;
}

export function today(now = new Date()) {
  return fromISO(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now));
}
