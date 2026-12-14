// @ts-check
// tarn · shell widgets: log, toast, usageBar, menu (overlay-based or data-driven parts that boards use; the core controls are in controls.js).
import './locales/shell.js';   // shell texts
import { h, cls, nextId, tokenMs } from './dom.js';
import { icon } from './icons.js';
import { fmtBytes, fmtPct, fmtTime, fmtWhen } from './format.js';
import { overlayHost, showOverlay, removeOverlay, placeOverlay, holdScroll } from './overlay.js';
import { openSheet, PHONE } from './sheet.js';
import { menuTitle } from './actions-data.js';
import { dataCard } from './datacard.js';
import { tipRow } from './charts/base.js';
import { progress, hideTooltip } from './controls.js';
import { STATUS_TEXT } from './primitives.js';
import { t } from './i18n.js';

/** @typedef {import('./dom.js').Child} Child */
/** @typedef {import('./primitives.js').Status} Status */
/** @typedef {{ t?: number | null, level?: 'info' | 'warn' | 'bad' | 'ok' | 'debug', text?: Child, src?: string }} LogEntry t = epoch milliseconds. */
/** @typedef {{ max?: number, wrap?: boolean, newestFirst?: boolean, empty?: string, time?: 'auto' | 'time' }} LogOptions */
/** @typedef {{ tone?: Status, action?: { label: string, onClick?: () => void }, duration?: number }} ToastOptions duration 0 = stays until closed. */
/** @typedef {{ value: number, label: string, color?: string }} UsageSegment */
/** @typedef {{ label: Child, value?: number, tone?: Status }} UsageRest The free track of the bar as one more legend entry: value defaults to total − sum of the segments; a negative rest is shown with a true minus sign. tone colours the value and adds its status text for screen readers. */
/** @typedef {{ used: number, total: number, label?: Child, format?: (n: number) => string, warnAt?: number, badAt?: number, sub?: Child, segments?: UsageSegment[], head?: boolean, legend?: boolean, rest?: UsageRest }} UsageBarOptions head: false drops the head row (label left, “x of y · pct” right) where the surrounding tile already shows both – the label still names the bar for screen readers. legend: true (segments only) lists swatch, label and value under the bar. rest: the free track as the last legend entry (legend and segments only). */
/** @typedef {{ label: string, hint?: string, icon?: string, onClick?: () => void, danger?: boolean, disabled?: boolean, checked?: boolean }} MenuItem */
/** @typedef {{ align?: 'start' | 'end', label?: string }} MenuOptions align: the preferred edge (start, the default: the anchor's left edge) */

/**
 * Event list (monospace). log(entries, { max = 200, wrap = false, newestFirst = true, empty })
 * entries: [{ t, level?: 'info'|'warn'|'bad'|'ok'|'debug', text, src? }]
 * @param {LogEntry[]} [entries]
 * @param {LogOptions} [o]
 * @returns {HTMLElement}
 */
export function log(entries = [], { max = 200, wrap = false, newestFirst = true, empty: emptyText, time = 'auto' } = {}) {
  const list = [...entries].sort((x, y) => (newestFirst ? /** @type {number} */ (y.t) - /** @type {number} */ (x.t) : /** @type {number} */ (x.t) - /** @type {number} */ (y.t))).slice(0, max);
  if (!list.length) return h('div', { class: 'tn-log tn-log-empty' }, emptyText ?? t('common.noEntries'));
  const tf = time === 'time' ? fmtTime : fmtWhen;
  return h('div', { class: cls('tn-log', wrap && 'tn-log-wrap'), role: 'log' }, list.map((e) => h('div', { class: cls('tn-log-line', e.level && `tn-log-${e.level}`) },
    h('span', { class: 'tn-log-t' }, e.t != null ? tf(e.t) : ''),
    h('span', { class: 'tn-log-lv' }, LEVEL[e.level] || ''),
    e.src && h('span', { class: 'tn-log-src' }, e.src),
    h('span', { class: 'tn-log-msg' }, e.text))));
}
const LEVEL = { bad: 'ERR', warn: 'WRN', info: 'INF', ok: 'OK', debug: 'DBG' };

