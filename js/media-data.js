// @ts-check
// tarn · media cards, grid and rail without the DOM (js/media.js draws with them): the aspect ratios a card knows, how many columns a grid has,
// where the arrow keys move the focus in a grid, where the arrow buttons scroll a rail and whether a rail is at one of its ends.
// Unit tests in tests/media.test.mjs.

/** The aspect ratios of a card's picture: a cover or poster (2:3), a still or an episode (16:9), a portrait or a logo (1:1). */
export const MEDIA_RATIOS = /** @type {const} */ (['2:3', '16:9', '1:1']);
/** @typedef {typeof MEDIA_RATIOS[number]} MediaRatio */

/** Cards drawn at first and per step in a grid: about two screens of covers on a phone, one on a desktop; divisible by 2, 3, 4, 6 and 8, so the
 * last drawn row of a usual grid is full. Measured (tempo case media-filter-1000): 60 cards at once made the frame after a filter tap about twice as long. */
export const MEDIA_STEP = 24;

/**
 * A known aspect ratio; anything else is the cover format 2:3.
 * @param {unknown} r
 * @returns {MediaRatio}
 */
export function mediaRatio(r) {
  return /** @type {readonly unknown[]} */ (MEDIA_RATIOS).includes(r) ? /** @type {MediaRatio} */ (r) : '2:3';
}

/**
 * The picture of a card: a URL or `{ src, alt }`; no source (null, '', `{ src: null }`) is no picture.
 * @param {string | { src?: string | null, alt?: string | null } | null | undefined} image
 * @returns {{ src: string, alt: string } | null}
 */
export function mediaImage(image) {
  if (typeof image === 'string') return image ? { src: image, alt: '' } : null;
  if (!image || typeof image.src !== 'string' || !image.src) return null;
  return { src: image.src, alt: typeof image.alt === 'string' ? image.alt : '' };
}

/**
 * Number of columns of a grid: the items that start on the first item's line (their tops, in order).
 * @param {number[]} tops the top edge of the drawn items in order (the first row is enough)
 * @returns {number} at least 1
 */
export function gridColumns(tops) {
  if (!tops.length) return 1;
  let n = 1;
  while (n < tops.length && Math.abs(tops[n] - tops[0]) < 1) n++;
  return n;
}

/**
 * Where an arrow key moves the focus in a grid of `count` items with `cols` columns: Left/Right to the neighbour, Up/Down one row (Down in the
 * row above an incomplete last row lands on the last item), Home/End to the first/last item. null: the key does nothing here (an edge, another key).
 * @param {number} index the focused item
 * @param {string} key KeyboardEvent.key
 * @param {number} cols
 * @param {number} count
 * @returns {number | null}
 */
export function gridMove(index, key, cols, count) {
  const c = Math.max(1, cols | 0), n = Math.max(0, count | 0), i = index | 0;
  if (!n || i < 0 || i >= n) return null;
  /** @type {number | null} */
  let to = null;
  if (key === 'ArrowRight') to = i + 1;
  else if (key === 'ArrowLeft') to = i - 1;
  else if (key === 'ArrowDown') to = i + c < n ? i + c : Math.floor(i / c) < Math.floor((n - 1) / c) ? n - 1 : null;
  else if (key === 'ArrowUp') to = i - c;
  else if (key === 'Home') to = 0;
  else if (key === 'End') to = n - 1;
  return to == null || to < 0 || to >= n || to === i ? null : to;
}

/**
 * Where an arrow button scrolls a rail: about one visible width on, so that a card starts at the left edge (after the rail's inner padding
 * `pad`). Forward: the first card that is cut at the right edge comes to the left edge. Back: the first card that, aligned at the left edge,
 * still shows the card that starts the view now. Clamped to 0 … max.
 * @param {{ left: number, width: number, max: number, pad?: number, starts: number[] }} rail scrollLeft, clientWidth, scrollWidth - clientWidth,
 *   inner padding, the left edges of the cards in scroll coordinates (offsetLeft inside the rail), in order
 * @param {1 | -1} dir
 * @returns {number}
 */
export function railTarget({ left, width, max, pad = 0, starts }, dir) {
  const clamp = (/** @type {number} */ x) => Math.max(0, Math.min(max, Math.round(x)));
  if (!starts.length || width <= 0) return clamp(left + dir * width);
  const view = width - pad;            // room from the aligned start to the right edge
  if (dir > 0) {
    // the last card that starts inside the view: if it is cut, it leads the next page; if it ends exactly at the edge, the one after it
    const end = left + width;
    let i = -1;
    for (let k = 0; k < starts.length; k++) if (starts[k] < end - 1) i = k;
    const cut = i >= 0 && i + 1 < starts.length ? starts[i + 1] > end + 1 : true;
    const to = i < 0 ? 0 : cut && starts[i] - pad > left + 1 ? i : i + 1;
    return to >= starts.length ? clamp(max) : clamp(starts[to] - pad);
  }
  const first = starts.findIndex((s) => s - pad >= left - 1);   // the card that starts the view now
  const anchor = first < 0 ? left + pad : starts[first];
  const i = starts.findIndex((s) => anchor - s < view - 1);       // the earliest card that still lets the anchor card start inside the view
  return clamp(i < 0 || i >= first ? (first > 0 ? starts[first - 1] - pad : 0) : starts[i] - pad);
}

/**
 * Whether a rail stands at its start or end (the arrow in that direction has nothing to do), with 1 px tolerance for fractional scrolling.
 * @param {number} left scrollLeft
 * @param {number} width clientWidth
 * @param {number} scrollWidth
 * @returns {{ start: boolean, end: boolean }}
 */
export function railEnds(left, width, scrollWidth) {
  return { start: left <= 1, end: left + width >= scrollWidth - 1 };
}
