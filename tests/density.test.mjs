// node --test tests/  ·  density: the stored/attribute state and the observer the shell uses to label its button (stubs for document and MutationObserver).
import { test } from 'node:test';
import assert from 'node:assert/strict';

function stubDom() {
  const attrs = new Map();
  const de = { getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null), setAttribute: (k, v) => { attrs.set(k, v); fire(); }, removeAttribute: (k) => { attrs.delete(k); fire(); } };
  const observers = [];
  const fire = () => observers.forEach((o) => o.live && o.cb([]));
  globalThis.document = { documentElement: de };
  globalThis.localStorage = { setItem() {}, removeItem() {} };
  globalThis.MutationObserver = class { constructor(cb) { this.cb = cb; this.live = false; observers.push(this); } observe(el, opts) { this.el = el; this.opts = opts; this.live = true; } disconnect() { this.live = false; } };
  return { de, observers };
}

test('watchDensity: called on every change of data-density, by whoever changes it; stops after disconnect', async () => {
  const { de, observers } = stubDom();
  const { getDensity, setDensity, watchDensity } = await import(`../js/density.js?${Math.random()}`);
  const seen = [];
  const stop = watchDensity((d) => seen.push(d));
  assert.deepEqual(observers[0].opts, { attributes: true, attributeFilter: ['data-density'] });
  assert.equal(observers[0].el, de);
  setDensity('comfortable');                       // a board
  de.removeAttribute('data-density');              // a page or the verify tools
  de.setAttribute('data-density', 'comfortable');
  assert.deepEqual(seen, ['comfortable', 'compact', 'comfortable']);
  assert.equal(getDensity(), 'comfortable');
  stop();
  setDensity('compact');
  assert.equal(seen.length, 3);
  assert.throws(() => setDensity('huge'), /unknown density/);
});

test('density per view: an overlay takes the density of the element it opens from, else the shown view\'s; compact removes the attribute', async () => {
  stubDom();
  const { setViewDensity, viewDensity, densityFrom, scopeDensity } = await import(`../js/density.js?${Math.random()}`);
  /** a stub element: attributes, and closest() for the one selector density.js asks for (an ancestor that is comfortable) */
  const el = (inComfortable = false) => {
    const a = new Map();
    return { a, setAttribute: (k, v) => a.set(k, v), removeAttribute: (k) => a.delete(k), closest: (sel) => (sel === '[data-density="comfortable"]' && inComfortable ? {} : null) };
  };
  assert.equal(viewDensity(), 'compact', 'before the shell says anything: compact');
  assert.equal(densityFrom(), 'compact');
  setViewDensity('comfortable');
  assert.equal(densityFrom(), 'comfortable', 'nothing given: the shown view');
  assert.equal(densityFrom(el(false)), 'compact', 'a menu from the sidebar stays compact in a comfortable view');
  assert.equal(densityFrom(el(true)), 'comfortable');
  assert.equal(densityFrom('compact'), 'compact', 'a density named outright');
  const sheet = el(false);
  scopeDensity(sheet);
  assert.equal(sheet.a.get('data-density'), 'comfortable');
  scopeDensity(sheet, el(false));
  assert.equal(sheet.a.has('data-density'), false, 'compact = no attribute: the page\'s own density applies (a comfortable page wins)');
  setViewDensity(undefined);
  assert.equal(viewDensity(), 'compact', 'a view without density is compact');
  setViewDensity('huge');
  assert.equal(viewDensity(), 'compact', 'only comfortable makes a view more comfortable; there is no third density');
});

test('own headless Chrome: no D-Bus session address (an unanswered one blocks every HTTP navigation)', async () => {
  process.env.DBUS_SESSION_BUS_ADDRESS = 'unix:path=/nonexistent';
  const { chromeEnv } = await import('../tools/lib/cdp.mjs');
  const env = chromeEnv();
  assert.equal('DBUS_SESSION_BUS_ADDRESS' in env, false);
  assert.equal(env.TZ, 'Europe/Berlin');
  assert.ok(process.env.DBUS_SESSION_BUS_ADDRESS, "the caller's own environment is not changed");
});
