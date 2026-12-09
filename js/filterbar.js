// @ts-check
// tarn · Filter bar: search + “Filter” button (sheet with one group per filter) + removable chips.
// Filters by data type (the type decides the control in the sheet and the chip text):
//   options  values as pills (several at once unless `single`); more than `pills` (default 8): the first ones plus “Show all n” (0.20),
//            `combo: true` a combobox with search instead
//   bool     a checkbox (“Only …”, 0.20); `tri: true` the segment “All · Yes · No”; `into: 'key'` draws it inside the group of another filter, without a
//            heading of its own (0.21: “Cross-seed only” inside Tracker)
//   checks   on an options filter: `checks: [{ label, values }]` a checkbox that stands for exactly these values of the group (0.21: “Only active” =
//            Seeding + Downloading): ticked = those values chosen, any other choice = unticked; it has no state of its own, the chips show the values
//   range    a slider with two thumbs when `min` and `max` (or `steps`) are known (0.20), otherwise from/to number fields with a unit
//   time     presets (1 h … 30 d) plus an own period (dates)
// The sheet is shared with tableHead() (js/tablehead.js): filterSheet(defs, state, emit).
import './locales/shell.js';   // shell texts
import { h, nextId } from './dom.js';
import { icon } from './icons.js';
import { button } from './primitives.js';
import { segmented, hideTooltip } from './controls.js';
import { openSheet } from './sheet.js';
import { numberField, combobox, dateRange, checkbox, rangeSlider } from './inputs.js';
import { t } from './i18n.js';
import { matchQuery } from './format.js';
import { showOverlay, removeOverlay, placeOverlay, holdScroll } from './overlay.js';
import { swallowClick } from './widgets.js';
import { kindOf, chipsOf, withoutChip, matchFilters, cleanValue, presetOn, topDefs } from './filters-data.js';

/** @typedef {import('./filters-data.js').FilterState} FilterState */
/** @typedef {{ value: any, label: string, count?: number }} FilterOption */
/** @typedef {{ key: string, label?: string, type?: 'options' | 'bool' | 'range' | 'time', options?: FilterOption[], single?: boolean, pills?: number, combo?: boolean, labels?: { yes?: string, no?: string }, check?: string, tri?: boolean, into?: string, checks?: { label: string, values: any[] }[], unit?: string, min?: number, max?: number, step?: number, steps?: number[], format?: (n: number) => string, presets?: string[], custom?: boolean }} FilterDef One filter; the type decides the control in the sheet and the chip text. options: `pills` = how many show before “Show all” (default 8), `combo` = a combobox instead. bool: `check` = the checkbox text (default labels.yes or “Yes”), `tri` = All/Yes/No segment, `into` = the key of a group that shows this checkbox inside it (no heading of its own). options: `checks` = checkboxes in the group that stand for exact sets of its values. range: `min`+`max` or `steps` = slider, otherwise number fields. */
/** @typedef {{ filters: FilterDef[], placeholder?: string, value?: Partial<FilterState>, onChange?: (state: FilterState) => void, count?: (state: FilterState) => string | null | undefined, inline?: boolean }} FilterBarOptions inline: stays where it is on every width; without it the first filter bar of a view's content is its main one (phone: search and filter as icons in the toolbar, wider: fixed under the toolbar). */
/** @typedef {HTMLElement & { state: FilterState, set: (s: Partial<FilterState>) => void, refresh: () => void }} FilterBarElement */

export { matchFilters };

const PILLS_MAX = 8;

/**
 * The filter sheet: one group per filter, controls by data type. The controls are created once per opening and only synchronised afterwards (no
 * re-render while typing or dragging). \`state\` is changed in place; \`emit()\` is called after every change (the owner redraws chips and rows).
 * Returns open() (opens the sheet), sync() (after the state changed from outside, e.g. a chip was removed) and isOpen().
 * @param {FilterDef[]} defs
 * @param {FilterState} state
 * @param {() => void} emit
 * @returns {{ open: () => void, sync: () => void, isOpen: () => boolean }}
 */
