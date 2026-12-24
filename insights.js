// Works out comparisons from the totals the script sends. No drawing here.
const sum = (list) => list.reduce((a, b) => a + b, 0);
export const spentBy = (month, day) => sum(month.daily.slice(0, day));
export const running = (month) => { let n = 0; return month.daily.map((v) => (n += v)); };

export function soFar(data) {
  const current = data.months.at(-1);
  const previous = data.months.at(-2);
  const day = current.daily.length;
  // What was spent after this day in recent months is a fairer guide than a flat daily average.
  const recent = data.months.slice(0, -1).slice(-3);
  const forecast = recent.length >= 2 && day < current.days
    ? current.total + sum(recent.map((m) => m.total - spentBy(m, day))) / recent.length : null;
  return {
    current, previous, day, forecast, basis: recent.length,
    difference: previous ? current.total - spentBy(previous, day) : null,
  };
}

export const categoriesOf = (data) => {
  const totals = {};
  for (const m of data.months) for (const [name, c] of Object.entries(m.categories)) totals[name] = (totals[name] || 0) + c.spent + c.budget / 1e6;
  return Object.keys(totals).sort((a, b) => totals[b] - totals[a]);
};

export const monthly = (data, category) => data.months.map((m) => {
  const c = category ? m.categories[category] || { spent: 0, budget: 0 } : { spent: m.total, budget: m.budget };
  return { name: m.name, year: m.year, spent: c.spent, budget: c.budget };
});

// Finished months only; `used` is null where no budget was set.
export function budgetRecord(data, columns = 6) {
  const done = data.months.slice(0, -1);
  return {
    months: done.slice(-columns).map((m) => m.name),
    rows: categoriesOf(data).map((category) => {
      const all = done.map((m) => m.categories[category]).map((c) => (c?.budget ? c.spent / c.budget : null));
      const known = all.filter((v) => v !== null);
      return { category, used: all.slice(-columns), over: known.filter((v) => v > 1).length, of: known.length };
    }),
  };
}