/* ---- Toast ---- */
/** @type {HTMLElement | null} */
let toastRegion = null;
/**
 * Short feedback at the bottom (phone: above the safe area). toast('Saved', { tone: 'ok', action: { label, onClick }, duration = 4000 })
 * Returns a close() function. At most 3 at a time. Visible immediately, no animation; sits above open
 * sheets (overlay layer, see overlay.js).
 * @param {Child} text
 * @param {ToastOptions} [o]
 * @returns {() => void}
 */
export function toast(text, { tone = 'info', action, duration = 4000 } = {}) {
  const host = overlayHost();
  if (!toastRegion?.isConnected || toastRegion.parentNode !== host) toastRegion = h('div', { class: 'tn-toasts', role: 'status', 'aria-live': 'polite' });
  const region = /** @type {HTMLElement} */ (toastRegion);
  const ic = /** @type {Record<string, string>} */ ({ ok: 'check', bad: 'alert', warn: 'alert', info: 'info' })[tone] || 'info';
  const close = () => { clearTimeout(timer); el.remove(); };
  const el = h('div', { class: `tn-toast tn-toast-${tone}` }, h('span', { class: `tn-toast-ic tn-t-${tone}` }, icon(ic)), h('span', { class: 'tn-toast-text' }, text),
    action && h('button', { class: 'tn-toast-act', type: 'button', onclick: () => { action.onClick?.(); close(); } }, action.label),
    h('button', { class: 'tn-toast-x', type: 'button', 'aria-label': t('common.close'), onclick: close }, icon('x', { size: 14 })));
  region.append(el);
  showOverlay(region, host);
  while (region.children.length > 3) region.firstElementChild?.remove();
  let timer = duration ? setTimeout(close, duration) : 0;
  el.addEventListener('pointerenter', () => clearTimeout(timer));
  el.addEventListener('pointerleave', () => { if (duration) timer = setTimeout(close, duration / 2); });
  return close;
}

/* ---- Usage bar ---- */
/** Default segment colours when a segment brings none (same order as the bar). */
const SEG_COLORS = ['blue', 'purple', 'orange', 'green', 'pink'];

/** One legend entry for the free track: swatch in the free colour, label, value (true minus for a negative rest) and, with a tone, its status text. */
function restEntry(/** @type {UsageRest} */ rest, /** @type {number} */ value, /** @type {(n: number) => string} */ format) {
  const shown = value < 0 ? `\u2212${format(Math.abs(value))}` : format(value);
  return h('span', { class: 'tn-legend-item tn-legend-rest' },
    h('span', { class: 'tn-tip-sw tn-usage-rest-sw' }), h('span', { class: 'tn-legend-name' }, rest.label),
    h('span', { class: cls('tn-legend-val tn-num', rest.tone && `tn-t-${rest.tone}`) }, shown),
    rest.tone && h('span', { class: 'tn-sr' }, STATUS_TEXT[rest.tone]));
}

/**
 * Usage bar with thresholds. usageBar({ used, total, label, format = fmtBytes, warnAt = .8, badAt = .9, sub? })
 * Tone follows from the thresholds; text on the right “412 GB of 1 TB · 40 %”.
 * head: false leaves that row away (the tile above already shows label and value); the label then names the bar for screen readers.
 * legend: true (with segments) lists each segment's swatch, label and value under the bar.
 * rest: { label, value?, tone? } adds the free track (total − segments, or the given value) as the last legend entry.
 * @param {UsageBarOptions} o
 * @returns {HTMLElement}
 */
