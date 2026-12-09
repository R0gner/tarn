// tarn · back by levels (js/levels.js): stack per route, Back steps, history plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelOf, stackFor, subStackFor, originOf, pageBack, boardBack, withLayer, withoutLayer, backStep, plan } from '../js/levels.js';
import { compilePaths, parseHash, buildHash } from '../js/router.js';

const D = 'overview';
const r = (view, params = {}) => ({ view, params });
const hashes = (st) => st.map((e) => (e.layer ? `${e.hash}+L${e.layer}` : e.hash));

test('levelOf: default view 0, another view 1, an open detail 2', () => {
  assert.equal(levelOf(r(D), D), 0);
  assert.equal(levelOf(r(D, { q: 'x' }), D), 0);
  assert.equal(levelOf(r('jobs'), D), 1);
  assert.equal(levelOf(r('jobs', { open: 'a' }), D), 2);
  assert.equal(levelOf(r(D, { open: 'a' }), D), 2);
});

test('stackFor: base, view, detail – never more', () => {
  assert.deepEqual(hashes(stackFor(r(D), D)), ['#/overview']);
  assert.deepEqual(hashes(stackFor(r('jobs'), D)), ['#/overview', '#/jobs']);
  assert.deepEqual(hashes(stackFor(r('jobs', { open: 'a' }), D)), ['#/overview', '#/jobs', '#/jobs?open=a']);
  // a detail opened on the default view sits on top of it
  assert.deepEqual(hashes(stackFor(r(D, { open: 'a' }), D)), ['#/overview', '#/overview?open=a']);
  // parameters of the view stay below its detail
  assert.deepEqual(hashes(stackFor(r('jobs', { q: 'x', open: 'a' }), D)), ['#/overview', '#/jobs?q=x', '#/jobs?q=x&open=a']);
});

test('stackFor: the base keeps the default view as the user left it (filters), never a detail or another view', () => {
  assert.deepEqual(hashes(stackFor(r('jobs'), D, { hash: '#/overview?q=x' })), ['#/overview?q=x', '#/jobs']);
  assert.deepEqual(hashes(stackFor(r('jobs'), D, { hash: '#/hosts' })), ['#/overview', '#/jobs']);
  assert.deepEqual(hashes(stackFor(r('jobs'), D, { hash: '#/overview?open=a' })), ['#/overview', '#/jobs']);
  // on the default view itself the new parameters replace the base
  assert.deepEqual(hashes(stackFor(r(D, { q: 'y' }), D, { hash: '#/overview?q=x' })), ['#/overview?q=y']);
});

test('the history never grows with use: default → A → B → C keeps two entries, back to default one', () => {
  let st = stackFor(r(D), D);
  for (const v of ['jobs', 'hosts', 'deploy']) { st = stackFor(r(v), D, st[0]); assert.equal(st.length, 2); }
  st = stackFor(r('hosts', { open: 'n' }), D, st[0]); assert.equal(st.length, 3);
  st = stackFor(r('jobs', { open: 'j' }), D, st[0]); assert.equal(st.length, 3);   // “Open in …” from a detail replaces
  st = stackFor(r(D), D, st[0]); assert.equal(st.length, 1);
});

test('layers: on top with the hash below; leaving removes only that one', () => {
  let st = stackFor(r('jobs', { open: 'a' }), D);
  st = withLayer(st, 1); st = withLayer(st, 2);
  assert.deepEqual(hashes(st), ['#/overview', '#/jobs', '#/jobs?open=a', '#/jobs?open=a+L1', '#/jobs?open=a+L2']);
  assert.deepEqual(hashes(withoutLayer(st, 1)), ['#/overview', '#/jobs', '#/jobs?open=a', '#/jobs?open=a+L2']);
});

test('backStep: closes the topmost entry only; the base stays and a further step is an exit', () => {
  const st = withLayer(stackFor(r('jobs', { open: 'a' }), D), 7);
  let s = backStep(st, 1);
  assert.deepEqual(hashes(s.stack), ['#/overview', '#/jobs', '#/jobs?open=a']);
  assert.deepEqual(s.closed.map((e) => e.layer), [7]);
  assert.equal(s.exit, false);
  s = backStep(s.stack, 1); assert.deepEqual(hashes(s.stack), ['#/overview', '#/jobs']);
  s = backStep(s.stack, 1); assert.deepEqual(hashes(s.stack), ['#/overview']); assert.equal(s.exit, false);
  s = backStep(s.stack, 1); assert.deepEqual(hashes(s.stack), ['#/overview']); assert.equal(s.exit, true);
  // two steps at once (history.go(-2)): the two topmost close, top first
  const two = backStep(withLayer(withLayer(stackFor(r(D), D), 1), 2), 2);
  assert.deepEqual(two.closed.map((e) => e.layer), [2, 1]);
});

