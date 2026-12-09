// @ts-check
// tarn · global search in the toolbar (0.35), the view half; the pure part is js/search-data.js.
//   ≥ 600 px  a field in the toolbar, the hits in a pop-up under it (overlay layer): groups, arrow keys, Enter, Esc, the key “/”
//   < 600 px  a search icon in the toolbar → the search over the whole screen (a modal dialog with one Back level: Back closes it, a pick
//             replaces its entry, so Back from the page a hit opened returns to where the search began)
// The kit never searches itself: it calls the board's run(q, { signal, mode, update }) – debounced, aborted when the query changes – and draws
// the groups it returns. Modes are other uses of the same field (a view's own search, “add to …”).
import './locales/shell.js';   // shell texts
import { h, cls } from './dom.js';
import { icon } from './icons.js';
import { iconButton, goMark, button } from './primitives.js';
import { t } from './i18n.js';
import { showOverlay, removeOverlay, placeOverlay, holdScroll } from './overlay.js';
import { lockScroll, backLayer } from './sheet.js';
import { scopeDensity } from './density.js';
import { imeComposing } from './inputs-data.js';
import { normalizeGroups, stepActive, wantsRun, addRecent, parseRecent, cacheKey, cacheGet, cachePut, isSearchKey, initialsOf, SEARCH_MIN, SEARCH_DEBOUNCE_MS } from './search-data.js';

/** @typedef {import('./search-data.js').SearchConfig} SearchConfig */
/** @typedef {import('./search-data.js').SearchGroup} SearchGroup */
/** @typedef {import('./search-data.js').SearchRow} SearchRow */
/** @typedef {{ open: (o?: { mode?: string | null, query?: string }) => void, close: () => void, refresh: () => void, readonly mode: string | null, readonly isOpen: boolean }} SearchApi app.search (0.35): open() the search (in a mode, with a query), close() it, refresh() asks run() again (after a change that alters the hits, e.g. a toggle in a row). */
/** @typedef {SearchApi & { slot: HTMLElement, setView: (id: string | null, search: string | boolean | undefined) => void, setViewSearch: (on: boolean) => void }} GlobalSearch */

/** Must match the phone toolbar (css/components.css @media (max-width: 599px)). */
const PHONE = window.matchMedia('(max-width: 599px)');
let seqId = 0;

/** @param {Element | null} el */
const editable = (el) => !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLElement && el.isContentEditable));

/**
 * The global search of an app: the toolbar slot (field, phone icon) and its API. Built by createApp({ search }).
 * @param {SearchConfig} cfg
 * @param {{ storeKey: string }} o where the recent queries are kept (localStorage)
 * @returns {GlobalSearch}
 */
