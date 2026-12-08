// @ts-check
// tarn · global search, the pure part (0.35): groups from the board's run() into one list, the active row, the recent queries, the cache of
// answers and the “/” key. No DOM, no kit imports – tests/search.test.mjs runs it under node. The view half is js/search.js.

/** @typedef {import('./dom.js').Child} Child */
/** @typedef {{ image?: string | null, ratio?: '2:3' | '1:1' | '16:9', round?: boolean }} SearchMedia A row's picture: the image (a missing one leaves an empty surface; `round` shows the initials of the title there), its ratio (default 2:3; round is 1:1). */
/** @typedef {{ icon: string, label: string, pressed?: boolean, iconPressed?: string, onToggle?: (on: boolean) => boolean | void | Promise<boolean | void>, onClick?: () => void }} SearchAction One button at the end of a row: `onToggle` a switch that saves (the search stays open; false or a rejected promise switches back), `onClick` a jump (the search closes first). */
/** @typedef {{ key?: string, title: string, lines?: Child[], media?: SearchMedia, icon?: string, action?: SearchAction, onPick?: (o: { query: string, mode: string | null }) => void, go?: 'view' | 'sub' | 'detail', label?: string, stay?: boolean }} SearchItem One hit. `lines`: up to two short lines under the title (a text, chips). `onPick`: what a tap or Enter does (the search closes first; `stay` keeps it open). `go`: where the tap leads, as on a row – the symbol at the end. */
/** @typedef {{ id?: string, label?: string, items?: SearchItem[], note?: string }} SearchGroup A heading and its hits, in the board's order. `note`: one line under the heading (a source that did not answer). */
/** @typedef {{ mode: string | null, signal: AbortSignal, update: (groups: SearchGroup[]) => void }} SearchRunContext What run() gets besides the query: the mode, the signal that aborts it when the query changes, and update() for hits that arrive before the rest. */
/**
 * @typedef {{
 *   placeholder?: string | (() => string),
 *   label?: string | (() => string),
 *   run?: (q: string, o: SearchRunContext) => SearchGroup[] | Promise<SearchGroup[]>,
 *   suggest?: (o: { mode: string | null, signal: AbortSignal }) => SearchGroup[] | Promise<SearchGroup[]> | null | undefined,
 *   min?: number,
 *   stay?: boolean,
 * }} SearchModeDef A mode of the global search (0.35): another placeholder, another run()/suggest(); `stay`: a pick keeps the search open (adding several things).
 */
/**
 * @typedef {SearchModeDef & {
 *   run: (q: string, o: SearchRunContext) => SearchGroup[] | Promise<SearchGroup[]>,
 *   modes?: Record<string, SearchModeDef>,
 *   recent?: boolean,
 *   debounce?: number,
 * }} SearchConfig createApp({ search }) (0.35): the search over everything in the toolbar. The kit never searches itself: it calls `run(q, { signal, mode,
 * update })` – debounced, aborted when the query changes – and shows the groups it returns. `suggest()` fills the empty field, `recent` keeps the last
 * queries that led to a pick (default on), `modes` are other uses of the same field (app.search.open({ mode })), `min` the least characters
 * (default 2), `debounce` in ms (default 200).
 */
/** @typedef {{ key: string, title: string, lines: Child[], media: SearchMedia | null, icon: string | null, action: SearchAction | null, onPick: SearchItem['onPick'] | null, go: 'view' | 'sub' | 'detail' | null, label: string | null, stay: boolean, index: number, recent?: string }} SearchRow A hit as the list draws it, with its place in the arrow order (`index`). */
/** @typedef {{ id: string, label: string, note: string, rows: SearchRow[] }} SearchList One group of the drawn list. */

/** Least characters before run() is asked. */
export const SEARCH_MIN = 2;
/** The wait after a keystroke before run() is asked (ms). */
export const SEARCH_DEBOUNCE_MS = 200;
/** Recent queries kept. */
export const RECENT_MAX = 6;
/** Answers kept per (mode, query), and for how long (ms). */
export const CACHE_MAX = 30;
export const CACHE_TTL_MS = 60_000;

/**
 * The board's groups → the list to draw: groups without hits and without a note are dropped, hits without a title too; each hit gets its place in
 * the arrow order and a key (the board's, else group and position; a key twice keeps the first).
 * @param {SearchGroup[] | null | undefined} groups
 * @returns {{ groups: SearchList[], rows: SearchRow[] }}
 */
