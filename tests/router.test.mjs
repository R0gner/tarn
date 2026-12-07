// tarn · paths of createApp({ paths }) (js/router.js, 0.31): read and build from the same rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compilePaths, matchPath, pathFor, parseHash, buildHash } from '../js/router.js';

const R = compilePaths([
  { path: 'catalog/item/:id', view: 'item' },
  { path: 'catalog/item/:id/part/:n', view: 'part' },
  { path: 'jobs/:open', view: 'jobs' },
  { path: 'seen/gallery', view: 'library', params: { tab: 'seen' } },
  { path: 'library', view: 'library' },
]);

test('parseHash with paths: the rule\'s view, its values join the query (the path wins), a plain #/view still works', () => {
  assert.deepEqual(parseHash('#/catalog/item/42', 'x', R), { view: 'item', params: { id: '42' } });
  assert.deepEqual(parseHash('#/catalog/item/42/', 'x', R), { view: 'item', params: { id: '42' } });   // a trailing slash is the same address
  assert.deepEqual(parseHash('#/catalog/item/42?tab=cast&id=7', 'x', R), { view: 'item', params: { tab: 'cast', id: '42' } });
  assert.deepEqual(parseHash('#/catalog/item/42/part/2', 'x', R), { view: 'part', params: { id: '42', n: '2' } });
  assert.deepEqual(parseHash('#/jobs/157', 'x', R), { view: 'jobs', params: { open: '157' } });
  assert.deepEqual(parseHash('#/jobs?open=157', 'x', R), { view: 'jobs', params: { open: '157' } });   // #/view?open= stays as it was
  assert.deepEqual(parseHash('#/seen/gallery', 'x', R), { view: 'library', params: { tab: 'seen' } });
  assert.deepEqual(parseHash('#/overview', 'x', R), { view: 'overview', params: {} });
  assert.deepEqual(parseHash('', 'overview', R), { view: 'overview', params: {} });
  // no rule matches: the whole path is the view id as before (the shell then shows the default view)
  assert.deepEqual(parseHash('#/catalog/item', 'x', R), { view: 'catalog/item', params: {} });
  assert.deepEqual(parseHash('#/catalog//42', 'x', R).view, 'catalog//42');
});

test('buildHash with paths: the view\'s path when its values are there, the rest as query; values are encoded per segment', () => {
  assert.equal(buildHash('item', { id: '42' }, R), '#/catalog/item/42');
  assert.equal(buildHash('item', { id: '42', tab: 'cast' }, R), '#/catalog/item/42?tab=cast');
  assert.equal(buildHash('item', { id: 'a/b c' }, R), '#/catalog/item/a%2Fb%20c');
  assert.deepEqual(parseHash(buildHash('item', { id: 'a/b?c' }, R), 'x', R), { view: 'item', params: { id: 'a/b?c' } });
  assert.equal(buildHash('part', { id: '42', n: 2 }, R), '#/catalog/item/42/part/2');
  assert.equal(buildHash('jobs', { open: '157', q: 'x' }, R), '#/jobs/157?q=x');
  assert.equal(buildHash('jobs', {}, R), '#/jobs');                    // a value missing: no path, the plain view
  assert.equal(buildHash('item', { id: '' }, R), '#/item');
  // fixed values pick the path that stands for them; otherwise the rule with the most values
  assert.equal(buildHash('library', { tab: 'seen', q: 'x' }, R), '#/seen/gallery?q=x');
  assert.equal(buildHash('library', { tab: 'all' }, R), '#/library?tab=all');
  assert.equal(buildHash('overview', { open: 'a' }, R), '#/overview?open=a');
  // without rules nothing changes
  assert.equal(buildHash('item', { id: '42' }), '#/item?id=42');
});

test('every built path reads back to the same route', () => {
  for (const [view, params] of [['item', { id: '9' }], ['part', { id: '9', n: '1', tab: 'x' }], ['jobs', { open: 'j k' }], ['library', { tab: 'seen' }], ['library', {}], ['hosts', { open: 'n' }]]) {
    assert.deepEqual(parseHash(buildHash(view, params, R), 'x', R), { view, params }, `${view} ${JSON.stringify(params)}`);
  }
});

test('matchPath and pathFor directly', () => {
  assert.equal(matchPath(R, 'catalog/item'), null);
  assert.deepEqual(matchPath(R, '/catalog/item/%E2%9C%93'), { view: 'item', params: { id: '✓' } });
  assert.equal(pathFor(R, 'nothing', { id: '1' }), null);
  assert.deepEqual(pathFor(R, 'item', { id: '1', tab: 'a' }), { path: 'catalog/item/1', rest: { tab: 'a' } });
});

test('compilePaths: a pattern that cannot work throws where it is written', () => {
  assert.throws(() => compilePaths([{ path: '', view: 'a' }]), /needs a path/);
  assert.throws(() => compilePaths([{ path: 'a/b', view: '' }]), /needs a path/);
  assert.throws(() => compilePaths([{ path: 'a//b', view: 'a' }]), /empty segment/);
  assert.throws(() => compilePaths([{ path: 'a/:id/:id', view: 'a' }]), /repeated/);
  assert.throws(() => compilePaths([{ path: 'a/:', view: 'a' }]), /bad/);
  assert.deepEqual(compilePaths([{ path: '#/a/:id/', view: 'a' }])[0].segs, [{ lit: 'a' }, { key: 'id' }]);
  assert.deepEqual(compilePaths(undefined), []);
});