export function globalSearch(cfg, { storeKey }) {
  const pid = `tn-gs-${++seqId}`;
  /** @template T @param {T | (() => T)} x @returns {T} */
  const val = (x) => (typeof x === 'function' ? /** @type {() => T} */ (x)() : x);
  /** the settings of a mode: the mode's own over the app's */
  const eff = (/** @type {string | null} */ m) => ({ ...cfg, ...((m && cfg.modes?.[m]) || {}) });
  const minOf = (/** @type {string | null} */ m) => eff(m).min ?? SEARCH_MIN;
  const placeholderOf = (/** @type {string | null} */ m) => val(eff(m).placeholder) || t('search.placeholder');
  const labelOf = (/** @type {string | null} */ m) => val(eff(m).label) || val(eff(m).placeholder) || t('search.open');

  /* ---- state ---- */
  /** @type {string | null} */ let viewMode = null;   // the mode the shown view asks for (ViewDef.search: '<mode>')
  let viewOff = false;                               // the shown view has no global search (ViewDef.search: false)
  /** @type {string | null} */ let viewId = null;
  /** @type {string | null} */ let mode = null;      // the mode in use (the view's, or one opened with app.search.open({ mode }))
  /** @type {Map<string, string>} */ const queries = new Map();   // the last query per mode, kept while the page lives
  let q = '';
  let open = false;        // a search is going on: the field has the focus, or the full-screen search is shown
  let quiet = false;       // Esc hid the pop-up while the field keeps the focus; the next key shows it again
  let act = -1;
  /** @type {{ groups: import('./search-data.js').SearchList[], rows: SearchRow[] }} */
  let shown = { groups: [], rows: [] };
  /** @type {string | null} */ let shownQ = null;   // the query the shown hits answer ('' = the empty field)
  let pending = false, failed = false;
  let timer = 0, seq = 0;
  /** @type {AbortController | null} */ let ctrl = null;
  /** @type {AbortController | null} */ let sugCtrl = null;
  /** @type {Map<string, SearchGroup[] | null>} */ const sug = new Map();   // suggest() per mode, while open
  /** @type {Map<string, { at: number, value: SearchGroup[] }>} */ const cache = new Map();
  /** @type {string[]} */ let recent = [];
  /* read at every opening: another tab of the same board may have added one */
  const loadRecent = () => { try { recent = parseRecent(localStorage.getItem(storeKey)); } catch {} };
  const keyOf = (/** @type {string | null} */ m) => m || '';

  /* ---- toolbar: a field from 600 px, an icon on the phone ---- */
  const input = /** @type {HTMLInputElement} */ (h('input', {
    class: 'tn-input', type: 'search', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': pid, 'aria-autocomplete': 'list',
    autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search',
    onfocus: () => { if (!open && !full) begin(input); },
    oninput: () => { if (!open) begin(input); typed(input.value); },
    onkeydown: (/** @type {KeyboardEvent} */ e) => key(e, input),
    onblur: (/** @type {FocusEvent} */ e) => { const to = e.relatedTarget instanceof Node ? e.relatedTarget : null; if (pop && to && pop.contains(to)) return; if (!full) close('blur'); },
  }));
  const field = h('label', { class: 'tn-search tn-gs-field' }, icon('search'), input);
  const phoneBtn = iconButton('search', { label: t('search.open'), onClick: () => api.open(), className: 'tn-gs-btn' });
  phoneBtn.setAttribute('aria-haspopup', 'dialog');
  const slot = h('div', { class: 'tn-gs' }, field, phoneBtn);
  /* 0.38: a narrow toolbar (a desktop with the inspector open, a long title) gives the view's title the room first: where the field would leave the
     title less than the field's own least width, the field becomes the icon of the phone (it opens the full-screen search). Measured on the
     toolbar's width (not a breakpoint); the toolbar's own size does not change with it, so the observer does not loop. */
  let compact = false;
  const TITLE_MIN = 120;
  function fit() {
    const tb = slot.parentElement;
    const title = /** @type {HTMLElement | null} */ (tb?.querySelector('.tn-toolbar-title'));
    if (!tb || !title || PHONE.matches || slot.hidden) { if (compact) { compact = false; slot.classList.remove('is-compact'); } return; }
    const cut = () => title.scrollWidth > title.clientWidth + 1 && title.clientWidth < Math.min(TITLE_MIN, title.scrollWidth);
    if (compact) { slot.classList.remove('is-compact'); compact = false; }
    if (cut() && document.activeElement !== input) { slot.classList.add('is-compact'); compact = true; }
  }
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => fit());
    requestAnimationFrame(() => { if (slot.parentElement) { ro.observe(slot.parentElement); const tt = slot.parentElement.querySelector('.tn-toolbar-title'); if (tt) new MutationObserver(() => fit()).observe(tt, { characterData: true, childList: true, subtree: true }); } });
  }
  function face() {
    const m = mode;
    input.placeholder = placeholderOf(m);
    input.setAttribute('aria-label', labelOf(m));
    const lab = labelOf(m);
    phoneBtn.setAttribute('aria-label', lab); phoneBtn.dataset.tip = lab;
  }

  /* ---- the list (pop-up or full screen) ---- */
  const list = h('div', { class: 'tn-gs-list', id: pid, role: 'listbox' });
  /** @type {HTMLElement | null} */ let pop = null;
  /** The pop-up takes input (its hits, Retry): the page behind it does not scroll while it is shown (0.47, js/overlay.js holdScroll). */
  /** @type {(() => void) | null} */ let popUnlock = null;
  const dropPop = () => { if (pop) { removeOverlay(pop); pop = null; } popUnlock?.(); popUnlock = null; };
  /** @type {{ dialog: HTMLDialogElement, input: HTMLInputElement, clear: HTMLElement, release: () => void } | null} */ let full = null;
  const cur = () => (full ? full.input : input);

  /** @param {SearchRow} row */
  function media(row) {
    const m = row.media;
    if (m) {
      const round = !!m.round;
      return h('span', { class: cls('tn-gs-media', round && 'is-round'), 'data-ratio': round ? '1:1' : m.ratio || '2:3', 'aria-hidden': 'true' },
        m.image ? h('img', { src: m.image, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', onerror: (/** @type {Event} */ e) => { /** @type {HTMLElement} */ (e.target).hidden = true; } })
          : round ? h('span', { class: 'tn-gs-initials' }, initialsOf(row.title)) : null);
    }
    return row.icon ? h('span', { class: 'tn-gs-icon', 'aria-hidden': 'true' }, icon(row.icon)) : null;
  }
  /** @param {SearchRow} row */
  function action(row) {
    const a = /** @type {NonNullable<SearchRow['action']>} */ (row.action);
    const b = a.onToggle
      ? iconButton(a.icon, { label: a.label, pressed: !!a.pressed, iconPressed: a.iconPressed, onToggle: a.onToggle, className: 'tn-gs-act' })
      : iconButton(a.icon, { label: a.label, className: 'tn-gs-act', onClick: () => { const f = a.onClick; close('pick'); f?.(); } });
    b.addEventListener('click', (e) => e.stopPropagation());   // the button is not the row: its tap does not pick the row
    return b;
  }
  /** @param {SearchRow} row */
  function option(row) {
    const on = row.index === act;
    return h('div', {
      class: cls('tn-gs-opt', on && 'is-active'), role: 'option', id: `${pid}-o${row.index}`, 'aria-selected': String(on), 'aria-label': row.label,
      'data-go': row.go, onclick: () => pick(row), onpointermove: () => mark(row.index, false),
    }, media(row),
    h('span', { class: 'tn-gs-main' }, h('span', { class: 'tn-gs-title tn-ellipsis' }, row.title), row.lines.map((l) => h('span', { class: 'tn-gs-line tn-ellipsis' }, l))),
    row.action && action(row),
    row.go === 'view' || row.go === 'sub' ? goMark(row.go) : null);
  }
  /** the line at the end of the list: searching, failed (with Try again), nothing found */
  function status() {
    const long = wantsRun(q, minOf(mode));
    if (failed) return h('div', { class: 'tn-gs-status is-error', role: 'status' }, h('span', null, t('search.failed')),
      button(t('common.retry'), { variant: 'ghost', small: true, onClick: () => { start(q); cur().focus({ preventScroll: true }); } }));
    if (pending && long) return h('div', { class: 'tn-gs-status', role: 'status' }, icon('spinner'), h('span', null, t('search.searching')));
    if (long && shownQ === q && !shown.rows.length) return h('div', { class: 'tn-gs-status', role: 'status' }, t('search.none', { q: q.trim() }));
    return null;
  }
  function draw() {
    if (!open) return;
    const stale = shownQ !== q && wantsRun(q, minOf(mode));
    const st = status();
    list.classList.toggle('is-stale', stale && shown.rows.length > 0);
    list.setAttribute('aria-label', labelOf(mode));
    list.setAttribute('aria-busy', String(pending));
    list.replaceChildren(...shown.groups.map((g) => h('div', { class: 'tn-gs-group', role: 'group', 'aria-label': g.label || null },
      g.label ? h('div', { class: 'tn-gs-head', 'aria-hidden': 'true' }, g.label) : null,
      g.note ? h('div', { class: 'tn-gs-note' }, g.note) : null,
      g.rows.map(option))), ...(st ? [st] : []));
    mark(act, true);
    if (full) { full.clear.hidden = !full.input.value; return; }
    const any = !quiet && (shown.groups.length > 0 || !!st);
    if (!any) { dropPop(); input.setAttribute('aria-expanded', 'false'); return; }
    if (!pop) {
      /* a press inside keeps the focus in the field (a row is no button), so the field does not close the list before the click */
      pop = h('div', { class: 'tn-gs-pop', onmousedown: (/** @type {MouseEvent} */ e) => { if (!(e.target instanceof Element && e.target.closest('button'))) e.preventDefault(); } }, list);
      popUnlock = holdScroll();
      showOverlay(pop, undefined, input);
    }
    input.setAttribute('aria-expanded', 'true');
    place();
  }
  function place() {
    if (!pop) return;
    const r = field.getBoundingClientRect();
    pop.style.setProperty('--tn-gs-w', `${Math.round(r.width)}px`);
    placeOverlay(pop, r, { align: 'end', within: field });
  }
  /** @param {number} i @param {boolean} scroll */
  function mark(i, scroll) {
    act = i;
    const opts = list.querySelectorAll('.tn-gs-opt');
    opts.forEach((el) => { const on = el.id === `${pid}-o${i}`; el.classList.toggle('is-active', on); el.setAttribute('aria-selected', String(on)); });
    const el = i >= 0 ? list.querySelector(`#${CSS.escape(`${pid}-o${i}`)}`) : null;
    if (el) cur().setAttribute('aria-activedescendant', el.id); else cur().removeAttribute('aria-activedescendant');
    if (el && scroll) el.scrollIntoView({ block: 'nearest' });
  }

  /* ---- asking the board ---- */
  function abort() { seq++; ctrl?.abort(); ctrl = null; clearTimeout(timer); }
  /** @param {SearchGroup[] | null | undefined} g @param {string} query @param {boolean} [partial] */
  function setShown(g, query, partial = false) {
    shown = normalizeGroups(g); shownQ = query;
    if (!partial) pending = false;
    act = Math.min(act, shown.rows.length - 1);
    draw();
  }
  /** @param {string} query */
  function start(query) {
    abort();
    const my = seq, c = new AbortController(), m = mode;
    ctrl = c; pending = true; failed = false; draw();
    const live = () => my === seq && open && !c.signal.aborted;
    /** @type {SearchGroup[] | Promise<SearchGroup[]>} */
    let res;
    try { res = eff(m).run(query, { mode: m, signal: c.signal, update: (g) => { if (live()) setShown(g, query, true); } }); } catch (e) { res = Promise.reject(e); }
    Promise.resolve(res).then((g) => {
      if (!live()) return;
      ctrl = null;
      cachePut(cache, cacheKey(m, query), g, Date.now());
      setShown(g, query);
    }, (e) => {
      if (!live()) return;
      ctrl = null; pending = false; failed = true;
      if (shownQ !== query) { shown = { groups: [], rows: [] }; shownQ = null; }   // no hits of another query beside the failure
      console.warn('tarn search:', e);
      draw();
    });
  }
  /** the empty field: the recent queries (plain search) and what suggest() offers */
  function empty() {
    const m = mode, k = keyOf(m);
    /** @type {SearchGroup[]} */
    const groups = [];
    if (!m && cfg.recent !== false && recent.length) {
      groups.push({ id: 'recent', label: t('search.recent'), items: recent.map((r) => ({ key: `recent:${r}`, title: r, icon: 'clock', stay: true, onPick: () => fill(r) })) });
    }
    const s = eff(m).suggest;
    if (s && !sug.has(k)) {
      sug.set(k, null);
      sugCtrl?.abort();
      const c = new AbortController(); sugCtrl = c;
      Promise.resolve().then(() => s({ mode: m, signal: c.signal })).then((g) => {
        if (c.signal.aborted || !open) return;
        sug.set(k, Array.isArray(g) ? g : []);
        if (mode === m && !wantsRun(q, minOf(m))) empty();
      }, (e) => { if (!c.signal.aborted) console.warn('tarn search suggest:', e); });
    }
    groups.push(...(sug.get(k) || []));
    shown = normalizeGroups(groups); shownQ = q; pending = false; failed = false;
    act = -1;
    draw();
  }
  /** the query changed (typing, a recent query, clearing) @param {string} value */
  function typed(value) {
    q = value;
    queries.set(keyOf(mode), q);
    act = -1; failed = false; quiet = false;
    abort();
    if (!wantsRun(q, minOf(mode))) { empty(); return; }
    const hit = cacheGet(cache, cacheKey(mode, q), Date.now());
    if (hit) { pending = false; setShown(hit, q); return; }
    /* hits of an older query stay, dimmed, until the new ones arrive; what the empty field offered (recent, suggest) is no hit and goes */
    if (!wantsRun(shownQ ?? '', minOf(mode))) { shown = { groups: [], rows: [] }; shownQ = null; }
    pending = true; draw();
    const query = q;
    timer = window.setTimeout(() => { if (open && q === query) start(query); }, cfg.debounce ?? SEARCH_DEBOUNCE_MS);
  }
  /** a recent query into the field @param {string} r */
  function fill(r) {
    const i = cur();
    i.value = r;
    typed(r);
    i.focus({ preventScroll: true });
  }

  /* ---- open, pick, close ---- */
  /** @param {HTMLInputElement} from */
  function begin(from) {
    open = true; quiet = false;
    loadRecent();
    q = from.value;
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', place);
    typed(q);
  }
  /** @param {SearchRow} row */
  function pick(row) {
    const m = mode, query = q.trim();
    if (!m && cfg.recent !== false && wantsRun(query, minOf(m)) && !row.stay) {
      recent = addRecent(recent, query);
      try { localStorage.setItem(storeKey, JSON.stringify(recent)); } catch {}
    }
    const stay = row.stay || !!eff(m).stay;
    if (!stay) close('pick');
    row.onPick?.({ query, mode: m });
    if (stay && open) cur().focus({ preventScroll: true });
  }
  /** @param {string} reason */
  function close(reason) {
    if (!open && !full) return;
    open = false; quiet = false;
    abort(); sugCtrl?.abort(); sugCtrl = null;
    sug.clear(); cache.clear();
    document.removeEventListener('pointerdown', outside, true);
    window.removeEventListener('resize', place);
    dropPop();
    list.replaceChildren();
    shown = { groups: [], rows: [] }; shownQ = null; act = -1; pending = false; failed = false;
    input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant');
    if (full) {
      const f = full; full = null;
      lockScroll(false);
      f.release();
      f.dialog.close(); f.dialog.remove();
      if (reason !== 'pick' && phoneBtn.isConnected && PHONE.matches) phoneBtn.focus({ preventScroll: true });
    }
    slot.hidden = viewOff;   // a view without the global search showed the field only for a mode opened for one task (open() below)
    /* a mode opened for one task (app.search.open({ mode })) ends with it; the field shows the view's search again */
    mode = viewMode;
    input.value = queries.get(keyOf(viewMode)) || '';
    face();
    if ((reason === 'pick' || reason === 'api') && document.activeElement === input) input.blur();
  }
  /** @param {Event} e */
  function outside(e) {
    const n = /** @type {Node} */ (e.target);
    if (full || field.contains(n) || (pop && pop.contains(n))) return;
    close('outside');
  }
  /** @param {KeyboardEvent} e @param {HTMLInputElement} i */
  function key(e, i) {
    if (imeComposing(e)) return;
    const n = shown.rows.length;
    const d = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[e.key];
    if (d) {
      e.preventDefault();
      if (!open) { begin(i); return; }
      if (quiet) { quiet = false; draw(); return; }
      mark(stepActive(act, n, d), true);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const row = act >= 0 ? shown.rows[act] : shownQ === q && wantsRun(q, minOf(mode)) ? shown.rows[0] : null;
      if (row) pick(row);
    } else if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (full) { close('esc'); return; }
      if (pop) { quiet = true; act = -1; draw(); return; }
      if (i.value) { i.value = ''; if (!open) begin(i); typed(''); quiet = true; draw(); return; }
      close('esc'); i.blur();
    } else if (e.key === 'Tab' && !full) close('tab');
  }
  function openFull() {
    const fi = /** @type {HTMLInputElement} */ (h('input', {
      class: 'tn-input', type: 'search', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': pid, 'aria-autocomplete': 'list',
      autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', placeholder: placeholderOf(mode), 'aria-label': labelOf(mode),
      oninput: () => typed(fi.value), onkeydown: (/** @type {KeyboardEvent} */ e) => key(e, fi),
    }));
    fi.value = q;
    const clear = iconButton('x', { label: t('search.clear'), onClick: () => { fi.value = ''; typed(''); fi.focus({ preventScroll: true }); }, className: 'tn-gs-clear' });
    const d = /** @type {HTMLDialogElement} */ (h('dialog', { class: 'tn-gs-full', 'aria-label': labelOf(mode) },
      h('header', { class: 'tn-gs-bar' }, iconButton('arrow-left', { label: t('search.close'), onClick: () => close('x') }), h('label', { class: 'tn-search' }, icon('search'), fi), clear),
      h('div', { class: 'tn-gs-body' }, list)));
    scopeDensity(d, phoneBtn);
    d.addEventListener('cancel', (e) => { e.preventDefault(); close('esc'); });
    document.body.append(d);
    d.showModal();
    lockScroll(true);
    full = { dialog: d, input: fi, clear, release: () => {} };
    full.release = backLayer(() => close('back'));
    fi.focus({ preventScroll: true });
    begin(fi);
  }

  PHONE.addEventListener('change', () => { if (full || open) close('resize'); });
  document.addEventListener('keydown', (e) => {
    if (viewOff || !isSearchKey(e, { editable: editable(document.activeElement), dialog: !!document.querySelector('dialog[open]:modal') })) return;
    e.preventDefault();
    api.open();
  });

  /** @type {GlobalSearch} */
  const api = {
    slot,
    get mode() { return open ? mode : null; },
    get isOpen() { return open || !!full; },
    open({ mode: m, query } = {}) {
      const want = m !== undefined ? m : viewMode;
      if (viewOff && m == null) return;
      if (open || full) close('api');
      mode = want ?? null;
      if (query != null) queries.set(keyOf(mode), String(query));
      else if (mode !== viewMode) queries.set(keyOf(mode), '');
      q = queries.get(keyOf(mode)) || '';
      face();
      /* a view without the global search (search: false) still opens a mode for one task, e.g. its “Add …” button: the field shows for it
         and goes again when it closes */
      if (viewOff && !PHONE.matches) { slot.hidden = false; fit(); }
      if (PHONE.matches || compact) { openFull(); return; }
      input.value = q;
      input.placeholder = placeholderOf(mode); input.setAttribute('aria-label', labelOf(mode));
      if (document.activeElement === input) begin(input); else input.focus({ preventScroll: true });
      input.select();
    },
    close() { close('api'); },
    refresh() {
      cache.clear(); sug.clear();
      if (!open) return;
      if (wantsRun(q, minOf(mode))) start(q); else empty();
    },
    setView(id, search) {
      const m = typeof search === 'string' && cfg.modes?.[search] ? search : null;
      const off = search === false;
      if (id === viewId && m === viewMode && off === viewOff) return;
      if (id !== viewId && (open || full)) close('route');
      viewId = id; viewMode = m; viewOff = off;
      slot.hidden = off;
      if (!open) { mode = viewMode; input.value = queries.get(keyOf(viewMode)) || ''; }
      face();
    },
    /* the view's main filter bar holds the toolbar's search on a phone (one search per view in the toolbar) */
    setViewSearch(on) { slot.classList.toggle('is-yielding', on); },
  };
  face();
  return api;
}
