// @ts-check
// tarn · table: pure parts of the list mode (places of the columns, labels, sort choices). No DOM; unit tests tests/table.test.mjs.

/** @typedef {'title' | 'suffix' | 'value' | 'sub' | 'metric' | 'tags' | 'action' | 'hide'} ListPlace */

/**
 * Place of every column in list mode. Explicit `mobile` wins. Without it: the first column is the title; if no column is a `metric`,
 * the last right-aligned one is the value (the two-line list of 0.10); every other column goes into the sub line.
 * @template {{ mobile?: ListPlace, align?: 'right' }} C
 * @param {C[]} cols
 * @returns {ListPlace[]}
 */
export function listPlaces(cols) {
  /** @type {(ListPlace | undefined)[]} */
  const p = cols.map((c) => c.mobile);
  if (!p.includes('title') && p.length) p[0] ??= 'title';
  if (!p.includes('value') && !p.includes('metric')) {
    for (let i = p.length - 1; i >= 0; i--) if (cols[i].align === 'right' && !p[i]) { p[i] = 'value'; break; }
  }
  return p.map((x) => x ?? 'sub');
}

/**
 * The columns a wide table draws (0.43): every column except one with `wide: false` whose list place is drawn apart from its own cell (a chip,
 * a measurement, a sub-line value) – that one only the list row shows. Title, suffix, value and action are drawn in their own cell, so they stay.
 * @template {{ mobile?: ListPlace, wide?: boolean }} C
 * @param {C[]} cols columns with their list place already set
 * @returns {C[]}
 */
export function wideColumns(cols) {
  return cols.filter((c) => c.wide !== false || !(c.mobile === 'tags' || c.mobile === 'metric' || c.mobile === 'sub'));
}

/**
 * Does a cell carry its column label in list mode? `listLabel` wins; default: yes for a metric, no otherwise.
 * @param {{ listLabel?: boolean }} c
 * @param {ListPlace} place
 */
export function listLabelled(c, place) {
  return c.listLabel ?? place === 'metric';
}

/**
 * The sort choices offered in list mode (where the header is hidden): every sortable column with a label, in column order. A column with
 * `sortList: false` is left out (0.21: a column the phone filters instead of sorts, e.g. a status or a source; a wide table's header still sorts by it).
 * @param {{ key: string, label?: any, short?: string, sortable?: boolean, sortList?: boolean }[]} cols
 * @param {{ key: string, dir: 'asc' | 'desc' } | null | undefined} sort
 * @returns {{ key: string, label: any, checked: boolean }[]}
 */
export function sortChoices(cols, sort) {
  return cols.filter((c) => c.sortable !== false && c.sortList !== false && c.label != null && c.label !== '')
    .map((c) => ({ key: c.key, label: c.label, checked: sort?.key === c.key }));
}

/**
 * The direction a column starts in: `firstDir` wins; otherwise descending for numbers (right-aligned), ascending for text.
 * @param {{ align?: string, firstDir?: 'asc' | 'desc' }} c
 * @returns {'asc' | 'desc'}
 */
export function firstDir(c) {
  return c.firstDir ?? (c.align === 'right' ? 'desc' : 'asc');
}
/**
 * The next sort after choosing column `key`: the same column flips the direction, another starts in its first direction (firstDir).
 * @param {{ key: string, dir: 'asc' | 'desc' } | null | undefined} sort
 * @param {{ key: string, align?: string, firstDir?: 'asc' | 'desc' }} c
 * @returns {{ key: string, dir: 'asc' | 'desc' }}
 */
export function nextSort(sort, c) {
  return sort && sort.key === c.key ? { key: c.key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: firstDir(c) };
}
/**
 * The phone's sort menu picks a column only (round 11): the current one keeps its direction, another starts in its default direction
 * (numbers right-aligned: descending). The direction has its own button (flipSort).
 * @param {{ key: string, dir: 'asc' | 'desc' } | null} sort @param {{ key: string, align?: string }} c
 * @returns {{ key: string, dir: 'asc' | 'desc' }}
 */
