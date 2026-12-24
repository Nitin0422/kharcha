import test from 'node:test';
import assert from 'node:assert/strict';
import { toBS, fromBS, fromISO, toISO, today, weekday } from '../calendar.js';

test('known dates', () => {
  assert.deepEqual(toBS(fromISO('2026-04-14')), { y: 2083, m: 1, d: 1 });
  assert.deepEqual(toBS(fromISO('2026-12-16')), { y: 2083, m: 9, d: 1 });
  assert.equal(weekday(fromISO('2026-12-26')), 6);
});
test('every supported day converts both ways', () => {
  let day = fromISO('2026-04-14'), n = 0;
  for (let b; (b = toBS(day)); day++, n++) assert.equal(fromBS(b.y, b.m, b.d), day);
  assert.equal(n, 2922);
  assert.equal(toBS(fromISO('2026-04-13')), null);
});
test('today changes at midnight in Nepal', () => {
  assert.equal(toISO(today(new Date('2026-12-24T18:14:59Z'))), '2026-12-24');
  assert.equal(toISO(today(new Date('2026-12-24T18:15:00Z'))), '2026-12-25');
});
