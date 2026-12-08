// @ts-check
// tarn · core controls: segmented, tabs, progress, tooltip (hint on icon-only buttons and truncated text).
import { h, cls, nextId } from './dom.js';
import { icon } from './icons.js';
import { fmtPct } from './format.js';
import { showOverlay, hideOverlay, placeAbove } from './overlay.js';
import { paneSwipe } from './swipe.js';
import { markerAt } from './swipe-data.js';

/** @typedef {import('./dom.js').Child} Child */
/** @typedef {import('./primitives.js').Status} Status */
/** @typedef {{ value: any, label?: string, icon?: string, title?: string, count?: number | string | null, tone?: Status, disabled?: boolean, reason?: string }} SegmentedOption An option without a label is icon-only and needs a title (aria-label and hint). count shows a counter behind the label, coloured by tone (as in the sidebar). disabled (0.34): the option cannot be chosen (muted, skipped by the arrow keys and the swipe); reason says why – the hint on hover, focus and on a tap, and its description for screen readers. */
/** @typedef {{ options: SegmentedOption[], value?: any, onChange?: (value: any) => void, label?: string, small?: boolean, className?: string, pane?: (value: any) => Child, swipe?: boolean }} SegmentedOptions pane: draws the content of an option – segmented() then returns the control with the content below it; swipe (with pane): on touch a sideways swipe on the content switches to the neighbour. */
/** @typedef {HTMLElement & { setValue: (value: any) => void, readonly value: any }} SegmentedElement setValue() fires no onChange. */
/** @typedef {{ id: string, label: Child, count?: number | string | null, tone?: Status, render?: () => Child }} TabDef */
/** @typedef {{ tabs: TabDef[], value?: string, onChange?: (id: string) => void, className?: string }} TabsOptions */
/** @typedef {HTMLElement & { setValue: (id: string) => void }} TabsElement */
/** @typedef {{ value?: number | null, tone?: Status, label?: string, showValue?: boolean, className?: string }} ProgressOptions value 0..1, null = indeterminate. */


/**
 * Segmented switch (2–5 short options, e.g. 24 h | 7 days).
 * segmented({ options: [{ value, label, icon?, count?, tone? }], value, onChange(value), label, small })
 * count: a counter behind the label (e.g. the problems in that part); tone colours it like the sidebar counter.
 * Keyboard: arrow keys switch (radio group).
 * pane(value) → content: the control comes with its content below it (one wrapper, `.tn-segset`), drawn anew on every switch. swipe: true adds the
 * touch gesture between the parts (js/swipe.js): the neighbour follows the finger, the marker glides, vertical scrolling has priority, a touch in
 * a sideways scroller belongs to it, a rubber band at the ends; clicks, keys and onChange stay the same (onChange fires once the part is in).
 * @param {SegmentedOptions} o
 * @returns {SegmentedElement}
 */
