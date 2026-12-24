// Talks to the Apps Script. A batch keeps its id until its result is known,
// so the script can recognise a retry and not add it twice.
export const SAFE_RETRY_MS = 5.5 * 3600e3; // the script remembers batch ids for 6 hours

export function parseAddress(text) {
  let url;
  try { url = new URL(text.trim()); } catch { return null; }
  if (url.origin !== 'https://script.google.com' || !/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname)) return null;
  return { url: url.origin + url.pathname, token: url.searchParams.get('token') || url.searchParams.get('x-secret') || '' };
}

async function request(config, params, options = {}) {
  const query = new URLSearchParams({ token: config.token, ...params });
  const response = await fetch(`${config.url}?${query}`, { ...options, signal: AbortSignal.timeout(45000) });
  return JSON.parse(await response.text());
}

export async function checkConnection(config) {
  let reply;
  try { reply = await request(config, { mode: 'bulk' }); } catch {
    throw new Error("Couldn't reach the script. Check the address and your internet connection.");
  }
  if (reply.message === 'Unauthorized') throw new Error('The script refused the token. Check it and try again.');
  if (!reply.bulk) throw new Error("This address runs an older script that can't take several expenses at once. Use the newer address.");
  return reply.sheet;
}

// Returns 'saved', 'rejected' (nothing was added) or 'unknown' (keep the batch and retry it).
export async function sendBatch(config, batch) {
  let reply;
  try {
    reply = await request(config, {}, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        batchId: batch.id,
        entries: batch.entries.map(({ date, category, description, amount, paymentMethod }) =>
          ({ date, category, description, amount, paymentMethod })),
      }),
    });
  } catch { return { result: 'unknown' }; }
  if (reply.status === 'ok' && 'added' in reply) return { result: 'saved' };
  const message = String(reply.message || '');
  if (message === 'Unauthorized') return { result: 'rejected', message: 'The script refused the token. Update it in settings.' };
  if (/^Error: Entry \d+:/.test(message)) return { result: 'rejected', message: `${message.replace('Error: ', '')}.` };
  return { result: 'unknown', message };
}

export async function fetchAnalytics(config) {
  let reply;
  try { reply = await request(config, { mode: 'analytics' }); } catch {
    throw new Error("Couldn't reach the script. Check your internet connection.");
  }
  if (reply.message === 'Unauthorized') throw new Error('The script refused the token. Update it in settings.');
  if (!reply.analytics) throw new Error("This script address doesn't support analytics yet. Use the newer address.");
  return reply;
}