export function filterSheet(defs, state, emit) {
  const { groupOf } = filterControls(defs, state, emit);
  /** @type {import('./sheet.js').Sheet | null} */
  let sheet = null;
  /** @type {Array<() => void>} */
  let syncers = [];
  function open() {
    const groups = topDefs(defs).map((d) => groupOf(d));
    syncers = groups.map((g) => g.run);
    syncers.forEach((f) => f());
    sheet = openSheet({
      title: t('filter.title'), kind: 'filter', body: h('div', { class: 'tn-fgroups' }, groups.map((g) => g.el)),
      footer: [button(t('common.reset'), { variant: 'ghost', onClick: () => { state.f = {}; emit(); } }), button(t('common.done'), { variant: 'primary', onClick: () => sheet?.close('api') })],
      onClose: () => { sheet = null; syncers = []; },
    });
  }
  return { open, sync: () => syncers.forEach((f) => f()), isOpen: () => !!sheet };
}

/**
 * The controls of the filters, bound to one state: groupOf(def) draws the group of one filter (its control, the checkboxes placed into it, a
 * “Clear”) and returns { el, run } – run() brings the controls in line with the state (call it after every change). Shared by the filter sheet and
 * the filter buttons of a table head (0.28): `pop: true` draws the group for a popover – no heading (the button names it), an options filter as a
 * list with ticks instead of pills, “Clear” at the bottom; `onPick` is called after a choice in a single-choice list (the popover closes).
 * @param {FilterDef[]} defs
 * @param {FilterState} state changed in place
 * @param {() => void} emit called after every change
 */
