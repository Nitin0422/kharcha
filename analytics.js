// Draws the Analytics tab.
import { soFar, running, spentBy, categoriesOf, monthly, budgetRecord, scale, brief } from './insights.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const svg = (tag, attributes, ...children) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  node.append(...children);
  return node;
};
const money = (n) => 'Rs. ' + Math.round(n).toLocaleString('en-IN');
// Ashadh and Ashoj need a fourth letter to tell them apart.
const short = (name) => name.slice(0, name.startsWith('Ash') ? 4 : 3);
const about = (n) => money(Math.round(n / 100) * 100);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const section = (title, ...children) => el('section', { className: 'insight' }, el('h2', { textContent: title }), ...children);
const sized = (node, property, value) => { node.style.setProperty(property, value); return node; };

function soFarSection(data) {
  const { current, previous, day, forecast, difference, basis } = soFar(data);
  const lines = [];
  if (previous) {
    const amount = Math.round(Math.abs(difference));
    lines.push(amount ? `${money(amount)} ${difference > 0 ? 'more' : 'less'} than by day ${day} of ${previous.name}.` : `The same as by day ${day} of ${previous.name}.`);
  }
  if (forecast !== null) {
    const gap = forecast - current.budget;
    lines.push(`Heading for about ${about(forecast)} by the end of the month${current.budget ? `, ${about(Math.abs(gap))} ${gap > 0 ? 'over' : 'under'} budget` : ''}. Based on how your last ${basis} months ended.`);
  }
  if (!current.budget) lines.push(`No budget is set for ${current.name} yet.`);
  return section(`${current.name} so far`,
    el('p', { className: 'figure', textContent: money(current.total) }),
    ...lines.map((textContent) => el('p', { textContent })),
    ...(previous ? [runningChart(current, previous)] : []));
}

function runningChart(current, previous) {
  const W = 360, H = 190, bottom = 166, top = 10, left = 38;
  const now = running(current), before = running(previous);
  const days = Math.max(current.days, previous.days);
  const ticks = scale(Math.max(now.at(-1), before.at(-1)));
  const x = (day) => left + (day - 1) * ((W - 4 - left) / (days - 1));
  const y = (value) => bottom - (value / ticks.at(-1)) * (bottom - top);
  const path = (values) => values.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const cursor = svg('line', { class: 'cursor', y1: top, y2: bottom });
  const dot = svg('circle', { class: 'dot', r: 4.5 });
  const readout = el('p', { className: 'readout' });
  const slider = el('input', { type: 'range', min: 1, max: days, value: now.length });
  slider.setAttribute('aria-label', 'Day of the month');
  const show = () => {
    const day = Number(slider.value);
    const reached = day <= now.length;
    cursor.setAttribute('x1', x(day)); cursor.setAttribute('x2', x(day));
    dot.setAttribute('cx', x(day)); dot.setAttribute('cy', y(reached ? now[day - 1] : spentBy(previous, day)));
    dot.classList.toggle('before', !reached);
    readout.textContent = `By day ${day}: ${reached ? `${money(now[day - 1])} in ${current.name}, ` : ''}${money(spentBy(previous, day))} in ${previous.name}`;
    slider.setAttribute('aria-valuetext', readout.textContent);
  };
  slider.oninput = show;
  show();
  return el('figure', {},
    el('p', { className: 'legend' }, el('span', { className: 'key now', textContent: current.name }), el('span', { className: 'key before', textContent: previous.name }), el('span', { textContent: 'Amounts in Rs.' })),
    el('div', { className: 'plot' },
      svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' },
        ...ticks.flatMap((t) => [svg('line', { class: 'base', x1: left, x2: W, y1: y(t), y2: y(t) }),
          svg('text', { x: left - 6, y: y(t) + 4.5, 'text-anchor': 'end' }, brief(t))]), cursor,
        svg('path', { class: 'before', d: path(before) }), svg('path', { class: 'now', d: path(now) }), dot,
        svg('text', { x: left, y: H - 4 }, 'Day 1'), svg('text', { x: W, y: H - 4, 'text-anchor': 'end' }, `Day ${days}`)),
      slider),
    readout);
}

