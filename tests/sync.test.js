import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAddress, checkConnection, sendBatch } from '../sync.js';

const config = { url: 'https://script.google.com/macros/s/abc/exec', token: 't&1' };
const batch = { id: 'batch-0001', entries: [{ id: 'x', date: '2026-12-24', category: 'Food', description: '', amount: 5, paymentMethod: 'CASH' }] };
const reply = (body) => { globalThis.fetch = async (...args) => { reply.args = args; if (body instanceof Error) throw body; return new Response(body); }; };

test('only Apps Script addresses are accepted', () => {
  assert.deepEqual(parseAddress(' https://script.google.com/macros/s/a-b_1/exec?token=x '), { url: 'https://script.google.com/macros/s/a-b_1/exec', token: 'x' });
  for (const bad of ['', 'nope', 'http://script.google.com/macros/s/a/exec', 'https://evil.example/macros/s/a/exec', 'https://script.google.com/macros/s/a/dev']) assert.equal(parseAddress(bad), null);
});
test('a batch is dropped only when the script confirms bulk entry', async () => {
  for (const [body, result] of [
    ['{"status":"ok","added":1}', 'saved'], ['{"status":"ok","added":0,"duplicate":true}', 'saved'],
    ['{"status":"error","message":"Unauthorized"}', 'rejected'], ['{"status":"error","message":"Error: Entry 1: invalid date"}', 'rejected'],
    ['{"status":"error","message":"Exception: Service timed out"}', 'unknown'], ['{"status":"ok"}', 'unknown'],
    ['<html>', 'unknown'], [new TypeError('offline'), 'unknown'],
  ]) { reply(body); assert.equal((await sendBatch(config, batch)).result, result, String(body)); }
});
test('requests avoid a CORS preflight and encode the token', async () => {
  reply('{"status":"ok","added":1}');
  await sendBatch(config, batch);
  assert.match(reply.args[0], /token=t%261/);
  assert.deepEqual(reply.args[1].headers, { 'Content-Type': 'text/plain' });
  assert.deepEqual(Object.keys(JSON.parse(reply.args[1].body).entries[0]), ['date', 'category', 'description', 'amount', 'paymentMethod']);
});
test('older scripts are refused at setup', async () => {
  reply('{"status":"ok","categories":[]}');
  await assert.rejects(checkConnection(config), /older script/);
  reply('{"status":"ok","bulk":true,"sheet":"S"}');
  assert.equal(await checkConnection(config), 'S');
});
