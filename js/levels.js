// @ts-check
// tarn · Back by levels, pure functions (no DOM, no history): which entries the browser history should hold for a route, what one Back does
// to them and which history operations bring the browser there. js/shell.js applies the result (createApp({ back: 'levels' }), the default).
//
// Levels: 0 = the default view; 1 = any other view; 2 = an open layer (detail via ?open=, sheet, dialog, phone drawer).
// A subpage (ViewDef sub, 0.32) is a page one level above the page it was opened from (its origin): Back returns there. A subpage opened from a
// subpage sits on that one; a page already in the stack is returned to instead of added again, so the stack holds each page at most once.
// Since 0.40 the stack is the way the user went, as in a native app (navStack):
//   navigation entry → A   top level: base entry and A (replaces what was there)   filter/sort/tab of A   replace (same view, other parameters)
//   detail from A          sits on top of A                                         a detail from a detail  stacks on it (Back returns to the first)
//   a link to B (Open in…) a new entry on top: Back returns to A as it was left     ✕/Esc/swipe on a detail  closes the details of the page
//   Back                   closes the topmost entry only, down to the base entry, then leaves
// It never holds more than MAX_LEVELS entries below its layers: a longer way drops the oldest ones above the base.
// Non-URL layers (sheet, dialog, drawer) are entries with the hash of the entry below and a `layer` id.
import { parseHash, buildHash, viewParams } from './router.js';

/** Most entries the stack holds below its layers (0.40): a longer way drops the oldest ones above the base entry. */
export const MAX_LEVELS = 8;

/** @typedef {{ view: string, params: Record<string, string> }} Route */
/** @typedef {{ hash: string, layer?: number, sub?: boolean, y?: number, dy?: number, from?: string }} Entry One history entry of the model; `layer` marks a sheet, dialog or drawer on top of the entry below; `sub` a subpage (or its open detail); `y` the scroll position the page was left at for an entry above it (Back returns there); `dy` (0.40) the scroll position of its open detail when another entry went on top; `from` on a subpage opened directly (deep link): the view assumed as its origin. */
/** @typedef {{ build?: (view: string, params: Record<string, string>) => string, parse?: (hash: string) => Route }} HashFns How the shell writes and reads hashes (its paths, 0.32); default: buildHash/parseHash without paths. */
/** @typedef {{ go?: number, push: number, replace: boolean }} Plan What the shell does to the browser history: go(n) back, or replace the current entry and push `push` entries. */

/**
 * Level of a route: 0 default view, 1 another view, 2 an open detail.
 * @param {Route} route
 * @param {string} defaultView
 * @returns {0 | 1 | 2}
 */
export function levelOf(route, defaultView) {
  if (route.params.open) return 2;
  return route.view === defaultView ? 0 : 1;
}

/**
 * The entries the history should hold for a route, lowest first. `base` is the current lowest entry: when it shows the default view (possibly with
 * filter parameters) it stays, so Back from another view returns to the default view as the user left it.
 * @param {Route} route
 * @param {string} defaultView
 * @param {Entry} [base]
 * @param {HashFns} [fns]
 * @returns {Entry[]}
 */
export function stackFor(route, defaultView, base, { build = buildHash, parse = (h) => parseHash(h, defaultView) } = {}) {
  const { open, ...rest } = route.params;
  const b = base && !base.layer ? parse(base.hash) : null;
  const baseHash = b && b.view === defaultView && !b.params.open ? build(b.view, b.params) : build(defaultView, {});
  const own = { hash: build(route.view, rest) };
  /** @type {Entry} */
  const low = { hash: baseHash };
  if (base && !base.layer && base.hash === baseHash && base.y != null) low.y = base.y;   // the default view comes back where it was left (0.40)
  const under = route.view === defaultView ? [own] : [low, own];
  return open ? [...under, { hash: build(route.view, route.params) }] : under;
}

/**
 * The entries for a subpage. It sits on what the history holds now (`prev`, the model; its layers close): the page it was opened from, a detail
 * open there included, stays below it. The same page already in the stack (same path, other query: a tab of it, or a link back to it) is returned
 * to – the entries above it go. With nothing below (a deep link, a reload without state) the origin is `parent` (default: the default view),
 * marked `from` so the shell may correct it once the data says better. `replace` (0.38.1): the new subpage takes the place of the subpage on top
 * (a season of the same series, another variant of the same thing) instead of stacking on it – Back skips the one it replaced.
 * @param {Route} route
 * @param {string} defaultView
 * @param {Entry[]} prev
 * @param {HashFns & { parent?: string, replace?: boolean }} [o]
 * @returns {Entry[]}
 */
