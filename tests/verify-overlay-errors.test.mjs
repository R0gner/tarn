// A script error inside an overlay scenario aborts the measurement ("measurement aborted – Cannot read properties of null (reading 's')", seen once
// on 24.11.2026 with no hint where). The abort must name scenario, size and step; findings for a gone viewer are findings, not aborts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scenarioError, SCENARIOS } from '../tools/verify/overlay.mjs';

const size = { name: 'phone' };

test('scenarioError names scenario, size and step in the message', () => {
  const e = scenarioError(new TypeError("Cannot read properties of null (reading 's')"), { id: 'image-zoom' }, size, 'assert');
  assert.match(e.message, /overlay scenario image-zoom \(phone, assert\): Cannot read properties of null \(reading 's'\)/);
  assert.equal(e.scenario, 'image-zoom phone');
  assert.ok(e instanceof TypeError, 'the error keeps its type');
});

test('scenarioError names it once and also takes a non-Error', () => {
  const sc = { id: 'menu' };
  const once = scenarioError(scenarioError(new Error('boom'), sc, size, 'open'), sc, size, 'assert');
  assert.equal(once.message.match(/overlay scenario/g).length, 1);
  assert.match(scenarioError('plain text', sc, size, 'open').message, /overlay scenario menu \(phone, open\): plain text/);
});

test('scenarioError leaves a missing-overlay error to be a finding (it only renames what aborts)', () => {
  const e = Object.assign(new Error('x'), { missing: true });
  assert.equal(scenarioError(e, { id: 'a' }, size, 'open'), e);
});

test('image-zoom: the viewer state is never read through an unguarded null', () => {
  const src = fs.readFileSync(new URL('../tools/verify/overlay.mjs', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf("{ id: 'image-zoom'"), src.indexOf("{ id: 'back-drawer'"));
  assert.ok(SCENARIOS.some((s) => s.id === 'image-zoom'));
  // st() throws a missing-overlay finding when the viewer is gone; look() may return null and must be checked where it is read
  assert.doesNotMatch(block, /\(await look\(\)\)\.\w/, 'look() can be null: check it or use st()');
  assert.match(block, /const st = async \(\) => \{ const z = await look\(\); if \(!z\) throw/);
});
