import test from 'node:test';
import assert from 'node:assert/strict';
import { soFar, monthly, budgetRecord, categoriesOf, scale, brief } from '../insights.js';

const month = (name, daily, spent, budget, days = 4) => ({
  name, year: 2083, days, daily, total: daily.reduce((a, b) => a + b, 0), budget,
  categories: { Food: { spent, budget } },
});
const data = { months: [
  month('Ashoj', [10, 10, 10, 10], 40, 50), month('Kartik', [20, 0, 40, 0], 60, 50), month('Mangsir', [5, 10], 15, 50),
] };

test('compares with the same day last month', () => assert.equal(soFar(data).difference, 15 - 20));
test('forecast adds what recent months spent after this day', () => assert.equal(soFar(data).forecast, 15 + (20 + 40) / 2));
test('no forecast or comparison without enough history', () => {
  assert.equal(soFar({ months: data.months.slice(-2) }).forecast, null);
  assert.equal(soFar({ months: data.months.slice(-1) }).difference, null);
});
test('budget record counts finished months only', () => {
  const { months, rows } = budgetRecord(data);
  assert.deepEqual(months, ['Ashoj', 'Kartik']);
  assert.deepEqual(rows[0], { category: 'Food', used: [0.8, 1.2], over: 1, of: 2 });
});
test('exactly on budget is not over, and a missing budget is not counted', () => {
  const d = { months: [month('A', [50], 50, 50), month('B', [9], 9, 0), month('C', [0], 0, 50)] };
  assert.deepEqual(budgetRecord(d).rows[0], { category: 'Food', used: [1, null], over: 0, of: 1 });
});
test('a category missing from a month counts as zero', () => {
  assert.deepEqual(monthly(data, 'Stays').map((m) => m.spent), [0, 0, 0]);
  assert.deepEqual(categoriesOf(data), ['Food']);
});
test('chart scales use round steps and cover the highest value', () => {
  assert.deepEqual(scale(40500), [0, 10000, 20000, 30000, 40000, 50000]);
  assert.deepEqual(scale(13615), [0, 5000, 10000, 15000]);
  assert.deepEqual(scale(400), [0, 100, 200, 300, 400]);
  for (const n of [0, 1, 7, 99, 1234, 38127, 250000]) {
    const ticks = scale(n);
    assert.ok(ticks.at(-1) >= n && ticks.length <= 6, `${n}: ${ticks}`);
  }
});
test('short amounts', () => {
  assert.deepEqual([0, 210, 999.7, 1000, 9350, 9960, 31936, 99700, 120000].map(brief), ['0', '210', '1k', '1k', '9.4k', '10k', '32k', '1L', '1.2L']);
});