export function usageBar({ used, total, label, format = fmtBytes, warnAt = 0.8, badAt = 0.9, sub, segments, head = true, legend = false, rest }) {
  const r = total ? used / total : 0;
  const tone = r >= badAt ? 'bad' : r >= warnAt ? 'warn' : 'ok';
  const segColor = (/** @type {UsageSegment} */ sg, /** @type {number} */ i) => sg.color || SEG_COLORS[i % SEG_COLORS.length];
  const fill = segments
    ? h('div', { class: 'tn-progress tn-usage-multi' }, segments.map((sg, i) => dataCard(
      h('span', { class: `tn-usage-seg tn-c-${segColor(sg, i)}`, style: { width: `${Math.max(0, (sg.value / total) * 100).toFixed(2)}%` } }),
      () => tipRow(segColor(sg, i), sg.label, format(sg.value), i))))
    : progress({ value: r, tone });
  const restItem = rest && legend && segments
    ? restEntry(rest, rest.value ?? total - segments.reduce((n, sg) => n + sg.value, 0), format)
    : null;
  const lg = legend && segments
    ? h('div', { class: 'tn-legend' }, [...segments.map((sg, i) => sg.value > 0
      ? h('span', { class: 'tn-legend-item' }, h('span', { class: `tn-tip-sw tn-c-${segColor(sg, i)}` }), h('span', { class: 'tn-legend-name' }, sg.label), h('span', { class: 'tn-legend-val tn-num' }, format(sg.value)))
      : null), restItem])
    : null;
  const plain = typeof label === 'string' || typeof label === 'number' ? String(label) : null;
  const srLabel = !head && label != null && !plain;
  const labelId = srLabel ? nextId('tn-usage') : undefined;
  const a11y = head || label == null ? {} : plain ? { role: 'group', 'aria-label': plain } : { role: 'group', 'aria-labelledby': labelId };
  return h('div', { class: 'tn-usage', ...a11y },
    head && h('div', { class: 'tn-progress-head' },
      h('span', { class: 'tn-usage-label tn-ellipsis' }, label),
      h('span', { class: 'tn-usage-val tn-num' }, t('usage.of', { used: format(used), total: format(total) }), h('span', { class: cls('tn-usage-pct', tone !== 'ok' && `tn-t-${tone}`) }, ` · ${fmtPct(r, 0)}`))),
    srLabel && h('span', { class: 'tn-sr', id: labelId }, label),
    fill, lg, sub && h('div', { class: 'tn-usage-sub' }, sub));
}

/* ---- Menu ---- */
/** The chevron-down icon, found by its path (a trigger may bring its own through `iconAfter`). */
const CHEVRON = 'svg path[d="m6 9 6 6 6-6"]';

/** How long after a touch that closed a menu its click is eaten (ms; not an animation). */
const SWALLOW_MS = 600;
/** Eat the one click that follows a touch which closed a menu (capture phase, at most SWALLOW_MS). */
export function swallowClick() {
  const eat = (/** @type {Event} */ e) => { e.preventDefault(); e.stopPropagation(); done(); };
  const done = () => { document.removeEventListener('click', eat, true); clearTimeout(timer); };
  const timer = setTimeout(done, SWALLOW_MS);
  document.addEventListener('click', eat, true);
}

/** @typedef {{ b: HTMLButtonElement, it: MenuItem }} MenuRow */

/**
 * Menu on a button. menu(anchor, items, { align = 'start', label }). From 700 px a dropdown; below that a bottom sheet (the same entries as a list,
 * titled with `label` or the anchor's name) – the reason of a disabled entry (`hint`) then has a line of its own and wraps instead of squeezing
 * the label. A text button as anchor carries one symbol only: it gets the chevron (chevron-down) and an icon it brought goes (icon-only triggers
 * like “more” stay as they are).
 * items: [{ label, icon?, onClick, danger?, disabled?, hint?, checked? } | '-' (separator)]; a disabled item stays in the menu, reachable and read
 * by assistive tech (aria-disabled), and shows its reason as `hint` on its own line under the label (dashboard-guidelines rule 11; 0.42)
 * Opens on click on anchor (visible immediately, focus in the menu); arrow keys, Esc (closes the menu first),
 * a click outside (on touch it only closes, the tap does not reach what lies below) and a real width change close it – not the address bar sliding in/out (only the height changes).
 * Sits above open sheets (overlay layer). Returns anchor.
 * @template {HTMLElement} T
 * @param {T} anchor
 * @param {Array<MenuItem | '-'> | (() => Array<MenuItem | '-'>)} items
 * @param {MenuOptions} [o]
 * @returns {T}
 */