export function pickSort(sort, c) {
  return sort && sort.key === c.key ? sort : { key: c.key, dir: firstDir(c) };
}

/**
 * Live order (table({ order: 'keep' })): rows that were already shown keep their place, so a live update does not make rows jump while their values
 * overtake each other. `sorted` is the new set of rows in sort order; `prev` the keys in the order shown so far. Rows that are gone drop out; a new row
 * goes in front of the next already shown row that follows it in `sorted` (at the end if there is none). Without `prev` the order is `sorted`.
 * @template T
 * @param {(string | number | null | undefined)[] | null | undefined} prev
 * @param {T[]} sorted
 * @param {(row: T) => string | number | null | undefined} keyOf
 * @returns {T[]}
 */
export function keepOrder(prev, sorted, keyOf) {
  if (!prev || !prev.length) return sorted.slice();
  const place = new Map(prev.map((k, i) => [k, i]));
  const old = sorted.filter((r) => place.has(keyOf(r))).sort((a, b) => /** @type {number} */ (place.get(keyOf(a))) - /** @type {number} */ (place.get(keyOf(b))));
  if (old.length === sorted.length) return old;
  /** @type {Map<T, T[]>} new rows waiting in front of an old row */
  const before = new Map();
  /** @type {T[]} */ const tail = [];
  /** @type {T[]} */ let waiting = [];
  for (const r of sorted) {
    if (place.has(keyOf(r))) { if (waiting.length) { before.set(r, waiting); waiting = []; } }
    else waiting.push(r);
  }
  tail.push(...waiting);
  return [...old.flatMap((r) => [...(before.get(r) || []), r]), ...tail];
}
/** @param {{ key: string, dir: 'asc' | 'desc' }} sort @returns {{ key: string, dir: 'asc' | 'desc' }} */
export function flipSort(sort) {
  return { key: sort.key, dir: sort.dir === 'asc' ? 'desc' : 'asc' };
}

const ROW_CONTROLS = 'button, a[href], input, select, textarea, label, [role="button"], [role="switch"], [role="checkbox"]';

/**
 * Should a click or key on `target` inside a row open the row? Not when it lands on a control inside the row (a toggle, a link, a field).
 * `path` (the event's composedPath(), 0.25): the elements the event passed on its way up, as they were when it was dispatched. A toggle that swaps
 * its icon on click (`iconButton({ iconPressed })`) detaches the clicked svg before the click reaches the row; `closest()` from the detached svg
 * finds no button, and a mouse click on the eye opened the row's detail (found by: board, UI validator 29.11., desktop Host-Dienste).
 * @param {{ closest?: (sel: string) => any } | null} target
 * @param {any} row
 * @param {Array<{ matches?: (sel: string) => boolean }>} [path]
 */
export function opensRow(target, row, path) {
  if (path?.length) {
    for (const el of path) {
      if (el === row) return true;
      if (el?.matches?.(ROW_CONTROLS)) return false;
    }
  }
  const hit = target?.closest?.(ROW_CONTROLS);
  return !hit || hit === row;
}

/** At most this many measurements stand side by side in list mode. */
export const METRIC_COLS_MAX = 6;

/**
 * Layout of the measurement grid in list mode – one template for the whole list, so the same measurement stands at the same x in every row.
 * `needs[i]` is the width measurement i needs in this list (its label + its widest value, measured). The most cells per line that fit `avail`
 * win, each track as wide as the widest measurement that lands in it; the lines are then balanced (five where four fit → 3 + 2, not 4 + 1).
 * `tracks` are the needs per track: as `fr` shares they spread spare room evenly and keep every cell at least as wide as it needs.
 * Nothing fits even one per line: one per line (a value wraps at its spaces).
 * @param {number[]} needs px per measurement, in column order
 * @param {number} avail width of the measurement line (px)
 * @param {number} gap column gap (px)
 * @returns {{ cols: number, tracks: number[] }}
 */