export function filterControls(defs, state, emit) {
  const setValue = (key, v) => { const c = cleanValue(v); if (c === undefined) delete state.f[key]; else state.f[key] = c; };
  function toggle(def, v) {
    const cur = state.f[def.key] || [];
    setValue(def.key, cur.includes(v) ? cur.filter((x) => x !== v) : def.single ? [v] : [...cur, v]);
    emit();
  }
  /**
   * @param {FilterDef} def
   * @param {{ pop?: boolean, onPick?: () => void }} [o]
   * @returns {{ el: HTMLElement, run: () => void }}
   */
  function groupOf(def, { pop = false, onPick } = {}) {
    /** @type {Array<() => void>} */
    const sync = [];
    let body;
    if (def.type === 'bool') body = def.tri ? boolControl(def, sync) : checkControl(def, sync);
    else if (def.type === 'range') body = (def.steps?.length || (Number.isFinite(def.min) && Number.isFinite(def.max))) ? sliderControl(def, sync) : rangeControl(def, sync);
    else if (def.type === 'time') body = timeControl(def, sync);
    else if (pop) body = tickList(def, sync, onPick);
    else body = def.combo && (def.options || []).length > (def.pills ?? PILLS_MAX) ? comboControl(def, sync) : pillsControl(def, sync);
    /* checkboxes inside this group (0.21): other bool filters placed `into` it and presets of its own values */
    const inside = defs.filter((d) => d.into === def.key && d.type === 'bool');
    const extras = [...(def.checks || []).map((c) => presetControl(def, c, sync)), ...inside.map((d) => checkControl(d, sync))];
    if (extras.length) body = h('div', { class: 'tn-fgroup-stack' }, body, ...extras);
    const keys = [def.key, ...inside.map((d) => d.key)];
    const clear = h('button', { class: 'tn-fgroup-clear', type: 'button', hidden: true, onclick: () => { keys.forEach((k) => delete state.f[k]); emit(); } }, t('filter.clear'));
    if (pop) {
      const foot = h('div', { class: 'tn-fpop-foot', hidden: true }, clear);
      const el = h('div', { class: 'tn-fgroup tn-fpop-group', 'data-type': def.type }, body, foot);
      const run = () => { const on = keys.some((k) => kindOf(state.f[k])); clear.hidden = !on; foot.hidden = !on; sync.forEach((f) => f()); };
      return { el, run };
    }
    const titleId = nextId('fgroup');
    const el = h('div', { class: 'tn-fgroup', role: 'group', 'aria-labelledby': titleId, 'data-type': def.type },
      h('div', { class: 'tn-fgroup-head' }, h('div', { class: 'tn-fgroup-title', id: titleId }, def.label || def.key), clear), body);
    const run = () => { clear.hidden = !keys.some((k) => kindOf(state.f[k])); sync.forEach((f) => f()); };
    return { el, run };
  }
  /* Pills; above \`pills\` (default 8) the first ones and “Show all n”, folded again with “Show fewer”. A chosen value always stays visible. */
  function pillsControl(def, sync) {
    const opts = def.options || [];
    const max = def.pills ?? PILLS_MAX;
    const fold = opts.length > max;
    let open = false;
    const pills = opts.map((o) => {
      const p = h('button', { class: 'tn-pill', type: 'button', disabled: o.disabled || null, onclick: () => toggle(def, o.value) },
        icon('check', { size: 12 }), h('span', null, o.label), o.count != null && h('span', { class: 'tn-pill-n tn-num' }, o.count));
      return { o, p };
    });
    const more = fold ? h('button', { class: 'tn-pill tn-pill-more', type: 'button', 'aria-expanded': 'false', onclick: () => { open = !open; sync.forEach((f) => f()); } }) : null;
    sync.push(() => {
      const on = state.f[def.key] || [];
      pills.forEach(({ o, p }, i) => {
        const sel = on.includes(o.value);
        p.setAttribute('aria-pressed', String(sel)); p.classList.toggle('is-on', sel);
        p.hidden = fold && !open && i >= max - 1 && !sel;
      });
      if (more) {
        more.textContent = open ? t('filter.showFewer') : t('filter.showAll', { count: opts.length });
        more.setAttribute('aria-expanded', String(open));
      }
    });
    return h('div', { class: 'tn-pills' }, pills.map((x) => x.p), more);
  }
  /* The list of a filter button's popover (0.28): one row per value with a tick, like a menu; several at once unless `single` (a choice in a
     single list calls onPick: the popover closes). More values than `pills` (default 8) or `combo: true`: a search field above the rows. Up and Down
     move between the rows (from the search field into the list). */
  function tickList(def, sync, onPick) {
    const opts = def.options || [];
    const rows = opts.map((o) => ({ o, b: h('button', {
      class: 'tn-menu-item tn-fopt', type: 'button', 'aria-pressed': 'false', disabled: o.disabled || null,
      onclick: () => { toggle(def, o.value); if (def.single && onPick) onPick(); },
    }, h('span', { class: 'tn-menu-ic' }, icon('check')), h('span', { class: 'tn-ellipsis' }, o.label), o.count != null && h('span', { class: 'tn-menu-hint tn-num' }, o.count)) }));
    const list = h('div', { class: 'tn-fopts', role: 'group', 'aria-label': def.label || def.key }, rows.map((r) => r.b));
    const shown = () => rows.filter((r) => !r.b.hidden && !r.b.disabled).map((r) => r.b);
    list.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const all = shown(), i = all.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
      if (d < 0 && i <= 0 && q) { q.focus(); return; }
      all[Math.max(0, Math.min(all.length - 1, i + d))]?.focus();
    });
    const q = def.combo || opts.length > (def.pills ?? PILLS_MAX) ? h('input', {
      class: 'tn-combo-q', type: 'search', placeholder: t('input.search'), 'aria-label': `${def.label || def.key}: ${t('input.search')}`, autocomplete: 'off', spellcheck: 'false',
      oninput: () => { rows.forEach((r) => { r.b.hidden = !matchQuery(r.o.label, q?.value || ''); }); },
      onkeydown: (/** @type {KeyboardEvent} */ e) => { if (e.key === 'ArrowDown') { e.preventDefault(); shown()[0]?.focus(); } },
    }) : null;
    sync.push(() => {
      const on = state.f[def.key] || [];
      rows.forEach(({ o, b }) => { const sel = on.includes(o.value); b.setAttribute('aria-pressed', String(sel)); b.classList.toggle('is-on', sel); });
    });
    return h('div', { class: 'tn-fpop-list' }, q && h('label', { class: 'tn-combo-search' }, icon('search'), q), list);
  }
  function comboControl(def, sync) {
    const options = (def.options || []).map((o) => ({ value: o.value, label: o.label, hint: o.count != null ? String(o.count) : o.hint, disabled: o.disabled }));
    const c = combobox({
      options, multiple: !def.single, value: def.single ? (state.f[def.key] || [])[0] ?? null : state.f[def.key] || [], placeholder: t('filter.any'), label: def.label || def.key,
      onChange: (v) => { setValue(def.key, def.single ? (v == null ? [] : [v]) : v); emit(); },
    });
    sync.push(() => c.setValue(def.single ? (state.f[def.key] || [])[0] ?? null : state.f[def.key] || []));
    return c;
  }
  /* bool as a checkbox: ticked = only rows with “yes”; unticked = all (the filter is off). */
  function checkControl(def, sync) {
    const box = checkbox({ label: def.check ?? def.labels?.yes ?? t('filter.yes'), onChange: (on) => { if (on) state.f[def.key] = true; else delete state.f[def.key]; emit(); } });
    sync.push(() => box.setValue(state.f[def.key] === true));
    return box;
  }
  /* a checkbox for an exact set of values of an options group: ticking chooses exactly those values, unticking removes the choice */
  function presetControl(def, preset, sync) {
    const box = checkbox({ label: preset.label, onChange: (on) => { setValue(def.key, on ? preset.values.slice() : []); emit(); } });
    sync.push(() => box.setValue(presetOn(state.f[def.key], preset.values)));
    return box;
  }
  function boolControl(def, sync) {
    const labels = { all: t('filter.all'), yes: def.labels?.yes ?? t('filter.yes'), no: def.labels?.no ?? t('filter.no') };
    const seg = segmented({
      options: [{ value: 'all', label: labels.all }, { value: 'yes', label: labels.yes }, { value: 'no', label: labels.no }], value: 'all', label: def.label || def.key,
      onChange: (v) => { if (v === 'all') delete state.f[def.key]; else state.f[def.key] = v === 'yes'; emit(); },
    });
    sync.push(() => seg.setValue(typeof state.f[def.key] === 'boolean' ? (state.f[def.key] ? 'yes' : 'no') : 'all'));
    return h('div', { class: 'tn-fgroup-seg' }, seg);
  }
  /* range with known bounds: two thumbs; the rows follow while dragging (onInput), the full track is “no filter” */
  function sliderControl(def, sync) {
    const s = rangeSlider({
      min: def.min, max: def.max, step: def.step ?? 1, steps: def.steps, format: def.format, unit: def.unit, label: def.label || def.key,
      value: kindOf(state.f[def.key]) === 'range' ? state.f[def.key] : null,
      onInput: (v) => { setValue(def.key, v); emit(); },
    });
    sync.push(() => { const v = state.f[def.key]; s.setValue(kindOf(v) === 'range' ? v : null); });
    return s;
  }
  function rangeControl(def, sync) {
    const common = { unit: def.unit, min: def.min, max: def.max, step: def.step ?? 1 };
    const lo = numberField({ ...common, label: `${def.label || def.key}: ${t('filter.min')}`, placeholder: t('filter.min'), onChange: apply });
    const hi = numberField({ ...common, label: `${def.label || def.key}: ${t('filter.max')}`, placeholder: t('filter.max'), onChange: apply });
    const err = h('div', { class: 'tn-field-error', 'aria-live': 'polite', hidden: true });
    const fail = (text, ...boxes) => {
      [lo, hi].forEach((b) => b.setInvalid(boxes.includes(b)));
      err.replaceChildren(...(text ? [icon('alert', { size: 12 }), h('span', null, text)] : [])); err.hidden = !text;
    };
    function apply() {
      const a = lo.getValue(), b = hi.getValue();
      if (Number.isNaN(a) || Number.isNaN(b)) return fail(t('validate.number'), Number.isNaN(a) ? lo : hi);
      if (a != null && b != null && a > b) return fail(t('filter.rangeOrder'), lo, hi);
      fail(null);
      setValue(def.key, { min: a ?? undefined, max: b ?? undefined });
      emit();
    }
    sync.push(() => {
      const v = state.f[def.key];
      if (kindOf(v) === 'range') { lo.setValue(v.min ?? null); hi.setValue(v.max ?? null); fail(null); }
      else if (err.hidden) { lo.setValue(null); hi.setValue(null); }   // keep what is being typed while an error is shown
    });
    return h('div', { class: 'tn-fgroup-range' }, h('div', { class: 'tn-fgroup-pair' }, lo, hi), err);
  }
  function timeControl(def, sync) {
    const presets = def.presets || ['1h', '24h', '7d'];
    let custom = false;
    const pills = presets.map((id) => h('button', { class: 'tn-pill', type: 'button', onclick: () => { custom = false; if (state.f[def.key]?.preset === id) delete state.f[def.key]; else state.f[def.key] = { preset: id }; emit(); } }, t(`filter.time.pill.${id}`)));
    const customPill = def.custom === false ? null : h('button', { class: 'tn-pill', type: 'button', onclick: () => { custom = !custom; if (!custom && state.f[def.key]?.from) delete state.f[def.key]; emit(); } }, t('filter.time.custom'));
    const range = dateRange({ presets: [], onChange: ({ from, to }) => { setValue(def.key, { from: from || undefined, to: to || undefined }); emit(); } });
    const rangeBox = h('div', { class: 'tn-fgroup-custom', hidden: true }, range);
    sync.push(() => {
      const v = state.f[def.key];
      const isCustom = custom || !!(v && !v.preset);
      pills.forEach((p, i) => { const on = v?.preset === presets[i]; p.setAttribute('aria-pressed', String(on)); p.classList.toggle('is-on', on); });
      if (customPill) { customPill.setAttribute('aria-pressed', String(isCustom)); customPill.classList.toggle('is-on', isCustom); }
      rangeBox.hidden = !isCustom || !customPill;
      range.setValue({ from: v && !v.preset ? v.from : null, to: v && !v.preset ? v.to : null });
    });
    return h('div', { class: 'tn-fgroup-time' }, h('div', { class: 'tn-pills' }, pills, customPill), rangeBox);
  }
  return { groupOf };
}

