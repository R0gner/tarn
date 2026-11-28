// @ts-check
// tarn · tableHead: the head of a table or list in one line – how many rows (and what they add up to), the sort, the search and the filter.
// Built for the phone first: one line that stays on top while the list scrolls (sticky), so the search is always in reach.
//
//   [ 104 Torrents · 3.82 TB      ]  [Added ↓]  (search)  (filter·2)
//   [ ↑ 4.7 MB/s · ↓ 8.6 MB/s     ]
//   [ Tracker: CZTeam ×  Status: Seeding × ]          ← only while filters are on
//
// Search: the icon turns the line into a field (focus at once, the keyboard opens); rows filter while typing; ✕ or Escape clears and closes it.
// Sort: one button (column + arrow) opens a sheet with every sortable column; a tap sorts by that column (numbers descending first), a tap on the
// current one turns the direction. While the table is a table (wide screen) its column headers sort and the button hides (it stays when the table
// is sorted by a hidden column, a sort key without a column of its own).
// A list that is not a table (mediaRow, metricRow, several groups below one head; 0.23): `sort: { options, value, onChange }` gives the head the same
// button and sheet; the board sorts its rows itself (sortRows) in onChange. The button stays on every width (a list has no column headers).
// Filter: the same sheet as filterBar() (controls by data type: pills, checkbox, slider with two thumbs, time).
import './locales/shell.js';   // shell texts
import { h, cls, mount } from './dom.js';
import { icon } from './icons.js';
import { iconButton } from './primitives.js';
import { openSheet } from './sheet.js';
import { t } from './i18n.js';
import { chipsOf } from './filters-data.js';
import { filterSheet, chipButtons } from './filterbar.js';
import { nextSort } from './table-data.js';

/** @typedef {import('./dom.js').Child} Child */
/** @typedef {import('./filters-data.js').FilterState} FilterState */
/** @typedef {import('./filterbar.js').FilterDef} FilterDef */
/** @typedef {import('./table.js').TableElement} TableElement */
/** @typedef {{ key: string, dir: 'asc' | 'desc' }} SortState */
/** @typedef {{ key: string, label: string, short?: string, align?: 'right', firstDir?: 'asc' | 'desc' }} SortOption one way to sort a list: `short` is the button text (default `label`); the first direction as for a table column (firstDir, else right-aligned descending) */
/** @typedef {{ options: SortOption[], value?: SortState | null, onChange?: (sort: SortState) => void }} ListSort sort of a list without a table (0.23) */
/** @typedef {{ table?: TableElement, sort?: ListSort, filters?: FilterDef[], value?: Partial<FilterState>, onChange?: (state: FilterState) => void, count?: (state: FilterState) => Child, info?: (state: FilterState) => Child, placeholder?: string, search?: boolean, sticky?: boolean, label?: string }} TableHeadOptions sort: a list without a table – the same sort button and sheet; the board sorts its rows in sort.onChange (0.23). count: the first line (rows and what they add up to, e.g. “104 Torrents · 3.82 TB”, “12 of 104 · 410 GB” while filtered); info: an optional second, quieter line (totals); search: false = no search; sticky: false = scrolls away with the page. */
/** @typedef {HTMLElement & { state: FilterState, set: (s: Partial<FilterState>) => void, refresh: () => void, openSearch: () => void, closeSearch: () => void, getSort: () => SortState | null }} TableHeadElement */

/**
 * tableHead({ table | sort, filters?, value?: { q, f }, onChange(state), count(state), info?(state), placeholder?, search?: true, sticky?: true })
 * → element with .state, .set(state), .refresh() (after new rows: count, info, chips), .openSearch(), .closeSearch(), .getSort()
 * A list without a table: sort: { options: [{ key, label, short?, align?, firstDir? }], value?: { key, dir }, onChange(sort) } – the board sorts.
 * Put it straight above its table in the same card: card({ flush: true, bleed: true }, head, table). The table should not draw its own sort bar:
 * table({ sortBar: false }). Filter the rows in onChange (matchFilters, matchQuery) and pass them on with table.update({ rows, resort: true }).
 * @param {TableHeadOptions} opts
 * @returns {TableHeadElement}
 */