export function normalizeGroups(groups) {
  /** @type {SearchList[]} */
  const out = [];
  /** @type {SearchRow[]} */
  const rows = [];
  const seen = new Set();
  (Array.isArray(groups) ? groups : []).forEach((g, gi) => {
    if (!g || typeof g !== 'object') return;
    /** @type {SearchRow[]} */
    const list = [];
    (Array.isArray(g.items) ? g.items : []).forEach((it, i) => {
      if (!it || typeof it !== 'object' || it.title == null || String(it.title).trim() === '') return;
      const key = it.key != null && String(it.key) !== '' ? String(it.key) : `${g.id ?? gi}:${i}`;
      if (seen.has(key)) return;
      seen.add(key);
      /** @type {SearchRow} */
      const row = {
        key, title: String(it.title), lines: (Array.isArray(it.lines) ? it.lines : []).filter((l) => l != null && l !== false && l !== '').slice(0, 2),
        media: it.media && typeof it.media === 'object' ? it.media : null, icon: it.icon || null, action: it.action && it.action.icon && it.action.label ? it.action : null,
        onPick: typeof it.onPick === 'function' ? it.onPick : null, go: it.go === 'view' || it.go === 'sub' || it.go === 'detail' ? it.go : null,
        label: it.label || null, stay: !!it.stay, index: rows.length,
      };
      rows.push(row);
      list.push(row);
    });
    const note = g.note ? String(g.note) : '';
    if (!list.length && !note) return;
    out.push({ id: String(g.id ?? gi), label: g.label ? String(g.label) : '', note, rows: list });
  });
  return { groups: out, rows };
}

/**
 * The active row after an arrow key: Down from the field (-1) is the first row, Up from the first goes back to the field; the ends hold.
 * PageDown/PageUp move by more (dir ±5) and stop at the first or last row.
 * @param {number} act current (-1 = the field)
 * @param {number} n rows
 * @param {number} dir +1 down, -1 up
 * @returns {number}
 */
export function stepActive(act, n, dir) {
  if (n <= 0) return -1;
  if (act < 0) return dir > 0 ? Math.min(n - 1, dir - 1) : -1;
  const next = act + dir;
  if (next < 0) return dir < -1 ? 0 : -1;
  return Math.min(n - 1, next);
}

/**
 * Whether the query is long enough to ask run().
 * @param {string} q
 * @param {number} [min]
 */
export function wantsRun(q, min = SEARCH_MIN) {
  return String(q || '').trim().length >= Math.max(1, min);
}

/**
 * A query that led to a pick goes to the front of the recent list (once, compared without case and outer spaces), at most `max`.
 * @param {string[]} list
 * @param {string} q
 * @param {number} [max]
 * @returns {string[]}
 */
export function addRecent(list, q, max = RECENT_MAX) {
  const s = String(q || '').trim();
  const old = (Array.isArray(list) ? list : []).filter((x) => typeof x === 'string' && x.trim());
  if (!s) return old.slice(0, max);
  const k = s.toLocaleLowerCase();
  return [s, ...old.filter((x) => x.trim().toLocaleLowerCase() !== k)].slice(0, max);
}

/**
 * Stored recent queries (JSON text) → a clean list.
 * @param {string | null | undefined} text
 * @param {number} [max]
 * @returns {string[]}
 */
export function parseRecent(text, max = RECENT_MAX) {
  try {
    const v = JSON.parse(String(text || '[]'));
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).slice(0, max) : [];
  } catch { return []; }
}

/** The cache key of a query in a mode (case and outer spaces do not count). @param {string | null} mode @param {string} q */
export const cacheKey = (mode, q) => `${mode || ''}\u0000${String(q).trim().toLocaleLowerCase()}`;

/**
 * An answer from the cache: younger than `ttl`, else nothing (and it is dropped).
 * @template T
 * @param {Map<string, { at: number, value: T }>} cache
 * @param {string} key
 * @param {number} now
 * @param {number} [ttl]
 * @returns {T | undefined}
 */
export function cacheGet(cache, key, now, ttl = CACHE_TTL_MS) {
  const e = cache.get(key);
  if (!e) return undefined;
  if (now - e.at > ttl) { cache.delete(key); return undefined; }
  return e.value;
}

/**
 * Keep an answer; the oldest goes when there are more than `max`.
 * @template T
 * @param {Map<string, { at: number, value: T }>} cache
 * @param {string} key
 * @param {T} value
 * @param {number} now
 * @param {number} [max]
 */
export function cachePut(cache, key, value, now, max = CACHE_MAX) {
  cache.delete(key);
  cache.set(key, { at: now, value });
  while (cache.size > max) cache.delete(/** @type {string} */ (cache.keys().next().value));
}

/**
 * Whether a key press is the “/” that opens the search: no modifier but Shift, not typed into a field, not inside an open dialog.
 * @param {{ key: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean, defaultPrevented?: boolean, isComposing?: boolean }} e
 * @param {{ editable: boolean, dialog: boolean }} where whether the focused element is editable, whether a modal dialog is open
 */
export function isSearchKey(e, where) {
  return e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.defaultPrevented && !e.isComposing && !where.editable && !where.dialog;
}

/**
 * Initials of a name for a round picture without an image (“Ada Lovelace” → “AL”).
 * @param {string} name
 */
export function initialsOf(name) {
  const w = String(name || '').trim().split(/\s+/u).filter(Boolean);
  if (!w.length) return '';
  const first = [...w[0]][0] || '';
  const last = w.length > 1 ? [...w[w.length - 1]][0] || '' : '';
  return (first + last).toLocaleUpperCase();
}