/** @typedef {HTMLElement & { sync: () => void, close: () => void }} FilterButtonsElement */

/**
 * The filters as buttons in one line (0.28, the wide head of tableHead({ filtersShown: 'auto' })): one button per filter, in the order of the
 * definitions. A yes/no filter is a toggle (a tap filters, a second tap stops it); every other filter opens a popover under its button with the
 * control of the filter sheet (options: a list with ticks, several at once, a search above more than 8 values; range: the slider; time: the presets;
 * a yes/no filter with `tri` the segment), the checkboxes placed `into` it and “Clear”. The popover is a kit overlay (above sheets); Escape, a tap
 * outside, Tab out of it and a width change close it, the focus goes back to the button. An active filter's button is marked and names the choice
 * (one value: its text; several: their number). `state` is changed in place, `emit()` after every change; sync() after a change from outside.
 * @param {FilterDef[]} defs
 * @param {FilterState} state
 * @param {() => void} emit
 * @returns {FilterButtonsElement}
 */
export function filterButtons(defs, state, emit) {
  const { groupOf } = filterControls(defs, state, emit);
  /** @type {{ def: FilterDef, b: HTMLButtonElement, val: HTMLElement, n: HTMLElement, keys: string[] }[]} */
  const items = topDefs(defs).map((def) => {
    const keys = [def.key, ...defs.filter((d) => d.into === def.key && d.type === 'bool').map((d) => d.key)];
    const toggle = def.type === 'bool' && !def.tri && keys.length === 1;
    const val = h('span', { class: 'tn-thead-fval tn-ellipsis', hidden: true });
    const n = h('span', { class: 'tn-thead-fn tn-num', hidden: true });
    const b = /** @type {HTMLButtonElement} */ (h('button', {
      class: 'tn-pill tn-thead-fbtn', type: 'button', 'data-key': def.key, 'aria-pressed': toggle ? 'false' : null,
      'aria-haspopup': toggle ? null : 'dialog', 'aria-expanded': toggle ? null : 'false',
      onclick: () => {
        if (toggle) { if (state.f[def.key] === true) delete state.f[def.key]; else state.f[def.key] = true; emit(); return; }
        if (pop && popFor === b) close(false); else open(def, b);
      },
    }, toggle ? icon('check', { size: 12 }) : null, h('span', { class: 'tn-thead-flabel' }, def.label || def.key), val, n, toggle ? null : icon('chevron-down', { size: 14 })));
    return { def, b, val, n, keys };
  });
  const el = h('div', { class: 'tn-thead-filters', role: 'group', 'aria-label': t('filter.title') }, items.map((x) => x.b));

  /** @type {HTMLElement | null} */ let pop = null;
  /** @type {HTMLButtonElement | null} */ let popFor = null;
  /** @type {(() => void) | null} */ let popRun = null;
  /** The filter popover takes input: the page behind it does not scroll while it is open (0.46, js/overlay.js holdScroll). */
  /** @type {(() => void) | null} */ let popUnlock = null;
  let width0 = 0;
  /** @param {boolean} refocus */
  function close(refocus) {
    if (!pop) return;
    removeOverlay(pop);
    const b = popFor;
    pop = null; popFor = null; popRun = null;
    popUnlock?.(); popUnlock = null;
    b?.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', esc, true);
    window.removeEventListener('resize', onResize);
    if (refocus && b?.isConnected) b.focus({ preventScroll: true });
  }
  /** @param {Event} e */
  const outside = (e) => {
    const tgt = /** @type {Node} */ (e.target);
    if (!pop || pop.contains(tgt) || popFor?.contains(tgt)) return;
    close(false);
    if (/** @type {PointerEvent} */ (e).pointerType && /** @type {PointerEvent} */ (e).pointerType !== 'mouse') swallowClick();   // the tap only closes
  };
  /** @param {KeyboardEvent} e */
  const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); } };
  const onResize = () => { if (Math.abs(document.documentElement.clientWidth - width0) >= 1) close(false); };
  /** @param {FilterDef} def @param {HTMLButtonElement} b */
  function open(def, b) {
    close(false);
    hideTooltip();
    const g = groupOf(def, { pop: true, onPick: () => close(true) });
    g.run();
    pop = h('div', {
      class: 'tn-fpop', role: 'dialog', 'aria-label': def.label || def.key, tabindex: '-1',
      /* Tab past the last control (Shift+Tab before the first) closes it: the focus goes back to the button and the Tab moves on from there */
      onkeydown: (/** @type {KeyboardEvent} */ e) => {
        if (e.key !== 'Tab' || !pop) return;
        const all = [...pop.querySelectorAll('button, input, [tabindex="0"]')].filter((x) => x instanceof HTMLElement && !x.hidden && x.offsetParent !== null && !(/** @type {HTMLButtonElement} */ (x).disabled));
        const edge = e.shiftKey ? all[0] : all[all.length - 1];
        if (!all.length || document.activeElement === edge || document.activeElement === pop) close(true);
      },
      onfocusout: (/** @type {FocusEvent} */ e) => { const to = /** @type {Node | null} */ (e.relatedTarget); if (pop && to && !pop.contains(to) && !popFor?.contains(to)) close(false); },
    }, g.el);
    popFor = b; popRun = g.run;
    popUnlock = holdScroll();
    showOverlay(pop, undefined, b);
    placeOverlay(pop, b.getBoundingClientRect(), { align: 'start', within: b });
    b.setAttribute('aria-expanded', 'true');
    width0 = document.documentElement.clientWidth;
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', esc, true);
    window.addEventListener('resize', onResize);
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    /** @type {HTMLElement | null} */
    const first = pop.querySelector(coarse ? '.tn-fopt.is-on, .tn-fopt, [role=slider], button, input' : 'input[type=search], .tn-fopt.is-on, .tn-fopt, [role=slider], button, input');
    (first || pop).focus({ preventScroll: true });
  }
  function sync() {
    const chips = chipsOf(defs, state.f);
    for (const x of items) {
      const mine = chips.filter((c) => x.keys.includes(c.key));
      const on = mine.length > 0;
      x.b.classList.toggle('is-on', on);
      if (x.b.hasAttribute('aria-pressed')) x.b.setAttribute('aria-pressed', String(on));
      const one = mine.length === 1 && x.def.type !== 'bool' ? mine[0] : null;
      x.val.textContent = one ? one.text : '';
      x.val.hidden = !one;
      x.n.textContent = mine.length > 1 ? String(mine.length) : '';
      x.n.hidden = mine.length < 2;
      const name = x.def.label || x.def.key;
      x.b.setAttribute('aria-label', on && !x.b.hasAttribute('aria-pressed') ? `${name}: ${mine.map((c) => (c.key === x.def.key ? c.text : `${c.group} ${c.text}`)).join(', ')}` : name);
    }
    popRun?.();
  }
  sync();
  return /** @type {FilterButtonsElement} */ (Object.assign(el, { sync, close: () => close(false) }));
}

