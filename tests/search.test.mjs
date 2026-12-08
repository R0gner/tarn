// node --test tests/  ·  global search (search-data.js, 0.35): the board's groups as one list, the active row, recent queries, the answer cache, the “/” key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGroups, stepActive, wantsRun, addRecent, parseRecent, cacheKey, cacheGet, cachePut, isSearchKey, initialsOf, SEARCH_MIN, RECENT_MAX, CACHE_MAX, CACHE_TTL_MS } from '../js/search-data.js';

test('groups keep the board order; hits get their place in the arrow order across groups', () => {
  const { groups, rows } = normalizeGroups([
    { id: 'books', label: 'Books', items: [{ key: 'b1', title: 'Dune' }, { key: 'b2', title: 'Emma' }] },
    { id: 'people', label: 'People', items: [{ key: 'p1', title: 'Ada Lovelace', media: { round: true } }] },
  ]);
  assert.deepEqual(groups.map((g) => g.id), ['books', 'people']);
  assert.deepEqual(rows.map((r) => [r.key, r.index]), [['b1', 0], ['b2', 1], ['p1', 2]]);
  assert.equal(groups[1].rows[0], rows[2]);
});

test('empty groups and hits without a title drop out; a group with a note stays; a key twice keeps the first', () => {
  const { groups, rows } = normalizeGroups([
    { label: 'Empty', items: [] },
    { label: 'Broken', items: [null, { title: '' }, { title: '  ' }, { key: 'x' }] },
    { label: 'Down', items: [], note: 'Source not reachable' },
    { label: 'Dupes', items: [{ key: 'a', title: 'One' }, { key: 'a', title: 'Two' }, { title: 'Three' }] },
  ]);
  assert.deepEqual(groups.map((g) => g.label), ['Down', 'Dupes']);
  assert.equal(groups[0].note, 'Source not reachable');
  assert.deepEqual(rows.map((r) => r.title), ['One', 'Three']);
  assert.equal(rows[1].key, '3:2');          // no key: group and position
});

test('a hit keeps at most two lines, an action needs icon and label, go only the three kinds', () => {
  const { rows } = normalizeGroups([{ items: [
    { title: 'A', lines: ['one', null, '', 'two', 'three'], action: { icon: 'plus' }, go: 'elsewhere' },
    { title: 'B', action: { icon: 'plus', label: 'Add' }, go: 'sub', stay: true },
  ] }]);
  assert.deepEqual(rows[0].lines, ['one', 'two']);
  assert.equal(rows[0].action, null);
  assert.equal(rows[0].go, null);
  assert.equal(rows[1].action?.label, 'Add');
  assert.equal(rows[1].go, 'sub');
  assert.equal(rows[1].stay, true);
});

test('nothing usable from run() is an empty list, not an error', () => {
  for (const x of [null, undefined, 'x', 3, {}, [null, 4]]) assert.deepEqual(normalizeGroups(/** @type {any} */ (x)), { groups: [], rows: [] });
});

test('arrows: Down from the field is the first row, Up from the first is the field again, the ends hold', () => {
  assert.equal(stepActive(-1, 4, 1), 0);
  assert.equal(stepActive(0, 4, 1), 1);
  assert.equal(stepActive(3, 4, 1), 3);
  assert.equal(stepActive(0, 4, -1), -1);
  assert.equal(stepActive(-1, 4, -1), -1);
  assert.equal(stepActive(2, 4, -1), 1);
  assert.equal(stepActive(-1, 0, 1), -1);
  assert.equal(stepActive(1, 20, 5), 6);      // PageDown
  assert.equal(stepActive(-1, 20, 5), 4);
  assert.equal(stepActive(2, 20, -5), 0);     // PageUp stops at the first row
  assert.equal(stepActive(18, 20, 5), 19);
});

test('run() is asked from the least number of characters, spaces do not count', () => {
  assert.equal(SEARCH_MIN, 2);
  assert.equal(wantsRun('a'), false);
  assert.equal(wantsRun(' a '), false);
  assert.equal(wantsRun('ab'), true);
  assert.equal(wantsRun('a', 1), true);
  assert.equal(wantsRun('', 0), false);       // never for an empty field
});

test('recent queries: newest first, once regardless of case, at most RECENT_MAX', () => {
  let r = [];
  for (const q of ['dune', 'Emma', 'DUNE ', '', 'a1', 'a2', 'a3', 'a4', 'a5']) r = addRecent(r, q);
  assert.equal(r.length, RECENT_MAX);
  assert.deepEqual(r.slice(0, 3), ['a5', 'a4', 'a3']);
  assert.ok(r.includes('DUNE'));
  assert.equal(r.filter((x) => x.toLowerCase() === 'dune').length, 1);
  assert.deepEqual(parseRecent(JSON.stringify(['x', 3, '', 'y'])), ['x', 'y']);
  assert.deepEqual(parseRecent('{broken'), []);
  assert.deepEqual(parseRecent(null), []);
});

test('the cache answers the same query in the same mode while it is young; the oldest goes first', () => {
  const c = new Map();
  cachePut(c, cacheKey(null, 'Dune'), ['a'], 1000);
  assert.deepEqual(cacheGet(c, cacheKey(null, ' dune '), 1000 + CACHE_TTL_MS), ['a']);
  assert.equal(cacheGet(c, cacheKey('shelf', 'dune'), 1000), undefined);
  assert.equal(cacheGet(c, cacheKey(null, 'dune'), 1001 + CACHE_TTL_MS), undefined);
  assert.equal(c.size, 0);
  for (let i = 0; i < CACHE_MAX + 3; i++) cachePut(c, cacheKey(null, `q${i}`), i, 0);
  assert.equal(c.size, CACHE_MAX);
  assert.equal(cacheGet(c, cacheKey(null, 'q0'), 0), undefined);
  assert.equal(cacheGet(c, cacheKey(null, `q${CACHE_MAX + 2}`), 0), CACHE_MAX + 2);
});

test('“/” opens the search only outside fields and dialogs and without modifiers', () => {
  const out = { editable: false, dialog: false };
  assert.equal(isSearchKey({ key: '/' }, out), true);
  assert.equal(isSearchKey({ key: '/' }, { editable: true, dialog: false }), false);
  assert.equal(isSearchKey({ key: '/' }, { editable: false, dialog: true }), false);
  assert.equal(isSearchKey({ key: '/', ctrlKey: true }, out), false);
  assert.equal(isSearchKey({ key: '/', metaKey: true }, out), false);
  assert.equal(isSearchKey({ key: '/', altKey: true }, out), false);
  assert.equal(isSearchKey({ key: '/', defaultPrevented: true }, out), false);
  assert.equal(isSearchKey({ key: 's' }, out), false);
});

test('initials for a round picture without an image', () => {
  assert.equal(initialsOf('Ada Lovelace'), 'AL');
  assert.equal(initialsOf('  grace  brewster murray hopper '), 'GH');
  assert.equal(initialsOf('Plato'), 'P');
  assert.equal(initialsOf('Émile Zola'), 'ÉZ');
  assert.equal(initialsOf(''), '');
});
