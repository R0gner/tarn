// @ts-check
// tarn · place an anchored overlay horizontally, pure functions (no DOM): an overlay that hangs on a button stays in the layout area the button
// stands in (the main column with its toolbar, the sidebar, the inspector, an open sheet) instead of running over the sidebar.
// js/overlay.js measures and draws with them; unit tests in tests/overlay.test.mjs.

/** @typedef {{ left: number, right: number }} Span a horizontal span (edge positions in px) */

/**
 * The x of an anchored overlay. `align` is the preferred edge: 'start' begins at the anchor's left edge (the default), 'end' closes with its
 * right edge, 'center' is centred on it. The other edge is the fallback when the preferred one has no room in `bounds`; when neither fits the
 * overlay is pushed into the area with a 4 px margin. An overlay wider than its area goes to the viewport instead (`view`), a 4 px margin, as
 * anchored overlays did before there were areas.
 * @param {{ anchor: Span, width: number, bounds: Span, align?: 'start' | 'center' | 'end', view?: number, margin?: number }} o
 * @returns {number}
 */
export function overlayX({ anchor, width, bounds, align = 'start', view = bounds.right, margin = 4 }) {
  const w = Math.max(0, width);
  const start = anchor.left;
  const end = anchor.right - w;
  const center = anchor.left + (anchor.right - anchor.left) / 2 - w / 2;
  /** @param {number} x */
  const inside = (x) => x >= bounds.left && x + w <= bounds.right;
  const order = align === 'end' ? [end, start] : align === 'center' ? [center] : [start, end];
  for (const x of order) if (inside(x)) return Math.round(x);
  const base = align === 'end' ? end : align === 'center' ? center : start;
  if (w > bounds.right - bounds.left) {
    return Math.round(Math.max(margin, Math.min(view - w - margin, base)));
  }
  const lo = bounds.left + margin, hi = bounds.right - w - margin;
  if (lo > hi) return Math.round(bounds.left + (bounds.right - bounds.left - w) / 2);
  return Math.round(Math.min(hi, Math.max(lo, base)));
}
