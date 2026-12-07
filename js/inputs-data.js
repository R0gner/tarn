// @ts-check
// tarn · input logic without a DOM (testable in Node): number parsing, validation, option search, day presets.
// The controls in inputs.js, form() and the filters (filters-data.js) build on this.
import { t } from './i18n.js';
import { matchQuery } from './format.js';

/** @typedef {import('./inputs.js').ValidationRules} ValidationRules */
/** @typedef {{ key: string | null, vars?: Record<string, string | number>, text?: string }} ValidationResult Catalog key plus variables for t(), or a ready text from rules.validate. */

/**
 * Parse user input into a number: accepts "1,5" and "1.5" (decimal comma or point), spaces; '' → null, junk → NaN.
 * @param {unknown} text
 * @returns {number | null}
 */
export function parseNumber(text) {
  if (typeof text === 'number') return Number.isFinite(text) ? text : NaN;
  const s = String(text ?? '').trim().replace(/\s+/g, '');
  if (!s) return null;
  if (!/^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(s)) return NaN;
  return Number(s.replace(',', '.'));
}

/**
 * Round to the precision of step (avoids 0.1 + 0.2 noise): roundTo(0.30000000000000004, 0.1) → 0.3
 * @param {number} n
 * @param {number} [step]
 */
export function roundTo(n, step = 1) {
  const dec = (String(step).split('.')[1] || '').length;
  return Number(n.toFixed(Math.min(10, dec)));
}

/**
 * Validate a value against rules → null (valid) or { key, vars } (catalog key for t()) or { text }.
 * rules: { required, min, max, minLength, maxLength, pattern: RegExp, number: true, validate: (v) → string | null }
 * Empty values pass unless `required`. For numbers min/max compare the number, for text the length.
 * @param {any} value
 * @param {ValidationRules} [rules]
 * @returns {ValidationResult | null}
 */
export function validateValue(value, rules = {}) {
  const empty = value == null || value === '' || (Array.isArray(value) && !value.length);
  if (empty) return rules.required ? { key: 'validate.required' } : null;
  if (rules.number || typeof value === 'number') {
    const n = parseNumber(value);
    if (Number.isNaN(n)) return { key: 'validate.number' };
    if (n == null) return null; // whitespace only: nothing to compare
    if (rules.min != null && n < rules.min) return { key: 'validate.min', vars: { min: rules.min } };
    if (rules.max != null && n > rules.max) return { key: 'validate.max', vars: { max: rules.max } };
  } else if (typeof value === 'string') {
    if (rules.minLength != null && value.length < rules.minLength) return { key: 'validate.minLength', vars: { count: rules.minLength } };
    if (rules.maxLength != null && value.length > rules.maxLength) return { key: 'validate.maxLength', vars: { count: rules.maxLength } };
    if (rules.pattern && !rules.pattern.test(value)) return { key: 'validate.pattern' };
  }
  if (rules.validate) {
    const r = rules.validate(value);
    if (r) return { key: null, text: String(r) };
  }
  return null;
}

/**
 * Message text of a validation result (null stays null).
 * @param {ValidationResult | null | undefined} r
 * @returns {string | null}
 */
export const validationText = (r) => (r ? (r.text ?? t(/** @type {string} */ (r.key), r.vars)) : null);

/**
 * Is this key event part of an input method composition (a character being put together, e.g. Japanese, Chinese, Korean, dead keys)? Then Enter
 * commits the character and must not submit, confirm or choose. `isComposing`, and keyCode 229 for the keydown some browsers send around it.
 * @param {{ isComposing?: boolean, keyCode?: number }} e
 * @returns {boolean}
 */
export const imeComposing = (e) => !!e.isComposing || e.keyCode === 229;

/**
 * Options that match the search text (all words, accent- and case-insensitive via matchQuery); empty query → all.
 * @template {{ label: string, hint?: string, value: any }} O
 * @param {O[]} options
 * @param {unknown} q
 * @returns {O[]}
 */
export function filterOptions(options, q) {
  const query = String(q || '').trim();
  if (!query) return options;
  return options.filter((o) => matchQuery(`${o.label} ${o.hint || ''} ${o.value}`, query));
}

/**
 * Local calendar day 'YYYY-MM-DD' of a point in time in a time zone.
 * @param {number} ms
 * @param {string} [timeZone]
 */
export function isoDay(ms, timeZone) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(ms);
  const g = (/** @type {string} */ k) => p.find((x) => x.type === k)?.value;
  return `${g('year')}-${g('month')}-${g('day')}`;
}

