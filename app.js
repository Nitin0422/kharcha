import { FIRST_DAY, monthStart, weekday, toISO, fromISO, today } from './calendar.js';
import { SAFE_RETRY_MS, parseAddress, checkConnection, sendBatch, fetchAnalytics } from './sync.js';
import { renderAnalytics } from './analytics.js';

const $ = (id) => document.getElementById(id);
const KEY = 'kharcha';
const DEFAULTS = {
  config: null,
  categories: ['Food', 'Wants', 'Needs', 'Scooter', 'Office', 'Stays'],
  payments: ['CASH'],
  last: {},
  drafts: [],   // not sent yet
  batch: null,  // sent, but the result isn't known yet
};
const state = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
const store = () => localStorage.setItem(KEY, JSON.stringify(state));

let selected = today();
let view = monthStart(selected); // first day of the month on screen
let editing = null;
let sending = false;
let message = '';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const money = (n) => 'Rs. ' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const total = (list) => list.reduce((sum, e) => sum + e.amount, 0);
const count = (n) => `${n} expense${n === 1 ? '' : 's'}`;
const english = (day, options) => new Date(day * 864e5).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });
const longDate = (day) => english(day, { weekday: 'long', day: 'numeric', month: 'long' });

function renderCalendar() {
  const now = today();
  const first = view;
  const length = monthStart(view, 1) - first;
  $('month').textContent = english(first, { month: 'long', year: 'numeric' });
  $('prev').disabled = first <= FIRST_DAY;
  $('next').disabled = first + length > now;

  const waiting = new Set([...state.drafts, ...(state.batch?.entries || [])].map((e) => e.date));
  const cells = [];
  for (let d = 1; d <= length; d++) {
    const day = first + d - 1;
    const has = waiting.has(toISO(day));
    const cell = el('button', { type: 'button', textContent: d, disabled: day > now || day < FIRST_DAY });
    cell.setAttribute('aria-label', `${longDate(day)}${has ? ', has unsaved expenses' : ''}`);
    cell.setAttribute('aria-pressed', day === selected);
    if (day === now) cell.setAttribute('aria-current', 'date');
    cell.classList.toggle('sat', weekday(day) === 6);
    cell.classList.toggle('has', has);
    if (d === 1) cell.classList.add(`start-${weekday(day)}`);
    cell.onclick = () => { selected = day; render(); };
    cells.push(cell);
  }
  $('days').replaceChildren(...cells);
  $('day-title').textContent = longDate(selected);
}

function choices(box, name, values, chosen) {
  const pick = values.includes(chosen) ? chosen : values[0];
  $(box).replaceChildren(...values.map((value) => el('label', {},
    el('input', { type: 'radio', name, value, checked: value === pick }), el('span', { textContent: value }))));
}

function renderUnsent() {
  const groups = Map.groupBy ? Map.groupBy(state.drafts, (e) => e.date)
    : state.drafts.reduce((m, e) => m.set(e.date, [...(m.get(e.date) || []), e]), new Map());
  $('unsent').replaceChildren(...[...groups].sort(([a], [b]) => (a < b ? 1 : -1)).map(([date, list]) => {
    const day = fromISO(date);
    return el('div', { className: 'group' },
      el('h3', {}, el('span', { textContent: longDate(day) }), el('span', { textContent: money(total(list)) })),
      el('ul', {}, ...list.map((entry) => {
        const button = el('button', { type: 'button', onclick: () => edit(entry) },
          el('span', { className: 'what', textContent: entry.description || entry.category }),
          el('span', { className: 'sum', textContent: money(entry.amount) }),
          el('span', { className: 'how', textContent: `${entry.description ? entry.category + ', ' : ''}${entry.paymentMethod}` }));
        button.setAttribute('aria-current', editing === entry.id);
        return el('li', {}, button);
      })));
  }));
}

function renderFooter() {
  const n = state.drafts.length;
  const stale = state.batch && !sending && Date.now() - state.batch.at > SAFE_RETRY_MS;
  $('stale').hidden = !stale;
  $('save').hidden = stale;
  $('save').disabled = sending || (!state.batch && !n);
  $('save').textContent = sending ? 'Saving…' : state.batch ? `Retry saving ${count(state.batch.entries.length)}` : n ? `Save ${count(n)}` : 'Save expenses';
  $('status').textContent = stale
    ? `${count(state.batch.entries.length)} from an earlier try may already be in your sheet, starting with ${longDate(fromISO(state.batch.entries[0].date))}. Check it first.`
    : message || (n ? `${money(total(state.drafts))} in total` : 'Pick a day and add what you spent.');
}

function render() { renderCalendar(); renderUnsent(); renderFooter(); renderTab(); }

