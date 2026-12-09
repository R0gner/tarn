// @ts-check
// tarn · core primitives: statusDot, mark, badge, tag, button, iconButton, toggleButton. Status only via
// 'ok' | 'warn' | 'bad' | 'unknown' | 'pending' | 'info' | 'off'.
import { h, cls } from './dom.js';
import { icon } from './icons.js';
import { tooltip } from './controls.js';
import { t } from './i18n.js';
import { toggleKept } from './inputs-data.js';
import { CATEGORY_COLORS, categoryColorFor } from './category-data.js';
import { softParts } from './format.js';

export { CATEGORY_COLORS, categoryColor, categoryColorFor, categoryPalette } from './category-data.js';

/** @import { Child } from './dom.js' */
/** @typedef {'ok' | 'warn' | 'bad' | 'unknown' | 'pending' | 'info' | 'off'} Status The only status names. */
/** @typedef {Status | 'neutral' | 'accent'} Tone Colour meaning of a badge. */
/** @typedef {{ label?: string, title?: string }} StatusDotOptions */
/** @typedef {{ tone?: ActionTone, label?: string }} MarkOptions */
/** @typedef {{ tone?: Tone, count?: boolean, color?: CategoryColor | string }} BadgeOptions color (0.39): a category colour instead of a tone – the badge of a category (a counter per source); a status keeps tone. */
/** @typedef {import('./category-data.js').CategoryColor} CategoryColor */
/** @typedef {'accent' | 'ok' | 'warn' | 'bad' | 'info' | 'pending' | 'rating' | 'love' | CategoryColor} ActionTone The colour a toggle wears while on (0.39): the accent (default), a status, rating (yellow stars), love (pink heart) or a category colour. */
/** @typedef {{ color?: CategoryColor | string, key?: string | number, label?: string, progress?: number | null }} TagOptions key (0.39): without color the chip takes the key's stable colour (categoryColorFor(key)); color: a category colour name (unknown names fall back to the neutral tag); label: the full name for assistive technology when the text is an abbreviation ('NB' for 'nas-b'); progress: 0..1 fills the chip from the left in a stronger tint (a download's “51 %” is its own bar). */
/** @typedef {'detail' | 'view' | 'sub'} Go Where a tap leads: 'detail' = the detail opens in the view you are in (chevron), 'view' = into another view (link symbol), 'sub' = a subpage one level deeper (0.32, arrow). */
/** @typedef {{ variant?: 'default' | 'primary' | 'ghost' | 'danger', icon?: string, iconAfter?: string, go?: 'view' | 'sub', onClick?: (e: MouseEvent) => void, disabled?: boolean, type?: 'button' | 'submit' | 'reset', title?: string, small?: boolean, className?: string }} ButtonOptions A button carries at most one symbol (with both icon and iconAfter only icon is drawn); go marks the target only (data-go), it draws no arrow. */
/** @typedef {{ label: string, hint?: string, onClick?: (e: MouseEvent) => void, disabled?: boolean, pressed?: boolean | null, className?: string, onToggle?: (pressed: boolean, e: MouseEvent) => (void | boolean | Promise<unknown>), iconPressed?: string, tone?: ActionTone }} IconButtonOptions tone (0.39): the colour of the symbol while pressed (a green check for “seen”); without it a pressed button is only a quiet surface. onToggle makes it a toggle that flips its own state (aria-pressed) and icon (iconPressed while pressed) on a click; returning false or a promise that rejects (or resolves to false) puts it back; inside a table row it does not open the row. */

