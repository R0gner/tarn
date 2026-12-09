// @ts-check
// tarn · Overlay layer for menu, toast, tooltip and data card.
//
// Problem: A modal sheet (dialog.showModal) sits in the top layer and makes everything outside inert. A menu attached to
// <body> would lie underneath and be unusable; inside the transformed sheet, position: fixed would also
// be relative to the sheet instead of the viewport.
// Solution: overlays are attached to the topmost open modal dialog (otherwise to body) and are lifted into the
// top layer themselves via the Popover API (popover="manual"). That puts them above the sheet, not inert, and
// relative to the viewport. Without the Popover API it stays with position: fixed on the host.
import { scopeDensity } from './density.js';
import { edgeBlocked } from './swipe-data.js';
import { overlayX } from './overlay-data.js';

const POPOVER = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

/* ---- Scroll lock (0.46) ---- */
/* While an overlay that takes input is open (menu, filter popover, combobox list, board switcher, info popover, sheet) the page behind it does
   not scroll. The sheet kept this alone up to 0.43 (js/sheet.js); it lives here because it belongs to the overlay layer and the core may not
   import the shell. Counted: several can hold the page at once (a menu inside a sheet), it is released with the last one. */
let holds = 0;
const HOLD_OPTS = /** @type {AddEventListenerOptions} */ ({ capture: true, passive: false });
/**
 * Hold the page while an overlay that takes input is open: `html.tn-locked` (css/base.css) takes the root's scroll away – `scrollbar-gutter:
 * stable` keeps the layout still – and a one-finger move is cancelled unless it scrolls a box that can still scroll that way (the sheet's
 * content, a long list in a popover). Counted; the returned release is safe to call more than once.
 * @returns {() => void}
 */
export function holdScroll() {
  holds++;
  document.documentElement.classList.add('tn-locked');
  if (holds === 1) {
    document.addEventListener('touchstart', touchFrom, { capture: true, passive: true });
    document.addEventListener('touchmove', holdPage, HOLD_OPTS);
  }
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holds = Math.max(0, holds - 1);
    if (holds > 0) return;
    document.documentElement.classList.remove('tn-locked');
    document.removeEventListener('touchstart', touchFrom, true);
    document.removeEventListener('touchmove', holdPage, HOLD_OPTS);
  };
}
let tx = 0, ty = 0;
/** @param {TouchEvent} e */
function touchFrom(e) { if (e.touches.length === 1) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; } }
/** @param {TouchEvent} e */
function holdPage(e) {
  if (!e.cancelable || e.touches.length !== 1) return;   // two fingers: zoom stays the browser's
  const x = e.touches[0].clientX, y = e.touches[0].clientY;
  const dx = x - tx, dy = y - ty;
  tx = x; ty = y;
  if (!dx && !dy) return;
  const sideways = Math.abs(dx) > Math.abs(dy);
  for (let el = /** @type {Element | null} */ (e.target instanceof Element ? e.target : null); el && el !== document.documentElement && el !== document.body; el = el.parentElement) {
    const st = getComputedStyle(el);
    const ov = sideways ? st.overflowX : st.overflowY;
    if (ov !== 'auto' && ov !== 'scroll') continue;
    const blocked = sideways ? edgeBlocked(el.scrollLeft, el.scrollWidth, el.clientWidth, dx) : edgeBlocked(el.scrollTop, el.scrollHeight, el.clientHeight, dy);
    if (!blocked) return;   // this box scrolls itself; its overscroll-behavior keeps the rest
  }
  e.preventDefault();
}

/**
 * Topmost open modal dialog, otherwise document.body.
 * @returns {HTMLElement}
 */
export function overlayHost() {
  /* a dialog that is closing still sits in the top layer for the length of its animation; an overlay shown in it would disappear with it
     (a toast of a menu item while the menu sheet closes) – it gets the dialog below, or the body */
  const open = document.querySelectorAll('dialog[open]:modal:not([data-closing])');
  return /** @type {HTMLElement} */ (open[open.length - 1] || document.body);
}

/**
 * Show an overlay: attach it to the host (if needed) and lift it into the top layer. Takes effect in the same frame.
 * `from`: the element it opens from (menu button, hovered cell); the overlay takes that element's density, without one the shown view's (0.31,
 * density per view: a menu from a comfortable view is comfortable, one from the sidebar stays compact).
 * @param {HTMLElement} el
 * @param {HTMLElement} [host]
 * @param {Element | null} [from]
 */