export function segmented({ options, value, onChange, label, small, className, pane, swipe }) {
  let cur = value ?? options[0]?.value;
  const btns = options.map((o) => {
    /* a disabled option stays focusable (aria-disabled, not disabled) so that its reason can be read: hint on hover and focus, on a tap at once */
    const why = o.disabled && o.reason ? h('span', { id: nextId('tn-seg-why'), hidden: true }, o.reason) : null;
    const b = h('button', {
      class: 'tn-seg-btn', type: 'button', role: 'radio', 'data-value': String(o.value), 'aria-label': !o.label ? (o.title || String(o.value)) : null,
      'aria-disabled': o.disabled ? 'true' : null, 'aria-describedby': why ? why.id : null,
      onclick: () => { if (o.disabled) { if (o.reason) flashTooltip(b, o.reason); return; } set(o.value, true); },
    }, o.icon && icon(o.icon), o.label && h('span', null, o.label),
    o.count != null && o.count !== '' && h('span', { class: cls('tn-badge', 'tn-badge-' + (o.tone || 'neutral'), 'tn-badge-count') }, String(o.count)), why);
    if (o.disabled && o.reason) return tooltip(b, o.label ? o.reason : `${o.title || String(o.value)}: ${o.reason}`);
    return o.label ? b : tooltip(b, o.title || String(o.value)); // icon-only button: hint
  });
  const allowed = (/** @type {number} */ i) => !options[i]?.disabled;
  const marker = pane && swipe ? h('span', { class: 'tn-seg-marker', 'aria-hidden': 'true' }) : null;
  const ctl = h('div', { class: cls('tn-seg', small && 'tn-seg-sm', !pane && className), role: 'radiogroup', 'aria-label': label || null, onkeydown: key }, marker, btns);
  /** the content of the current option (only with pane) */
  const body = pane ? h('div', { class: 'tn-segpane-body' }) : null;
  const track = body ? h('div', { class: 'tn-segpane-track' }, body) : null;
  const area = track ? h('div', { class: cls('tn-segpane', swipe && 'tn-segpane-swipe') }, track) : null;
  /* with a pane the control sits in a full-width bar: in the view's content that bar stays fixed under the toolbar while the content scrolls
     (css/components.css “Fixed controls”); the bar carries the background the content scrolls behind */
  const el = /** @type {SegmentedElement} */ (/** @type {HTMLElement} */ (area ? h('div', { class: cls('tn-segset', className) }, h('div', { class: 'tn-segbar' }, ctl), area) : ctl));
  const draw = (/** @type {any} */ v) => [pane?.(v)].flat().filter((x) => x != null && x !== false && x !== '');
  function sync() {
    btns.forEach((b, i) => { const on = options[i].value === cur; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
  }
  /** @param {any} v @param {boolean} [fire] @param {Node[] | null} [drawn] the content already drawn by the swipe */
  function set(v, fire, drawn = null) {
    if (v === cur) return;
    cur = v; sync();
    if (body) body.replaceChildren(...(drawn || draw(v)));
    if (fire) onChange?.(v);
  }
  if (body) body.replaceChildren(...draw(cur));
  if (area && track && marker) {
    const idx = () => options.findIndex((o) => o.value === cur);
    const span = (/** @type {number} */ i) => ({ x: btns[i].offsetLeft, w: btns[i].offsetWidth });
    paneSwipe(area, track, {
      at: () => ({ index: idx(), n: options.length }),
      allowed,
      render: (i) => h('div', { class: 'tn-segpane-body' }, draw(options[i].value)),
      marker: (from, to, p, animate) => {
        const a = span(from), m = markerAt(a, span(to), p);
        ctl.classList.add('is-swiping');
        marker.classList.toggle('is-settling', animate);
        marker.style.width = `${a.w}px`;
        marker.style.transform = `translateX(${m.x}px) scaleX(${a.w ? m.w / a.w : 1})`;
      },
      commit: (i, slide) => {
        ctl.classList.remove('is-swiping');
        marker.classList.remove('is-settling');
        marker.style.transform = '';
        set(options[i].value, true, slide ? [...slide.childNodes] : null);
      },
      rest: () => { ctl.classList.remove('is-swiping'); marker.classList.remove('is-settling'); marker.style.transform = ''; },
    });
  }
  function key(e) {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    /* the next option that can be chosen (a disabled one is skipped); none: stay */
    let i = options.findIndex((o) => o.value === cur);
    for (let k = 0; k < options.length; k++) { i = (i + d + options.length) % options.length; if (allowed(i)) break; }
    if (!allowed(i)) return;
    set(options[i].value, true); btns[i].focus();
  }
  sync();
  el.setValue = (v) => set(v, false);
  Object.defineProperty(el, 'value', { get: () => cur });
  return el;
}

/**
 * Tabs with content. tabs({ tabs: [{ id, label, count?, tone?, render() → Node }], value, onChange(id) })
 * Content is re-rendered on switch (keep render cheap). Scrolls horizontally on phones.
 * @param {TabsOptions} o
 * @returns {TabsElement}
 */
export function tabs({ tabs: list, value, onChange, className }) {
  let cur = value ?? list[0]?.id;
  const id = nextId('tabs');
  const panel = h('div', { class: 'tn-tabpanel', role: 'tabpanel', id: `${id}-p`, tabindex: '-1' });
  const btns = list.map((t) => h('button', {
    class: 'tn-tab', type: 'button', role: 'tab', id: `${id}-${t.id}`, 'aria-controls': `${id}-p`,
    onclick: () => set(t.id, true),
  }, h('span', null, t.label), t.count != null && h('span', { class: cls('tn-tab-count', t.tone && `tn-t-${t.tone}`) }, t.count)));
  const bar = h('div', { class: 'tn-tabs', role: 'tablist', onkeydown: key }, btns);
  function sync() {
    list.forEach((t, i) => { const on = t.id === cur; btns[i].setAttribute('aria-selected', String(on)); btns[i].tabIndex = on ? 0 : -1; });
    const t = list.find((x) => x.id === cur);
    panel.setAttribute('aria-labelledby', `${id}-${cur}`);
    panel.replaceChildren(...[t?.render?.()].flat().filter(Boolean));
  }
  /** @param {any} v @param {boolean} [fire] */
  function set(v, fire) { if (v === cur) return; cur = v; sync(); if (fire) onChange?.(v); }
  function key(e) {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = (list.findIndex((t) => t.id === cur) + d + list.length) % list.length;
    set(list[i].id, true); btns[i].focus();
  }
  sync();
  const el = /** @type {TabsElement} */ (/** @type {HTMLElement} */ (h('div', { class: cls('tn-tabset', className) }, bar, panel)));
  el.setValue = (v) => set(v, false);
  return el;
}

/**
 * Progress. progress({ value: 0..1 | null (indeterminate), tone?, label?, showValue? })
 * @param {ProgressOptions} [o]
 * @returns {HTMLElement}
 */
export function progress({ value, tone, label, showValue = false, className } = {}) {
  const ind = value == null;
  const v = ind ? 0 : Math.max(0, Math.min(1, value));
  const bar = h('div', {
    class: cls('tn-progress', ind && 'is-indeterminate', tone && `tn-tone-${tone}`, className), role: 'progressbar',
    'aria-label': label || null, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': ind ? null : String(Math.round(v * 100)),
  }, h('span', { class: 'tn-progress-fill', style: { transform: `scaleX(${ind ? 0.3 : v})` } }));
  if (!label && !showValue) return bar;
  return h('div', { class: 'tn-progress-wrap' },
    h('div', { class: 'tn-progress-head' }, label && h('span', { class: 'tn-ellipsis' }, label), showValue && !ind && h('span', { class: 'tn-num' }, fmtPct(v, 0))), bar);
}

/* ---- Hint (tooltip) ----
 * Two kinds of things appear on hover: the data card (datacard.js: content you can only see this way) and this
 * hint for text and controls: smaller, delayed, only on icon-only buttons (tooltip()) and
 * on truncated text (.tn-ellipsis with scrollWidth > clientWidth, automatic). Fully visible text
 * gets no hint. No native title attributes in the kit.
 */
const TIP_MOUSE_DELAY = 350, TIP_FOCUS_DELAY = 150, TIP_TOUCH_DELAY = 500; // delays (behavior, not animation)
const TIP_TOUCH_HOLD = 1500;     // touch: stays visible this long after release; a tap elsewhere or scrolling closes it immediately
/** @type {HTMLElement | null} */ let tipEl = null;
/** @type {HTMLElement | null} */ let tipFor = null;
/** @type {WeakMap<HTMLElement, () => string | null | undefined>} hints whose text is asked when they show (tooltip(el, fn)) */
const tipFns = new WeakMap();
/** @type {HTMLElement | null} */ let tipSuppress = null;
let tipTimer = 0, tipHold = 0;

/**
 * Small hint for mouse/keyboard (hover 350 ms, focus 150 ms) and touch (long press 500 ms, stays afterwards).
 * tooltip(element, 'text') → element. Only for icon-only buttons; aria-label stays the name.
 * text may be a function (0.29): asked each time the hint would show; null shows none (an entry whose label is only sometimes hidden, e.g. the
 * folded sidebar rail).
 * @template {HTMLElement} T
 * @param {T} target
 * @param {string | null | undefined | (() => string | null | undefined)} text
 * @returns {T}
 */
export function tooltip(target, text) {
  if (!text) return target;
  if (typeof text === 'function') tipFns.set(target, text);
  else {
    target.dataset.tip = text;
    if (!target.getAttribute('aria-label') && !target.textContent.trim()) target.setAttribute('aria-label', text);
  }
  target.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') schedule(target, TIP_MOUSE_DELAY); });
  target.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hideTooltip(); });
  target.addEventListener('focus', () => { if (target.matches(':focus-visible')) schedule(target, TIP_FOCUS_DELAY); });
  target.addEventListener('blur', hideTooltip);
  target.addEventListener('pointerdown', (e) => { hideTooltip(); if (e.pointerType !== 'mouse') schedule(target, TIP_TOUCH_DELAY); });
  target.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') touchRelease(target); });
  target.addEventListener('pointercancel', (e) => { if (e.pointerType !== 'mouse') touchRelease(target); });
  return target;
}
/** @param {HTMLElement} target @param {number} ms @param {string} [text] */
function schedule(target, ms, text) { clearTimeout(tipTimer); tipTimer = setTimeout(() => showTooltip(target, text), ms); }
/** @param {HTMLElement | null} target */
function touchRelease(target) {
  if (!target) return;
  clearTimeout(tipTimer);
  if (tipFor === target && tipEl && !tipEl.hidden) {            // long press showed the hint: leave it, do not trigger the click afterwards
    tipSuppress = target;
    clearTimeout(tipHold); tipHold = setTimeout(hideTooltip, TIP_TOUCH_HOLD);
  }
}
/** @param {HTMLElement} target @param {string} [text] */
function showTooltip(target, text) {
  if (!target.isConnected) return;
  const fn = tipFns.get(target);
  const t = text ?? (fn ? fn() : target.dataset.tip);
  if (!t) return;
  if (!tipEl) tipEl = h('div', { class: 'tn-tooltip', role: 'tooltip', hidden: true });
  tipFor = target;
  tipEl.textContent = t;
  showOverlay(tipEl, undefined, target);
  placeAbove(tipEl, target.getBoundingClientRect());
}
/** The hint of a target at once, held as after a long press (a tap on a disabled segment shows why). @param {HTMLElement} target @param {string} text */
function flashTooltip(target, text) {
  clearTimeout(tipTimer); showTooltip(target, text);
  clearTimeout(tipHold); tipHold = setTimeout(hideTooltip, TIP_TOUCH_HOLD);
}
export function hideTooltip() { clearTimeout(tipTimer); clearTimeout(tipHold); if (tipEl) hideOverlay(tipEl); tipFor = null; }
window.addEventListener('scroll', () => { if (tipFor) hideTooltip(); }, { capture: true, passive: true });
document.addEventListener('pointerdown', (e) => {          // a tap elsewhere closes it
  tipSuppress = null;
  if (tipFor && !(e.target instanceof Node && tipFor.contains(e.target))) hideTooltip();
}, { capture: true, passive: true });
document.addEventListener('click', (e) => {                // do not trigger the click after a long-press hint
  if (tipSuppress && e.target instanceof Node && tipSuppress.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); }
  tipSuppress = null;
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && tipFor) hideTooltip(); }, true);