/** @typedef {{ icon: string, label: string, iconPressed?: string, iconMixed?: string, pressed?: boolean | 'mixed', onToggle?: (pressed: boolean, e: MouseEvent) => (void | boolean | Promise<unknown>), disabled?: boolean, className?: string, tone?: ActionTone }} ToggleButtonOptions toggleButton() (0.33): tone (0.39) = its colour while on (default the accent; 'love' for a heart, 'ok' for seen); icon off, iconPressed on (default: icon), iconMixed partly on (default: icon); pressed true, false or 'mixed'. onToggle(pressed, e) gets the new state (a click on 'mixed' turns it on); false or a promise that rejects (or resolves to false) puts it back. */
/** @typedef {HTMLButtonElement & { setPressed: (pressed: boolean | 'mixed') => void, readonly pressed: boolean | 'mixed' }} ToggleButtonElement setPressed() fires no onToggle (e.g. the same thing's other toggles after a save). */

/** Every tone a toggle or a mark can wear (0.39). */
export const ACTION_TONES = /** @type {readonly ActionTone[]} */ (Object.freeze(['accent', 'ok', 'warn', 'bad', 'info', 'pending', 'rating', 'love', ...CATEGORY_COLORS]));
/** @param {ActionTone | string | undefined} tone @returns {string | null} the tone's class, null for none or an unknown name */
const toneClass = (tone) => (tone && /** @type {readonly string[]} */ (ACTION_TONES).includes(tone) ? `tn-tone-${tone}` : null);

/** Status names in the active language (getters: always current, also after a language switch). */
export const STATUS_TEXT = /** @type {Record<Status, string>} */ (Object.defineProperties({}, Object.fromEntries(['ok', 'warn', 'bad', 'unknown', 'pending', 'info', 'off'].map((k) => [k, { enumerable: true, get: () => t(`status.${k}`) }]))));

/**
 * Traffic-light dot. statusDot('bad') · statusDot('ok', { label: 'running' }) shows text next to it.
 * @param {Status | string} [status]
 * @param {StatusDotOptions} [o]
 * @returns {HTMLElement}
 */
export function statusDot(status = 'unknown', { label, title } = {}) {
  const dot = h('span', { class: `tn-dot tn-s-${status}`, role: label ? null : 'img', 'aria-label': label ? null : (title || STATUS_TEXT[status] || status) });
  return label ? h('span', { class: 'tn-dotlabel' }, dot, h('span', null, label)) : dot;
}

/**
 * A symbol that shows a state in its colour (0.39): the green check of a done or seen row, a yellow star, a red cross. Not a button; `label` is its
 * accessible name (without it the symbol is decoration and the text beside it must say the state). mark('check', { tone: 'ok', label: 'Seen' }).
 * @param {string} name icon name
 * @param {MarkOptions} [o]
 * @returns {HTMLElement}
 */
export function mark(name, { tone = 'ok', label } = {}) {
  return h('span', { class: cls('tn-mark', toneClass(tone)), role: label ? 'img' : null, 'aria-label': label || null, 'aria-hidden': label ? null : 'true' }, icon(name));
}

/**
 * Small label. tone: 'neutral' | status | 'accent'; count: true for counters (sidebar).
 * @param {Child} text
 * @param {BadgeOptions} [o]
 * @returns {HTMLElement}
 */
export function badge(text, { tone = 'neutral', count = false, color } = {}) {
  const c = color && /** @type {readonly string[]} */ (CATEGORY_COLORS).includes(color) ? color : null;
  return h('span', { class: cls('tn-badge', c ? `tn-badge-cat tn-tag-${c}` : `tn-badge-${tone}`, count && 'tn-badge-count') }, text);
}

/**
 * Category tag: a short name in its category's colour (a source, a host, a project). tag('NB', { color: 'blue', label: 'nas-b' }).
 * Colour only tells categories apart, it never means a status (that is badge({ tone })). Without color: the colour of `key` (0.39, a stable hash;
 * a board with a palette passes `color: colorOf(id)`), without both neutral.
 * @param {Child} text
 * @param {TagOptions} [o]
 * @returns {HTMLElement}
 */