export function showOverlay(el, host = overlayHost(), from = null) {
  scopeDensity(el, from);
  if (el.parentNode !== host) host.append(el);
  el.hidden = false;
  if (!POPOVER) return el;
  if (!el.hasAttribute('popover')) el.setAttribute('popover', 'manual');
  if (!el.matches(':popover-open')) el.showPopover();
  return el;
}

/**
 * Hide an overlay (stays in the DOM).
 * @param {HTMLElement} el
 */
export function hideOverlay(el) {
  if (POPOVER && el.matches(':popover-open')) el.hidePopover();
  el.hidden = true;
  return el;
}

/**
 * Remove an overlay.
 * @param {HTMLElement} el
 */
export function removeOverlay(el) {
  if (POPOVER && el.isConnected && el.matches(':popover-open')) el.hidePopover();
  el.remove();
}

/**
 * Width of the box overlays are kept inside: the viewport without the scrollbar and without a reserved scrollbar gutter. `html {
 * scrollbar-gutter: stable }` (css/base.css) reserves the gutter while the page does not scroll; documentElement.clientWidth then still counts it,
 * the page is laid out without it and the gutter paints over whatever reaches into it. The root's own box is the laid-out width.
 * @returns {number}
 */
export function viewWidth() {
  const d = document.documentElement, w = d.getBoundingClientRect().width;
  return w > 0 ? Math.min(d.clientWidth, Math.floor(w)) : d.clientWidth;
}

/** @typedef {{ side?: 'below' | 'above', align?: 'start' | 'center' | 'end', gap?: number, fit?: 'flip' | 'clamp', within?: Element | null }} PlaceOptions */
/**
 * The horizontal area an anchored overlay belongs to: the layout area its anchor stands in – the main column (with the toolbar), the sidebar, the
 * inspector, an open sheet or dialog – cut with the viewport. A page without the shell keeps the viewport.
 * @param {Element} anchor
 * @returns {{ left: number, right: number }}
 */
export function overlayBounds(anchor) {
  const vw = viewWidth();
  const region = anchor.closest('dialog, .tn-sidebar, .tn-inspector, .tn-main');
  if (!region) return { left: 0, right: vw };
  const r = region.getBoundingClientRect();
  return { left: Math.max(0, r.left), right: Math.min(vw, r.right) };
}

/**
 * The one placement of every anchored overlay (tooltip, data card, menu, info popover, combobox list, board switcher): at the anchor, kept 4 px
 * inside viewWidth() and the viewport height. side 'below' (default) flips above when there is no room below and room above (fit 'flip') or is
 * pushed up into the viewport (fit 'clamp'); side 'above' goes below when there is no room above.
 * `align` is the preferred edge (start: the anchor's left edge, end: its right edge, center). With `within` (the anchor) the overlay stays in the
 * area the anchor stands in – a menu of a button in the main column never runs over the sidebar; only an overlay wider than that area goes to the
 * viewport. See overlayX() in js/overlay-data.js.
 * @param {HTMLElement} el
 * @param {DOMRect} r anchor rect
 * @param {PlaceOptions} [o]
 */
export function placeOverlay(el, r, { side = 'below', align = 'start', gap = 4, fit = 'flip', within = null } = {}) {
  const vw = viewWidth(), vh = window.innerHeight;
  const w = el.offsetWidth, ht = el.offsetHeight;
  const bounds = within ? overlayBounds(within) : { left: 0, right: vw };
  const x = overlayX({ anchor: { left: r.left, right: r.right }, width: w, bounds, align, view: vw });
  let y;
  if (side === 'above') { y = r.top - ht - gap; if (y < 4) y = r.bottom + gap; }
  else {
    y = r.bottom + gap;
    if (y + ht > vh - 4) { if (fit === 'clamp') y = Math.max(4, vh - 4 - ht); else if (r.top - ht - gap > 4) y = r.top - ht - gap; }
  }
  el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

/**
 * Position of a card/tooltip at the anchor: above, centered, kept inside the viewport; below if there is no room.
 * @param {HTMLElement} el
 * @param {DOMRect} anchorRect
 * @param {number} [gap]
 */
export function placeAbove(el, anchorRect, gap = 6) { placeOverlay(el, anchorRect, { side: 'above', align: 'center', gap }); }