/** Add days to a 'YYYY-MM-DD' (calendar arithmetic, no time zone involved). */
export function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Presets of dateRange: 'today' | '7d' | '30d' | 'month' (this month) → { from, to } as 'YYYY-MM-DD'. */
export function rangeFromPreset(id, nowMs, timeZone) {
  const today = isoDay(nowMs, timeZone);
  switch (id) {
    case 'today': return { from: today, to: today };
    case '7d': return { from: addDays(today, -6), to: today };
    case '30d': return { from: addDays(today, -29), to: today };
    case 'month': return { from: `${today.slice(0, 8)}01`, to: today };
    default: return null;
  }
}

/** Which preset does a range equal? (to highlight it) → id | null */
export function presetOf(range, nowMs, timeZone, ids = ['today', '7d', '30d', 'month']) {
  return ids.find((id) => { const r = rangeFromPreset(id, nowMs, timeZone); return r && r.from === range?.from && r.to === range?.to; }) || null;
}

const dayCache = new Map();
/** 'YYYY-MM-DD' → start of that day in the time zone (ms). The end of the day is dayStart(addDays(day, 1)) − 1. Cached (filters call it per row). */
export function dayStart(day, timeZone) {
  const key = `${timeZone}|${day}`;
  let v = dayCache.get(key);
  if (v === undefined) {
    const [y, m, d] = day.split('-').map(Number);
    const wall = Date.UTC(y, m - 1, d);
    v = wall;
    for (let i = 0; i < 2; i++) v = wall - tzOffset(v, timeZone); // twice: the offset can differ at the DST edge
    if (dayCache.size > 500) dayCache.clear();
    dayCache.set(key, v);
  }
  return v;
}
const zoneFmt = new Map();
function tzOffset(ms, timeZone) {
  let f = zoneFmt.get(timeZone);
  if (!f) zoneFmt.set(timeZone, f = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
  const p = f.formatToParts(ms);
  const g = (k) => Number(p.find((x) => x.type === k).value);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(ms / 1000) * 1000;
}

/**
 * Validate values against field definitions → { errors: { name: text }, first: name | null }.
 * fields: [{ name, required?, rules? }]; values: { name: value }. Texts come from the active language.
 * @param {Array<{ name: string, required?: boolean, rules?: ValidationRules, skip?: boolean }>} fields
 * @param {Record<string, any>} values
 * @returns {{ errors: Record<string, string>, first: string | null }}
 */
export function validateFields(fields, values) {
  /** @type {Record<string, string>} */
  const errors = {};
  for (const f of fields) {
    if (f.skip) continue;
    const msg = validationText(validateValue(values[f.name], { ...(f.rules || {}), required: !!(f.required || f.rules?.required) }));
    if (msg) errors[f.name] = msg;
  }
  return { errors, first: fields.find((f) => errors[f.name])?.name ?? null };
}

/**
 * Does a toggle keep its new state? What a toggle's `onToggle` returned: `false` → no (go back at once); a promise → it settles to whether it
 * resolved to anything but `false` (a rejection or `false` → go back); anything else → yes.
 * @param {unknown} result
 * @returns {boolean | Promise<boolean>}
 */
export function toggleKept(result) {
  if (result === false) return false;
  if (result && typeof (/** @type {any} */ (result)).then === 'function') {
    return Promise.resolve(/** @type {PromiseLike<unknown>} */ (result)).then((v) => v !== false, () => false);
  }
  return true;
}

/* ============================== rangeSlider: stops and values (no DOM) ============================== */

/** At most this many stops on a slider built from min/max/step (more would make a pixel a step and the arrow keys useless). */
export const SLIDER_STOPS_MAX = 200;

/**
 * The stops a range slider moves between: `steps` as given (sorted, without duplicates), otherwise min..max in `step` (at most SLIDER_STOPS_MAX,
 * the step grows when there would be more). Always at least two stops.
 * @param {{ min?: number, max?: number, step?: number, steps?: number[] }} o
 * @returns {number[]}
 */
export function sliderStops({ min = 0, max = 100, step = 1, steps } = {}) {
  if (steps && steps.length) {
    const s = [...new Set(steps.filter((x) => Number.isFinite(x)))].sort((a, b) => a - b);
    return s.length > 1 ? s : [s[0] ?? 0, (s[0] ?? 0) + 1];
  }
  const lo = Math.min(min, max), hi = Math.max(min, max);
  let st = step > 0 ? step : 1;
  while ((hi - lo) / st > SLIDER_STOPS_MAX) st *= 2;
  const out = [];
  for (let i = 0; lo + i * st < hi - st * 1e-9; i++) out.push(roundTo(lo + i * st, st));
  out.push(hi);
  return out.length > 1 ? out : [lo, lo + 1];
}

/**
 * Index of the stop nearest to `v`; `fallback` when v is not a number.
 * @param {number[]} stops
 * @param {number | null | undefined} v
 * @param {number} fallback
 * @returns {number}
 */
export function stopIndex(stops, v, fallback) {
  if (v == null || !Number.isFinite(v)) return fallback;
  let best = 0;
  for (let i = 1; i < stops.length; i++) if (Math.abs(stops[i] - v) < Math.abs(stops[best] - v)) best = i;
  return best;
}

/**
 * The filter value of two thumb positions: a thumb at its end means “no limit” on that side. → { min?, max? } (empty object: everything).
 * @param {number[]} stops
 * @param {number} lo
 * @param {number} hi
 * @returns {{ min?: number, max?: number }}
 */
export function rangeOfStops(stops, lo, hi) {
  /** @type {{ min?: number, max?: number }} */
  const v = {};
  if (lo > 0) v.min = stops[lo];
  if (hi < stops.length - 1) v.max = stops[hi];
  return v;
}

/**
 * Which thumb a press at stop `i` moves: outside the range the nearer end, inside the nearer thumb; both on one stop → null (the drag direction decides).
 * @param {number} i
 * @param {number} lo
 * @param {number} hi
 * @returns {'lo' | 'hi' | null}
 */
export function grabThumb(i, lo, hi) {
  if (i < lo) return 'lo';
  if (i > hi) return 'hi';
  if (lo === hi) return null;
  return i - lo <= hi - i ? 'lo' : 'hi';
}

/* ============================== ratingField: values (no DOM, 0.33) ============================== */

/** @typedef {{ max?: number, step?: number }} RatingScale max stars (default 5) and the step: 0.5 (half stars, default) or 1. */

/**
 * The scale of a rating with its defaults: max a whole number ≥ 1 (default 5), step 0.5 or 1 (anything else: 1).
 * @param {RatingScale} [o]
 * @returns {{ max: number, step: number }}
 */
export function ratingScale({ max = 5, step = 0.5 } = {}) {
  return { max: Math.max(1, Math.round(Number(max) || 5)), step: step === 0.5 ? 0.5 : 1 };
}

/**
 * A value as the rating holds it: snapped to the step and at most max; nothing, 0 or less, or not a number → null (not rated).
 * @param {unknown} v
 * @param {RatingScale} [o]
 * @returns {number | null}
 */
export function ratingValue(v, o) {
  const { max, step } = ratingScale(o);
  const n = typeof v === 'number' ? v : v == null || v === '' ? NaN : Number(v);
  if (!Number.isFinite(n)) return null;
  const snapped = roundTo(Math.round(n / step) * step, step);
  return snapped <= 0 ? null : Math.min(max, snapped);
}

/**
 * The rating a pointer at x (px from the left edge of the stars) chooses on stars `width` px wide: the step under the pointer, rounded up –
 * the left half of the third star is 2.5, its right half 3. At least one step (a touch at the very left edge rates, it never clears).
 * @param {number} x
 * @param {number} width
 * @param {RatingScale} [o]
 * @returns {number}
 */
export function ratingAt(x, width, o) {
  const { max, step } = ratingScale(o);
  if (!(width > 0)) return step;
  const units = Math.ceil(Math.max(0, Math.min(1, x / width)) * (max / step) - 1e-9);
  return roundTo(Math.max(1, units) * step, step);
}

/**
 * The next rating by keys: dir ±1 steps, from no rating up starts at one step; down stops at one step (only Delete clears) and does nothing
 * without a rating.
 * @param {number | null} cur
 * @param {number} dir
 * @param {RatingScale} [o]
 * @returns {number | null}
 */
export function ratingStep(cur, dir, o) {
  const { max, step } = ratingScale(o);
  if (cur == null) return dir > 0 ? Math.min(max, roundTo(step * Math.round(dir), step)) : null;
  return Math.max(step, Math.min(max, roundTo(cur + dir * step, step)));
}

/**
 * The symbol of every star for a value: 'star-filled' (whole), 'star-half', 'star' (empty).
 * @param {number | null} v
 * @param {RatingScale} [o]
 * @returns {Array<'star' | 'star-half' | 'star-filled'>}
 */
export function ratingIcons(v, o) {
  const { max } = ratingScale(o);
  return Array.from({ length: max }, (_, k) => (v == null ? 'star' : v >= k + 1 ? 'star-filled' : v >= k + 0.5 ? 'star-half' : 'star'));
}
