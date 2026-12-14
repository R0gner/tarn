// @ts-check
// tarn · tableHead: the head of a table or list in one line – how many rows (and what they add up to), the sort, the search and the filter.
// Built for the phone first: one line that stays on top while the list scrolls (sticky), so the search is always in reach.
//
//   [ 104 items · 3.82 TB        ]  [Added ↓]  (search)  (filter·2)
//   [ ↑ 4.7 MB/s · ↓ 8.6 MB/s     ]
//   [ Source: nas-a ×  Status: Running × ]          ← only while filters are on
//
// Search: the icon turns the line into a field (focus at once, the keyboard opens); rows filter while typing; ✕ or Escape clears and closes it.
// Sort: one button (column + arrow) opens a sheet with every sortable column; a tap sorts by that column (numbers descending first), a tap on the
// current one turns the direction. While the table is a table (wide screen) its column headers sort and the button hides (it stays when the table
// is sorted by a hidden column, a sort key without a column of its own).
// A list that is not a table (mediaRow, metricRow, several groups below one head; 0.23): `sort: { options, value, onChange }` gives the head the same
// button and sheet; the board sorts its rows itself (sortRows) in onChange. The button stays on every width (a list has no column headers).
// Filter: the same sheet as filterBar() (controls by data type: pills, checkbox, slider with two thumbs, time).
//
// The wide head (0.28): `search: 'field'` and/or `filtersShown: 'auto'` – where the line has room (its measured width, not a breakpoint):
//
//   [ (search) Search titles       ]  [Group ▾] [Rating ▾] [✓ Favourite]        [Added ↓]  [▦|☰]   1,204 items
//
// the search field on the left, the filters as buttons in the line (filterButtons() in js/filterbar.js), the sort, the layout switch and the count
// on the right. Where it has no room the head is the phone line above (search icon, filter icon with the sheet). Whether it fits is measured
// without the values of active filters (they shorten with “…”), so choosing a filter never flips the head; only a width change does.
// `layout: { value, options: [{ value, icon, label }], onChange }` adds a switch between two or more layouts of the same rows (gallery and table).
import './locales/shell.js';   // shell texts
import { h, cls, mount, widthRuler } from './dom.js';
import { icon } from './icons.js';
import { iconButton } from './primitives.js';
import { segmented } from './controls.js';
import { openSheet } from './sheet.js';
import { t } from './i18n.js';
import { chipsOf } from './filters-data.js';
import { filterSheet, chipButtons, filterButtons } from './filterbar.js';
import { nextSort, headNeed } from './table-data.js';

/** @typedef {import('./dom.js').Child} Child */
/** @typedef {import('./filters-data.js').FilterState} FilterState */
/** @typedef {import('./filterbar.js').FilterDef} FilterDef */
/** @typedef {import('./table.js').TableElement} TableElement */
/** @typedef {{ key: string, dir: 'asc' | 'desc' }} SortState */
/** @typedef {{ key: string, label: string, short?: string, align?: 'right', firstDir?: 'asc' | 'desc' }} SortOption one way to sort a list: `short` is the button text (default `label`); the first direction as for a table column (firstDir, else right-aligned descending) */
/** @typedef {{ options: SortOption[], value?: SortState | null, onChange?: (sort: SortState) => void }} ListSort sort of a list without a table (0.23) */
/** @typedef {{ value: any, icon: string, label: string }} LayoutOption one layout of the rows: icon only in the switch, label = its name (aria-label and hint) */
/** @typedef {{ value?: any, options: LayoutOption[], onChange?: (value: any) => void }} HeadLayout the layout switch (0.28): the board draws the rows in the chosen layout in onChange */
/** @typedef {{ table?: TableElement, sort?: ListSort, filters?: FilterDef[], value?: Partial<FilterState>, onChange?: (state: FilterState) => void, count?: (state: FilterState) => Child, info?: (state: FilterState) => Child, placeholder?: string, search?: boolean | 'icon' | 'field', filtersShown?: 'sheet' | 'auto', layout?: HeadLayout, sticky?: boolean, label?: string }} TableHeadOptions sort: a list without a table – the same sort button and sheet; the board sorts its rows in sort.onChange (0.23). count: the first line (rows and what they add up to, e.g. “104 items · 3.82 TB”, “12 of 104 · 410 GB” while filtered); info: an optional second, quieter line (totals); search: false = no search, 'field' (0.28) = a search field on the left where the line has room; filtersShown: 'auto' (0.28) = the filters as buttons in the line where it has room (default 'sheet': only the filter icon); layout (0.28): a switch between layouts of the rows; sticky: false = scrolls away with the page. */
/** @typedef {HTMLElement & { state: FilterState, set: (s: Partial<FilterState>) => void, refresh: () => void, openSearch: () => void, closeSearch: () => void, getSort: () => SortState | null, getLayout: () => any, setLayout: (v: any) => void, isWide: () => boolean }} TableHeadElement */

