// @ts-check
// tarn · category colours (0.19): the pure part (no DOM) – the order of the twelve hues and the stable pick by position. tag() lives in primitives.js.
// Unit tests: tests/palette.test.mjs (also contrast and distance of the tokens).

/** @typedef {'blue' | 'orange' | 'purple' | 'green' | 'red' | 'teal' | 'pink' | 'yellow' | 'cyan' | 'lime' | 'brown' | 'magenta'} CategoryColor A category colour (token --tn-<name>, text --tn-<name>-text). */

/** The twelve category colours, most distinct first (0.19). A board gives each of its categories (trackers, hosts, projects) one of them, stably:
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

