// @ts-check
// tarn · Back by levels, pure functions (no DOM, no history): which entries the browser history should hold for a route, what one Back does
// to them and which history operations bring the browser there. js/shell.js applies the result (createApp({ back: 'levels' }), the default).
//
// Levels: 0 = the default view; 1 = any other view; 2 = an open layer (detail via ?open=, sheet, dialog, phone drawer).
// A subpage (ViewDef sub, 0.32) is a page one level above the page it was opened from (its origin): Back returns there. A subpage opened from a
// subpage sits on that one; a page already in the stack is returned to instead of added again, so the stack holds each page at most once.
// The history never grows with use: it holds at most the base entry (default view), one entry for another view and one per open layer.
//   default → A        adds one entry          A → B             replaces it
//   A → default        back to the base entry  filter/sort/tab   replace (same view, other parameters)
//   detail from A      sits on top of A        Back              closes the topmost layer only, then goes to the default view, then leaves
// Non-URL layers (sheet, dialog, drawer) are entries with the hash of the entry below and a `layer` id.
import { parseHash, buildHash, viewParams } from './router.js';

/** @typedef {{ view: string, params: Record<string, string> }} Route */
/** @typedef {{ hash: string, layer?: number, sub?: boolean, y?: number, from?: string }} Entry One history entry of the model; `layer` marks a sheet, dialog or drawer on top of the entry below; `sub` a subpage (or its open detail); `y` the scroll position the page was left at for a subpage above it (Back returns there); `from` on a subpage opened directly (deep link): the view assumed as its origin. */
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
  const under = route.view === defaultView ? [own] : [{ hash: baseHash }, own];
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
  if (parse(/** @type {Entry} */ (pages.at(-1)).hash).params.open && pages.at(-2)?.sub) pages.pop();   // its detail first goes with it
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