test('plan: push the missing entries once the user touched the page, go back when the history holds more, otherwise replace', () => {
  const st3 = stackFor(r('jobs', { open: 'a' }), D);
  assert.deepEqual(plan({ phys: 1, stack: st3, canPush: true }), { push: 1, replace: false });
  assert.deepEqual(plan({ phys: 0, stack: st3, canPush: true }), { push: 2, replace: false });   // a deep link, seeded with the first touch
  assert.deepEqual(plan({ phys: 0, stack: st3, canPush: false }), { push: 0, replace: true });  // before any user activation: no entry
  assert.deepEqual(plan({ phys: 2, stack: st3 }), { push: 0, replace: true });
  assert.deepEqual(plan({ phys: 2, stack: stackFor(r(D), D) }), { go: -2, push: 0, replace: false });
  // installed app: the guard below the base
  assert.deepEqual(plan({ phys: 0, stack: stackFor(r(D), D), guard: 1, canPush: true }), { push: 1, replace: false });
  assert.deepEqual(plan({ phys: 1, stack: stackFor(r(D), D), guard: 1 }), { push: 0, replace: true });
});

/* ---- subpages (0.32) ---- */
const P = compilePaths([{ path: 'hosts/:id', view: 'host' }, { path: 'jobs/:open', view: 'jobs' }]);
const fns = { build: (v, p) => buildHash(v, p, P), parse: (h) => parseHash(h, D, P) };
const sub = (route, prev, parent) => subStackFor(route, D, prev, { ...fns, parent });

test('subStackFor: a subpage sits on the page it was opened from; Back walks down to it', () => {
  // from another view: base, the view, the subpage
  let st = sub(r('host', { id: 'a' }), stackFor(r('hosts'), D, undefined, fns));
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/a']);
  assert.deepEqual(st.map((e) => !!e.sub), [false, false, true]);
  assert.equal(originOf(st)?.hash, '#/hosts');
  // from the default view
  assert.deepEqual(hashes(sub(r('host', { id: 'a' }), stackFor(r(D), D, undefined, fns))), ['#/overview', '#/hosts/a']);
  // from a view with a detail open: the detail stays below (Back reopens it), the origin is that view
  st = sub(r('host', { id: 'a' }), stackFor(r('jobs', { open: 'j' }), D, undefined, fns));
  assert.deepEqual(hashes(st), ['#/overview', '#/jobs', '#/jobs/j', '#/hosts/a']);
  assert.equal(parseHash(originOf(st).hash, D, P).view, 'jobs');
  // a detail of the subpage sits on it and belongs to it
  st = sub(r('host', { id: 'a', open: 'cpu' }), stackFor(r('hosts'), D, undefined, fns));
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/a', '#/hosts/a?open=cpu']);
  assert.deepEqual(st.map((e) => !!e.sub), [false, false, true, true]);
  // layers (sheet, drawer) of the page below close
  assert.deepEqual(hashes(sub(r('host', { id: 'a' }), withLayer(stackFor(r('hosts'), D, undefined, fns), 3))), ['#/overview', '#/hosts', '#/hosts/a']);
});

test('subStackFor: a subpage from a subpage stacks; the same page again is returned to, other query of it replaces', () => {
  let st = sub(r('host', { id: 'a' }), stackFor(r('hosts'), D, undefined, fns));
  st = sub(r('host', { id: 'b' }), st);
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/a', '#/hosts/b']);
  assert.equal(originOf(st)?.hash, '#/hosts');
  st = sub(r('host', { id: 'b', tab: 'jobs' }), st);   // a tab of the page shown: replaces it
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/a', '#/hosts/b?tab=jobs']);
  st = sub(r('host', { id: 'a' }), st);                 // back to a page in the stack: the ones above it go (never twice)
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/a']);
  // entries below keep what the shell stored on them (the scroll position)
  const below = stackFor(r('hosts'), D, undefined, fns); below[1].y = 640;
  assert.equal(sub(r('host', { id: 'a' }), below)[1].y, 640);
});