export function tag(text, { color, key, label, progress } = {}) {
  const c = color && /** @type {readonly string[]} */ (CATEGORY_COLORS).includes(color) ? color : !color && key != null && key !== '' ? categoryColorFor(key) : null;
  const short = label && label !== text;
  const p = typeof progress === 'number' && Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : null;
  return h('span', { class: cls('tn-tag', c && `tn-tag-${c}`, p != null && 'tn-tag-progress'), style: p != null ? { '--tn-p': String(p) } : null },
    short ? [h('span', { 'aria-hidden': 'true' }, text), h('span', { class: 'tn-sr' }, label)] : text);
}

/**
 * Chips side by side (0.21): the tags and badges of one thing – a row of chips that wraps, with a small gap and no separator between them.
 * tags(tag('Library', { color: 'teal' }), tag('nas-b', { color: 'blue' }), badge('Needs review', { tone: 'warn' })). A table column with `mobile: 'tags'`
 * draws this line below the measurements by itself.
 * @param {...Child} chips
 * @returns {HTMLElement}
 */
export function tags(...chips) {
  return h('span', { class: 'tn-tags' }, chips);
}

/** The symbol per Go: the chevron stays in the view, the arrow up-right leads into another one (not `external`: that is a website outside the
 * board), the arrow right one level deeper onto a subpage (0.32; its Back is the arrow left in the toolbar). */
export const GO_ICONS = Object.freeze({ detail: 'chevron-right', view: 'arrow-up-right', sub: 'arrow-right' });

/**
 * The Go an element stands for: 'view' and 'sub' as given, everything else the detail (the default with onClick).
 * @param {Go | string | null | undefined} go
 * @returns {Go}
 */
export function goOf(go) {
  return go === 'view' || go === 'sub' ? go : 'detail';
}

/**
 * A text that may hold names without spaces (an archive, a file, a path) with break opportunities (`<wbr>`) after `.`, `_`, `/` in its long words:
 * a wrapping title breaks there instead of running out of its box. Copying, the accessible name and the hint keep the text unchanged.
 * metricRow({ wrapTitle }), mediaRow() and facts() do it themselves; anything that is not a string is returned as it is.
 * @param {Child} text
 * @returns {Child}
 */
export function breakable(text) {
  if (typeof text !== 'string') return text;
  const parts = softParts(text);
  return parts.length < 2 ? text : parts.flatMap((p, i) => (i ? [h('wbr'), p] : [p]));
}

/**
 * The symbol at the end of a row or tile that says where a tap leads (`.tn-go`, aria-hidden; the element itself carries `data-go`).
 * @param {Go} go
 * @returns {HTMLElement}
 */
export function goMark(go) {
  return h('span', { class: 'tn-go', 'aria-hidden': 'true' }, icon(GO_ICONS[go]));
}

/**
 * Button. variant: 'default' | 'primary' | 'ghost' | 'danger'. At most one symbol: with both icon and iconAfter only icon is drawn.
 * go: 'view' | 'sub' marks where the button leads (data-go) – the button names its target in its text and shows no arrow.
 * @param {Child} label
 * @param {ButtonOptions} [o]
 * @returns {HTMLButtonElement}
 */
export function button(label, { variant = 'default', icon: ic, iconAfter, go, onClick, disabled, type = 'button', title, small, className } = {}) {
  const after = ic ? null : iconAfter;
  const b = h('button', {
    class: cls('tn-btn', `tn-btn-${variant}`, small && 'tn-btn-sm', !label && 'tn-btn-icononly', className),
    type, disabled: !!disabled, 'aria-label': !label ? (title || null) : null, onclick: onClick || null, 'data-go': go === 'view' || go === 'sub' ? go : null,
  }, ic && icon(ic), label && h('span', null, label), after && icon(after));
  return label ? b : tooltip(b, title); // icon-only button: tooltip (title = name)
}

/**
 * Icon only, square. label is required (aria-label and tooltip; hint = longer tooltip text). pressed: toggle state.
 * @param {string} name
 * @param {IconButtonOptions} o
 * @returns {HTMLButtonElement}
 */