export function subStackFor(route, defaultView, prev, { parent = defaultView, build = buildHash, parse = (h) => parseHash(h, defaultView), replace = false } = {}) {
  if (replace) prev = pageBack(prev, parse) || prev;
  const { open, ...rest } = route.params;
  /** @type {Entry} */
  const own = { hash: build(route.view, rest), sub: true };
  const page = (/** @type {string} */ hash) => { const r = parse(hash); return build(r.view, viewParams(r.params)).split('?')[0]; };
  const below = prev.filter((e) => e.layer == null);
  const at = below.findIndex((e) => e.sub && page(e.hash) === page(own.hash));
  let under = at >= 0 ? below.slice(0, at) : below;
  if (!under.length) { under = stackFor({ view: parent, params: {} }, defaultView, undefined, { build, parse }); own.from = parent; }
  return open ? [...under, own, { hash: build(route.view, route.params), sub: true }] : [...under, own];
}

/** @typedef {'top' | 'link' | 'replace'} NavKind How a route was reached (0.40): `top` a navigation entry (sidebar, drawer, a board's tab bar), `link` everything else (a link or button in the content, app.go(), app.open(), a typed address), `replace` app.go({ replace: true }). */

/**
 * The entries after a navigation (0.40), lowest first: the stack as the user went, like a native app.
 * - `top`: a navigation entry starts over at the top level (stackFor: base entry and that view).
 * - The same page as the top one (the same view; a subpage: the same path): other parameters (tab, filter, sort, range) replace on the page's
 *   entries and keep its open details; a detail opens on top of the page; one detail from another (`stack`: the tap was inside the open detail)
 *   stacks on it, from the list it takes the place of the open ones; no detail closes them all (✕, Esc, swipe), down to the page.
 * - Another page: `link` adds one entry on top (with its detail, if one is asked for), so Back returns to the page below as it was left; a subpage
 *   goes through subStackFor (it brings its page under its detail; a page already in the stack is returned to); `replace` takes the place of the
 *   top page and its details.
 * - With nothing below (a deep link, a reload without state) the lower levels are filled in as stackFor and subStackFor do.
 * - More than `max` entries (MAX_LEVELS): the oldest ones above the base entry go.
 * Layers in `prev` (sheets, dialogs, the drawer) close.
 * @param {Entry[]} prev
 * @param {Route} route
 * @param {string} defaultView
 * @param {HashFns & { how?: NavKind, stack?: boolean, isSub?: (view: string) => boolean, parent?: string, max?: number }} [o]
 * @returns {Entry[]}
 */
export function navStack(prev, route, defaultView, { how = 'link', stack = false, isSub = () => false, parent = defaultView, max = MAX_LEVELS, build = buildHash, parse = (h) => parseHash(h, defaultView) } = {}) {
  const fns = { build, parse };
  const pages = prev.filter((e) => e.layer == null);
  /** which page a route shows: the view; a subpage: its path @param {Route} r */
  const key = (r) => (isSub(r.view) ? build(r.view, viewParams(r.params)).split('?')[0] : r.view);
  const k = key(route);
  const { open, ...rest } = route.params;
  /* the entries on top that show this page: the page and its open details */
  let at = pages.length;
  while (at > 0 && key(parse(pages[at - 1].hash)) === k) at--;
  const run = pages.slice(at);
  /** @type {Entry[]} */
  let out;
  if (!pages.length || (how === 'top' && !isSub(route.view))) {
    out = isSub(route.view) ? subStackFor(route, defaultView, pages, { ...fns, parent }) : stackFor(route, defaultView, pages[0], fns);
  } else if (run.length && how !== 'top') {
    const sub = isSub(route.view) ? { sub: true } : {};
    /** @param {Record<string, string>} p @returns {Entry} */
    const entry = (p) => ({ hash: build(route.view, p), ...sub });
    /* other parameters: every entry of the page takes them, its details stay open */
    let mine = run.map((e) => { const o = parse(e.hash).params.open; return { ...e, hash: build(route.view, o ? { ...rest, open: o } : rest) }; });
    const shown = parse(/** @type {Entry} */ (mine.at(-1)).hash).params.open;
    const list = mine.findIndex((e) => !parse(e.hash).params.open);   // the page's own entry (none when a link opened the detail directly)
    if (open === shown) { /* the same detail (or none): parameters only */ }
    else if (!open) mine = list >= 0 ? mine.slice(0, list + 1) : [{ ...entry(rest), y: mine[0].y }];
    else if (shown && !stack) mine = [...(list >= 0 ? mine.slice(0, list + 1) : []), entry(route.params)];
    else mine = [...mine, entry(route.params)];
    out = [...pages.slice(0, at), ...mine];
  } else if (isSub(route.view)) {
    out = subStackFor(route, defaultView, pages, { ...fns, parent, replace: how === 'replace' });
  } else {
    /* replace: the top page and its details go (never the base entry) */
    let low = pages.length;
    const topKey = key(parse(/** @type {Entry} */ (pages.at(-1)).hash));
    if (how === 'replace') while (low > 1 && key(parse(pages[low - 1].hash)) === topKey) low--;
    out = [...pages.slice(0, low), { hash: build(route.view, open ? route.params : rest) }];
  }
  return capped(out, max);
}