/* Truncated text (.tn-ellipsis): hint with the full text, only if something is really missing. */
/** @param {HTMLElement} el */
const clipped = (el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1; // .tn-clamp: truncated across multiple lines
/** @param {EventTarget | null} t @returns {HTMLElement | null} */
const ellipsisOf = (t) => (t instanceof Element ? t.closest('.tn-ellipsis, .tn-clamp') : null);
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = ellipsisOf(e.target);
  if (!el || el.closest('[data-tip], [data-tn-card]')) return;
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => { if (clipped(el)) showTooltip(el, el.textContent.trim()); }, TIP_MOUSE_DELAY);
});
document.addEventListener('pointerout', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = ellipsisOf(e.target);
  if (el && !(e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) hideTooltip();
});
document.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return;
  const el = ellipsisOf(e.target);
  if (!el || el.closest('[data-tip], [data-tn-card]')) return;
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => { if (clipped(el)) showTooltip(el, el.textContent.trim()); }, TIP_TOUCH_DELAY);
}, { capture: true, passive: true });
for (const type of ['pointerup', 'pointercancel']) {
  document.addEventListener(type, (e) => { if (/** @type {PointerEvent} */ (e).pointerType !== 'mouse') touchRelease(ellipsisOf(e.target)); }, { capture: true, passive: true });
}

