// @ts-check
// tarn · table: sortable, sticky header, zebra, tappable rows.
// Automatically a two-line list (class .is-list) when the container is narrower than 600 px or the columns
// no longer fit (measured, without horizontal scrolling and without widening the page):
//   Dot   | Title            Value | ›
//         | Tags (tags columns, side by side, no separator – 0.21)
//         | Subtitle (sub columns joined with ·)
import './locales/shell.js';   // shell texts
import { h, cls, widthRuler } from './dom.js';
import { icon } from './icons.js';
import { statusDot, button, iconButton, GO_ICONS, goOf } from './primitives.js';
import { empty } from './components.js';
import { menu } from './widgets.js';
import { listPlaces, wideColumns, listLabelled, sortChoices, nextSort, pickSort, flipSort, opensRow, metricLayout, metricTemplate, metricNeed, isBlankValue, keepOrder, sortedShown } from './table-data.js';
import { sortRows } from './format.js';
import { t } from './i18n.js';

/** @typedef {import('./dom.js').Child} Child */
/** @typedef {import('./primitives.js').Status} Status */
/** @typedef {{ key: string, dir: 'asc' | 'desc' }} SortState */
/** @typedef {{ key: string, label?: Child, get?: (row: any) => any, render?: (row: any) => Child, align?: 'right', width?: number | string, mono?: boolean, wrap?: boolean, sortable?: boolean, mobile?: 'title' | 'suffix' | 'value' | 'sub' | 'metric' | 'tags' | 'action' | 'hide', short?: string, listLabel?: boolean, optional?: boolean, firstDir?: 'asc' | 'desc', hidden?: boolean, sortList?: boolean, whenSorted?: boolean, wide?: boolean }} TableColumn get gives the value for sorting (and the default text); render the cell content. List mode: `suffix` (0.43) = a short quiet fact right after the title on its line (a year, a version; its own column in a wide table), `metric` = a labelled measurement in the row's measurement grid (fixed order), `tags` = a chip (`tag()`, `badge()`) in the row's chip line: every tags column with a value, side by side and wrapping, no separator (0.21), `action` = a control (e.g. a watch toggle) top right that does not open the row; `short` = the label there (default `label`; `''` = a measurement without a label, its value says what it is); `listLabel` = show the label in list mode (default: only for metric); `optional` = a metric only some rows have (progress while loading): an empty value leaves its place in the grid empty, without label and “–”; `firstDir` = the direction a first tap sorts in (default: right-aligned descending, otherwise ascending); `hidden` = only a sort key (offered by a tableHead's sort sheet), no header, no cell; `sortList: false` = not offered in the phone's sort sheet / sort bar (a wide table's header still sorts by it; for what the phone filters rather than sorts); `wide: false` (0.43) = the opposite of `mobile: 'hide'`: a chip, measurement or sub-line value only the list row shows, no column in the wide table; `whenSorted` (0.22) = a column the list row does not show (`mobile: 'hide'` or `hidden` with a `render`) appears labelled in the row while the list is sorted by it – at the end of the chips line (right-aligned; a list without chips: first in the sub line). Who sorts by size sees the size, the row keeps its fixed measurements otherwise. */
/** @typedef {{ columns: TableColumn[], rows?: any[], rowKey?: (row: any) => string | number | null | undefined, onRow?: (row: any) => void, go?: import('./primitives.js').Go, onSort?: (sort: SortState) => void, status?: (row: any) => Status | RowStatus | undefined, sort?: SortState | null, selected?: string | number | null, empty?: string, caption?: string, pageSize?: number, sortBar?: boolean, order?: 'sort' | 'keep', statusWide?: boolean }} TableOptions statusWide: false = the status dot stands only in list mode (a wide table has a state column of its own, the dot column would cost 28 px and say the same twice; 0.21). sortBar: false = no sort bar above the list (a tableHead() carries the sort). order: 'keep' = a live update keeps the rows where they are (no jumping while values overtake each other); a sort change, update({ resort: true }) and new rows still follow the sort. */
/** @typedef {{ tone: Status, label?: string }} RowStatus a row's state with the board's own name (0.37): the dot's name for screen readers and the snapshot, e.g. { tone: 'ok', label: 'Running' } instead of the kit's “OK” */
/** @typedef {{ key: string, label: Child, short?: string, align?: 'right', firstDir?: 'asc' | 'desc', hidden?: boolean }} SortColumn */
/** @typedef {HTMLElement & { update: (o?: { rows?: any[], selected?: string | number | null, resort?: boolean }) => void, getSort: () => SortState | null, setSort: (s: SortState | null) => void, sortColumns: () => SortColumn[], isList: () => boolean }} TableElement The element fires `tn-table-sort` (detail: the sort) when the sort changes and `tn-table-mode` (detail: { list }) when it turns into a list or back. */