test('subStackFor replace (0.38.1): the new subpage takes the place of the one on top; Back skips it; below a view it stacks as usual', () => {
  let st = sub(r('host', { id: 'a' }), stackFor(r('hosts'), D, undefined, fns));
  st = subStackFor(r('host', { id: 'b' }), D, st, { ...fns, replace: true });       // a sibling (another season): replaces a
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/b']);
  assert.equal(originOf(st)?.hash, '#/hosts');
  assert.deepEqual(hashes(pageBack(st, fns.parse)), ['#/overview', '#/hosts']);     // Back goes to the page it was opened from
  // its open detail and layers go with the page it replaces
  st = subStackFor(r('host', { id: 'c' }), D, withLayer(sub(r('host', { id: 'b', open: 'cpu' }), stackFor(r('hosts'), D, undefined, fns)), 4), { ...fns, replace: true });
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/c']);
  // nothing to replace (the top is no subpage): it stacks
  assert.deepEqual(hashes(subStackFor(r('host', { id: 'a' }), D, stackFor(r('hosts'), D, undefined, fns), { ...fns, replace: true })), ['#/overview', '#/hosts', '#/hosts/a']);
});

test('subStackFor: a deep link (nothing below) stands on its parent, marked as assumed', () => {
  let st = sub(r('host', { id: 'a' }), [], 'hosts');
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/a']);
  assert.equal(st[2].from, 'hosts');
  st = sub(r('host', { id: 'a' }), []);                 // no parent: the default view
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts/a']);
  assert.equal(st[1].from, D);
  st = sub(r('host', { id: 'a', open: 'cpu' }), [], 'hosts');
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/a', '#/hosts/a?open=cpu']);
  // without paths the identity is the plain view: a subpage without a path is one page whatever its query
  st = subStackFor(r('host', { id: 'a' }), D, stackFor(r('hosts'), D));
  assert.deepEqual(hashes(subStackFor(r('host', { id: 'b' }), D, st)), ['#/overview', '#/hosts', '#/host?id=b']);
});

test('pageBack: the page below the top subpage, its detail and layers gone; null on a normal view', () => {
  const parse = fns.parse;
  let st = sub(r('host', { id: 'a' }), stackFor(r('hosts'), D, undefined, fns));
  st = sub(r('host', { id: 'b', open: 'cpu' }), st);
  st = withLayer(st, 4);
  let b = pageBack(st, parse);
  assert.deepEqual(hashes(b), ['#/overview', '#/hosts', '#/hosts/a']);
  b = pageBack(b, parse);
  assert.deepEqual(hashes(b), ['#/overview', '#/hosts']);
  assert.equal(pageBack(b, parse), null);
  assert.equal(originOf(b), null);
  // back from a subpage opened over a detail: the detail is there again
  assert.deepEqual(hashes(pageBack(sub(r('host', { id: 'a' }), stackFor(r('jobs', { open: 'j' }), D, undefined, fns)), parse)), ['#/overview', '#/jobs', '#/jobs/j']);
  // with backStep (the browser's Back) one entry per step: detail, subpage, origin
  st = sub(r('host', { id: 'a', open: 'cpu' }), stackFor(r('hosts'), D, undefined, fns));
  const steps = [];
  for (let i = 0; i < 3; i++) { st = backStep(st, 1).stack; steps.push(st.at(-1).hash); }
  assert.deepEqual(steps, ['#/hosts/a', '#/hosts', '#/overview']);
});

test('boardBack: the board\'s own Back when app.show() gave one (its history returns to the origin as it was left), else the origin\'s hash', () => {
  let n = 0;
  const back = () => { n++; };
  const b = boardBack(back, '#/library');
  assert.ok('back' in b);
  b.back();
  assert.equal(n, 1);
  assert.deepEqual(boardBack(null, '#/library'), { hash: '#/library' });
  assert.deepEqual(boardBack(undefined, '#/'), { hash: '#/' });
  assert.deepEqual(boardBack(/** @type {any} */ ('#/x'), '#/library'), { hash: '#/library' });   // only a function counts
});

test('stackFor with paths: hashes through the board\'s paths', () => {
  assert.deepEqual(hashes(stackFor(r('jobs', { open: 'a' }), D, undefined, fns)), ['#/overview', '#/jobs', '#/jobs/a']);
  assert.deepEqual(hashes(stackFor(r('jobs'), D, { hash: '#/overview?q=x' }, fns)), ['#/overview?q=x', '#/jobs']);
});