function trendSection(data) {
  const readout = el('p', { className: 'readout' });
  const chart = el('div', { className: 'columns' });
  let picked = data.months.length - 1;
  const draw = (category) => {
    const list = monthly(data, category);
    const ticks = scale(Math.max(...list.flatMap((m) => [m.spent, m.budget])));
    const highest = ticks.at(-1);
    const buttons = list.map((m, i) => {
      const column = el('span', { className: 'column' }, sized(el('span', { className: 'fill' }), 'height', `${(m.spent / highest) * 100}%`));
      if (m.budget) column.append(sized(el('span', { className: 'budget' }), 'bottom', `${(m.budget / highest) * 100}%`));
      const button = el('button', { type: 'button' }, column, el('span', { className: 'name', textContent: short(m.name) }), el('span', { className: 'value', textContent: brief(m.spent) }));
      const text = `${m.name} ${m.year}: ${money(m.spent)}${m.budget ? ` of ${money(m.budget)} budget${m.spent > m.budget ? `, ${money(m.spent - m.budget)} over` : ''}` : ', no budget set'}`;
      button.setAttribute('aria-label', text);
      button.onclick = () => { picked = i; mark(); };
      button.text = text;
      return button;
    });
    const mark = () => {
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === picked));
      readout.textContent = buttons[picked].text;
    };
    const axis = el('div', { className: 'axis' }, ...ticks.map((t) => sized(el('span', { textContent: brief(t) }), 'bottom', `${(t / highest) * 100}%`)));
    axis.setAttribute('aria-hidden', 'true');
    chart.replaceChildren(axis, ...buttons);
    mark();
  };
  const choices = el('div', { className: 'choices' }, ...['All', ...categoriesOf(data)].map((name, i) => el('label', {},
    el('input', { type: 'radio', name: 'trend', checked: i === 0, onchange: () => draw(i ? name : null) }), el('span', { textContent: name }))));
  draw(null);
  return section('Month by month', choices, readout, chart,
    el('p', { className: 'legend' }, el('span', { className: 'key now', textContent: 'Spent' }), el('span', { className: 'key limit', textContent: 'Budget' }), el('span', { textContent: 'Amounts in Rs.' })));
}

function budgetSection(data) {
  const { months, rows } = budgetRecord(data);
  if (!months.length) return section('Budget record', el('p', { textContent: 'This fills in once a month has finished.' }));
  const head = (textContent, scope) => { const th = el('th', { textContent }); th.scope = scope; return th; };
  return section('Budget record',
    el('p', { textContent: 'How much of each budget you used. Marked months went over.' }),
    el('table', {},
      el('thead', {}, el('tr', {}, head('Category', 'col'), ...months.map((m) => { const th = head(short(m), 'col'); th.abbr = m; return th; }))),
      el('tbody', {}, ...rows.map((row) => {
        const th = head(row.category, 'row');
        th.append(el('small', { textContent: row.of ? `Over ${row.over} of ${row.of}` : 'No budget' }));
        return el('tr', {}, th, ...row.used.map((used) => {
          const over = used > 1;
          // Rounding up keeps "just over" from reading as 100%.
          const td = el('td', { className: over ? 'over' : '', textContent: used === null ? '' : `${over ? Math.ceil(used * 100) : Math.floor(used * 100)}%` });
          if (over) td.append(el('span', { className: 'unseen', textContent: ' over budget' }));
          return td;
        }));
      }))));
}

const bars = (list) => {
  const highest = Math.max(...list.map((i) => i.value), 1);
  return el('ul', { className: 'bars' }, ...list.map((i) => el('li', {},
    el('span', { className: 'what', textContent: i.name }), el('span', { className: 'sum', textContent: money(i.value) }),
    el('span', { className: 'track' }, sized(el('span', { className: 'fill' }), 'width', `${(i.value / highest) * 100}%`)),
    ...(i.note ? [el('span', { className: 'how', textContent: i.note })] : []))));
};

function habitSections(data) {
  const since = new Date(data.first * 864e5).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return [
    section('A usual week', el('p', { textContent: `Average spent on each day since ${since}.` }),
      bars(data.weekdays.map((value, i) => ({ name: names[i], value })))),
    section('Costs that add up', el('p', { textContent: `Descriptions you've used at least three times since ${since}.` }),
      data.items.length ? bars(data.items.map((i) => ({ name: i.name, value: i.total, note: `${plural(i.count, 'time')}, about ${money(i.total / i.count)} each` })))
        : el('p', { textContent: 'Nothing has repeated three times yet.' })),
  ];
}

export function renderAnalytics(box, data) {
  if (!data.months.length) {
    box.replaceChildren(el('p', { textContent: 'Your sheet has no expenses yet. Save some, then come back here.' }));
    return;
  }
  box.replaceChildren(soFarSection(data), trendSection(data), budgetSection(data), ...habitSections(data),
    ...(data.skipped ? [el('p', { className: 'aside', textContent: `${plural(data.skipped, 'row')} left out: dated in the future or outside your sheet's Nepali calendar.` })] : []));
}