/**
 * At most `max` entries below the layers: the oldest ones above the base entry go (the way back is shortened in the middle, its start and its
 * end stay). @param {Entry[]} stack @param {number} [max] @returns {Entry[]}
 */
export function capped(stack, max = MAX_LEVELS) {
  const pages = stack.filter((e) => e.layer == null);
  if (pages.length <= Math.max(2, max)) return stack;
  const drop = new Set(pages.slice(1, 1 + pages.length - Math.max(2, max)));
  return stack.filter((e) => !drop.has(e));
}

/**
 * The page a subpage stands on: the topmost entry that is neither a layer nor part of a subpage (its hash; a detail open there included), or null
 * when the top is no subpage. The navigation marks that page's view.
 * @param {Entry[]} stack
 * @returns {Entry | null}
 */
export function originOf(stack) {
  const pages = stack.filter((e) => e.layer == null);
  if (!pages.at(-1)?.sub) return null;
  for (let i = pages.length - 1; i >= 0; i--) if (!pages[i].sub) return pages[i];
  return null;
}

/**
 * The toolbar's Back on a subpage: the stack without its layers and without the top subpage (and its open detail): the page below, as it was
 * left. null when the top is no subpage.
 * @param {Entry[]} stack
 * @param {(hash: string) => Route} [parse]
 * @returns {Entry[] | null}
 */
export function pageBack(stack, parse = (h) => parseHash(h)) {
  const pages = stack.filter((e) => e.layer == null);
  if (!pages.at(-1)?.sub) return null;
  while (parse(/** @type {Entry} */ (pages.at(-1)).hash).params.open && pages.at(-2)?.sub) pages.pop();   // its details (0.40: stacked ones too) go with it
  pages.pop();
  return pages.length ? pages : null;
}

/**
 * The toolbar's Back on a subpage under the board's own router (`router: 'board'`, 0.36.1): the board's `back` from `app.show()` when it gave one –
 * it pushed the subpage onto the page it came from, so going back in its history returns there as it was left (scroll position, open
 * detail) –, otherwise the hash of the origin (a new history entry, the origin starts at its top).
 * @param {(() => void) | null | undefined} back
 * @param {string} originHash
 * @returns {{ back: () => void } | { hash: string }}
 */
export function boardBack(back, originHash) {
  return typeof back === 'function' ? { back } : { hash: originHash };
}

/**
 * A sheet, dialog or drawer opens on top: one more entry with the hash of the top entry.
 * @param {Entry[]} stack
 * @param {number} id
 * @returns {Entry[]}
 */
export function withLayer(stack, id) {
  return [...stack, { hash: stack[stack.length - 1].hash, layer: id }];
}

/**
 * A layer closed by itself (x, Esc, swipe, a button): its entry leaves the model, wherever it is.
 * @param {Entry[]} stack
 * @param {number} id
 * @returns {Entry[]}
 */
export function withoutLayer(stack, id) {
  return stack.filter((e) => e.layer !== id);
}

/**
 * The user went `steps` entries back: the topmost entries close, one per step, the base entry never. `exit` is true when a step found nothing
 * left to close (Back on the default view: the installed app shows the exit hint).
 * @param {Entry[]} stack
 * @param {number} steps
 * @returns {{ stack: Entry[], closed: Entry[], exit: boolean }}
 */
export function backStep(stack, steps) {
  const keep = Math.max(1, stack.length - steps);
  return { stack: stack.slice(0, keep), closed: stack.slice(keep).reverse(), exit: stack.length - steps < 1 };
}

/**
 * History operations that bring the browser from position `phys` to the model. The top of the model sits at position stack.length - 1 + guard
 * (guard: one extra entry below the base in an installed app, it catches Back for the exit hint). Too many entries: go back. Too few: push the
 * missing ones, but only once the page has had a user activation (`canPush`) – Chrome's back button skips entries a page adds before the user
 * ever touched it; until then the current entry is only replaced and the missing entries follow with the first touch.
 * @param {{ phys: number, stack: Entry[], guard?: number, canPush?: boolean }} o
 * @returns {Plan}
 */
export function plan({ phys, stack, guard = 0, canPush = false }) {
  const want = stack.length - 1 + guard;
  if (phys > want) return { go: want - phys, push: 0, replace: false };
  if (phys === want) return { push: 0, replace: true };
  return canPush ? { push: want - phys, replace: false } : { push: 0, replace: true };
}
