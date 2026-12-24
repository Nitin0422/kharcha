import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_DAY, monthStart, fromISO, toISO, today, weekday } from '../calendar.js';

test('dates convert both ways', () => {
  assert.equal(toISO(FIRST_DAY), '2026-04-14');
  for (let day = FIRST_DAY; day < FIRST_DAY + 3000; day++) assert.equal(fromISO(toISO(day)), day);
  assert.equal(weekday(fromISO('2026-12-26')), 6);
});
test('months start on the 1st, across years and leap days', () => {
  const step = (iso, n) => toISO(monthStart(fromISO(iso), n));
  assert.equal(step('2026-12-24'), '2026-12-01');
  assert.equal(step('2026-12-24', 1), '2027-01-01');
  assert.equal(step('2027-01-31', -1), '2026-12-01');
  assert.equal(monthStart(fromISO('2028-02-10'), 1) - monthStart(fromISO('2028-02-10')), 29);
});
test('today changes at midnight in Nepal', () => {
  assert.equal(toISO(today(new Date('2026-12-24T18:14:59Z'))), '2026-12-24');
  assert.equal(toISO(today(new Date('2026-12-24T18:15:00Z'))), '2026-12-25');
});
