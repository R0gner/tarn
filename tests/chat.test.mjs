// node --test tests/  ·  chat bookkeeping (chat-data.js) and the chat state (createChatCore, the part of createChat without a view): messages, send state, working, draft callback.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createChatCore as createChat, isWorking, mergeMessages, newMessageId, normalizeMessages, sendState, STALE_AFTER_SEC } from '../js/chat-data.js';

const m = (id, role, at, extra = {}) => ({ id, role, text: id, at, ...extra });

test('normalizeMessages: known roles, unique ids (first wins), oldest first, atMs accepted, junk dropped', () => {
  const list = normalizeMessages([m('b', 'agent', 20), { id: 'a', role: 'me', text: 'x', atMs: 10 }, m('b', 'me', 5), null, 'x', { role: 'agent', text: 'no id' },
    { id: 'c', role: 'bot', text: 7, at: 30 }]);
  assert.deepEqual(list.map((x) => x.id), ['a', 'b', 'c']);
  assert.equal(list.find((x) => x.id === 'b').role, 'agent');
  assert.equal(list.find((x) => x.id === 'c').role, 'agent');      // unknown role → the other side
  assert.equal(list.find((x) => x.id === 'c').text, '7');
  assert.deepEqual(normalizeMessages(undefined), []);
});

test('mergeMessages: own messages stay until the board lists them, then the board copy wins', () => {
  const server = [m('s1', 'agent', 10), m('o1', 'me', 20, { text: 'from board' })];
  const local = [m('o1', 'me', 20, { state: 'sent' }), m('o2', 'me', 30, { state: 'sending' })];
  const out = mergeMessages(server, local);
  assert.deepEqual(out.map((x) => x.id), ['s1', 'o1', 'o2']);
  assert.equal(out[1].text, 'from board');
});

test('sendState: only own messages; sent turns stale when the board has not listed it for a while', () => {
  assert.equal(sendState(m('a', 'agent', 0, { state: 'sending' }), 1e9), null);
  assert.equal(sendState(m('a', 'me', 0), 1e9), null);
  assert.equal(sendState(m('a', 'me', 0, { state: 'sending' }), 1e9), 'sending');
  assert.equal(sendState(m('a', 'me', 0, { state: 'failed' }), 1e9), 'failed');
  assert.equal(sendState(m('a', 'me', 1000, { state: 'sent' }), 1000 + 5000), 'sent');
  assert.equal(sendState(m('a', 'me', 1000, { state: 'sent' }), 1000 + (STALE_AFTER_SEC + 1) * 1000), 'stale');
});

test('isWorking: the board says so, or an own message is on its way and not stale', () => {
  const now = 1e6;
  assert.equal(isWorking(true, [], new Set(), now), true);
  assert.equal(isWorking(false, [m('o', 'me', now - 1000, { state: 'sending' })], new Set(), now), true);
  assert.equal(isWorking(false, [m('o', 'me', now - 1000, { state: 'sent' })], new Set(), now), true);
  assert.equal(isWorking(false, [m('o', 'me', now - 1000, { state: 'sent' })], new Set(['o']), now), false);   // the board has it: its flag decides
  assert.equal(isWorking(false, [m('o', 'me', now - (STALE_AFTER_SEC + 5) * 1000, { state: 'sent' })], new Set(), now), false);
  assert.equal(isWorking(false, [m('o', 'me', now - 1000, { state: 'failed' })], new Set(), now), false);
});

test('newMessageId: letters, digits and dashes, different each time', () => {
  const ids = new Set(Array.from({ length: 50 }, () => newMessageId()));
  assert.equal(ids.size, 50);
  for (const id of ids) assert.match(id, /^m-[a-z0-9]+-[a-z0-9]{6}$/);
});

test('chat state: send hands { id, text } to the transport, the draft empties, the message is shown as sent, then confirmed by the board list', async () => {
  const sent = [], drafts = [];
  const chat = createChat({ send: (x) => { sent.push(x); }, onDraft: (t) => drafts.push(t) });
  chat.setDraft('Hello');
  assert.equal(chat.draft(), 'Hello');
  assert.equal(await chat.send(), true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].text, 'Hello');
  assert.match(sent[0].id, /^m-/);
  assert.deepEqual(drafts, ['Hello', '']);
  assert.equal(chat.draft(), '');
  assert.equal(chat.messages()[0].state, 'sent');
  assert.equal(chat.working(), true);
  chat.setMessages([{ id: sent[0].id, role: 'me', text: 'Hello', at: Date.now() }, m('r', 'agent', Date.now() + 1)]);
  assert.equal(chat.messages().length, 2);
  assert.equal(chat.working(), false);
});

test('chat state: empty and too long messages are not sent; a failed send can be sent again with the same id', async () => {
  let fail = true; const ids = [];
  const chat = createChat({ send: ({ id }) => { ids.push(id); if (fail) throw new Error('offline'); }, maxlength: 10 });
  assert.equal(await chat.send('   '), false);
  assert.equal(await chat.send('x'.repeat(11)), false);
  assert.equal(ids.length, 0);
  assert.equal(await chat.send('hi'), false);
  assert.equal(chat.messages()[0].state, 'failed');
  assert.equal(chat.working(), false);
  fail = false;
  assert.equal(await chat.retry(ids[0]), true);
  assert.equal(ids.length, 2);
  assert.equal(ids[0], ids[1]);
  assert.equal(chat.messages().length, 1);
  assert.equal(chat.messages()[0].state, 'sent');
  assert.equal(await chat.retry('nope'), false);
});

test('chat state: setMessages with working shows the working state without an own message', () => {
  const chat = createChat({ send: () => {} });
  chat.setMessages([m('a', 'agent', 1)], { working: true });
  assert.equal(chat.working(), true);
  chat.setMessages([m('a', 'agent', 1)]);
  assert.equal(chat.working(), false);
});