export function iconButton(name, { label, hint, onClick, disabled, pressed, className, onToggle, iconPressed, tone }) {
  /** @param {boolean} on */
  const show = (on) => {
    b.setAttribute('aria-pressed', String(on));
    if (iconPressed) b.replaceChildren(icon(on ? iconPressed : name));
  };
  const toggle = onToggle ? (/** @type {MouseEvent} */ e) => {
    if (b.getAttribute('aria-busy') === 'true') return;   // the last change is still being saved
    const on = b.getAttribute('aria-pressed') !== 'true';
    show(on);
    const kept = toggleKept(onToggle(on, e));
    if (kept === false) { show(!on); return; }
    if (kept !== true) {
      b.setAttribute('aria-busy', 'true');
      kept.then((ok) => { b.removeAttribute('aria-busy'); if (!ok) show(!on); });
    }
  } : null;
  const b = /** @type {HTMLButtonElement} */ (h('button', {
    class: cls('tn-iconbtn', toneClass(tone), className), type: 'button', 'aria-label': label, disabled: !!disabled,
    'aria-pressed': pressed == null && !onToggle ? null : String(!!pressed), onclick: toggle || onClick || null,
  }, icon(pressed && iconPressed ? iconPressed : name)));
  return tooltip(b, hint || label);
}

/**
 * Toggle with its name below the symbol (0.33): the switches of a thing's page – Watchlist, Seen, Favourite. A click flips `aria-pressed` and the
 * symbol at once (iconPressed while on, e.g. 'heart' → 'heart-filled'); saving works as in iconButton({ onToggle }): onToggle returns false or a promise
 * that rejects (or resolves to false) → back to the old state; while the promise runs the button is `aria-busy` and ignores further clicks.
 * pressed: 'mixed' is “partly” (a group half done): the symbol iconMixed in its tone; a click turns it on. “On” is the accent (the kit's one colour
 * for a chosen state) or its own `tone` (0.39: 'love' for a heart, 'ok' for seen, 'rating' for a star); the name stays the same in both states, it says what the switch is, not what it does. Inside a table({ onRow }) row it does not
 * open the row. Without onToggle it only shows a state (`pressed`) and does nothing on a click.
 * @param {ToggleButtonOptions} o
 * @returns {ToggleButtonElement}
 */
export function toggleButton({ icon: name, label, iconPressed, iconMixed, pressed = false, onToggle, disabled, className, tone }) {
  /** @type {boolean | 'mixed'} */
  let state = pressed === 'mixed' ? 'mixed' : !!pressed;
  /** @param {boolean | 'mixed'} s */
  const show = (s) => {
    state = s;
    b.setAttribute('aria-pressed', String(s));
    b.firstElementChild?.replaceWith(icon(s === true ? iconPressed || name : s === 'mixed' ? iconMixed || name : name));
  };
  const flip = onToggle ? (/** @type {MouseEvent} */ e) => {
    if (b.getAttribute('aria-busy') === 'true') return;   // the last change is still being saved
    const old = state, on = state !== true;
    show(on);
    const kept = toggleKept(onToggle(on, e));
    if (kept === false) { show(old); return; }
    if (kept !== true) {
      b.setAttribute('aria-busy', 'true');
      kept.then((ok) => { b.removeAttribute('aria-busy'); if (!ok) show(old); });
    }
  } : null;
  const b = /** @type {ToggleButtonElement} */ (h('button', {
    class: cls('tn-togglebtn', toneClass(tone), className), type: 'button', disabled: !!disabled, 'aria-pressed': String(state), onclick: flip,
  }, icon(state === true ? iconPressed || name : state === 'mixed' ? iconMixed || name : name), h('span', { class: 'tn-togglebtn-label tn-ellipsis' }, label)));
  b.setPressed = (v) => show(v === 'mixed' ? 'mixed' : !!v);
  Object.defineProperty(b, 'pressed', { get: () => state });
  return b;
}