export function menu(anchor, items, { align = 'start', label } = {}) {
  const mid = nextId('menu');
  /* a trigger with text reads as a selector: it gets the chevron unless it brings one (icon-only triggers like “more” stay as they are). One
     symbol only: an icon the button brought already (e.g. settings) would compete with the chevron's meaning (0.46) */
  if (anchor.classList.contains('tn-btn') && !anchor.classList.contains('tn-btn-icononly') && !anchor.querySelector(CHEVRON)) {
    for (const svg of [...anchor.querySelectorAll('svg')]) svg.remove();
    anchor.append(icon('chevron-down'));
  }
  anchor.setAttribute('aria-haspopup', 'menu');
  anchor.setAttribute('aria-expanded', 'false');
  anchor.setAttribute('aria-controls', mid);
  /** @type {HTMLElement | null} */
  let el = null;
  /** @type {import('./sheet.js').Sheet | null} */
  let sheet = null;
  /** The dropdown holds the page while it is open (0.46): the page behind a menu that takes input does not scroll. The menu sheet locks by itself. */
  /** @type {(() => void) | null} */
  let unlock = null;
  let width0 = 0;

  const list = () => (typeof items === 'function' ? items() : items);

  /** @param {MenuItem} it */
  const choose = (it) => {
    if (sheet) { sheet.close('api'); it.onClick?.(); return; }   // the sheet starts closing; the toast/confirm of the action stays above
    if (!el) return;
    closeDropdown(true);
    it.onClick?.();
  };

  /** @param {MenuRow[]} rows */
  function focusIn(rows) {
    (rows.find((r) => r.b.getAttribute('aria-checked') === 'true') || rows[0])?.b.focus({ preventScroll: true });
  }

  /**
   * @param {KeyboardEvent} e
   * @param {MenuRow[]} rows
   * @param {'dropdown' | 'sheet'} scope
   */
  function keys(e, rows, scope) {
    const btns = rows.map((r) => r.b);
    if (e.key === 'Tab') { if (scope === 'dropdown') closeDropdown(false); return; }
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); btns[e.key === 'Home' ? 0 : btns.length - 1]?.focus(); return; }
    const d = /** @type {Record<string, number>} */ ({ ArrowDown: 1, ArrowUp: -1 })[e.key];
    if (!d) return;
    e.preventDefault();
    const i = btns.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    btns[(i + d + btns.length) % btns.length]?.focus();
  }

  /**
   * The entries as menu items. In a sheet every entry is stacked (label, then the hint on its own line); in the dropdown a disabled entry with a
   * reason is always stacked, an active entry only when label and hint do not fit side by side.
   * @param {'dropdown' | 'sheet'} scope
   * @returns {{ root: HTMLElement, rows: MenuRow[] }}
   */
  function build(scope) {
    /** @type {MenuRow[]} */
    const rows = [];
    const root = h('div', { class: cls('tn-menu', scope === 'sheet' && 'tn-menu-sheet'), role: 'menu', id: mid, 'aria-label': label || null, tabindex: scope === 'sheet' ? '-1' : null });
    for (const it of list()) {
      if (it === '-') { root.append(h('div', { class: 'tn-menu-sep', role: 'separator' })); continue; }
      const stacked = scope === 'sheet' || (!!it.disabled && !!it.hint);
      const b = h('button', {
        class: cls('tn-menu-item', it.danger && 'is-danger', stacked && 'is-stacked'), type: 'button', role: it.checked != null ? 'menuitemcheckbox' : 'menuitem',
        'aria-checked': it.checked != null ? String(!!it.checked) : null, 'aria-disabled': it.disabled ? 'true' : null,
        onclick: () => { if (!it.disabled) choose(it); },
      }, h('span', { class: 'tn-menu-ic' }, it.checked ? icon('check') : it.icon ? icon(it.icon) : null),
        h('span', { class: 'tn-menu-text' }, h('span', { class: 'tn-ellipsis tn-menu-label' }, it.label), it.hint && h('span', { class: 'tn-menu-hint' }, it.hint)));
      rows.push({ b, it });   // a disabled item stays reachable with the arrow keys and is read with its reason (`hint`)
      root.append(b);
    }
    root.addEventListener('keydown', (e) => keys(e, rows, scope));
    return { root, rows };
  }

  /** @param {boolean} [refocus] */
  function closeDropdown(refocus) {
    if (!el) return;
    removeOverlay(el); el = null; anchor.setAttribute('aria-expanded', 'false');
    unlock?.(); unlock = null;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', esc, true);
    window.removeEventListener('resize', onResize);
    if (refocus && anchor.isConnected) anchor.focus();
  }
  const onResize = () => { if (Math.abs(document.documentElement.clientWidth - width0) >= 1) closeDropdown(false); };
  const onResizeSheet = () => { if (sheet && Math.abs(document.documentElement.clientWidth - width0) >= 1) sheet.close('api'); };
  /** A tap outside an open menu only closes it (0.20): on touch the click that follows would otherwise open the row or button under the finger.
   * @param {Event} e */
  const outside = (e) => {
    if (!anchor.isConnected || (el && !el.contains(/** @type {Node} */ (e.target)) && !anchor.contains(/** @type {Node} */ (e.target)))) {
      closeDropdown(false);
      if (/** @type {PointerEvent} */ (e).pointerType && /** @type {PointerEvent} */ (e).pointerType !== 'mouse') swallowClick();
    }
  };
  /** @param {KeyboardEvent} e */
  const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeDropdown(true); } };

  function openDropdown() {
    const { root, rows } = build('dropdown');
    el = root;
    unlock = holdScroll();
    showOverlay(el, undefined, anchor);
    /* place first: the measurement wants a laid-out box (0.46: scrollWidth read before placeOverlay gave stale values, the hint stayed beside a
       cut label) */
    placeOverlay(el, anchor.getBoundingClientRect(), { align, within: anchor });
    void el.offsetWidth;
    /* 0.38: a hint never takes the label's room – where label and hint do not fit side by side, the hint goes below the label (a description:
       “Rebuild archive / Choose another source and replace the files”); a short hint (a key, a reason) stays at the right end. The whole item is
       measured as well: a long hint can overflow while the label still fits */
    for (const { b, it } of rows) {
      if (it.disabled || !it.hint) continue;
      const l = /** @type {HTMLElement} */ (b.querySelector('.tn-menu-label'));
      if (l.scrollWidth > l.clientWidth + 0.5 || b.scrollWidth > b.clientWidth + 0.5) b.classList.add('is-stacked');
    }
    placeOverlay(el, anchor.getBoundingClientRect(), { align, within: anchor });   // a stacked hint may narrow the menu
    anchor.setAttribute('aria-expanded', 'true');
    width0 = document.documentElement.clientWidth;
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', esc, true);
    window.addEventListener('resize', onResize);
    focusIn(rows);
  }

  /** @param {boolean} byKey opened by a key: the focus goes onto the first (or the checked) entry; by a tap it stays on the sheet, no ring */
  function openSheetMenu(byKey) {
    const { root, rows } = build('sheet');
    sheet = openSheet({
      title: menuTitle(label, anchor.getAttribute('aria-label'), anchor.textContent),
      kind: 'menu',
      from: anchor,
      body: root,
      onClose: (reason) => {
        window.removeEventListener('resize', onResizeSheet);
        sheet = null;
        anchor.setAttribute('aria-expanded', 'false');
        /* like boards.js: the focus goes back only once the sheet is gone (until then the anchor is inert) */
        if (reason !== 'api') setTimeout(() => { if (anchor.isConnected) anchor.focus({ preventScroll: true }); }, tokenMs('--tn-t-close') + 60);
      },
    });
    anchor.setAttribute('aria-expanded', 'true');
    width0 = document.documentElement.clientWidth;
    window.addEventListener('resize', onResizeSheet);
    if (byKey) focusIn(rows); else root.focus({ preventScroll: true });   // by a tap: the focus in the menu, on no entry (no ring)
  }

  /** @param {boolean} byKey */
  function open(byKey) {
    hideTooltip();
    if (PHONE.matches) openSheetMenu(byKey); else openDropdown();
  }

  anchor.addEventListener('click', (e) => {
    if (sheet) { sheet.close('api'); return; }
    if (el) closeDropdown(false); else open(e.detail === 0);   // detail 0: Enter or Space
  });
  anchor.addEventListener('keydown', (e) => { if ((e.key === 'ArrowDown') && !el && !sheet) { e.preventDefault(); open(true); } });
  return anchor;
}