export function metricLayout(needs, avail, gap) {
  const n = needs.length;
  /** @param {number} k */
  const tracksOf = (k) => Array.from({ length: k }, (_, j) => Math.max(1, ...needs.filter((_, i) => i % k === j)));
  /** @param {number} k */
  const fits = (k) => tracksOf(k).reduce((a, b) => a + b, 0) + (k - 1) * gap <= avail;
  let k = Math.min(n, METRIC_COLS_MAX);
  while (k > 1 && !fits(k)) k--;
  if (k > 1) {
    const even = Math.ceil(n / Math.ceil(n / k));
    if (even < k && fits(even)) k = even;
  }
  k = Math.max(1, k);
  return { cols: k, tracks: tracksOf(k) };
}

/** The CSS grid template for a layout: fr shares by need, never narrower than 0 (a long value moves below its label, it does not push the others). */
export function metricTemplate(tracks) {
  return tracks.map((w) => `minmax(0, ${Math.round(w)}fr)`).join(' ');
}

/** Share of the rows whose value fits beside its label on one line; a longer one (an outlier such as “1 min 35 s” among “3 d”) moves below its label, in its own cell. */
export const METRIC_FIT_SHARE = 0.8;

/**
 * Width one measurement needs in a list: its label plus the value width that METRIC_FIT_SHARE of the rows reach (with five rows: the second widest),
 * and never less than the longest unbreakable piece of any of its values (`piece`, e.g. “1,287”): a value is never cut and a number never broken.
 * @param {number} label px of the label (the same in every row)
 * @param {number[]} values px of the value in every drawn row (one line)
 * @param {number} inner gap between label and value (px)
 * @param {number} [piece] px of the longest unbreakable piece of any value (min-content)
 * @param {number} [blank] px of the widest placeholder (“–”, 0.19): placeholders do not count among `values` – in a list where most rows have no
 *   rate a dash is not the width a real rate needs (the real ones moved below their label) – but label + dash always fit on one line
 */
export function metricNeed(label, values, inner, piece = 0, blank = 0) {
  const least = blank > 0 ? label + inner + blank : 0;
  if (!values.length) return Math.ceil(Math.max(label, piece, least));
  const v = [...values].sort((a, b) => a - b);
  return Math.ceil(Math.max(label + inner + v[Math.min(v.length - 1, Math.floor(METRIC_FIT_SHARE * (v.length - 1)))], piece, least));
}

/** A value that stands for “no value” in a measurement cell (empty or a dash): it does not count for the width of real values (0.19). */
export const isBlankValue = (/** @type {string | null | undefined} */ text) => { const x = (text || '').trim(); return !x || x === '–' || x === '-'; };

/**
 * whenSorted (0.22): the column whose value a list row shows in its sub line because the list is sorted by it – only a column the row does not show
 * anyway (`mobile: 'hide'` or `hidden`), only while it is the sort. null otherwise (sorted by a shown column, no sort, column without whenSorted).
 * @template {{ key: string, whenSorted?: boolean, hidden?: boolean, mobile?: string }} C
 * @param {C[]} columns all columns with their list places
 * @param {{ key: string } | null | undefined} sort
 * @returns {C | null}
 */
export function sortedShown(columns, sort) {
  if (!sort) return null;
  const c = (columns || []).find((x) => x.key === sort.key);
  return c && c.whenSorted && (c.hidden || c.mobile === 'hide') ? c : null;
}

/**
 * The width a line of parts needs at least: their widths, the gaps between them and the padding of the line (the wide line of tableHead, 0.28).
 * Parts without width (hidden) do not count, and neither does their gap.
 * @param {number[]} widths
 * @param {number} [gap]
 * @param {number} [pad] left + right padding
 * @returns {number}
 */
export function headNeed(widths, gap = 0, pad = 0) {
  const w = widths.filter((x) => x > 0);
  return Math.ceil(w.reduce((a, b) => a + b, 0) + gap * Math.max(0, w.length - 1) + pad);
}
