// @ts-check
// tarn · density: "compact" (default, the ops-console look) or "comfortable" (car touchscreen: larger type, more space,
// every interactive element ≥ 48 px, higher contrast). Only an attribute on <html>; the values live in css/tokens.css.
// The choice is stored as 'tn-density'; css/tokens.css and js/theme-init.js (classic script, before first paint) apply it.
// Per view (0.31): a view can be comfortable inside a compact page (ViewDef.density). The shell notes the shown view's density here and puts the
// attribute on that view's containers; overlays (sheet, menu, toast, tooltip, data card, popovers) take the density of the element they open from,
// else the shown view's (scopeDensity). The page's own choice always wins: a comfortable page stays comfortable everywhere, a view can only become
// more comfortable, never denser. Components never ask for the density; they only pass it on.
export const DENSITIES = ['compact', 'comfortable'];
const KEY = 'tn-density';

/** @returns {'compact' | 'comfortable'} the density in effect on this page */
export function getDensity() {
  return document.documentElement.getAttribute('data-density') === 'comfortable' ? 'comfortable' : 'compact';
}

/**
 * Set the density of the page. { persist: true } also stores the choice (read again by theme-init.js on the next load).
 * @param {'compact' | 'comfortable'} density
 * @param {{ persist?: boolean }} [o]
 */
export function setDensity(density, { persist = false } = {}) {
  if (!DENSITIES.includes(density)) throw new Error(`unknown density ${density} (${DENSITIES.join(' | ')})`);
  if (density === 'comfortable') document.documentElement.setAttribute('data-density', 'comfortable');
  else document.documentElement.removeAttribute('data-density');
  if (persist) { try { density === 'comfortable' ? localStorage.setItem(KEY, density) : localStorage.removeItem(KEY); } catch { /* storage blocked */ } }
}

/** @type {'compact' | 'comfortable'} */
let viewD = 'compact';

/**
 * The shell's note of the shown view's density (ViewDef.density); overlays opened without an element of their own take it. Not for boards.
 * @param {string | undefined | null} density
 */
export function setViewDensity(density) { viewD = density === 'comfortable' ? 'comfortable' : 'compact'; }

/** @returns {'compact' | 'comfortable'} the shown view's density as the shell noted it (the page's own density not included) */
export function viewDensity() { return viewD; }

/**
 * The density an element takes as an overlay or container: of the element it opens from (comfortable when that element sits in a comfortable
 * container), a density named outright, or (nothing given) the shown view's.
 * @param {Element | 'compact' | 'comfortable' | null} [from]
 * @returns {'compact' | 'comfortable'}
 */
export function densityFrom(from) {
  if (from === 'compact' || from === 'comfortable') return from;
  if (from && typeof from === 'object' && 'closest' in from) return from.closest('[data-density="comfortable"]') ? 'comfortable' : 'compact';
  return viewD;
}

/**
 * Give a container or an overlay the density it belongs to (see densityFrom): comfortable sets data-density on it; compact removes it, so the page's
 * own density applies (a comfortable page stays comfortable).
 * @param {Element} el
 * @param {Element | 'compact' | 'comfortable' | null} [from]
 * @returns {Element}
 */
export function scopeDensity(el, from) {
  if (densityFrom(from) === 'comfortable') el.setAttribute('data-density', 'comfortable');
  else el.removeAttribute('data-density');
  return el;
}

/**
 * Call `fn(density)` whenever the density of the page changes, whoever changes it (setDensity(), a board, the verify tools): an observer on <html>, no polling.
 * @param {(density: 'compact' | 'comfortable') => void} fn
 * @returns {() => void} stop watching
 */
export function watchDensity(fn) {
  const mo = new MutationObserver(() => fn(getDensity()));
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-density'] });
  return () => mo.disconnect();
}
