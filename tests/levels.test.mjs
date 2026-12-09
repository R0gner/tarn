// tarn · back by levels (js/levels.js): stack per route, Back steps, history plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelOf, stackFor, subStackFor, navStack, capped, MAX_LEVELS, originOf, pageBack, boardBack, withLayer, withoutLayer, backStep, plan } from '../js/levels.js';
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

/* ---- the way the user went (0.40): navStack ---- */
const isSub = (v) => v === 'host';
const nav = (prev, route, o = {}) => navStack(prev, route, D, { ...fns, isSub, parent: 'hosts', ...o });
const backs = (st, n) => { const out = []; for (let i = 0; i < n; i++) { st = backStep(st, 1).stack; out.push(st.at(-1).hash); } return out; };

test('navStack top: a navigation entry starts over at the top level; the history never grows with it', () => {
  let st = nav([], r(D));
  for (const v of ['jobs', 'hosts', 'deploy']) { st = nav(st, r(v), { how: 'top' }); assert.equal(st.length, 2); }
  assert.deepEqual(hashes(st), ['#/overview', '#/deploy']);
  st = nav(nav(st, r('jobs', { open: 'a' }), { how: 'top' }), r('hosts'), { how: 'top' });
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts']);
  assert.deepEqual(hashes(nav(st, r(D), { how: 'top' })), ['#/overview']);
  // the default view below keeps where it was left (y) and its filters
  st = nav([{ hash: '#/overview?q=x', y: 300 }], r('jobs'), { how: 'top' });
  assert.deepEqual(hashes(st), ['#/overview?q=x', '#/jobs']);
  assert.equal(st[0].y, 300);
});

test('navStack link: a jump into another view is one entry more; Back returns to the view and detail it came from', () => {
  // agent report → "Open in Torrents": Back shows the report again, then the agent, then the default view
  let st = nav(nav(nav([], r(D)), r('agent'), { how: 'top' }), r('agent', { open: 'report' }));
  assert.deepEqual(hashes(st), ['#/overview', '#/agent', '#/agent?open=report']);
  st[2].y = 120; st[2].dy = 480;
  st = nav(st, r('torrents', { open: 't1' }));
  assert.deepEqual(hashes(st), ['#/overview', '#/agent', '#/agent?open=report', '#/torrents?open=t1']);
  assert.deepEqual(backs(st, 3), ['#/agent?open=report', '#/agent', '#/overview']);
  assert.equal(backStep(st, 1).stack.at(-1).dy, 480);   // the entry Back returns to knows where its page and detail were
  // ✕ on the detail a link opened: the view's own list takes its place; Back still returns to the report
  const closed = nav(st, r('torrents'));
  assert.deepEqual(hashes(closed), ['#/overview', '#/agent', '#/agent?open=report', '#/torrents']);
  // a link to a view without a detail: one entry as well
  assert.deepEqual(hashes(nav(nav([], r(D)), r('jobs'))), ['#/overview', '#/jobs']);
  assert.deepEqual(hashes(nav(nav(nav([], r('hosts')), r('hosts'), {}), r('jobs'))), ['#/overview', '#/hosts', '#/jobs']);
});

test('navStack detail levels: from the open detail it stacks, from the list it replaces, closing goes down to the page', () => {
  let st = nav([], r('jobs'));
  st = nav(st, r('jobs', { open: 'a' }));                       // a row of the list
  assert.deepEqual(hashes(st), ['#/overview', '#/jobs', '#/jobs/a']);
  st = nav(st, r('jobs', { open: 'b' }), { stack: true });      // a row inside detail a (a job named in a report)
  st = nav(st, r('jobs', { open: 'c' }), { stack: true });
  assert.deepEqual(hashes(st), ['#/overview', '#/jobs', '#/jobs/a', '#/jobs/b', '#/jobs/c']);
  assert.deepEqual(backs(st, 4), ['#/jobs/b', '#/jobs/a', '#/jobs', '#/overview']);
  // a row of the list while details are stacked (the inspector beside it): the new detail takes their place
  assert.deepEqual(hashes(nav(st, r('jobs', { open: 'x' }))), ['#/overview', '#/jobs', '#/jobs/x']);
  // the same detail again changes nothing
  assert.deepEqual(hashes(nav(st, r('jobs', { open: 'c' }), { stack: true })), hashes(st));
  // ✕, Esc, swipe: all details of the page close
  assert.deepEqual(hashes(nav(st, r('jobs'))), ['#/overview', '#/jobs']);
  // a detail of a thing another view owns, in place on the default view, and one from inside it
  st = nav(nav(nav([], r(D)), r(D, { open: 'j1' })), r(D, { open: 'j2' }), { stack: true });
  assert.deepEqual(hashes(st), ['#/overview', '#/overview?open=j1', '#/overview?open=j2']);
});

