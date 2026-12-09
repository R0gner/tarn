// @ts-check
// tarn · category colours (0.19): the pure part (no DOM) – the order of the twelve hues, the stable pick by position, by key (0.39) and a board's
// palette (0.39: fixed colours, an order, the key's hash for the rest). tag() lives in primitives.js.
// Unit tests: tests/palette.test.mjs (also contrast and distance of the tokens).

/** @typedef {'blue' | 'orange' | 'purple' | 'green' | 'red' | 'teal' | 'pink' | 'yellow' | 'cyan' | 'lime' | 'brown' | 'magenta'} CategoryColor A category colour (token --tn-<name>, text --tn-<name>-text). */

/** The twelve category colours, most distinct first (0.19). A board gives each of its categories (a source, a host, a project) one of them, stably:
 * by a fixed order of its own (e.g. the sorted ids) → `categoryColor(i)`, or by name. They carry no status – a category is always named as well. */
export const CATEGORY_COLORS = /** @type {readonly CategoryColor[]} */ (Object.freeze(['blue', 'orange', 'purple', 'green', 'red', 'teal', 'pink', 'yellow', 'cyan', 'lime', 'brown', 'magenta']));

/**
 * The category colour for position i (0, 1, 2 …); from the 13th on the colours repeat. Not a hash: the board chooses the order, so it stays stable.
 * @param {number} i
 * @returns {CategoryColor}
 */
export function categoryColor(i) {
  const n = CATEGORY_COLORS.length;
  return CATEGORY_COLORS[((Math.trunc(Number(i)) || 0) % n + n) % n];
}


/**
 * The category colour of a key (0.39): a stable hash (FNV-1a) of the key's text, the same colour for the same key on every view, in every session and
 * on every board. For a category the board has not listed (a new source, a host that appeared); a board that knows its categories fixes them with
 * categoryPalette({ fixed, order }) – a hash can give two keys the same colour.
 * @param {string | number | null | undefined} key
 * @returns {CategoryColor}
 */
export function categoryColorFor(key) {
  const s = String(key ?? '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return CATEGORY_COLORS[(h >>> 0) % CATEGORY_COLORS.length];
}

/** @typedef {{ fixed?: Readonly<Record<string, CategoryColor | number>>, order?: readonly (string | number)[] }} CategoryPaletteOptions fixed: key → colour name or position (wins);
 * order: the board's own order of its keys (position i → categoryColor(i)); every other key → categoryColorFor(key). */
/** @typedef {(key: string | number | null | undefined) => CategoryColor} CategoryPalette */

/**
 * A board's colour per key (0.39), one source for every view: `const colorOf = categoryPalette({ fixed: { archive: 'brown' }, order: sourceIds })`, then
 * `tag(name, { color: colorOf(id) })` in rows, chips and table cells and `color: colorOf(id)` on the chart series of the same category. Order of the
 * rules: `fixed` (a colour name, or a position into CATEGORY_COLORS; an unknown name is ignored) → position in `order` → the key's hash
 * (categoryColorFor). Keys are compared as text.
 * @param {CategoryPaletteOptions} [o]
 * @returns {CategoryPalette}
 */
export function categoryPalette({ fixed = {}, order = [] } = {}) {
  const names = /** @type {readonly string[]} */ (CATEGORY_COLORS);
  /** @type {Map<string, CategoryColor>} */
  const map = new Map();
  order.forEach((k, i) => { if (!map.has(String(k))) map.set(String(k), categoryColor(i)); });
  for (const [k, v] of Object.entries(fixed)) {
    if (typeof v === 'number') map.set(k, categoryColor(v));
    else if (names.includes(v)) map.set(k, v);
  }
  return (key) => map.get(String(key ?? '')) ?? categoryColorFor(key);
}
