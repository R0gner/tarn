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
import { segmented } from './controls.js';
import { openSheet } from './sheet.js';
import { numberField, combobox, dateRange, checkbox, rangeSlider } from './inputs.js';
import { t } from './i18n.js';
import { kindOf, chipsOf, withoutChip, matchFilters, cleanValue, presetOn } from './filters-data.js';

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
  /** @type {import('./sheet.js').Sheet | null} */
  let sheet = null;
  /** @type {Array<() => void>} */
  let syncers = [];
  const setValue = (key, v) => { const c = cleanValue(v); if (c === undefined) delete state.f[key]; else state.f[key] = c; };
  function toggle(def, v) {
    const cur = state.f[def.key] || [];
    setValue(def.key, cur.includes(v) ? cur.filter((x) => x !== v) : def.single ? [v] : [...cur, v]);
    emit();
  }
  function groupOf(def) {
    const sync = [];
    let body;
    if (def.type === 'bool') body = def.tri ? boolControl(def, sync) : checkControl(def, sync);
    else if (def.type === 'range') body = (def.steps?.length || (Number.isFinite(def.min) && Number.isFinite(def.max))) ? sliderControl(def, sync) : rangeControl(def, sync);
    else if (def.type === 'time') body = timeControl(def, sync);
    else body = def.combo && (def.options || []).length > (def.pills ?? PILLS_MAX) ? comboControl(def, sync) : pillsControl(def, sync);
    /* checkboxes inside this group (0.21): other bool filters placed `into` it and presets of its own values */
    const inside = defs.filter((d) => d.into === def.key && d.type === 'bool');
    const extras = [...(def.checks || []).map((c) => presetControl(def, c, sync)), ...inside.map((d) => checkControl(d, sync))];
    if (extras.length) body = h('div', { class: 'tn-fgroup-stack' }, body, ...extras);
    const keys = [def.key, ...inside.map((d) => d.key)];
    const clear = h('button', { class: 'tn-fgroup-clear', type: 'button', hidden: true, onclick: () => { keys.forEach((k) => delete state.f[k]); emit(); } }, t('filter.clear'));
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
  function open() {
    const groups = defs.filter((d) => !(d.into && defs.some((x) => x.key === d.into && x !== d))).map(groupOf);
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