/**
 * tableHead({ table | sort, filters?, value?: { q, f }, onChange(state), count(state), info?(state), placeholder?, search?: true | 'field', filtersShown?: 'sheet' | 'auto',
 *   layout?: { value, options: [{ value, icon, label }], onChange(value) }, sticky?: true })
 * → element with .state, .set(state), .refresh() (after new rows: count, info, chips), .openSearch(), .closeSearch(), .getSort(), .getLayout(), .setLayout(v)
 * (no onChange), .isWide() (search field and filter buttons in the line); it fires `tn-thead-mode` (detail { wide }) when the line changes between both.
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
  const searchField = withSearch && opts.search === 'field';
  const inline = opts.filtersShown === 'auto' && defs.length > 0;
  const wantWide = searchField || inline;
  const sheet = filterSheet(defs, state, () => emit());
  const fbtns = inline ? filterButtons(defs, state, () => emit()) : null;
  let layoutValue = opts.layout?.value ?? opts.layout?.options?.[0]?.value;
  const layoutOpts = opts.layout?.options || [];
  const layoutSeg = layoutOpts.length ? segmented({
    options: layoutOpts.map((o) => ({ value: o.value, icon: o.icon, title: o.label })), value: layoutValue, small: true, label: t('thead.layout'), className: 'tn-thead-layout',
    onChange: (v) => { layoutValue = v; paintLayout(); opts.layout?.onChange?.(v); paintSort(); },
  }) : null;
  /* the narrow line (0.51): one button instead of the switch – it shows the next layout and switches to it (two layouts: the other one).
     The switch of two icons took about twice the room and cut the sort name short on a phone. The wide line keeps the switch. */
  const nextLayout = () => layoutOpts[(layoutOpts.findIndex((o) => o.value === layoutValue) + 1) % layoutOpts.length];
  const layoutBtn = layoutOpts.length > 1 ? iconButton(nextLayout().icon, {
    label: t('thead.layoutTo', { name: nextLayout().label }), className: 'tn-thead-layoutbtn',
    onClick: () => { const v = nextLayout().value; layoutValue = v; layoutSeg?.setValue(v); paintLayout(); opts.layout?.onChange?.(v); paintSort(); },
  }) : null;
  function paintLayout() {
    if (!layoutBtn) return;
    const n = nextLayout(), name = t('thead.layoutTo', { name: n.label });
    layoutBtn.replaceChildren(icon(n.icon));
    layoutBtn.setAttribute('aria-label', name);
    layoutBtn.dataset.tip = name;
    layoutBtn.dataset.value = String(n.value);
  }
  paintLayout();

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
  const sorts = !!(tbl || listSort);
  const row = h('div', { class: 'tn-thead-row' }, text, sorts ? sortBtn : null, layoutBtn || layoutSeg, searchBtn, filterBtn);

  const input = h('input', {
    class: 'tn-input', type: 'search', placeholder: opts.placeholder || t('thead.search'), 'aria-label': opts.placeholder || t('thead.search'),
    enterkeyhint: 'search', autocomplete: 'off', spellcheck: 'false', value: state.q,
    oninput: () => { state.q = input.value; emit(); },
    onkeydown: (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSearch(); } else if (e.key === 'Enter') input.blur(); },
  });
  const hits = h('span', { class: 'tn-thead-hits tn-num', 'aria-live': 'polite' });
  const closeBtn = iconButton('x', { label: t('filter.closeSearch'), className: 'tn-thead-close', onClick: () => closeSearch() });
  const qlabel = h('label', { class: 'tn-search' }, icon('search'), input);
  const qrow = h('div', { class: 'tn-thead-row tn-thead-q', hidden: true }, qlabel, hits, closeBtn);
  /* the wide line's search field: the same input, moved here while the line is wide */
  const field = searchField ? h('label', { class: 'tn-search tn-thead-field' }, icon('search')) : null;
  const tail = h('div', { class: 'tn-thead-tail' });
  const chips = h('div', { class: 'tn-chips tn-thead-chips', 'aria-label': t('filter.active'), hidden: true });
  /* the observer follows a ruler, not the head: wide or narrow changes the head's height inside the callback (a ResizeObserver loop;
     a board had to keep a head of its own narrow for it) */
  const ruler = widthRuler();
  const el = h('div', { class: cls('tn-thead', opts.sticky !== false && 'is-sticky'), role: 'group', 'aria-label': opts.label || t('thead.label') }, ruler, row, qrow, chips);

  /* height for the sticky column headers below (table mode): they stick under the head. Written whenever the head can change its height – a width
     or type size change (the ruler), the wide line, the search line, the chips – not from an observer of the head itself (see the ruler) */
  let headH = -1;
  const setHeight = () => { const p = el.parentElement, hh = el.offsetHeight; if (p && hh !== headH) { headH = hh; p.style.setProperty('--tn-thead-h', `${hh}px`); } };
  /* In a narrow container (the phone list; same boundary as table.js) the first wide/narrow decision waits one frame: its measurement needs a
     full layout, and the content below should get its first paint first. The narrow line is already the default there, so nothing visibly moves;
     a wide container measures before the first paint as before. */
  const NARROW_BELOW = 600;
  let measured = false, pendingW = 0, firstRaf = 0;
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width || 0;
      if (!measured && w < NARROW_BELOW) {
        pendingW = w;
        if (!firstRaf) firstRaf = requestAnimationFrame(() => { firstRaf = 0; measured = true; fit(false, pendingW); fitSort(); setHeight(); });
        return;
      }
      measured = true;
      fit(false, w); fitSort(); setHeight();
    }).observe(ruler);
  } else measured = true;
  if (wantWide) document.fonts?.ready.then(() => { if (measured) fit(true); });

  let wide = false, lastW = -1;
  /** Put the parts of the line in the order of the wide or the narrow head (the reading and tab order follow it). The focus stays where it is.
   * @param {boolean} on */
  function arrange(on) {
    const had = document.activeElement;
    if (on) {
      if (field) field.append(input);
      tail.replaceChildren(...[sorts ? sortBtn : null, layoutSeg, text].filter((x) => x != null));
      row.replaceChildren(...[field || searchBtn, fbtns || filterBtn, tail].filter((x) => x != null));
    } else {
      qlabel.append(input);
      row.replaceChildren(...[text, sorts ? sortBtn : null, layoutBtn || layoutSeg, searchBtn, filterBtn].filter((x) => x != null));
    }
    el.classList.toggle('is-wide', on);
    if (had instanceof HTMLElement && had !== document.activeElement && el.contains(had)) had.focus({ preventScroll: true });
  }
  /** Wide or narrow, by the measured width; only a width change (or the fonts) can change it, never a choice in the head.
   * @param {boolean} [force] @param {number} [width] from the ResizeObserver (no layout read before the measurement) */
  function fit(force, width) {
    if (!wantWide) { paintSort(); return; }
    const w = width ?? el.clientWidth;
    if (!w || (w === lastW && !force)) return;
    lastW = w;
    /* Measure the wide line in a hidden probe (same structure, classes and density, taken out of the flow): the real head keeps its current
       arrangement, so a narrow phone does not lay out the page in the wide shape and back just to decide. */
    const tail = h('div', { class: 'tn-thead-tail' }, ...[sorts ? sortBtn : null, layoutSeg, text].filter((x) => x != null).map((x) => /** @type {HTMLElement} */ (x).cloneNode(true)));
    const parts = [field ? field.cloneNode(true) : searchBtn?.cloneNode(true), fbtns ? fbtns.cloneNode(true) : filterBtn?.cloneNode(true), tail].filter((x) => x != null);
    const probe = h('div', { class: 'tn-thead is-wide is-measure tn-thead-probe', 'aria-hidden': 'true' }, h('div', { class: 'tn-thead-row' }, parts));
    const host = el.parentElement || document.body;
    host.append(probe);
    const prow = /** @type {HTMLElement} */ (probe.firstElementChild);
    const cs = getComputedStyle(prow);
    const kids = [...prow.children].filter((k) => k instanceof HTMLElement && !k.hidden && getComputedStyle(k).display !== 'none');
    const n = headNeed(kids.map((k) => k.getBoundingClientRect().width), parseFloat(cs.columnGap) || 0, (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0));
    probe.remove();
    const on = w >= n;
    if (on !== wide) {
      wide = on;
      fbtns?.close();
      arrange(on);
      setSearching(!!state.q);
      refresh();
      el.dispatchEvent(new CustomEvent('tn-thead-mode', { detail: { wide: on } }));
    }
  }

  function setSearching(on) {
    if (wide && field) on = false;   // the wide line has its field: no search line
    row.hidden = on;
    qrow.hidden = !on;
    el.classList.toggle('is-searching', on);
    if (el.isConnected) setHeight();
  }
  /** Open the search line; the focus goes in at once (inside the tap, so a phone opens its keyboard). */
  function openSearch() {
    if (!(wide && field)) setSearching(true);
    input.focus({ preventScroll: true });
  }
  /** Clear the search and close it; the focus goes back to the search button. */
  function closeSearch() {
    const had = !!state.q;
    state.q = '';
    input.value = '';
    setSearching(false);
    if (!(wide && field)) searchBtn?.focus({ preventScroll: true });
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
    const shown = !opts.layout || !!tbl?.isConnected;   // with a layout switch: while the table is not shown (another layout) the button sorts
    sortBtn.hidden = !!tbl && shown && !tbl.isList() && !!c && !c.hidden;   // a table sorts by its column headers – unless the sort key has no column (hidden)
    fitSort();
  }
  /** A crowded narrow line (0.37): the sort name gives way to the count; with no room left even for one letter and “…” the button shows
   * only its arrow (its name stays in aria-label) instead of a sliver of text. */
  function fitSort() {
    sortBtn.classList.remove('is-short');
    if (wide || sortBtn.hidden || !el.isConnected) return;
    const w = sortText.clientWidth;
    if (sortText.scrollWidth > w + 0.5 && w < 2 * (parseFloat(getComputedStyle(sortText).fontSize) || 13)) sortBtn.classList.add('is-short');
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
    chips.hidden = !a.length || (wide && !!fbtns);   // the wide line's filter buttons show the choice themselves
    paintSort();
    if (el.isConnected) setHeight();
  }
  function emit() {
    refresh();
    sheet.sync();
    fbtns?.sync();
    opts.onChange?.(structuredClone(state));
  }
  if (tbl) {
    tbl.addEventListener('tn-table-sort', paintSort);
    tbl.addEventListener('tn-table-mode', paintSort);
  }
  if (state.q) setSearching(true);
  refresh();
  fbtns?.sync();
  return Object.assign(el, {
    state,
    /** @param {Partial<FilterState>} s */
    set(s) { state.q = s.q || ''; state.f = structuredClone(s.f || {}); input.value = state.q; setSearching(!!state.q); emit(); },
    refresh,
    openSearch,
    closeSearch,
    getSort: () => { const x = sortState(); return x ? { ...x } : null; },
    getLayout: () => layoutValue,
    /** @param {any} v */
    setLayout(v) { layoutValue = v; layoutSeg?.setValue(v); paintLayout(); paintSort(); },
    isWide: () => wide,
  });
}