test('navStack parameters: tab, filter and range of the same page replace and keep its open details', () => {
  let st = nav(nav(nav([], r('library', { tab: 'gallery' })), r('library', { tab: 'gallery', open: 'a' })), r('library', { tab: 'gallery', open: 'b' }), { stack: true });
  assert.deepEqual(hashes(nav(st, r('library', { tab: 'gallery', range: '7d', open: 'b' }))),
    ['#/overview', '#/library?tab=gallery&range=7d', '#/library?tab=gallery&range=7d&open=a', '#/library?tab=gallery&range=7d&open=b']);
  // another tab without a detail: the page with the new tab, Back leaves the view
  st = nav(st, r('library', { tab: 'diary' }));
  assert.deepEqual(hashes(st), ['#/overview', '#/library?tab=diary']);
  assert.deepEqual(backs(st, 1), ['#/overview']);
});

test('navStack replace: the new page takes the place of the top page and its details, never of the base entry', () => {
  let st = nav(nav(nav(nav([], r(D)), r('agent'), { how: 'top' }), r('agent', { open: 'r' })), r('search', { id: '1' }));
  assert.deepEqual(hashes(nav(st, r('search', { id: '2' }), { how: 'replace' })), ['#/overview', '#/agent', '#/agent?open=r', '#/search?id=2']);
  assert.deepEqual(hashes(nav(nav([], r(D)), r('jobs'), { how: 'replace' })), ['#/overview', '#/jobs']);
  // a subpage keeps its rule (0.38.1): it replaces the subpage on top
  st = nav(nav(nav([], r('hosts')), r('host', { id: 'a' })), r('host', { id: 'b' }), { how: 'replace' });
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/b']);
});

test('navStack subpages: the rules of subStackFor; a detail from a detail on the subpage stacks; the toolbar Back drops all of them', () => {
  let st = nav(nav([], r('hosts')), r('host', { id: 'a' }));
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/a']);
  assert.deepEqual(st.map((e) => !!e.sub), [false, false, true]);
  st = nav(nav(st, r('host', { id: 'a', open: 'j1' })), r('host', { id: 'a', open: 'j2' }), { stack: true });
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/a', '#/hosts/a?open=j1', '#/hosts/a?open=j2']);
  assert.ok(st.every((e, i) => i < 2 || e.sub));
  assert.deepEqual(hashes(pageBack(st, fns.parse)), ['#/overview', '#/hosts']);
  // the same subpage further down is returned to (it is in the stack at most once)
  st = nav(nav(st, r('host', { id: 'b' })), r('host', { id: 'a' }));
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/a']);
  // a deep link: its parent and the default view below
  assert.deepEqual(hashes(nav([], r('host', { id: 'a', open: 'j' }))), ['#/overview', '#/hosts', '#/hosts/a', '#/hosts/a?open=j']);
  // a view from a link on a subpage: one entry on top, Back returns to the subpage
  st = nav(nav(nav([], r('hosts')), r('host', { id: 'a' })), r('jobs', { open: 'j' }));
  assert.deepEqual(hashes(st), ['#/overview', '#/hosts', '#/hosts/a', '#/jobs/j']);
});

test('navStack deep links: the lower levels as stackFor fills them in', () => {
  assert.deepEqual(hashes(nav([], r('jobs', { open: 'a' }))), ['#/overview', '#/jobs', '#/jobs/a']);
  assert.deepEqual(hashes(nav([], r(D))), ['#/overview']);
});

test('navStack depth: never more than MAX_LEVELS entries below the layers; the oldest above the base go, start and end stay', () => {
  assert.equal(MAX_LEVELS, 8);
  let st = nav(nav([], r('jobs')), r('jobs', { open: 'j0' }));
  for (let i = 1; i <= 12; i++) st = nav(st, r('jobs', { open: `j${i}` }), { stack: true });
  assert.equal(st.length, MAX_LEVELS);
  assert.equal(st[0].hash, '#/overview');
  assert.equal(st.at(-1).hash, '#/jobs/j12');
  assert.equal(st[1].hash, '#/jobs/j6');
  // with a layer on top: the layer stays, the count is of the pages below it
  const withL = capped(withLayer([...st, { hash: '#/jobs/j13' }], 3));
  assert.equal(withL.filter((e) => e.layer == null).length, MAX_LEVELS);
  assert.equal(withL.at(-1).layer, 3);
  assert.equal(capped(st.slice(0, 3)).length, 3);
});