/**
 * filterBar({
 *   placeholder?, filters: [{ key, label, type?: 'options' | 'bool' | 'range' | 'time', … }],
 *     options:  { options: [{ value, label, count? }], single?, pills? = 8, combo? }
 *     bool:     { check?: 'Only failing', labels?: { yes, no }, tri? }
 *     range:    { unit?, min?, max?, step?, steps?, format?(n) }
 *     time:     { presets?: ['1h', '24h', '7d'] (default), custom?: true }
 *   value?: { q: '', f: { key: value } }, onChange(state), count?: (state) → result-count text
 * }) → element with .state and .set(state), .refresh()
 * State values: options string[] · bool true|false · range { min?, max? } · time { preset } | { from?, to? } (days 'YYYY-MM-DD').
 * Without `type` a filter is `options` (existing calls stay valid). Rows are matched with matchFilters(row, state.f, get, { now }).
 * A table with its own head (search, sort, filter and row count in one line) uses tableHead() instead (js/tablehead.js).
 * @param {FilterBarOptions} opts
 * @returns {FilterBarElement}
 */
export function filterBar(opts) {
  const defs = /** @type {FilterDef[]} */ ((opts.filters || []).map((d) => ({ type: 'options', ...d })));
  /** @type {FilterState} */
  const state = { q: opts.value?.q || '', f: structuredClone(opts.value?.f || {}) };
  const input = h('input', {
    class: 'tn-input', type: 'search', placeholder: opts.placeholder || t('filter.search'), value: state.q,
    'aria-label': opts.placeholder || t('filter.searchAria'), enterkeyhint: 'search', autocomplete: 'off', spellcheck: 'false',
    oninput: () => { state.q = input.value; emit(); },
  });
  const countEl = h('span', { class: 'tn-filter-n tn-num' });
  const sheet = filterSheet(defs, state, () => emit());
  const filterBtn = h('button', { class: 'tn-btn tn-btn-default', type: 'button', onclick: () => sheet.open(), 'aria-haspopup': 'dialog' },
    icon('filter'), h('span', null, t('filter.title')), countEl);
  const chips = h('div', { class: 'tn-chips', 'aria-label': t('filter.active') });
  const info = h('div', { class: 'tn-filter-info' });
  const el = h('div', { class: 'tn-filterbar', 'data-inline': opts.inline ? '' : null },
    h('div', { class: 'tn-filter-row' }, h('label', { class: 'tn-search' }, icon('search'), input), defs.length ? filterBtn : null),
    h('div', { class: 'tn-filter-row2' }, chips, info));

  function renderChips() {
    const a = chipsOf(defs, state.f);
    countEl.textContent = a.length ? String(a.length) : '';
    countEl.hidden = !a.length;
    filterBtn.classList.toggle('is-active', a.length > 0);
    chips.replaceChildren(...chipButtons(defs, state, a, emit));
    const txt = opts.count?.(state);
    info.textContent = txt || '';
    /** @type {HTMLElement} */ (el.querySelector('.tn-filter-row2')).hidden = !a.length && !txt;
    el.dispatchEvent(new CustomEvent('tn-filterbar', { bubbles: true }));   // the shell mirrors query and filter count into the toolbar (phone)
  }
  function emit() {
    renderChips();
    sheet.sync();
    opts.onChange?.(structuredClone(state));
  }
  const bar = Object.assign(el, {
    state,
    /** @param {Partial<FilterState>} s */
    set(s) { state.q = s.q || ''; state.f = structuredClone(s.f || {}); input.value = state.q; emit(); },
    refresh: renderChips,
  });
  renderChips();
  return bar;
}

/**
 * The removable chips of the active filters (and “Clear all” from two on). Shared by filterBar and tableHead.
 * @param {FilterDef[]} defs
 * @param {FilterState} state
 * @param {ReturnType<typeof chipsOf>} a
 * @param {() => void} emit
 * @returns {HTMLElement[]}
 */
export function chipButtons(defs, state, a, emit) {
  const out = a.map((c) => h('button', {
    class: 'tn-chip', type: 'button', 'aria-label': t('filter.remove', { group: c.group, label: c.text }),
    onclick: () => { state.f = withoutChip(state.f, c); emit(); },
  }, h('span', { class: 'tn-chip-group' }, `${c.group}${c.sep}`), h('span', null, c.text), icon('x', { size: 12 })));
  if (a.length > 1) out.push(h('button', { class: 'tn-chip tn-chip-clear', type: 'button', onclick: () => { state.f = {}; emit(); } }, t('filter.clearAll')));
  return out;
}