// The last totals are kept so the tab also opens offline.
const TOTALS_KEY = 'kharcha-analytics';
let tab = 'add';
let totals = JSON.parse(localStorage.getItem(TOTALS_KEY) || 'null');
let totalsStale = false; // set after a save
let loading = false;
let loadError = '';

function renderTab() {
  const analytics = tab === 'analytics';
  $('add-view').hidden = $('save-bar').hidden = analytics;
  $('analytics-view').hidden = !analytics;
  $('prev').classList.toggle('unseen', analytics);
  $('next').classList.toggle('unseen', analytics);
  $('show-add').setAttribute('aria-current', analytics ? 'false' : 'page');
  $('show-analytics').setAttribute('aria-current', analytics ? 'page' : 'false');
  if (!analytics) return;
  $('month').textContent = 'Analytics';
  const waiting = state.drafts.length + (state.batch?.entries.length || 0);
  const when = totals && new Date(totals.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
  $('updated').textContent = [
    loading ? (totals ? 'Updating…' : 'Loading your totals…') : loadError,
    !loading && when ? `${loadError ? 'Showing totals from' : 'Updated'} ${when}.` : '',
    waiting ? `${count(waiting)} not saved yet ${waiting === 1 ? "isn't" : "aren't"} included.` : '',
  ].filter(Boolean).join(' ');
  $('refresh').disabled = loading;
}

async function loadTotals() {
  if (loading) return;
  if (!state.config) return openSettings();
  const { url } = state.config;
  if (totals && totals.url !== url) { totals = null; $('insights').replaceChildren(); }
  loading = true; loadError = ''; renderTab();
  try {
    const data = await fetchAnalytics(state.config);
    if (state.config.url === url) {
      totals = { url, at: Date.now(), data };
      totalsStale = false;
      localStorage.setItem(TOTALS_KEY, JSON.stringify(totals));
      renderAnalytics($('insights'), data);
    }
  } catch (error) { loadError = error.message; }
  loading = false; renderTab();
}

function showTab(name) {
  if (tab === name) return;
  tab = name;
  render();
  scrollTo(0, 0);
  if (name !== 'analytics') return;
  if (totals && totals.url === state.config?.url) renderAnalytics($('insights'), totals.data);
  if (!totals || totals.url !== state.config?.url || totalsStale || Date.now() - totals.at > 5 * 60e3) loadTotals();
}
$('show-add').onclick = () => showTab('add');
$('show-analytics').onclick = () => showTab('analytics');
$('refresh').onclick = loadTotals;

function resetForm() {
  editing = null;
  $('amount').value = $('description').value = $('entry-error').textContent = '';
  choices('categories', 'category', state.categories, state.last.category);
  choices('payments', 'payment', state.payments, state.last.payment);
  $('add').textContent = 'Add expense';
  $('delete').hidden = $('cancel').hidden = true;
}

function edit(entry) {
  if (sending) return;
  editing = entry.id;
  selected = fromISO(entry.date);
  view = monthStart(selected);
  $('amount').value = entry.amount;
  $('description').value = entry.description;
  choices('categories', 'category', [...new Set([...state.categories, entry.category])], entry.category);
  choices('payments', 'payment', [...new Set([...state.payments, entry.paymentMethod])], entry.paymentMethod);
  $('entry-error').textContent = '';
  $('add').textContent = 'Update expense';
  $('delete').hidden = $('cancel').hidden = false;
  render();
  $('entry').scrollIntoView({ block: 'start' });
}

$('entry').onsubmit = (event) => {
  event.preventDefault();
  document.activeElement?.blur(); // closes the keyboard
  const text = $('amount').value.replace(/[,\s]/g, '');
  const amount = Number(text);
  if (!/^\d*\.?\d+$/.test(text) || !(amount > 0)) {
    $('entry-error').textContent = 'Enter an amount above zero.';
    return;
  }
  const form = new FormData($('entry'));
  const entry = {
    id: editing || crypto.randomUUID(), date: toISO(selected), amount,
    description: $('description').value.trim(), category: form.get('category'), paymentMethod: form.get('payment'),
  };
  const at = state.drafts.findIndex((e) => e.id === editing);
  if (at >= 0) state.drafts[at] = entry; else state.drafts.push(entry);
  state.last = { category: entry.category, payment: entry.paymentMethod };
  message = '';
  store();
  resetForm();
  render();
};
$('amount').onkeydown = (event) => {
  if (event.key === 'Enter') { event.preventDefault(); $('description').focus(); }
};
$('cancel').onclick = () => { resetForm(); render(); };
$('delete').onclick = () => {
  state.drafts = state.drafts.filter((e) => e.id !== editing);
  store(); resetForm(); render();
};

const move = (step) => { view = monthStart(view, step); renderCalendar(); };
$('prev').onclick = () => move(-1);
$('next').onclick = () => move(1);

function showResult(title, text, { failed = false, retry = false } = {}) {
  const dialog = $('result');
  if (dialog.open) dialog.close();
  dialog.setAttribute('role', failed ? 'alertdialog' : 'dialog');
  dialog.classList.toggle('failed', failed);
  $('result-title').textContent = title;
  $('result-text').textContent = text;
  $('result-retry').hidden = !retry;
  $('result-close').textContent = failed ? 'Close' : 'Done';
  $('result-close').className = retry ? 'plain' : 'primary';
  dialog.showModal();
}
$('result-close').onclick = () => $('result').close();
$('result-retry').onclick = () => { $('result').close(); save(); };

// `automatic` is a retry the app started itself, which shouldn't interrupt with "still not confirmed".
async function save({ automatic = false } = {}) {
  if (sending) return;
  if (!state.config) return openSettings();
  if (!state.batch) {
    if (!state.drafts.length) return;
    state.batch = { id: crypto.randomUUID(), at: Date.now(), entries: state.drafts };
    state.drafts = [];
    store();
    resetForm();
  }
  sending = true; message = ''; render();
  const { entries } = state.batch;
  const { result, message: reason } = await sendBatch(state.config, state.batch);
  sending = false;
  if (result === 'saved') {
    state.batch = null;
    totalsStale = true;
    showResult(`Saved ${count(entries.length)}`, `${money(total(entries))} added to ${state.config.sheet}.`);
  } else if (result === 'rejected') {
    state.drafts = [...entries, ...state.drafts];
    state.batch = null;
    showResult('Nothing was saved', `${reason} Your expenses are still here, so you can fix this and save again.`, { failed: true });
  } else {
    message = 'Your last save is not confirmed yet.';
    if (!automatic) {
      showResult("Couldn't confirm the save", `${reason ? `The script reported a problem: ${reason}` : 'Check your internet connection.'} Your expenses are kept here, and retrying now won't add them twice.`, { failed: true, retry: true });
    }
  }
  store();
  render();
}
$('save').onclick = () => save();
$('stale-send').onclick = () => { state.batch.at = Date.now(); store(); save(); };
$('stale-done').onclick = () => { state.batch = null; message = ''; store(); render(); };
const resume = () => {
  if (state.batch && state.config && navigator.onLine && Date.now() - state.batch.at < SAFE_RETRY_MS) save({ automatic: true });
};
addEventListener('online', resume);

function openSettings() {
  $('url').value = state.config?.url || '';
  $('token').value = state.config?.token || '';
  $('category-list').value = state.categories.join(', ');
  $('payment-list').value = state.payments.join(', ');
  $('settings-error').textContent = '';
  $('settings-title').textContent = state.config ? 'Settings' : 'Connect your sheet';
  $('connect').textContent = state.config ? 'Save settings' : 'Connect';
  $('install-hint').hidden = !(/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone);
  $('settings').showModal();
}
$('open-settings').onclick = openSettings;
$('close-settings').onclick = () => $('settings').close();
$('settings-form').onsubmit = async (event) => {
  event.preventDefault();
  const fail = (text) => { $('settings-error').textContent = text; };
  const list = (id) => [...new Set($(id).value.split(',').map((s) => s.trim()).filter(Boolean))];
  const address = parseAddress($('url').value);
  const token = $('token').value.trim() || address?.token;
  const [categories, payments] = [list('category-list'), list('payment-list')];
  if (!address) return fail('Paste the full script address. It starts with https://script.google.com/macros/s/ and ends with /exec.');
  if (!token) return fail('Enter the token your Shortcut uses.');
  if (!categories.length || !payments.length) return fail('Keep at least one category and one payment method.');
  if (state.batch && state.config.url !== address.url) return fail('Finish the save in progress before changing the address.');
  fail('');
  $('connect').disabled = true;
  try {
    const sheet = await checkConnection({ url: address.url, token });
    Object.assign(state, { config: { url: address.url, token, sheet }, categories, payments });
    message = `Connected to ${sheet}.`;
    store(); resetForm(); render();
    $('settings').close();
  } catch (error) { fail(error.message); } finally { $('connect').disabled = false; }
};

// The app can stay open overnight, so refresh "today" when it comes back.
let lastToday = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const now = today();
  if (now !== lastToday && !editing && !$('amount').value) { selected = now; view = monthStart(now); }
  lastToday = now;
  render();
  resume();
});

$('weekdays').replaceChildren(...['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => el('span', { textContent: d })));
resetForm();
render();
if (!state.config) openSettings(); else resume();
navigator.serviceWorker?.register('sw.js');