export function tableHead(opts) {
  const tbl = opts.table || null;
  const listSort = !tbl && opts.sort?.options?.length ? opts.sort : null;
  /** @type {SortState | null} */
  let listValue = listSort?.value ? { ...listSort.value } : null;
  const defs = /** @type {FilterDef[]} */ ((opts.filters || []).map((d) => ({ type: 'options', ...d })));
  /** @type {FilterState} */
  const state = { q: opts.value?.q || '', f: structuredClone(opts.value?.f || {}) };
  const withSearch = opts.search !== false;
  const sheet = filterSheet(defs, state, () => emit());

  const countEl = h('div', { class: 'tn-thead-count tn-num' });
  const infoEl = h('div', { class: 'tn-thead-info tn-num' });
  const text = h('div', { class: 'tn-thead-text', 'aria-live': 'polite' }, countEl, infoEl);
  const sortText = h('span', { class: 'tn-thead-sorttext' });
  const sortDir = h('span', { class: 'tn-thead-sortdir', 'aria-hidden': 'true' });
  const sortBtn = h('button', { class: 'tn-btn tn-btn-ghost tn-btn-sm tn-thead-sort', type: 'button', 'aria-haspopup': 'dialog', onclick: openSort }, sortText, sortDir);
  const searchBtn = withSearch ? iconButton('search', { label: opts.placeholder || t('thead.search'), className: 'tn-thead-searchbtn', onClick: () => openSearch() }) : null;
  const filterN = h('span', { class: 'tn-thead-n tn-num', hidden: true });
  const filterBtn = defs.length ? iconButton('filter', { label: t('filter.title'), className: 'tn-thead-filterbtn', onClick: () => sheet.open() }) : null;
  if (filterBtn) { filterBtn.setAttribute('aria-haspopup', 'dialog'); filterBtn.append(filterN); }
  const row = h('div', { class: 'tn-thead-row' }, text, tbl || listSort ? sortBtn : null, searchBtn, filterBtn);

  const input = h('input', {
    class: 'tn-input', type: 'search', placeholder: opts.placeholder || t('thead.search'), 'aria-label': opts.placeholder || t('thead.search'),
    enterkeyhint: 'search', autocomplete: 'off', spellcheck: 'false', value: state.q,
    oninput: () => { state.q = input.value; emit(); },
    onkeydown: (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSearch(); } else if (e.key === 'Enter') input.blur(); },
  });
  const hits = h('span', { class: 'tn-thead-hits tn-num', 'aria-live': 'polite' });
  const closeBtn = iconButton('x', { label: t('filter.closeSearch'), className: 'tn-thead-close', onClick: () => closeSearch() });
  const qrow = h('div', { class: 'tn-thead-row tn-thead-q', hidden: true }, h('label', { class: 'tn-search' }, icon('search'), input), hits, closeBtn);
  const chips = h('div', { class: 'tn-chips tn-thead-chips', 'aria-label': t('filter.active'), hidden: true });
  const el = h('div', { class: cls('tn-thead', opts.sticky !== false && 'is-sticky'), role: 'group', 'aria-label': opts.label || t('thead.label') }, row, qrow, chips);

  /* height for the sticky column headers below (table mode): they stick under the head */
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => { const p = el.parentElement; if (p) p.style.setProperty('--tn-thead-h', `${el.offsetHeight}px`); }).observe(el);
  }

  function setSearching(on) {
    row.hidden = on;
    qrow.hidden = !on;
    el.classList.toggle('is-searching', on);
  }
  /** Open the search line; the focus goes in at once (inside the tap, so a phone opens its keyboard). */
  function openSearch() {
    setSearching(true);
    input.focus({ preventScroll: true });
  }
  /** Clear the search and close it; the focus goes back to the search button. */
  function closeSearch() {
    const had = !!state.q;
    state.q = '';
    input.value = '';
    setSearching(false);
    searchBtn?.focus({ preventScroll: true });
    if (had) emit(); else refresh();
  }

  function sortState() { return tbl ? tbl.getSort() : listValue; }
  /** @returns {Array<{ key: string, label?: Child, short?: string, hidden?: boolean, align?: string, firstDir?: 'asc' | 'desc' }>} */
  function sortColumns() { return tbl ? tbl.sortColumns() : listSort ? listSort.options : []; }
  /** @param {SortState} next */
  function setSort(next) {
    if (tbl) { tbl.setSort(next); return; }
    listValue = next;
    paintSort();
    listSort?.onChange?.({ ...next });
  }
  function paintSort() {
    if (!tbl && !listSort) return;
    const s = sortState();
    const c = s && sortColumns().find((x) => x.key === s.key);
    const name = c ? String(c.short ?? c.label ?? '') : t('table.sort');
    sortText.textContent = name;
    sortDir.replaceChildren(s ? icon(s.dir === 'desc' ? 'arrow-down' : 'arrow-up', { size: 14 }) : icon('chevron-down', { size: 14 }));
    sortBtn.setAttribute('aria-label', s && c ? t('thead.sortedBy', { col: name, dir: t(s.dir === 'desc' ? 'table.desc' : 'table.asc') }) : t('table.sort'));
    sortBtn.hidden = !!tbl && !tbl.isList() && !!c && !c.hidden;   // a table sorts by its column headers – unless the sort key has no column (hidden)
  }
  function openSort() {
    if (!tbl && !listSort) return;
    const s = sortState();
    /** @type {import('./sheet.js').Sheet | null} */
    let sh = null;
    const items = sortColumns().map((c) => {
      const on = !!s && s.key === c.key;
      return h('button', {
        class: cls('tn-sortopt', on && 'is-on'), type: 'button', 'aria-pressed': String(on),
        'aria-label': on && s ? `${String(c.label)}, ${t(s.dir === 'desc' ? 'table.desc' : 'table.asc')}` : String(c.label),
        onclick: () => { setSort(nextSort(s, c)); sh?.close('api'); },
      }, h('span', { class: 'tn-sortopt-label' }, c.label), on && s ? icon(s.dir === 'desc' ? 'arrow-down' : 'arrow-up') : null);
    });
    sh = openSheet({ title: t('table.sort'), kind: 'sort', body: h('div', { class: 'tn-sortlist' }, items) });
  }

  function refresh() {
    const c = opts.count?.(state);
    mount(countEl, c ?? null);
    const i = opts.info?.(state);
    mount(infoEl, i ?? null);
    infoEl.hidden = i == null || i === '';
    mount(hits, opts.count?.(state) ?? null);   // its own copy: a node can only stand in one place
    const a = chipsOf(defs, state.f);
    filterN.textContent = a.length ? String(a.length) : '';
    filterN.hidden = !a.length;
    filterBtn?.classList.toggle('is-active', a.length > 0);
    filterBtn?.setAttribute('aria-label', a.length ? t('filter.titleN', { count: a.length }) : t('filter.title'));
    chips.replaceChildren(...chipButtons(defs, state, a, emit));
    chips.hidden = !a.length;
    paintSort();
  }
  function emit() {
    refresh();
    sheet.sync();
    opts.onChange?.(structuredClone(state));
  }
  if (tbl) {
    tbl.addEventListener('tn-table-sort', paintSort);
    tbl.addEventListener('tn-table-mode', paintSort);
  }
  if (state.q) setSearching(true);
  refresh();
  return Object.assign(el, {
    state,
    /** @param {Partial<FilterState>} s */
    set(s) { state.q = s.q || ''; state.f = structuredClone(s.f || {}); input.value = state.q; setSearching(!!state.q); emit(); },
    refresh,
    openSearch,
    closeSearch,
    getSort: () => { const x = sortState(); return x ? { ...x } : null; },
  });
}