/** Rows drawn at first and per step (0.9.2: 50 instead of 20; the next ones come by themselves while scrolling). */
export const PAGE_SIZE = 50;
/** The next rows are drawn when the footer comes within this many px below the visible area. */
export const MORE_AHEAD = 600;

/**
 * table({
 *   columns: [{ key, label, get?(row), render?(row), align?: 'right', width?, mono?, wrap?, sortable?: true,
 *               mobile?: 'title' | 'suffix' | 'value' | 'sub' | 'metric' | 'tags' | 'action' | 'hide', short?, listLabel? }],
 *   rows, rowKey?(row), onRow?(row), go?: 'detail' | 'view' (where onRow leads: chevron or link symbol), status?(row) → Status | { tone, label } (label: the board's name of the state, 0.37), sort?: { key, dir }, selected?: key,
 *   empty?: 'text', caption?, pageSize?: 50 (rows drawn at first and per step; the next ones load while scrolling, “Show more” stays as the fallback; 0 = all)
 * }) → element with .update({ rows, selected })
 * Cells do not wrap (except the title column and wrap: true for longer texts such as schedules).
 * Without mobile: first column = title, last right-aligned = value (unless a column is a metric), rest = sub.
 * @param {TableOptions} opts
 * @returns {TableElement}
 */
export function table(opts) {
  const places = listPlaces(opts.columns);
  const all = opts.columns.map((c, i) => ({ sortable: true, ...c, idx: i, mobile: c.hidden ? 'hide' : places[i] }));
  /* hidden (0.20): a sort key without a column of its own (e.g. “added” for a stable default order); it sorts, but draws no header and no cell */
  const cols = all.filter((c) => !c.hidden);
  const metrics = cols.filter((c) => c.mobile === 'metric');
  const tagCols = cols.filter((c) => c.mobile === 'tags');
  const suffixCols = cols.filter((c) => c.mobile === 'suffix');
  /* wide: false (0.43): a chip or measurement only the list row shows – the wide table has no column for it */
  const wideCols = wideColumns(cols);
  const hasAction = cols.some((c) => c.mobile === 'action');
  /** @param {TableColumn} c */
  const listName = (c) => c.short ?? c.label;
  /** @param {TableColumn} c @param {any} r */
  const val = (c, r) => (c.get ? c.get(r) : r[c.key]);
  /** @param {TableColumn} c @param {any} r */
  const cell = (c, r) => (c.render ? c.render(r) : val(c, r));

  let rows = opts.rows || [];
  /** @type {SortState | null} */
  let sort = opts.sort || null;
  /** @type {string | number | null} */
  let selected = opts.selected ?? null;
  const key = opts.rowKey || ((r) => r.id);
  const pageSize = opts.pageSize ?? PAGE_SIZE;   // drawing many rows is the expensive part (layout), not filtering: stay within the “direct” budget
  /** @type {IntersectionObserver | null} */ let io = null;
  /** @type {any[]} */ let shown = [];
  /** @type {HTMLElement | null} */ let tbody = null;
  /** @type {HTMLElement | null} */ let more = null;
  let drawn = 0;
  /** the row each drawn element stands for (a kept element gets the fresh row of a live update) */
  const rowOf = new WeakMap();
  /** @type {(string | number | null | undefined)[] | null} keys in the order last shown (order: 'keep') */
  let order = null;
  let resort = true;

  const LIST_BELOW = 600; // container width (px) below which the list always appears
  /* Start as a list (the narrow default): the first layout then costs a phone no wide table pass before the measured fit turns it into one. */
  let list = true, natural = 0;
  const wrap = h('div', { class: cls('tn-table-wrap', opts.onRow && 'tn-table-click', opts.onRow && opts.go === 'view' && 'is-go-view', opts.status && opts.statusWide === false && 'tn-status-list', metrics.length && 'has-metrics', tagCols.length && 'has-tags', hasAction && 'has-action') });
  /** The shell can skip measuring the sticky head while the first fit has not run yet (no layout before the table has its mode and metric tracks). */
  /** @type {any} */ (wrap).tnFitPending = true;
  /** @param {boolean} on */
  function setList(on) {
    if (list === on) return;
    list = on; wrap.classList.toggle('is-list', on);
    /* Only the cells of the active mode are in the row (a phone list no longer carries hidden wide cells and duplicate chips, metrics and sub lines):
       switching between table and list draws the drawn rows for the other shape. */
    if (tbody && rows.length) {
      const focused = document.activeElement instanceof HTMLElement && tbody.contains(document.activeElement) ? document.activeElement.dataset.key ?? null : null;
      metW = new WeakMap(); labelW = metrics.map(() => 0); inner = 0;
      tbody.replaceChildren(); drawn = 0; drawMore();
      const again = focused != null ? [...tbody.children].find((tr) => tr instanceof HTMLElement && tr.dataset.key === focused) : null;
      if (again instanceof HTMLElement) again.focus({ preventScroll: true });
    }
  }
  /** @type {boolean | null} */ let announced = list;
  /** @type {number} */ let firstFitRaf = 0;
  /** Tell a tableHead (or the board) when the table turned into a list or back – once per change, not for the measuring in between. */
  function announce() {
    if (announced === list) return;
    announced = list;
    wrap.dispatchEvent(new CustomEvent('tn-table-mode', { bubbles: true, detail: { list } }));
  }
  /** Table or list depending on width. Measure before painting (ResizeObserver runs before paint).
   * @param {number} [width] the container width from the ResizeObserver (no layout read before the fit) */
  function fit(width) {
    const w = width ?? wrap.clientWidth;
    const t = /** @type {HTMLElement | null} */ (wrap.querySelector(':scope > table'));
    if (!w || !t) return;
    /** First fit done: tell the shell that the table no longer waits for its layout before measuring the sticky head. */
    const fitted = () => {
      if (!/** @type {any} */ (wrap).tnFitPending) return;
      /** @type {any} */ (wrap).tnFitPending = false;
      wrap.dispatchEvent(new CustomEvent('tn-table-fit', { bubbles: true }));
    };
    if (list) {
      if (w < LIST_BELOW || w < natural) {
        /* First phone fit: let the rows paint with the default grid and measure the metric tracks right after that paint (out of the render
           path). The shell's sticky-head measurement waits for the fitted event, so neither forces a layout in this frame. */
        if (/** @type {any} */ (wrap).tnFitPending && metrics.length) {
          if (!firstFitRaf) firstFitRaf = requestAnimationFrame(() => { firstFitRaf = 0; fitMetrics(); fitted(); });
          return;
        }
        fitMetrics(); fitted(); return;   // still a list, but its width changed (e.g. an inspector opened): the grid again
      }
      setList(false);
    }
    if (w < LIST_BELOW || t.offsetWidth > w + 0.5) { natural = t.offsetWidth; setList(true); }
    fitMetrics();
    announce();
    fitted();
  }
  /** Measured widths per metrics cell (0.35): a live update that replaces a few rows measures only those, the kept rows keep their figures.
   * Cleared when the width changes (fit from the ResizeObserver: density, font, an inspector) – a full draw makes new cells anyway. */
  /** @type {WeakMap<Element, { values: (number | null)[], blanks: number[], pieces: number[] }>} */
  let metW = new WeakMap();
  /** @type {number[]} */ let labelW = metrics.map(() => 0);
  let inner = 0;
  /** One column template for the measurement grid of the whole list (--tn-met-tracks on the wrap): the same measurement at the same x in every row. */
  function fitMetrics() {
    if (!list || !metrics.length || !wrap.isConnected) return;
    const cells = /** @type {HTMLElement[]} */ ([...wrap.querySelectorAll('td.tn-td-metrics')]);
    if (!cells.length) return;
    const todo = cells.filter((td) => !metW.has(td));
    if (todo.length) {
      const got = todo.map(() => ({ values: metrics.map(() => /** @type {number | null} */ (null)), blanks: metrics.map(() => 0), pieces: metrics.map(() => 0) }));
      /* Measure clones in one hidden probe (two small layout passes) instead of changing classes on every metric cell of the whole list
         (three layouts of every row). The probe carries the same metric line, label and value classes. */
      const probe = h('div', { class: 'tn-met-probe tn-met-measure', 'aria-hidden': 'true' });
      /** @type {{ j: number, i: number, k: HTMLElement, v: HTMLElement, lv: HTMLElement, text: string | null }[]} */
      const items = [];
      todo.forEach((td, j) => [...td.children].forEach((lv, i) => {
        if (i >= metrics.length) return;
        const [k, v] = /** @type {HTMLElement[]} */ ([...lv.children]);
        const ck = /** @type {HTMLElement} */ (k.cloneNode(true)), cv = /** @type {HTMLElement} */ (v.cloneNode(true));
        const row = /** @type {HTMLElement} */ (h('span', { class: 'tn-lv' }, ck, cv));
        probe.append(row);
        items.push({ j, i, k: ck, v: cv, lv: row, text: v.textContent });
      }));
      if (items.length) {
        wrap.append(probe);
        for (const it of items) {
          labelW[it.i] = Math.max(labelW[it.i], it.k.scrollWidth || 0);
          const w = it.v.scrollWidth || 0;
          if (isBlankValue(it.text)) got[it.j].blanks[it.i] = w;   // “–”: not the width of a real value
          else got[it.j].values[it.i] = w;
        }
        inner ||= parseFloat(getComputedStyle(items[0].lv).columnGap) || 0;
        probe.className = 'tn-met-probe tn-met-measure-min';
        for (const it of items) got[it.j].pieces[it.i] = it.v.offsetWidth || 0;
        probe.remove();
      }
      todo.forEach((td, j) => metW.set(td, got[j]));
    }
    const all = cells.map((td) => /** @type {{ values: (number | null)[], blanks: number[], pieces: number[] }} */ (metW.get(td)));
    const needs = metrics.map((_, i) => metricNeed(labelW[i], /** @type {number[]} */ (all.map((m) => m.values[i]).filter((v) => v != null)), inner,
      Math.max(0, ...all.map((m) => m.pieces[i])), Math.max(0, ...all.map((m) => m.blanks[i]))));
    const { cols: n, tracks } = metricLayout(needs, cells[0].clientWidth, parseFloat(getComputedStyle(cells[0]).columnGap) || 0);
    const tpl = metricTemplate(tracks);
    if (wrap.style.getPropertyValue('--tn-met-tracks') !== tpl) wrap.style.setProperty('--tn-met-tracks', tpl);
    if (wrap.dataset.metCols !== String(n)) wrap.dataset.metCols = String(n);
  }
  /** A width change: measure every cell again (density, font or the room may have changed).
   * @param {ResizeObserverEntry[]} [entries] */
  function refit(entries) { metW = new WeakMap(); labelW = metrics.map(() => 0); inner = 0; fit(entries && entries[0] ? entries[0].contentRect.width : undefined); }
  /* the observer watches a ruler, not the wrap: turning into a list changes the wrap's height inside the callback – on a phone at the
     first draw of a table that already has rows – and that was a ResizeObserver loop (dom.js widthRuler) */
  const ruler = widthRuler();
  new ResizeObserver(refit).observe(ruler);

  /** @param {TableColumn} c */
  function headCell(c) {
    const active = sort?.key === c.key;
    const label = c.sortable
      ? h('button', { class: 'tn-th-btn', type: 'button', onclick: () => toggleSort(c) },
        h('span', null, c.label), h('span', { class: 'tn-sort', 'aria-hidden': 'true' }, active && sort ? icon(sort.dir === 'desc' ? 'arrow-down' : 'arrow-up', { size: 12 }) : null))
      : c.label;
    return h('th', {
      scope: 'col', class: cls(c.align === 'right' && 'tn-right', active && 'is-sorted'),
      'aria-sort': active && sort ? (sort.dir === 'desc' ? 'descending' : 'ascending') : null,
      style: c.width ? { width: typeof c.width === 'number' ? `${c.width}px` : c.width } : null,
    }, label);
  }
  /** @param {TableColumn} c */
  function toggleSort(c) { setSort(nextSort(sort, c)); }
  /** @param {{ key: string, dir: 'asc' | 'desc' }} next */
  function setSort(next) {
    sort = next;
    opts.onSort?.(sort);
    resort = true;
    render();
    wrap.dispatchEvent(new CustomEvent('tn-table-sort', { bubbles: true, detail: sort }));
  }
  /** List mode hides the header: above the rows a menu picks the column ("By Name") and a button beside it shows the direction as an arrow
   * and flips it (round 11: flipping by picking the same column again was not found on a phone). */
  function sortBar() {
    if (opts.sortBar === false) return null;
    const choices = sortChoices(all, sort);
    if (choices.length < 2) return null;
    const cur = sort && all.find((c) => c.key === sort?.key);
    /* a selector, not status: the text plus the chevron menu() adds – one symbol, no leading icon */
    const btn = button(cur ? t('table.sortedBy', { col: String(listName(cur) ?? '') }) : t('table.sort'), { variant: 'ghost', small: true });
    btn.setAttribute('aria-label', cur ? t('table.sortedBy', { col: String(listName(cur) ?? '') }) : t('table.sort'));
    menu(btn, choices.map((o) => {
      const c = /** @type {TableColumn} */ (all.find((x) => x.key === o.key));
      return { label: String(o.label), checked: o.checked, onClick: () => setSort(pickSort(sort, c)) };
    }), { label: t('table.sort') });
    const s = cur ? sort : null;
    const dir = s ? iconButton(s.dir === 'desc' ? 'arrow-down' : 'arrow-up', {
      label: t(s.dir === 'desc' ? 'table.desc' : 'table.asc'), className: 'tn-table-dir', onClick: () => setSort(flipSort(s)),
    }) : null;
    return h('div', { class: 'tn-table-sortbar' }, btn, dir);
  }
  /** @param {TableColumn} c @param {any} r @param {Child} content */
  function labelled(c, r, content) {
    return h('span', { class: 'tn-lv' }, h('span', { class: 'tn-lv-k' }, listName(c)), h('span', { class: 'tn-lv-v' }, content ?? '–'));
  }
  /** A measurement in list mode; an optional one without a value keeps its place in the grid but stays empty (no label, no “–”).
   * @param {TableColumn} c @param {any} r */
  function metricCell(c, r) {
    const x = cell(c, r);
    if (c.optional && (x == null || x === '')) return h('span', { class: 'tn-lv tn-lv-empty' }, h('span', { class: 'tn-lv-k' }), h('span', { class: 'tn-lv-v' }));
    return labelled(c, r, x);
  }
  /** A suffix column's value inside the title cell, shown in list mode only (0.43): the year after a book's name, on the title's line and in its
   * two-line clamp; in a wide table the column keeps its own cell. Nothing when the row has no value.
   * @param {TableColumn} c @param {any} r */
  function suffixOf(c, r) {
    const x = cell(c, r);
    return x == null || x === '' ? null : h('span', { class: 'tn-td-suffix tn-list-only' }, x);
  }
  /** @param {any} r */
  function bodyRow(r) {
    const k = key(r);
    const st0 = opts.status?.(r);
    /* a state with the board's own name (0.37): the dot says “Running”, not the kit's general “OK” */
    const st = st0 && typeof st0 === 'object' ? st0.tone : st0, stName = st0 && typeof st0 === 'object' ? st0.label : undefined;
    const onRow = opts.onRow;
    /* the row a tap opens: looked up when tapped, so a live update that keeps this element (same content, 0.35) hands over the fresh row */
    const cur = (/** @type {EventTarget | null} */ el) => (el && rowOf.get(/** @type {Element} */ (el))) ?? r;
    /** @type {HTMLElement[]} */
    const cells = [];
    if (opts.status) cells.push(h('td', { class: 'tn-td-status', 'data-m': 'status' }, statusDot(st || 'unknown', stName ? { title: stName } : undefined)));
    if (list) {
      for (const c of cols) {
        if (c.mobile !== 'title' && c.mobile !== 'value' && c.mobile !== 'action') continue;
        const content = c.mobile === 'title' && suffixCols.length ? [cell(c, r), ...suffixCols.map((x) => suffixOf(x, r))] : cell(c, r);
        cells.push(h('td', {
          class: cls(c.align === 'right' && 'tn-right', c.mono && 'tn-mono', c.wrap && 'tn-wrap', c.mobile === 'title' && 'tn-td-title'), 'data-m': c.mobile,
        }, c.mobile === 'value' && listLabelled(c, 'value') ? [h('span', { class: 'tn-lv-k tn-list-only' }, listName(c), ' '), content] : content));
      }
      const subs = cols.filter((c) => c.mobile === 'sub').map((c) => [c, cell(c, r)]).filter(([, x]) => x != null && x !== '')
        .map(([c, x]) => (listLabelled(c, 'sub') ? labelled(c, r, x) : x));
      const tagCells = tagCols.map((c) => cell(c, r)).filter((x) => x != null && x !== '');
      /* whenSorted (0.22): the sorted value the row would not show otherwise – at the end of the chips line (right-aligned, no extra line while it fits),
         without a chips line first in the sub line */
      const by = sortedShown(all, sort);
      if (by) { const v = labelled(by, r, cell(by, r)); v.classList.add('tn-lv-sorted'); if (tagCols.length) tagCells.push(v); else subs.unshift(v); }
      if (metrics.length) cells.push(h('td', { class: 'tn-td-metrics', 'data-m': 'metrics', 'aria-hidden': 'true' }, metrics.map((c) => metricCell(c, r))));
      if (tagCols.length) cells.push(h('td', { class: 'tn-td-tags', 'data-m': 'tagline', 'aria-hidden': 'true' }, tagCells));
      const subline = subs.flatMap((x, i) => (i ? [h('span', { class: 'tn-sep-dot' }, ' · '), x] : [x]));
      if (subline.length) cells.push(h('td', { class: 'tn-td-m', 'data-m': 'subline', 'aria-hidden': 'true' }, subline));
      if (onRow) cells.push(h('td', { class: 'tn-td-go', 'aria-hidden': 'true' }, icon(GO_ICONS[goOf(opts.go)])));
    } else {
      for (const c of wideCols) {
        const content = c.mobile === 'title' && suffixCols.length ? [cell(c, r), ...suffixCols.map((x) => suffixOf(x, r))] : cell(c, r);
        cells.push(h('td', {
          class: cls(c.align === 'right' && 'tn-right', c.mono && 'tn-mono', c.wrap && 'tn-wrap', c.mobile === 'title' && 'tn-td-title'), 'data-m': c.mobile,
        }, content));
      }
      if (onRow) cells.push(h('td', { class: 'tn-td-go', 'aria-hidden': 'true' }, icon(GO_ICONS[goOf(opts.go)])));
    }
    const tr = h('tr', {
      class: cls(k != null && k === selected && 'is-selected'),
      tabindex: opts.onRow ? '0' : null, 'data-key': k ?? null, 'data-go': opts.onRow ? goOf(opts.go) : null,
      onclick: onRow ? (/** @type {MouseEvent} */ e) => { if (opensRow(/** @type {any} */ (e.target), e.currentTarget, /** @type {any[]} */ (e.composedPath()))) onRow(cur(e.currentTarget)); } : null,
      onkeydown: onRow ? (/** @type {KeyboardEvent} */ e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onRow(cur(e.currentTarget)); } } : null,
    }, cells);
    rowOf.set(tr, r);
    return tr;
  }
  /** Live update in place (0.35): the same rows in the same order (order 'keep', no new sort) – only the drawn rows whose content changed are
   * replaced; the rows drawn so far, the table/list mode and the scroll position stay. Rebuilding every row and measuring the mode again cost a
   * 151-row live list 1.3 s per update on a phone (4× CPU), every 2.5 s (found by: board). false = the rows changed, draw anew.
   * @param {any[]} next */
  function patch(next) {
    if (!tbody || !wrap.contains(tbody)) return false;
    if (!order || next.length !== order.length || next.some((r, i) => key(r) !== order?.[i])) return false;
    shown = next;
    const trs = /** @type {HTMLElement[]} */ ([...tbody.children]);
    if (trs.length !== drawn) return false;
    let changed = false;
    for (let i = 0; i < drawn; i++) {
      const fresh = bodyRow(shown[i]);
      if (trs[i].isEqualNode(fresh)) rowOf.set(trs[i], shown[i]);
      else { trs[i].replaceWith(fresh); changed = true; }
    }
    if (changed) fitMetrics();
    return true;
  }
  function drawMore() {
    if (!tbody || !more) return;
    const next = shown.slice(drawn, pageSize > 0 ? drawn + pageSize : undefined);
    tbody.append(...next.map(bodyRow));
    drawn += next.length;
    fitMetrics();
    const left = shown.length - drawn;
    more.hidden = left <= 0;
    /** @type {HTMLElement} */ (more.querySelector('.tn-table-more-n')).textContent = t('table.shown', { shown: drawn, total: shown.length });
    // still near the visible area after these rows (short rows, a tall screen): observe anew, the observer reports the current state at once
    if (io && left > 0) { io.unobserve(more); io.observe(more); }
  }
  /** Load on scroll: the footer coming within MORE_AHEAD px of the visible area draws the next rows; the button stays as the fallback. */
  function watchMore() {
    io?.disconnect();
    io = null;
    if (!more || pageSize <= 0 || typeof IntersectionObserver !== 'function') return;
    io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && more && !more.hidden && more.isConnected) drawMore();
    }, { rootMargin: `0px 0px ${MORE_AHEAD}px 0px` });
    io.observe(more);
  }
  /** the rows in the current sort */
  function sorted() {
    const sk = sort;
    const c = sk && all.find((x) => x.key === sk.key);
    return sk && c ? sortRows(rows, (/** @type {any} */ r) => val(c, r), sk.dir) : rows;
  }
  function render() {
    shown = sorted();
    if (opts.order === 'keep' && !resort) shown = keepOrder(order, shown, key);
    resort = false;
    order = shown.map(key);
    drawn = 0;
    if (!shown.length) {
      io?.disconnect(); io = null; wrap.classList.remove('is-list');
      wrap.replaceChildren(ruler, empty({ title: opts.empty || t('common.noEntries'), compact: true }));
      if (wrap.isConnected && /** @type {any} */ (wrap).tnFitPending) { /** @type {any} */ (wrap).tnFitPending = false; wrap.dispatchEvent(new CustomEvent('tn-table-fit', { bubbles: true })); }
      return;
    }
    if (list) wrap.classList.add('is-list'); else wrap.classList.remove('is-list');
    tbody = h('tbody');
    more = h('div', { class: 'tn-table-more', hidden: true },
      h('span', { class: 'tn-table-more-n' }),
      button(t('table.more'), { variant: 'ghost', small: true, onClick: () => drawMore() }));
    wrap.replaceChildren(ruler, ...[sortBar()].filter((x) => x != null), h('table', { class: 'tn-table' },
      opts.caption && h('caption', { class: 'tn-sr' }, opts.caption),
      h('thead', null, h('tr', null, opts.status && h('th', { class: 'tn-td-status', 'aria-label': 'Status' }), wideCols.map(headCell), metrics.length ? h('th', { class: 'tn-td-metrics' }) : null, tagCols.length ? h('th', { class: 'tn-td-tags' }) : null, h('th', { class: 'tn-td-m' }), opts.onRow && h('th', { class: 'tn-td-go' }))),
      tbody), more);
    drawMore();
    watchMore();
    natural = 0; fit();
  }
  const tableEl = Object.assign(wrap, {
    /** @param {{ rows?: any[], selected?: string | number | null, resort?: boolean }} [o] */
    update(o = {}) {
      if ('rows' in o) rows = o.rows || [];
      if ('selected' in o) selected = o.selected ?? null;
      if (o.resort) resort = true;
      if (opts.order === 'keep' && !resort && rows.length && patch(keepOrder(order, sorted(), key))) return;
      render();
    },
    getSort: () => (sort ? { ...sort } : null),
    /** @param {SortState | null} s */
    setSort: (s) => setSort(/** @type {SortState} */ (s)),
    /** @returns {SortColumn[]} */
    sortColumns: () => sortChoices(all, sort).map((o) => {
      const c = /** @type {TableColumn} */ (all.find((x) => x.key === o.key));
      return { key: c.key, label: c.label, short: c.short, align: c.align, firstDir: c.firstDir, hidden: !!c.hidden };
    }),
    isList: () => list,
  });
  render();
  return tableEl;
}
