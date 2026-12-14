// @ts-check
// tarn · App shell: sidebar + toolbar + content + inspector, hash router, detail logic, theme.
//   ≥ 1000 px  fixed sidebar (collapsible, remembered), detail in the inspector on the right (non-modal)
//   700–999    sidebar as overlay (burger), detail as a panel from the right over the list (modal, scrim; Back, Esc,
//              swipe right close it)
//   < 700      burger → sidebar overlay, detail as bottom sheet (swipe down, background locked)
// Detail state lives in the hash (#/view?open=id): the Back button closes the detail.
import './locales/shell.js';   // shell texts
import { h, cls, mount, tokenMs } from './dom.js';
import { icon } from './icons.js';
import { iconButton, button, badge } from './primitives.js';
import { segmented, tooltip } from './controls.js';
import { field, select } from './inputs.js';
import { banner, empty, errorState, loading, toolbarRow, kv, list, metricRow, card } from './components.js';
import { VERSION } from './version.js';
import { openSheet, lockScroll, setBackHook } from './sheet.js';
import { parseHash, buildHash, resolveViews, viewParamsDiffer, viewParams, compilePaths } from './router.js';
import { navStack, subStackFor, originOf, pageBack, boardBack, withLayer, withoutLayer, backStep, plan } from './levels.js';
import { fmtAgo, fmtFull, fmtDuration, setByteUnits } from './format.js';
import { favicon } from './favicon.js';
import { getDensity, setDensity, setViewDensity, scopeDensity } from './density.js';
import { menu, toast } from './widgets.js';
import { showOverlay, removeOverlay, placeOverlay, holdScroll } from './overlay.js';
import { t, setLocale, setTimeZone, addMessages, resolveLocale, KIT_LOCALES, LOCALE_NAMES } from './i18n.js';
import { boardSwitcher, boardIcon } from './boards.js';
import { normalizeBoards } from './boards-data.js';
import { notifications, openInstallHint } from './notifications.js';
import { detectPlatform, manualInstall, browserEnv } from './notifications-data.js';
import { findRange, RANGE_PRESETS } from './prom-data.js';
import { combineSources } from './data.js';
import { viewportDebug, wantsViewportDebug } from './viewport-debug.js';
import { globalSearch } from './search.js';

/** @typedef {import('./dom.js').Child} Child */
/** @typedef {import('./primitives.js').Status} Status */
/** @typedef {import('./data.js').DataSource} DataSource */
/** @typedef {import('./data.js').DataState} DataState */
/** @typedef {import('./prom-data.js').TimeRange} TimeRange */
/** @typedef {import('./boards-data.js').BoardList} BoardList */
/** @typedef {import('./boards-data.js').BoardCategory} BoardCategory */
/** @typedef {{ icon?: string, color?: string }} IconSpecObject Board icon drawn by favicon(): a Lucide name and a colour token name. */
/** @typedef {{ title: string, sub?: Child, body?: Child }} DetailContent What detail() returns for the inspector, panel or bottom sheet. sub: a text or (0.22) a node, e.g. the thing's chips. */
/** @typedef {{ n: number | string | null | undefined, tone?: Status }} CountSpec Nav counter with a colour. */
/** @typedef {{ app: App, view: string | undefined, params: Record<string, string>, open: string | null, src: DataState | null, data: any }} ViewContext Argument of render(), detail() and count(). */
/** @typedef {{ key: string, label: string, params?: Record<string, string>, icon?: string, count?: number | string | CountSpec | null, active?: boolean }} NavEntry One navigation entry of a view with `entries` (e.g. one per order): links to the view with `params`; active when the view is shown and every param matches, or when `active` says so. */
/** @typedef {{ label?: string | (() => string), collapsible?: boolean, collapsed?: boolean }} NavGroupDef A navigation group (`createApp({ navGroups: { id: … } })`, views refer to it with `group: id`): heading text, and whether a tap on the heading folds the group (the choice is kept per browser). */
/** @typedef {{ text?: string, version?: string, links?: { label: string, href: string, sub?: string }[] }} AboutSpec What the "About" sheet shows (0.29): text = the board's purpose in one or two sentences, version = the board's own version or build, links = rows that lead elsewhere (`#/view` stays in the board, http(s) opens a new tab). The kit adds its own version. */
/** @typedef {{ id: string, label: string | (() => string), group?: string | (() => string), icon?: string, hidden?: boolean | ((ctx: ViewContext) => boolean), count?: number | string | CountSpec | null | ((ctx: ViewContext) => number | string | CountSpec | null | undefined), render: (ctx: ViewContext) => Child, detail?: (id: string, ctx: ViewContext) => DetailContent | null | undefined, source?: DataSource, freshness?: 'view' | 'app', entries?: (ctx: ViewContext) => NavEntry[] | null | undefined, title?: (ctx: ViewContext) => string | null | undefined, info?: (ctx: ViewContext) => (() => void) | null | undefined, infoIcon?: string, sub?: boolean, parent?: string | ((ctx: ViewContext) => string | null | undefined), density?: 'compact' | 'comfortable', countEvery?: number, search?: boolean | string, load?: () => Promise<any> }} ViewDef One view of the app (a navigation entry). `source`: queries only this view needs – started when the view is shown, stopped when it is left, merged with the app's source (ctx.data, banners, source list). `freshness`: whose age the toolbar text shows – the view's own source (default when it has one) or the app's. `entries`: the view appears in the navigation as these entries (one per thing it shows, e.g. per order) instead of one entry. `title`: toolbar title from the data (default: label). `info`: returns what a tap on the ⓘ next to the toolbar title does (e.g. open a sheet with details); null hides the button. `infoIcon`: the button's icon when it opens a thing's details rather than an explanation (e.g. 'file-text'; default 'info', which stays for explanations). `sub` (0.32): a subpage – a page of one thing (too big for a detail) one level above the page it was opened from: not in the navigation, the navigation marks its origin, the toolbar shows Back, Back returns to the origin where it was left. `parent`: the view assumed as a subpage's origin when it is opened directly (deep link; default the default view), a function may ask the data. `countEvery` (0.34, ms): with its own `source`, the shell loads that source this often while the view is not shown (first right after the start), so that `count(ctx)`, `hidden(ctx)` and `entries(ctx)` – which see the view's own data like `render` – stay current without the view being open. `density` (0.31): 'comfortable' gives this view the comfortable density inside a compact page – its content, inspector, detail sheet and the overlays opened from it; the frame stays as it is, a comfortable page stays comfortable everywhere (docs/shell.md “Density per view”). `search` (0.35): the global search on this view – false hides it, a mode id of createApp({ search: { modes } }) makes the toolbar's field search in that mode here (docs/shell.md “Global search”). `load` (0.55): the rest of the view (render, detail, source, count, countEvery, title, parent …) comes from this function on first need – a promise of the parts, or of a module whose default export they are; label, group, icon, search and `sub` stay in the definition, so the navigation and the history are there at once. The shell loads the view before it shows it (loading state meanwhile, an error state with retry if it fails) and, after the start, every other such view one after another when the page is idle (docs/shell.md “Views loaded on demand”). */
/**
 * @typedef {{
 *   views: ViewDef[],
 *   defaultView?: string,
 *   title?: string | (() => string),
 *   root?: HTMLElement,
 *   inspector?: boolean,
 *   source?: DataSource,
 *   icon?: string | IconSpecObject,
 *   favicon?: IconSpecObject,
 *   boards?: BoardList | string | (() => BoardList | string),
 *   categories?: BoardCategory[] | (() => BoardCategory[]),
 *   boardId?: string,
 *   locale?: string,
 *   fallbackLocale?: string,   // language for browsers none of whose languages is offered (default 'en'); the language menu stays
 *   locales?: string[],
 *   messages?: Record<string, Record<string, any>>,
 *   timeZone?: string,
 *   bytes?: 'binary' | 'decimal',   // how fmtBytes counts on this page: binary 1024 (default) or decimal 1000 (GB = 10⁹, as df -H and most CLIs)
 *   toolbarExtra?: Child,
 *   densitySwitch?: boolean,   // a compact ↔ comfortable choice in the settings sheet (stored; for galleries and boards that offer both)
 *   notifications?: import('./notifications-data.js').NotificationsOptions,   // adds the entry "Notifications" (web push, browser half) to the sidebar; README "Notifications"
 *   back?: 'levels' | 'history',   // 'levels' (default): Back closes the topmost layer, then goes to the default view, then leaves; 'history': every view change is a history entry (before 0.6.0)
 *   ranges?: TimeRange[],   // presets of the time range control (default 1 h, 6 h, 24 h, 7 d, 30 d); a preset with `label` shows that text
 *   range?: string,   // id of the range at start (default: the first preset); the control only shows while a source follows the range
 *   exitHint?: boolean,   // installed app (display-mode standalone, minimal-ui, fullscreen) with back 'levels': Back on the default view first shows "Press back again to close" (default true)
 *   navGroups?: Record<string, NavGroupDef>,   // navigation groups by id (views: `group: id`): label, collapsible (0.11.0)
 *   rail?: boolean | { motion?: boolean },   // desktop (≥ 1000 px): the collapsed sidebar stays as a rail of icons that keep their place (0.29); motion: the content slides when it folds (default true; reduced motion: none)
 *   about?: AboutSpec | (() => AboutSpec),   // adds the entry "About" to the sidebar foot: the board's purpose, version and links in a sheet (0.29)
 *   router?: 'hash' | 'board',   // 'board': the board keeps its own hash router and tells the shell what to show with app.show() (0.29; a board moving onto the kit view by view)
 *   paths?: import('./router.js').PathDef[],   // addresses with paths (0.32): [{ path: 'catalog/item/:id', view: 'item', params? }] – read and built (app.go writes the path)
 *   redirect?: (hash: string) => string | null | undefined,   // the board's old addresses (0.32): asked before the router reads a hash; a hash in return replaces it
 *   search?: import('./search-data.js').SearchConfig,   // the search over everything in the toolbar (0.35): run(q, { signal, mode, update }) → groups of hits; docs/shell.md “Global search”
 * }} AppConfig Options of createApp(). title, boards, categories and view labels may be functions (evaluated after the locale is set).
 */
/** @typedef {{ el: HTMLElement, readonly view: string | null, readonly openId: string | null, go: (view: string, o?: { open?: string, params?: Record<string, string>, replace?: boolean }) => Promise<void>, back: () => void, open: (id: string, o?: { stack?: boolean }) => void, closeDetail: () => void, refresh: () => void, setCount: (id: string, n: number | string | null, tone?: Status) => void, readonly isDesktop: boolean, detailOf: (view: string, id: string, o?: { link?: boolean }) => DetailContent | null, readonly range: TimeRange, setRange: (id: string) => void, show: (view: string, o?: { params?: Record<string, string>, open?: string | null, origin?: string | null, back?: (() => void) | null }) => void, search: import('./search.js').SearchApi | null }} App Returned by createApp(). go({ replace }) (0.38.1): a subpage takes the place of the subpage on top instead of stacking. go() returns a promise (0.55) that is resolved once the view is shown – at once, or after the load() of a view still to load; code that acts on the new view (opens its search, a sheet) awaits it. back() (0.38.1): what the toolbar's Back does (a subpage returns to the page below as it was left; elsewhere one step back in the history). search (0.35): open, close and refresh the global search (null without createApp({ search })). show(): only with router 'board' – the view (and detail) the board's router chose; origin: for a subpage, the view the navigation marks (default its parent); back: what the toolbar's Back on that subpage does (0.36.1; default: set the origin's hash). */

const DESKTOP = window.matchMedia('(min-width: 1000px)');
const PHONE = window.matchMedia('(max-width: 599px)');
/** Installed app: after the exit hint a second Back within this many ms leaves (the hint shows as long). */
const EXIT_MS = 2500;
/* The start (0.55): background work (countEvery's first loads, views with load()) waits for the first view's data, at least START_DELAY_MS
   (a view that loads its data itself), at most START_MAX_MS, then for an idle moment (requestIdleCallback timeout START_IDLE_MS) */
const START_DELAY_MS = 1500;
const START_MAX_MS = 5000;
const START_IDLE_MS = 1000;
const NEXT_TASK_MS = 0;

/* “Install as app”: only visible when the browser offers beforeinstallprompt; gone after installation and in
   standalone mode. The event often fires before createApp(), so it is captured here at module load. */
const STANDALONE = window.matchMedia('(display-mode: standalone)');
/* Installed app in any display mode without browser UI: Back on the default view would close it, so the shell shows the exit hint first. */
const APP_MODE = window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: fullscreen)');
const isStandalone = () => STANDALONE.matches || /** @type {any} */ (navigator).standalone === true; // iOS Safari only knows navigator.standalone
/** @type {(Event & { prompt: () => Promise<void>, userChoice: Promise<unknown> }) | null} */
let installEvent = null;
const installWatchers = new Set();
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = /** @type {NonNullable<typeof installEvent>} */ (e); installWatchers.forEach((f) => f()); });
window.addEventListener('appinstalled', () => { installEvent = null; installWatchers.forEach((f) => f()); });
STANDALONE.addEventListener('change', () => installWatchers.forEach((f) => f()));

/**
 * createApp({
 *   title (string or function), root = document.body, inspector = true, source?: dataSource,
 *   icon?: URL | { icon, color }  board icon left of the title in the sidebar (same as the favicon; an object
 *       also sets the page icon via favicon(); a URL shows the file, the <link rel="icon"> stays in the HTML),
 *   boards?: [{ id, name, href, icon?, category? }] | { boards, categories } | URL of a same-origin JSON file,
 *   categories?: [{ id, label }], boardId?: id of the current board  → title becomes the board switcher (only with ≥ 2 entries),
 *   favicon?: { icon, color }  (page icon only, if there is no icon object),
 *   views: [{ id, label (string or function), group? (nav heading, string or function), icon, count?, render(ctx) → Node, detail?(id, ctx) → { title, sub, body } | null }],
 *   defaultView = views[0].id,
 * })
 * ctx = { app, view, params, open, data, src (state of the dataSource) }
 * API: app.go(view, { open }), app.open(id), app.closeDetail(), app.refresh(), app.setCount(id, n, tone)
 * @param {AppConfig} cfg0
 * @returns {App}
 */
export function createApp(cfg0) {
  /* ---- Language and time zone (before anything is built) ---- */
  addMessages(cfg0.messages);
  const offered = cfg0.locales || (cfg0.messages ? [...new Set(['en', ...Object.keys(cfg0.messages)])] : KIT_LOCALES);
  /** @type {string | null} */
  let stored = null;
  try { stored = localStorage.getItem('tn-locale'); } catch {}
  const queryLang = new URLSearchParams(location.search).get('lang'); // test/preview aid: ?lang=de
  const loc = resolveLocale({ locale: cfg0.locale || queryLang, locales: offered, stored, languages: navigator.languages, fallback: cfg0.fallbackLocale });
  setLocale(loc.locale);
  if (cfg0.timeZone) setTimeZone(cfg0.timeZone);
  if (cfg0.bytes) setByteUnits(cfg0.bytes);
  /* title, boards, categories, view labels and view groups may be functions (so they can call t() after the locale is set) */
  /** @template T @param {T | (() => T)} x @returns {T} */
  const val = (x) => (typeof x === 'function' ? /** @type {() => T} */ (x)() : x);
  const cfg = { ...cfg0, title: val(cfg0.title), boards: val(cfg0.boards), categories: val(cfg0.categories), views: resolveViews(cfg0.views) };

  const views = new Map(cfg.views.map((v) => [v.id, v]));
  const defaultView = cfg.defaultView || cfg.views[0].id;
  /* Paths (0.32): hashes are read and written through the board's paths; redirect() turns an old address into its new one before reading */
  const rules = compilePaths(cfg.paths);
  /** @param {string | null | undefined} view @param {Record<string, string | number | boolean | null | undefined>} [params] */
  const hashOf = (view, params = {}) => buildHash(view, params, rules);
  /** A hash the shell wrote itself (an entry of the model). @param {string | null | undefined} hash */
  const parseOwn = (hash) => parseHash(hash, defaultView, rules);
  /** A hash from outside (address bar, link, notification): the board's redirect first. @param {string | null | undefined} hash */
  const readHash = (hash) => {
    /** @type {string | null | undefined} */
    let moved = null;
    try { moved = cfg.redirect?.(String(hash || '')); } catch (e) { console.warn('tarn redirect:', e); }
    return parseOwn(moved || hash);
  };
  const hashFns = { build: hashOf, parse: parseOwn };
  /** @param {string | null | undefined} id */
  const isSub = (id) => !!(id && views.get(id)?.sub);
  /** The view a subpage opened directly stands on: its parent (a function may ask the data), a normal view, else the default view.
   * @param {import('./levels.js').Route} route @returns {string} */
  const parentOf = (route) => {
    const v = views.get(route.view);
    /** @type {string | null | undefined} */
    let id = null;
    try { id = typeof v?.parent === 'function' ? v.parent({ ...ctx(v), params: viewParams(route.params), open: null }) : v?.parent; } catch (e) { console.warn('tarn parent:', e); }
    return id && views.has(id) && !isSub(id) ? id : defaultView;
  };
  /** @type {string | null} */
  let showOrigin = null;   // router 'board': the origin the board named in app.show()
  let showBack = /** @type {(() => void) | null} */ (null);   // router 'board': what the toolbar's Back on that subpage does (0.36.1)
  const useInspector = cfg.inspector !== false;
  const own = cfg.router === 'board';   // the board's router decides what is shown (app.show); the shell neither reads nor writes the URL
  const levels = cfg.back !== 'history' && !own;
  const rail = !!cfg.rail;
  const railMotion = rail && !(typeof cfg.rail === 'object' && cfg.rail.motion === false);
  const counts = new Map();
  /** @type {{ view: string | null, params: Record<string, string>, open: string | null }} */
  const cur = { view: null, params: {}, open: null };
  /** @type {DataState | null} */
  let srcState = cfg.source?.state || null;
  /** @type {import('./sheet.js').Sheet | null} */
  let sheet = null;
  let pushedOpen = false, closing = false;

  /* ---- Scaffold ---- */
  const navEl = h('nav', { class: 'tn-nav', 'aria-label': t('shell.views') });
  /* Sidebar head: board icon + title; with ≥ 2 boards (or a board list via URL) it becomes the switcher. */
  function brand() {
    const ic = cfg.icon ? boardIcon(cfg.icon, cfg.title || '', 24, { letter: false }) : null;
    const title = h('span', { class: 'tn-ellipsis' }, cfg.title || '');
    const norm = cfg.boards && typeof cfg.boards !== 'string' ? normalizeBoards(cfg.boards, cfg.categories) : null;
    if (norm?.problems.length) console.warn(`tarn boards: ${norm.problems.join('; ')}`);
    const many = typeof cfg.boards === 'string' || (norm && norm.boards.length > 1);
    if (!many) return h('div', { class: 'tn-brand' }, ic, title);
    const btn = h('button', { class: 'tn-brand tn-brand-btn', type: 'button', 'aria-label': t('shell.switchBoard', { board: cfg.title || 'Board' }) }, ic, title, icon('chevron-down', { size: 14 }));
    boardSwitcher(btn, { boards: /** @type {BoardList | string} */ (cfg.boards), categories: cfg.categories, boardId: cfg.boardId });
    return btn;
  }
  /* Where the browser has no install prompt (iPhone, iPad, Safari on the Mac) the entry stays and shows how to add the page by hand. */
  const manual = () => manualInstall(detectPlatform({ ...browserEnv(), standalone: isStandalone() }));
  const installBtn = button(t('shell.install'), { variant: 'ghost', icon: 'download', className: 'tn-install', onClick: async () => {
    const ev = installEvent;
    if (!ev) { const how = manual(); if (how) openInstallHint(how); return; }
    installEvent = null; syncInstall();               // the event can only be used once
    try { await ev.prompt(); await ev.userChoice; } catch {}
  } });
  const syncInstall = () => { installBtn.hidden = isStandalone() || (!installEvent && !manual()); };
  const notif = cfg.notifications ? notifications(cfg.notifications) : null;
  const notifBtn = notif ? button(t('notif.title'), { variant: 'ghost', icon: 'bell', className: 'tn-notif-entry', onClick: () => { notif.open(); setDrawer(false); } }) : null;
  installWatchers.add(syncInstall); syncInstall();
  /* Settings (0.26): theme, density and language are rarely changed, so they are a normal entry at the top of the sidebar foot (the phone's drawer),
     above Notifications and the install entry: icon + label like those, always there; the toolbar keeps the title, the freshness text and what the view needs (toolbarExtra). */
  const settingsBtn = button(t('shell.settings'), { variant: 'ghost', icon: 'settings', className: 'tn-settings-entry', onClick: () => { setDrawer(false); openSettings(); } });
  settingsBtn.setAttribute('aria-haspopup', 'dialog');
  /* About (0.29): the board's purpose, version and links in a sheet; after Notifications, before the install entry */
  const aboutBtn = cfg.about ? button(t('shell.about'), { variant: 'ghost', icon: 'info', className: 'tn-about-entry', onClick: () => { setDrawer(false); openAbout(); } }) : null;
  aboutBtn?.setAttribute('aria-haspopup', 'dialog');
  /* Rail (0.29): folded on a desktop, only the icons stay; each entry then names itself in the small hint */
  const railed = () => rail && DESKTOP.matches && sbCollapsed;
  /** @param {HTMLElement | null} el @param {() => string} label */
  const railHint = (el, label) => { if (rail && el) tooltip(el, () => (railed() ? label() : null)); };
  for (const b of [settingsBtn, notifBtn, aboutBtn, installBtn]) railHint(b, () => b?.textContent?.trim() || '');
  const sidebar = h('aside', { class: 'tn-sidebar', id: 'tn-sidebar' },
    h('div', { class: 'tn-sidebar-head' }, brand()), navEl,
    h('div', { class: 'tn-sidebar-foot' }, settingsBtn, notifBtn, aboutBtn, installBtn));
  const scrim = h('div', { class: 'tn-scrim', 'aria-hidden': 'true', onclick: () => setDrawer(false) });
  const sbBtn = iconButton('sidebar', { label: t('shell.toggleSidebar'), onClick: toggleSidebar, className: 'tn-sb-toggle' });
  /* Back on a subpage (0.32): one page down – the page it was opened from, as it was left. The phone shows it in place of the burger. */
  const backBtn = iconButton('arrow-left', { label: t('shell.back'), onClick: () => backPage(), className: 'tn-toolbar-back' });
  backBtn.hidden = true;
  const viewTitle = h('h1', { class: 'tn-toolbar-title tn-ellipsis' });
  /* ⓘ next to the title (view.info): opens what the view says, e.g. a sheet with the details of the thing the view shows */
  let infoAction = /** @type {(() => void) | null} */ (null);
  const infoBtn = iconButton('info', { label: t('shell.viewInfo'), onClick: () => infoAction?.(), className: 'tn-toolbar-info' });
  infoBtn.hidden = true;
  let infoIconName = 'info';
  /* the freshness text opens the source list (every source of the view: name, age, interval, note) with a reload button; on the phone that
     is the way to reload, the toolbar's reload button is hidden there */
  const fresh = h('button', { class: 'tn-fresh', type: 'button', onclick: () => (pop ? closePop(false) : openPop()), hidden: !cfg.source, 'aria-haspopup': 'dialog', 'aria-expanded': 'false' });
  const reloadBtn = iconButton('refresh', { label: t('common.reload'), onClick: () => doReload(), className: 'tn-hide-phone' });
  reloadBtn.hidden = !cfg.source;
  const densityOn = !!cfg.densitySwitch;
  /* Language choice: only with more than one offered language and no forced locale; the choice is stored and applied by reloading. */
  const langOn = offered.length > 1 && !cfg0.locale;
  /** @param {string} l */
  function chooseLocale(l) { try { localStorage.setItem('tn-locale', l); } catch {} const u = new URL(location.href); u.searchParams.delete('lang'); location.href = u.href; if (u.href === location.href) location.reload(); }
  const rangeSlot = h('div', { class: 'tn-range', hidden: true });
  /* Main filter bar (round 11): the first filterBar() in the view's content (not `inline`, not in a card) is the view's search and filter. On the
     phone (< 600 px) it leaves the content: a search icon in the toolbar turns the title into a search field (✕ or Escape clears and closes it,
     leaving it empty closes it) and a filter icon carries the number of active filters; the chips and the count stay in the content. Wider, the bar
     stays where it is, fixed under the toolbar together with the view's tab bar (syncControls, stack). */
  const tsInput = /** @type {HTMLInputElement} */ (h('input', {
    class: 'tn-input', type: 'search', enterkeyhint: 'search', autocomplete: 'off', spellcheck: 'false', 'aria-label': t('filter.searchAria'),
    oninput: () => { const i = mainInput(); if (i && i.value !== tsInput.value) { i.value = tsInput.value; i.dispatchEvent(new Event('input', { bubbles: true })); } },
    onkeydown: (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setSearch(false, true); } },
    /* leaving it empty closes it – not when the focus goes to the filter icon or ✕ beside it (a tap there, also where a tap does not focus a
       button), nor into a sheet the filter icon opened */
    onblur: (/** @type {FocusEvent} */ e) => {
      const to = e.relatedTarget instanceof Node ? e.relatedTarget : null;
      if (tsInput.value || tsHeld || (to && (tsBox.contains(to) || !appEl.contains(to)))) return;
      setSearch(false);
    },
  }));
  let tsHeld = false;   // a pointer is down on the search row (its buttons)
  const searchBtn = iconButton('search', { label: t('filter.searchAria'), onClick: () => setSearch(true), className: 'tn-tsearch-btn' });
  const searchBtnN = h('span', { class: 'tn-filter-n tn-num', 'aria-hidden': 'true', hidden: true });
  searchBtn.append(searchBtnN);
  const filterTbN = h('span', { class: 'tn-filter-n tn-num', 'aria-hidden': 'true', hidden: true });
  const filterTb = iconButton('filter', { label: t('filter.title'), className: 'tn-tfilter-btn',
    onClick: () => /** @type {HTMLElement | null | undefined} */ (mainFb?.querySelector(':scope > .tn-filter-row > .tn-btn'))?.click() });
  filterTb.setAttribute('aria-haspopup', 'dialog');
  filterTb.append(filterTbN);
  const tsBox = h('div', { class: 'tn-tsearch', hidden: true }, h('label', { class: 'tn-search' }, icon('search'), tsInput), filterTb,
    iconButton('x', { label: t('filter.closeSearch'), onClick: () => setSearch(false, true) }));
  tsBox.addEventListener('pointerdown', () => { tsHeld = true; });
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => { if (tsHeld) requestAnimationFrame(() => { tsHeld = false; }); }, true);
  searchBtn.hidden = true; filterTb.hidden = true;
  /* Global search (0.35): a field at the end of the toolbar (an icon on the phone); recent queries are kept per board */
  const gsearch = cfg.search ? globalSearch(cfg.search, { storeKey: `tn-search-recent:${cfg.boardId || location.pathname}` }) : null;
  const toolbar = h('header', { class: 'tn-toolbar' }, sbBtn, backBtn, viewTitle, infoBtn, tsBox, h('div', { class: 'tn-toolbar-spacer' }), cfg.toolbarExtra || null, rangeSlot, fresh, reloadBtn, gsearch?.slot || null, searchBtn);
  const banners = h('div', { class: 'tn-banners' });
  const content = h('main', { class: 'tn-content', id: 'tn-content', tabindex: '-1' });
  const inspTitle = h('h2', { class: 'tn-sheet-title' });
  const inspSub = h('div', { class: 'tn-sheet-sub' });
  const inspBody = h('div', { class: 'tn-inspector-body' });
  /* Back in the detail's head (0.40): shown while the detail sits on another one of the same page (a job opened from a report); one level down */
  const inspBack = iconButton('arrow-left', { label: t('shell.back'), onClick: () => history.back(), className: 'tn-sheet-back' });
  const inspHead = h('header', { class: 'tn-sheet-head' }, h('div', { class: 'tn-sheet-heading' }, inspTitle, inspSub),
    iconButton('x', { label: t('shell.detailsClose'), onClick: () => closeDetail() }));
  const inspector = h('aside', { class: 'tn-inspector', 'aria-label': t('shell.details'), hidden: true }, inspHead, inspBody);
  const mainEl = h('div', { class: 'tn-main' }, toolbar, banners, content);
  const appEl = h('div', { class: 'tn-app' }, sidebar, scrim, mainEl, inspector);
  if (rail) appEl.dataset.rail = '';

  let sbCollapsed = false;
  try { sbCollapsed = localStorage.getItem('tn-sb') === 'closed'; } catch {}
  appEl.dataset.sb = sbCollapsed ? 'closed' : 'open';

  /* ---- Sidebar ---- */
  /* Groups (navGroups): a collapsible group folds on a tap on its heading; the choice is kept per browser (localStorage tn-nav-<id>). */
  /** @param {string} g @returns {NavGroupDef | null} */
  const groupDef = (g) => (cfg.navGroups && Object.hasOwn(cfg.navGroups, g) ? cfg.navGroups[g] : null);
  /** @param {string} g */
  function groupFolded(g) {
    const def = groupDef(g);
    if (!def?.collapsible) return false;
    /** @type {string | null} */
    let stored = null;
    try { stored = localStorage.getItem(`tn-nav-${g}`); } catch {}
    return stored ? stored === 'closed' : !!def.collapsed;
  }
  /** @param {string} g */
  function toggleGroup(g) {
    const folded = !groupFolded(g);
    try { localStorage.setItem(`tn-nav-${g}`, folded ? 'closed' : 'open'); } catch {}
    renderNav();
    /** @type {HTMLElement | null} */ (navEl.querySelector(`[data-group="${CSS.escape(g)}"]`))?.focus({ preventScroll: true });
  }
  /** @param {string} g */
  function groupHead(g) {
    const def = groupDef(g);
    const label = def?.label != null ? val(def.label) : g;
    if (!def?.collapsible) return h('div', { class: 'tn-nav-group', role: 'presentation' }, label);
    const folded = groupFolded(g);
    return h('button', { class: 'tn-nav-group tn-nav-group-btn', type: 'button', 'data-group': g, 'aria-expanded': String(!folded), onclick: () => toggleGroup(g) },
      h('span', { class: 'tn-ellipsis' }, label), icon('chevron-down', { size: 14 }));
  }
  /** @param {any} c */
  const countValue = (c) => { const n = c && typeof c === 'object' ? c.n : c; return n != null && n !== '' ? String(n) : ''; };
  /* a counter of three characters or more (a text such as "240 GB") is marked: folded to the rail it becomes a dot in its tone (0.29) */
  const countBadge = (c) => { const n = c && typeof c === 'object' ? c : { n: c }; const s = countValue(c);
    if (!s) return null; const b = badge(s, { tone: n.tone || 'neutral', count: true }); if (s.length > 2) b.classList.add('tn-badge-long'); return b; };
  /** @param {ViewDef & { label: string }} v @param {NavEntry} [e] */
  function navLink(v, e) {
    const params = e?.params || {};
    const shown = navView();   // a subpage marks the view it was opened from
    const active = e ? (e.active ?? (v.id === shown && Object.entries(params).every(([k, x]) => String(cur.params[k] ?? '') === String(x ?? '')))) : v.id === shown;
    const c = e ? e.count : (counts.get(v.id) ?? (typeof v.count === 'function' ? v.count(ctx(v)) : v.count));
    const ic = e ? e.icon : v.icon;
    const label = e ? e.label : v.label;
    const a = h('a', { class: cls('tn-nav-item', active && 'is-active'), href: hashOf(v.id, params), 'aria-current': active ? 'page' : null, 'data-entry': e ? e.key : null },
      ic && icon(ic), h('span', { class: 'tn-ellipsis' }, label), countBadge(c));
    railHint(a, () => (countValue(c) ? `${label} · ${countValue(c)}` : label));   // folded, the hint also names the counter (a long one is only a dot there)
    return a;
  }
  /** The view the navigation marks: the one shown, on a subpage the page it stands on (levels: the entry below it; else the origin show() named
   * or its parent). @returns {string | null} */
  function navView() {
    if (!isSub(cur.view)) return cur.view;
    if (levels) { const o = originOf(model); return o ? parseOwn(o.hash).view : defaultView; }
    return showOrigin && views.has(showOrigin) ? showOrigin : parentOf({ view: /** @type {string} */ (cur.view), params: cur.params });
  }
  function renderNav() {
    /** @type {string | null | undefined} */
    let lastGroup = null;
    /* hidden may be a function of the data (0.29): an entry that only shows while it has something, e.g. a problems view */
    /* a subpage (0.32) is never an entry: its origin is marked */
    mount(navEl, cfg.views.filter((v) => !v.sub && !(typeof v.hidden === 'function' ? v.hidden(/** @type {ViewContext} */ (ctx(v))) : v.hidden)).flatMap((v) => {
      const head = v.group && v.group !== lastGroup ? groupHead(v.group) : null; // optional heading (view.group)
      lastGroup = v.group ?? lastGroup;
      if (lastGroup && groupFolded(lastGroup)) return [head];
      const links = v.entries ? (v.entries(/** @type {ViewContext} */ (ctx(v))) || []).map((e) => navLink(v, e)) : [navLink(v)];
      return [head, ...links];
    }));
  }
  /* Phone/tablet drawer: a tap on any entry closes it, also on the view already shown (its hash does not change, so onRoute() does not run). */
  navEl.addEventListener('click', (e) => {
    if (!DESKTOP.matches && appEl.dataset.drawer === 'open' && /** @type {Element} */ (e.target).closest?.('a.tn-nav-item')) setDrawer(false);
  });
  let drawerLocked = false;
  /** @type {(() => void) | null} */
  let drawerRelease = null;
  /** @param {boolean} open */
  function setDrawer(open) {
    appEl.dataset.drawer = open ? 'open' : '';
    scrim.classList.toggle('is-on', open);
    if (open !== drawerLocked) { drawerLocked = open; lockScroll(open); }
    /* back 'levels': the open drawer is a layer, Back closes it */
    if (open && !drawerRelease && levels) drawerRelease = addLayer(() => setDrawer(false));
    else if (!open && drawerRelease) { const r = drawerRelease; drawerRelease = null; r(); }
    syncSidebarA11y();
    if (open) /** @type {HTMLElement | null} */ (navEl.querySelector('.is-active, a'))?.focus({ preventScroll: true });
  }
  function toggleSidebar() {
    if (DESKTOP.matches) {
      const x0 = railMotion ? mainEl.getBoundingClientRect().left : 0;
      sbCollapsed = !sbCollapsed;
      appEl.dataset.sb = sbCollapsed ? 'closed' : 'open';
      try { localStorage.setItem('tn-sb', sbCollapsed ? 'closed' : 'open'); } catch {}
      syncSidebarA11y();
      if (railMotion) slideMain(x0);
    } else setDrawer(appEl.dataset.drawer !== 'open');
  }
  /* Rail motion (0.29): the columns change at once (the content reflows once, never per frame); the content then slides from where it was to its
     new place (transform only, the motion tokens' duration; reduced motion makes them 0: no motion) while the labels fade (css). */
  /** @param {number} x0 */
  function slideMain(x0) {
    const dx = x0 - mainEl.getBoundingClientRect().left;
    const ms = tokenMs(sbCollapsed ? '--tn-t-close' : '--tn-t-open');
    if (!dx || ms <= 0 || typeof mainEl.animate !== 'function') return;
    const easing = getComputedStyle(document.documentElement).getPropertyValue('--tn-ease').trim() || 'ease-out';
    mainEl.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: ms, easing });
  }
  function syncSidebarA11y() {
    const visible = DESKTOP.matches ? !sbCollapsed : appEl.dataset.drawer === 'open';
    sidebar.toggleAttribute('inert', !visible && !(rail && DESKTOP.matches));   // the rail stays usable while folded
    sbBtn.setAttribute('aria-expanded', String(visible));
    sbBtn.replaceChildren(icon(DESKTOP.matches ? 'sidebar' : 'menu'));
  }
  /* Overlay sidebar: swiping left closes it (follows the finger, transform/opacity only). */
  (() => {
    /** @type {{ x0: number, y0: number, x: number, drag: boolean, w: number } | null} */
    let g = null;
    sidebar.addEventListener('touchstart', (e) => {
      if (DESKTOP.matches || appEl.dataset.drawer !== 'open' || e.touches.length !== 1) return;
      const t = e.touches[0]; g = { x0: t.clientX, y0: t.clientY, x: t.clientX, drag: false, w: sidebar.offsetWidth };
    }, { passive: true });
    sidebar.addEventListener('touchmove', (e) => {
      if (!g) return;
      const t = e.touches[0], dx = t.clientX - g.x0, dy = t.clientY - g.y0;
      if (!g.drag) {
        if (dx < -8 && Math.abs(dx) > Math.abs(dy)) { g.drag = true; appEl.classList.add('is-drawer-drag'); }
        else if (Math.abs(dy) > 8) { g = null; return; } else return;
      }
      e.preventDefault();
      g.x = t.clientX;
      const off = Math.min(0, dx);
      sidebar.style.transform = `translateX(${off}px)`;
      scrim.style.setProperty('--tn-drawer-p', String(Math.max(0, 1 + off / g.w)));
    }, { passive: false });
    const end = () => {
      if (!g) return;
      const drag = g.drag, dx = g.x - g.x0, w = g.w; g = null;
      if (!drag) return;
      appEl.classList.remove('is-drawer-drag');
      sidebar.style.transform = ''; scrim.style.removeProperty('--tn-drawer-p');
      if (dx < -w * 0.3) setDrawer(false);
    };
    sidebar.addEventListener('touchend', end);
    sidebar.addEventListener('touchcancel', end);
  })();
  DESKTOP.addEventListener('change', () => { setDrawer(false); syncSidebarA11y(); if (cur.open) showDetail(cur.open); });

  /* ---- Theme: System → Light → Dark → System ---- */
  function themeNow() { return document.documentElement.dataset.theme || 'system'; }
  /** @param {string} next 'system' | 'light' | 'dark' */
  function setTheme(next) {
    if (next === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = next;
    try { next === 'system' ? localStorage.removeItem('tn-theme') : localStorage.setItem('tn-theme', next); } catch {}
  }

  /* ---- Density: Compact ↔ Comfortable (only with createApp({ densitySwitch: true }); chosen in the settings sheet) ---- */
  /** @param {'compact' | 'comfortable'} d */
  function chooseDensity(d) { setDensity(d, { persist: true }); scheduleControls(); }   // the fixed controls and a pulled table head are measured again

  /* ---- Settings sheet (sidebar foot, every width): theme, density, language in one place ---- */
  function openSettings() {
    const rows = [
      field({ label: t('shell.theme') }, segmented({ label: t('shell.theme'), value: themeNow(), onChange: setTheme, options: [
        { value: 'system', label: t('shell.optSystem') }, { value: 'light', label: t('shell.optLight') }, { value: 'dark', label: t('shell.optDark') }] })),
    ];
    if (densityOn) rows.push(field({ label: t('shell.density') }, segmented({ label: t('shell.density'), value: getDensity(), onChange: (v) => chooseDensity(v), options: [
      { value: 'compact', label: t('shell.optCompact') }, { value: 'comfortable', label: t('shell.optComfortable') }] })));
    if (langOn) rows.push(field({ label: t('shell.language') }, select({ label: t('shell.language'), value: stored && offered.includes(stored) ? stored : 'auto', onChange: (v) => chooseLocale(String(v)),
      options: [{ value: 'auto', label: t('shell.languageAuto') }, ...offered.map((l) => ({ value: l, label: LOCALE_NAMES[l] || l }))] })));
    openSheet({ title: t('shell.settings'), body: rows, from: settingsBtn });   // frame sheets take the page's density, not the view's
  }

  /* ---- About (0.29): purpose, version (the board's and the kit's), links ---- */
  function openAbout() {
    const a = /** @type {AboutSpec} */ (val(cfg.about) || {});
    /** @type {[string, string][]} */
    const rows = [];
    if (a.version) rows.push([t('shell.aboutVersion'), a.version]);
    rows.push([t('shell.aboutKit'), `Tarn ${VERSION}`]);
    const links = (a.links || []).filter((l) => l && l.label && /^(#\/|https?:|\/)/.test(String(l.href || '')));
    /** @param {{ label: string, href: string, sub?: string }} l */
    const follow = (l) => {
      if (l.href.startsWith('#/')) { sheet.close('api'); location.hash = l.href; return; }
      if (/^https?:/.test(l.href)) window.open(l.href, '_blank', 'noopener'); else location.href = l.href;
    };
    const sheet = openSheet({ title: cfg.title || t('shell.about'), from: document.body, body: [
      a.text ? h('p', { class: 'tn-about-text' }, a.text) : null,
      kv(rows),
      links.length ? card({ flush: true }, list(links, (l) => metricRow({ title: l.label, sub: l.sub, go: 'view', onClick: () => follow(l) }))) : null,
    ] });
  }

  /* ---- Data status ---- */
  let freshAriaId = 0;
  function renderFresh() {
    renderPop();
    if (!activeSrc) { content.removeAttribute('aria-busy'); return; }
    const s = (mainSource() || activeSrc).state;
    fresh.classList.toggle('is-stale', !!(s.stale && (s.data || s.error)));
    fresh.classList.toggle('is-loading', !!s.loading || reloading);
    /* a range change keeps the old range's data until the new one arrives: the view keeps its layout, the charts show they are refreshing */
    if (activeSrc.state.refreshing) content.setAttribute('aria-busy', 'true'); else content.removeAttribute('aria-busy');
    const full = !s.data ? (s.error ? t('shell.noData') : t('shell.loadingShort')) : t(s.stale ? 'shell.updatedStale' : 'shell.updated', { age: fmtAgo(s.age) });
    /* phone: the age alone (“2 min ago”) – the toolbar keeps room for the view title and the search icon; the label and the source list say it
       in full, stale data is red here and has its banner */
    fresh.textContent = s.data && PHONE.matches ? fmtAgo(s.age) : full;
    const label = () => fresh.setAttribute('aria-label', s.fetchedAt ? t('shell.freshAriaAt', { text: full, time: fmtFull(s.fetchedAt) }) : t('shell.freshAria', { text: full }));
    if (!s.fetchedAt) { label(); return; }
    /* The full fetched time in the label builds a DateTimeFormat; after the data arrives it runs after this frame's paint (the visible text is
       already “Updated now”), so the first view content does not wait for it. */
    const id = ++freshAriaId;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (id === freshAriaId) label(); }));
  }
  function renderBanners() {
    const s = srcState, items = [];
    if (s?.error && s.data) items.push(banner(t('shell.updateFailed', { error: s.error }), { tone: 'warn' }));
    if (s?.data && s.stale) items.push(banner(s.staleParts?.length ? t('shell.dataStaleParts', { parts: s.staleParts.join(', '), age: fmtAgo(s.age) }) : t('shell.dataStale', { age: fmtAgo(s.age) }), { tone: 'bad' }));
    mount(banners, items);
  }

  /* ---- Source list: the popover of the freshness text, and the reload ---- */
  /** The source whose age the freshness text shows: the view's own (unless the view says `freshness: 'app'`), otherwise the app's. */
  function mainSource() {
    const v = cur.view ? views.get(cur.view) : undefined;
    if (v?.source && (v.freshness !== 'app' || !cfg.source)) return v.source;
    return cfg.source || null;
  }
  /** Every source of the current view, combineSources split into their parts. @returns {[string, DataSource][]} */
  function sourceList() {
    const v = cur.view ? views.get(cur.view) : undefined;
    /** @type {[string, DataSource][]} */
    const out = [];
    /** @param {string} name @param {DataSource | null | undefined} src */
    const add = (name, src) => { if (!src) return; if (src.parts) for (const [n, p] of src.parts) add(n, p); else out.push([src.label || name, src]); };
    add(t('shell.sourceApp'), cfg.source); add(t('shell.sourceView'), v?.source);
    return out;
  }
  let reloading = false;
  /** @type {WeakMap<DataSource, 'newer' | 'same' | 'error'>} outcome of the last reload per source */
  const lastReload = new WeakMap();
  const MIN_SPIN = 600;   // the reload stays visible this long even when the answer takes 20 ms
  /** Reload every source of the view; the button turns while it runs, then the text shows the new age, and a reload that brought nothing
      newer says so (the source list says why). */
  async function doReload() {
    if (!activeSrc || reloading) return;
    reloading = true; syncReload();
    const before = new Map(sourceList().map(([, src]) => [src, src.state]));
    try { await Promise.all([activeSrc.reload(), new Promise((r) => setTimeout(r, MIN_SPIN))]); } catch { /* the error is in the state */ }
    for (const [src, b] of before) {
      const a = src.state;
      lastReload.set(src, a.error && a.error !== b.error ? 'error' : a.age != null && (b.age == null || a.age < b.age - 1) ? 'newer' : 'same');
    }
    reloading = false;
    if (activeSrc) srcState = activeSrc.state;
    syncReload(); renderFresh(); renderBanners();
    const main = mainSource();
    const leaves = sourceList().filter(([, src]) => src === main || main?.parts?.some(([, p]) => p === src));
    if (leaves.length && leaves.every(([, src]) => lastReload.get(src) === 'same') && !pop) toast(t('shell.reloadSame'), { action: { label: t('shell.sources'), onClick: openPop } });
  }
  function syncReload() {
    for (const b of [reloadBtn, popReload]) { b.classList.toggle('is-busy', reloading); b.setAttribute('aria-busy', String(reloading)); b.querySelector('svg')?.classList.toggle('tn-spin', reloading); }
    fresh.classList.toggle('is-loading', reloading || !!activeSrc?.state.loading);
  }
  /** @type {HTMLElement | null} */
  let pop = null;
  const popRows = h('div', { class: 'tn-pop-rows' });
  const popReload = button(t('common.reload'), { variant: 'ghost', icon: 'refresh', className: 'tn-pop-reload', onClick: () => doReload() });
  /** @param {[string, DataSource]} e */
  function sourceRow([name, src]) {
    const st = src.state, last = lastReload.get(src);
    const age = st.data == null ? (st.error ? t('shell.noData') : t('shell.loadingShort')) : t('shell.updated', { age: fmtAgo(st.age) });
    const every = src.interval ? t('shell.sourceEvery', { interval: fmtDuration(src.interval / 1000) }) : null;
    return h('div', { class: cls('tn-pop-src', st.stale && (st.data || st.error) && 'is-stale') },
      h('div', { class: 'tn-pop-head' }, h('span', { class: 'tn-pop-name tn-ellipsis' }, name), st.stale && (st.data || st.error) ? badge(t('shell.sourceStale'), { tone: 'bad' }) : null),
      h('div', { class: 'tn-pop-line' }, every ? `${age} · ${every}` : age),
      st.error ? h('div', { class: 'tn-pop-line is-error' }, st.error) : null,
      last === 'same' ? h('div', { class: 'tn-pop-line' }, t('shell.reloadSameSource')) : null,
      src.note ? h('div', { class: 'tn-pop-note' }, src.note) : null);
  }
  function renderPop() { if (pop) mount(popRows, sourceList().map(sourceRow)); }
  /** @param {Event} e */
  const popOutside = (e) => { if (pop && !pop.contains(/** @type {Node} */ (e.target)) && !fresh.contains(/** @type {Node} */ (e.target))) closePop(false); };
  /** @param {KeyboardEvent} e */
  const popEsc = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(true); } };
  let popW = 0;
  /** The source list takes input (Reload, Esc, a tap on it): the page behind it does not scroll while it is open (0.48, js/overlay.js holdScroll). */
  /** @type {(() => void) | null} */
  let popUnlock = null;
  const popResize = () => { if (Math.abs(document.documentElement.clientWidth - popW) >= 1) closePop(false); };
  function openPop() {
    if (pop || !activeSrc) return;
    pop = h('div', { class: 'tn-pop', role: 'dialog', 'aria-label': t('shell.sources') }, h('div', { class: 'tn-pop-title' }, t('shell.sources')), popRows, popReload);
    renderPop();
    popUnlock = holdScroll();
    showOverlay(pop, undefined, fresh);
    placeOverlay(pop, fresh.getBoundingClientRect(), { within: fresh });
    fresh.setAttribute('aria-expanded', 'true');
    popW = document.documentElement.clientWidth;
    document.addEventListener('pointerdown', popOutside, true);
    document.addEventListener('keydown', popEsc, true);
    window.addEventListener('resize', popResize);
    popReload.focus({ preventScroll: true });
  }
  /** @param {boolean} refocus */
  function closePop(refocus) {
    if (!pop) return;
    removeOverlay(pop); pop = null; fresh.setAttribute('aria-expanded', 'false');
    popUnlock?.(); popUnlock = null;
    document.removeEventListener('pointerdown', popOutside, true);
    document.removeEventListener('keydown', popEsc, true);
    window.removeEventListener('resize', popResize);
    if (refocus && fresh.isConnected) fresh.focus();
  }

  /* ---- Time range: one per app, kept as the view parameter `range` (a change replaces the history entry). Sources that follow it
     (promSource with a range query, combineSources over one) get it through setRange(), which aborts requests in flight and keeps the
     data of the old range (marked `refreshing`) until the new one arrives; the control only shows while such a source is active. ---- */
  const ranges = cfg.ranges?.length ? cfg.ranges : RANGE_PRESETS;
  let range = findRange(cfg.range, ranges);
  let rangeSync = false;
  /** @param {TimeRange} r @param {boolean} [long] */
  function rangeText(r, long) {
    if (r.label) return r.label;
    if (!long) return fmtDuration(r.seconds);
    const s = r.seconds;
    const [count, unit] = s % 86400 === 0 ? [s / 86400, 'Days'] : s % 3600 === 0 ? [s / 3600, 'Hours'] : [Math.max(1, Math.round(s / 60)), 'Minutes'];
    return t(`shell.range${unit}`, { count });
  }
  /* ---- Sources: the app's, and a view's own (`views[].source`), started while the view is shown and merged with the app's ---- */
  /** @type {DataSource | null} */
  let activeSrc = null;
  /** @type {DataSource | null} */
  let viewRunning = null;
  /** @type {(() => void) | null} */
  let unsubSrc = null;
  /** @type {Map<string, DataSource>} */
  const merged = new Map();
  /** The source a view shows: its own merged with the app's, or the app's. @param {ViewDef | undefined} v @returns {DataSource | null} */
  function sourceOf(v) {
    if (!v?.source) return cfg.source || null;
    if (!cfg.source) return v.source;
    if (!merged.has(v.id)) merged.set(v.id, combineSources({ app: cfg.source, view: v.source }, { flat: true }));
    return /** @type {DataSource} */ (merged.get(v.id));
  }
  /** The source the current view shows. @returns {DataSource | null} */
  function activeSource() { return sourceOf(cur.view ? views.get(cur.view) : undefined); }
  /** @param {DataState} s */
  function onSource(s) {
    const had = srcState; srcState = s;
    renderFresh(); renderBanners();
    if (rangeSync) return;   // inside a route: the view renders right after
    /* new data, or an error that appeared, changed or went away: a view whose own source failed completely (its part of ctx.data stays null, the
       merged data and the app's fetchedAt do not change) shows its error with "retry" at once, not its loading state until the next app fetch */
    /* also when a load ends in the error it already had: a view opened again while its source still fails drew its loading state for that
       load, and nothing else changes when the same error comes back */
    if (s.fetchedAt !== had?.fetchedAt || s.data !== had?.data || s.error !== had?.error || (!s.data && !s.loading) || (had?.loading && !s.loading && s.error)) api.refresh();
  }
  /** Follow the current view: subscribe to its source, stop the source of the view that was left. Range first, then start (one request). */
  function routeSource() {
    const src = activeSource();
    const own = (cur.view && views.get(cur.view)?.source) || null;
    if (viewRunning && viewRunning !== own) { viewRunning.stop(); viewRunning = null; }
    if (src !== activeSrc) {
      unsubSrc?.(); unsubSrc = null; activeSrc = src;
      fresh.hidden = reloadBtn.hidden = !src;
      rangeSync = true;
      try { unsubSrc = src ? src.subscribe(onSource) : null; } finally { rangeSync = false; }
      srcState = src?.state || null;
      renderFresh(); renderBanners();
    }
    const changed = syncRange();
    if (own && viewRunning !== own) { viewRunning = own; own.start(); srcState = activeSrc?.state || null; }
    return changed;
  }
  /** Hand the range to the active source and show the control (or hide it). Called on every route before the view renders; true when the
      source dropped its data for a new range. @returns {boolean} */
  function syncRange() {
    range = cur.params.range ? findRange(cur.params.range, ranges, range.id) : range;
    const src = activeSource();
    let changed = false;
    rangeSlot.hidden = !src?.ranged;
    if (src?.ranged && src.setRange) {
      const before = src.range?.id;
      rangeSync = true;
      try { src.setRange(range); } finally { rangeSync = false; }
      changed = before !== src.range?.id;
      if (changed) { srcState = src.state; renderFresh(); renderBanners(); }
    }
    if (rangeSlot.hidden) { rangeSlot.replaceChildren(); return changed; }
    if (rangeSlot.dataset.range === range.id && rangeSlot.firstChild) return changed;
    rangeSlot.dataset.range = range.id;
    /* a selector, not status: the text plus the chevron menu() adds – one symbol, no leading icon; the long form the menu items use where there
       is room (≥ 600 px), the short one on the phone */
    const btn = button(rangeText(range, true), { variant: 'ghost', className: 'tn-range-btn' });
    btn.querySelector('span')?.replaceWith(h('span', { class: 'tn-range-long' }, rangeText(range, true)), h('span', { class: 'tn-range-short' }, rangeText(range)));
    btn.setAttribute('aria-label', t('shell.rangeAria', { range: rangeText(range, true) }));
    mount(rangeSlot, menu(btn, ranges.map((r) => ({ label: rangeText(r, true), checked: r.id === range.id, onClick: () => api.setRange(r.id) })), { label: t('shell.range') }));
    return changed;
  }

  /* ---- Views loaded on demand (0.55): ViewDef.load ---- */
  /** @type {Set<string>} */
  const loadedViews = new Set();
  /** @type {Map<string, Promise<void>>} */
  const viewLoads = new Map();
  /** A view whose parts are still to load. @param {string | null | undefined} id */
  const isPending = (id) => { const v = id ? views.get(id) : undefined; return !!(v?.load && !loadedViews.has(v.id)); };
  /** Load a view's parts once and add them to its definition; then its counter works like any other view's. A failed load can be tried again.
   * @param {string} id @returns {Promise<void>} */
  function loadView(id) {
    const v = views.get(id);
    if (!v?.load || loadedViews.has(id)) return Promise.resolve();
    let p = viewLoads.get(id);
    if (!p) {
      const load = v.load;
      p = Promise.resolve().then(() => load()).then((m) => {
        const def = m && typeof m === 'object' && 'default' in m ? m.default : m;
        const { id: _id, load: _load, ...parts } = def || {};
        Object.assign(v, parts);
        loadedViews.add(id);
        watchCount(v);
        watchDetail(v);
        if (started) tickCount(v);
        renderNav();
      }).catch((e) => { viewLoads.delete(id); throw e; });
      viewLoads.set(id, p);
    }
    return p;
  }
  /* The history model follows every route at once, as always; only showing a view still to load waits for its parts (0.55). A later route
     replaces a waiting one (routeSeq). A subpage still to load waits as a whole: its parent may come from load(). */
  let routeSeq = 0;
  /** Run again() once the view's parts are there, unless another route came meanwhile; loading state where nothing is shown yet, the error with
   * retry if the load fails. @param {string} view @param {() => void} again */
  function afterLoad(view, again) {
    const seq = ++routeSeq;
    if (!cur.view) mount(content, loading());
    loadView(view).then(() => { if (seq === routeSeq) again(); }, (e) => {
      console.warn('tarn view load:', e);
      if (seq === routeSeq) mount(content, errorState({ onRetry: () => afterLoad(view, again) }));
    });
  }
  /** What app.go() returns (0.55): resolved once the view is shown – at once for a loaded view, after its load() for one still to load.
   * @param {string} view @returns {Promise<void>} */
  const shown = (view) => (isPending(view) ? loadView(view).then(() => undefined, () => undefined) : Promise.resolve());

  /* ---- The start (0.55): what the first view does not need waits until it has its data ---- */
  let started = false;
  /** @param {DataState | null | undefined} s */
  const settledState = (s) => !s || (!s.loading && (s.data != null || s.error != null));
  /** Run fn once the first view is up: its source settled – or, without a source (a view that loads its data itself), START_DELAY_MS passed –,
   * at most START_MAX_MS; then at the next idle moment. @param {() => void} fn */
  function whenStarted(fn) {
    let done = false, waited = false, settled = false;
    /** @type {(() => void) | null} */
    let off = null;
    const go = () => {
      if (done || !(waited && settled)) return;
      done = true; off?.(); clearTimeout(cap);
      if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: START_IDLE_MS }); else setTimeout(fn, NEXT_TASK_MS);
    };
    const cap = setTimeout(() => { waited = settled = true; go(); }, START_MAX_MS);
    const s0 = activeSrc;
    if (s0) waited = true; else setTimeout(() => { waited = true; go(); }, START_DELAY_MS);
    if (!s0 || settledState(s0.state)) settled = true;
    else {
      let sync = true;
      off = s0.subscribe((s) => { if (settledState(s)) { settled = true; if (!sync) go(); } });
      sync = false;
    }
  }
  /** The navigation follows the data of a view that is not shown (0.34): new data of its source redraws it. @param {ViewDef} v */
  function watchCount(v) {
    const src = v.source;
    if (!src || ![v.count, v.hidden, v.entries].some((f) => typeof f === 'function')) return;
    let seen = src.state.data;
    src.subscribe((s) => { if (s.data === seen) return; seen = s.data; if (cur.view !== v.id) renderNav(); });
  }
  /** The first background loads after the start; the navigation is aria-busy until they are done (its counters are being filled in). */
  /** @type {Promise<unknown>[]} */
  const firstLoads = [];
  /** Views whose detail the open detail shows through detailOf() (0.55.1): new data of their source redraws that detail – a detail in place
   * opened before the owning view's source had loaded (its first load waits for the start) shows the thing once it is there. */
  /** @type {Set<string>} */
  const detailFrom = new Set();
  /** @param {ViewDef} v */
  function watchDetail(v) {
    const src = v.source;
    if (!src) return;
    let seen = src.state.data;
    src.subscribe((s) => { if (s.data === seen) return; seen = s.data; if (cur.open && cur.view !== v.id && detailFrom.has(v.id)) showDetail(cur.open, { keepScroll: true }); });
  }
  /** countEvery: the view's source in the background while it is not shown, first now (after the start), then every countEvery ms. @param {ViewDef} v */
  function tickCount(v) {
    const src = v.source;
    if (!src || !(v.countEvery && v.countEvery > 0) || ![v.count, v.hidden, v.entries].some((f) => typeof f === 'function')) return;
    const tick = () => (viewRunning !== src && !document.hidden ? src.reload() : undefined);
    firstLoads.push(Promise.resolve(tick()));
    setInterval(tick, v.countEvery);
  }

  /* ---- Views ---- */
  /** @param {{ id: string } | undefined} [v] */
  function ctx(v = views.get(/** @type {string} */ (cur.view))) {
    /* the data of that view (0.34): the current view what it shows; another view its own source merged with the app's (count, hidden and entries
       of the navigation see what render would see), a view without one the app's */
    const s = !v || v.id === cur.view ? srcState : (sourceOf(views.get(v.id))?.state ?? null);
    // params without `open` (the detail is ctx.open): a view that copies them into app.go() does not carry a detail along
    return { app: api, view: v?.id, params: viewParams(cur.params), open: cur.open, src: s, data: s?.data ?? null };
  }
  /* A redraw of the same view (new data: refresh()) rebuilds every control; the field the user is typing in keeps focus and caret
     (matched by position, tag, type and label; its text is the board's state, as filterBar({ value }) keeps it). */
  function captureField() {
    const a = document.activeElement;
    if (!(a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) || !content.contains(a)) return null;
    const label = a.getAttribute('aria-label') || ('placeholder' in a ? a.placeholder : '') || '';
    const field = a instanceof HTMLSelectElement ? null : a;
    return { index: [...content.querySelectorAll('input, textarea, select')].indexOf(a), tag: a.tagName, type: a.type, label, start: field?.selectionStart ?? null, end: field?.selectionEnd ?? null };
  }
  /** @param {ReturnType<typeof captureField>} k */
  function restoreField(k) {
    if (!k || k.index < 0) return;
    const el = content.querySelectorAll('input, textarea, select')[k.index];
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) || el.tagName !== k.tag || el.type !== k.type) return;
    if ((el.getAttribute('aria-label') || ('placeholder' in el ? el.placeholder : '') || '') !== k.label) return;
    el.focus({ preventScroll: true });
    if (k.start != null && !(el instanceof HTMLSelectElement)) { try { el.setSelectionRange(k.start, k.end); } catch { /* a type without a caret (checkbox) */ } }
  }
  /* ---- Fixed controls and the main filter bar (round 11) ---- */
  /** @type {HTMLElement | null} */ let mainFb = null;
  let searching = false, controlsFrame = 0, searchView = '';
  const mainInput = () => /** @type {HTMLInputElement | null} */ (mainFb?.querySelector(':scope > .tn-filter-row input') || null);
  /** @param {HTMLElement} b @param {string} text */
  const relabel = (b, text) => { b.setAttribute('aria-label', text); b.dataset.tip = text; };
  /** @param {boolean} on @param {boolean} [clear] */
  function setSearch(on, clear = false) {
    if (clear && tsInput.value) { tsInput.value = ''; tsInput.dispatchEvent(new Event('input')); }
    const was = searching;
    searching = on && !!mainInput();
    toolbar.classList.toggle('is-search', searching);
    tsBox.hidden = !searching;
    if (searching) { if (!was) tsInput.value = mainInput()?.value || ''; tsInput.focus({ preventScroll: true }); }
    else if (was && (document.activeElement === tsInput || document.activeElement === document.body)) searchBtn.focus({ preventScroll: true });
    syncControls();
  }
  /** The content's controls that stay under the toolbar while it scrolls: the view's tab bar and its main filter bar (css: “Fixed controls”). */
  const STICK = ':scope > .tn-segset > .tn-segbar, :scope > .tn-tabset > .tn-tabs, .tn-filterbar.is-main';
  /** @type {HTMLElement | null} the card whose sticky table head starts where it sticks (css: .tn-card.is-pulled, pullHead below) */
  let pulled = null;
  const stickRo = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => scheduleControls());
  /** stacks them: each one's offset under the toolbar (--tn-stick-at), the total for the table head in the content (--tn-stick) */
  function stack() {
    let acc = 0;
    for (const el of /** @type {NodeListOf<HTMLElement>} */ (content.querySelectorAll(STICK))) {
      if (getComputedStyle(el).position !== 'sticky') { el.style.removeProperty('--tn-stick-at'); continue; }
      el.style.setProperty('--tn-stick-at', `${acc}px`);
      acc += el.offsetHeight;
      stickRo?.observe(el);
    }
    content.style.setProperty('--tn-stick', `${acc}px`);
    pullHead(acc);
  }
  /** Whether nothing that scrolls away lies above `el` in the content: every box before it (and before each of its ancestors) is sticky or takes no room. @param {Element} el */
  function atTop(el) {
    for (let /** @type {Element | null} */ e = el; e && e !== content; e = e.parentElement) {
      for (let s = e.previousElementSibling; s; s = s.previousElementSibling) {
        if (!(s instanceof HTMLElement) || !s.offsetHeight) continue;
        const pos = getComputedStyle(s).position;
        if (pos !== 'sticky' && pos !== 'absolute' && pos !== 'fixed') return false;
      }
    }
    return true;
  }
  /**
   * A sticky table head at the top of the content (0.41): the first card of the content starts with one (tableHead, or a table's head row) and
   * nothing lies above the card but the fixed controls. The head would start below the room above the content, the gap below a tab bar and the
   * card's top border, and slide up by that much before it sticks; the card is pulled up over it instead, so the head starts where it sticks.
   * @param {number} acc the height of the fixed controls the head sticks under
   */
  function pullHead(acc) {
    const card = /** @type {HTMLElement | null} */ (content.querySelector('.tn-card'));
    if (card && [...card.querySelectorAll('.tn-table-wrap')].some((w) => !!(/** @type {any} */ (w).tnFitPending))) {
      if (pulled === card) { pulled.classList.remove('is-pulled'); pulled.style.removeProperty('--tn-pull'); pulled = null; }
      return;
    }
    const first = card?.firstElementChild?.classList.contains('tn-card-body') ? card.firstElementChild.firstElementChild : null;
    const head = first?.matches('.tn-thead.is-sticky') ? first : first?.matches('.tn-table-wrap:not(.is-list)') ? first.querySelector(':scope > .tn-table > thead th') : null;
    const ok = !!card && head instanceof HTMLElement && head.offsetHeight > 0 && getComputedStyle(head).position === 'sticky' && atTop(card);
    if (pulled && (pulled !== card || !ok)) { pulled.classList.remove('is-pulled'); pulled.style.removeProperty('--tn-pull'); pulled = null; }
    if (!ok || !card) return;
    const was = card.classList.contains('is-pulled') ? parseFloat(card.style.getPropertyValue('--tn-pull')) || 0 : 0;
    const gap = Math.round((card.getBoundingClientRect().top + was - content.getBoundingClientRect().top + parseFloat(getComputedStyle(card).borderTopWidth) - acc) * 100) / 100;
    if (gap < 0.5) { if (was) { card.classList.remove('is-pulled'); card.style.removeProperty('--tn-pull'); } return; }
    if (gap !== was) card.style.setProperty('--tn-pull', `${gap}px`);
    card.classList.add('is-pulled');
    pulled = card;   // measured again on every change of the content, the width and the density (not observed: a table inside switches its own layout by its width)
  }
  /* ---- A hero as the page head (0.45): hero({ head: true }) starts the content with a picture ---- */
  /** @type {IntersectionObserver | null} */
  let heroObs = null;
  /** @type {HTMLElement | null} */ let heroBox = null;
  let heroTop = -1;
  /** @param {Element} el the .tn-hero-page */
  function heroPicture(el) {
    if (el.classList.contains('is-empty')) return null;
    const img = el.querySelector('.tn-hero-img');
    if (!(img instanceof HTMLImageElement) || img.hidden) return null;
    if (img.complete && img.naturalWidth === 0) return null;   // a broken picture announces itself; this is the check before the event arrives
    const box = el.querySelector('.tn-hero-media');
    return box instanceof HTMLElement ? box : null;
  }
  /** @param {boolean} on */
  const setHeroScrolled = (on) => appEl.toggleAttribute('data-hero-scrolled', on);
  /** Marks the app while a hero with a visible picture starts the content; the toolbar's title and (on the phone) its surface follow the picture. */
  function syncHeroHead() {
    const el = [...content.querySelectorAll('.tn-hero-page')].find((e) => atTop(e)) || null;
    const box = el ? heroPicture(el) : null;
    /* no picture, a broken one, a notice above the content or no observer: the normal toolbar with title and Back (the fallback) */
    const on = !!box && banners.offsetHeight === 0 && typeof IntersectionObserver === 'function';
    appEl.toggleAttribute('data-hero-head', on);
    if (!on) {
      setHeroScrolled(false);
      heroObs?.disconnect(); heroObs = null; heroBox = null; heroTop = -1;
      return;
    }
    const top = Math.round(toolbar.getBoundingClientRect().height);
    if (box === heroBox && top === heroTop) return;
    heroObs?.disconnect();
    heroBox = box; heroTop = top;
    setHeroScrolled(false);
    heroObs = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1];
      if (e) setHeroScrolled(!e.isIntersecting);
    }, { rootMargin: `-${top}px 0px 0px 0px`, threshold: 0 });
    heroObs.observe(/** @type {HTMLElement} */ (box));
  }
  function syncControls() {
    const fb = /** @type {HTMLElement | undefined} */ ([...content.querySelectorAll('.tn-filterbar:not([data-inline])')].find((el) => !el.closest('.tn-card'))) || null;
    if (fb !== mainFb) { mainFb?.classList.remove('is-main'); mainFb = fb; fb?.classList.add('is-main'); }
    const input = mainInput();
    if (searching && (!input || searchView !== cur.view)) { searching = false; toolbar.classList.remove('is-search'); tsBox.hidden = true; }
    searchView = cur.view || '';
    searchBtn.hidden = !input;
    gsearch?.setViewSearch(!!input);   // one search per view in the phone toolbar: the main filter bar's
    filterTb.hidden = !fb?.querySelector(':scope > .tn-filter-row > .tn-btn');
    const q = input?.value || '';
    if (searching && document.activeElement !== tsInput && tsInput.value !== q) tsInput.value = q;
    const n = fb ? fb.querySelectorAll('.tn-chips > .tn-chip:not(.tn-chip-clear)').length : 0;
    /* the search icon stands for search and filter while the field is closed: a dot for a query, the number of active filters */
    searchBtn.classList.toggle('is-active', !!q && !n);
    searchBtnN.textContent = n ? String(n) : ''; searchBtnN.hidden = !n;
    relabel(searchBtn, [q ? t('filter.searchFor', { q }) : t('filter.searchAria'), n ? t('filter.titleN', { count: n }) : ''].filter(Boolean).join(' · '));
    filterTbN.textContent = n ? String(n) : ''; filterTbN.hidden = !n;
    filterTb.classList.toggle('is-active', n > 0);
    relabel(filterTb, n ? t('filter.titleN', { count: n }) : t('filter.title'));
    stack();
    syncHeroHead();
  }
  function scheduleControls() { if (!controlsFrame) controlsFrame = requestAnimationFrame(() => { controlsFrame = 0; syncControls(); }); }
  new MutationObserver(scheduleControls).observe(content, { childList: true, subtree: true });
  content.addEventListener('tn-filterbar', scheduleControls);
  content.addEventListener('tn-hero', scheduleControls);   // a hero's picture failed: the page head falls back to the normal toolbar
  content.addEventListener('tn-table-mode', scheduleControls);   // a table turned into a table or a list: its sticky head may be pulled
  content.addEventListener('tn-table-fit', scheduleControls);   // the first fit ran (mode and metric tracks set): measure the sticky head after the paint
  window.addEventListener('resize', scheduleControls);
  PHONE.addEventListener('change', () => renderFresh());

  /** @param {{ keepField?: boolean }} [o] */
  function renderView({ keepField = false } = {}) {
    const v = /** @type {NonNullable<ReturnType<typeof views.get>>} */ (views.get(/** @type {string} */ (cur.view)));
    const vc = /** @type {ViewContext} */ (ctx(v));
    const title = (v.title && v.title(vc)) || v.label;
    backBtn.hidden = !v.sub;
    appEl.toggleAttribute('data-sub', !!v.sub);
    if (v.sub && levels) regraft();
    viewTitle.textContent = title;
    /* a title from the data (an order's name) may be long: on the phone it ends in … (the ⓘ sheet shows it in full); verify's toolbar-title rule
       only holds the board's own labels to the full width */
    viewTitle.toggleAttribute('data-title-data', title !== v.label);
    document.title = cfg.title ? `${title} · ${cfg.title}` : title;
    infoAction = v.info ? v.info(vc) || null : null;
    infoBtn.hidden = !infoAction;
    const wantIcon = v.infoIcon || 'info';
    if (wantIcon !== infoIconName) { infoBtn.replaceChildren(icon(wantIcon)); infoIconName = wantIcon; }
    infoBtn.setAttribute('aria-label', t('shell.viewInfoAbout', { title }));
    gsearch?.setView(v.id, v.search);
    const field = keepField ? captureField() : null;
    const a = document.activeElement, row = keepField && a instanceof HTMLElement && content.contains(a) ? a.dataset.key ?? null : null;   // a focused row (metricRow, table row)
    setViewDensity(v.density);   // density per view (0.31): the content and what opens from the view take it
    scopeDensity(content, v.density === 'comfortable' ? 'comfortable' : 'compact');
    const node = v.render(/** @type {ViewContext} */ (ctx(v)));
    /* a view that keeps its own DOM returns the same node every time (0.29): it stays in place – no re-insert, so its scroll positions, frames
       and focus survive a redraw */
    if (!(node instanceof Node && content.childNodes.length === 1 && content.firstChild === node)) mount(content, node);
    restoreField(field);
    if (row != null) [.../** @type {NodeListOf<HTMLElement>} */ (content.querySelectorAll('[data-key]'))].find((el) => el.dataset.key === row)?.focus({ preventScroll: true });
    markSelected();
    renderNav();
    syncControls();
  }
  /** The row whose detail is open: aria-current on it and on no other (inspector and sheet alike, it is the state, not the look), the highlight
   * (is-selected) only beside an inspector. Kept here because opening or closing a detail draws nothing anew (a row drawn with `selected`
   * kept its aria-current from the drawing before). */
  function markSelected() {
    for (const el of content.querySelectorAll('[data-key].is-selected')) el.classList.remove('is-selected');
    for (const el of /** @type {NodeListOf<HTMLElement>} */ (content.querySelectorAll('[data-key][aria-current]'))) if (!cur.open || el.dataset.key !== cur.open) el.removeAttribute('aria-current');
    if (!cur.open) return;
    for (const el of /** @type {NodeListOf<HTMLElement>} */ (content.querySelectorAll('[data-key]'))) {
      if (el.dataset.key !== cur.open) continue;
      el.setAttribute('aria-current', 'true');
      if (inspectorMode()) el.classList.add('is-selected');
    }
  }

  /* ---- Detail ---- */
  const inspectorMode = () => useInspector && DESKTOP.matches;
  /** @param {string} id @returns {DetailContent} */
  function detailContent(id) {
    const v = /** @type {NonNullable<ReturnType<typeof views.get>>} */ (views.get(/** @type {string} */ (cur.view)));
    const d = v.detail?.(id, /** @type {ViewContext} */ (ctx(v)));
    return d || { title: t('shell.notFound'), body: empty({ title: t('shell.itemNotFound'), text: t('shell.itemNotFoundText', { id }) }) };
  }
  /** @param {string} id @param {{ keepScroll?: boolean, top?: number }} [o] top: the scroll position to return to (Back onto a detail, 0.40) */
  function showDetail(id, { keepScroll = false, top } = {}) {
    detailFrom.clear();
    const d = detailContent(id);
    const dens = views.get(/** @type {string} */ (cur.view))?.density === 'comfortable' ? 'comfortable' : 'compact';
    const onBack = stackedDetail() ? () => history.back() : null;
    setViewDensity(dens);
    scopeDensity(inspector, dens);
    if (inspectorMode()) {
      if (sheet) { closing = true; sheet.close('api'); closing = false; sheet = null; }
      if (onBack && !inspBack.isConnected) inspHead.prepend(inspBack); else if (!onBack) inspBack.remove();
      inspTitle.textContent = d.title || '';
      mount(inspSub, d.sub ?? null); inspSub.hidden = d.sub == null || d.sub === '';
      const keep = keepScroll ? inspBody.scrollTop : 0;
      mount(inspBody, d.body); inspBody.scrollTop = top ?? keep;
      inspector.hidden = false; appEl.dataset.inspector = 'open';
    } else {
      hideInspector();
      if (sheet) { sheet.update({ title: d.title, sub: d.sub, body: d.body, keepScroll, onBack }); scopeDensity(sheet.el, dens); }
      else sheet = openSheet({ title: d.title, sub: d.sub, body: d.body, kind: 'detail', back: false, from: dens, onBack, onClose: () => { sheet = null; if (!closing) closeDetail(); } });
      if (top != null) sheet.body.scrollTop = top;
    }
    markSelected();
  }
  /** The scroll position of the open detail (inspector or sheet). @returns {number | undefined} */
  const detailScroll = () => (!cur.open ? undefined : Math.round(inspectorMode() ? inspBody.scrollTop : sheet ? sheet.body.scrollTop : 0));
  /** The detail shown sits on another detail of the same page (0.40): its head shows Back. */
  function stackedDetail() {
    if (!levels) return false;
    const pages = model.filter((e) => e.layer == null);
    if (pages.length < 2) return false;
    const a = parseOwn(/** @type {import('./levels.js').Entry} */ (pages.at(-1)).hash), b = parseOwn(/** @type {import('./levels.js').Entry} */ (pages.at(-2)).hash);
    return !!(a.params.open && b.params.open) && pageKey(a.view, a.params) === pageKey(b.view, b.params);
  }
  function hideInspector() { inspector.hidden = true; appEl.dataset.inspector = ''; }
  function hideDetail() {
    hideInspector();
    if (sheet) { closing = true; sheet.close('api'); closing = false; sheet = null; }
    markSelected();
  }
  function closeDetail() {
    if (!cur.open) { hideDetail(); return; }
    if (levels) { const { open: _o, ...rest } = cur.params; navigate({ view: /** @type {string} */ (cur.view), params: rest }); return; }
    if (pushedOpen) { pushedOpen = false; history.back(); }
    else { history.replaceState(history.state, '', hashOf(cur.view, { ...cur.params, open: null })); onRoute(); }
  }

  /* ---- Router ---- */
  /* back 'history' (before 0.6.0): every hash change is a history entry, the router follows hashchange. */
  function onRoute() {
    if (own) { window.dispatchEvent(new HashChangeEvent('hashchange')); return; }   // the board's router reads the URL again
    const { view, params } = readHash(location.hash);
    if (!views.has(view)) { history.replaceState(null, '', hashOf(defaultView)); return onRoute(); }
    const canon = hashOf(view, params);   // an old address (redirect) or ?open= where a path exists: the address the board writes
    if (canon !== location.hash) history.replaceState(history.state, '', canon);
    applyRoute({ view, params });
  }
  /** Which page a route shows: the view, for a subpage also its path (another thing of the same view is another page). @param {string} view @param {Record<string, string>} params */
  const pageKey = (view, params) => (isSub(view) ? hashOf(view, viewParams(params)).split('?')[0] : view);
  let curKey = '';
  /** Show a route (view, detail); the URL is the caller's business. `y`: the scroll position to return to when the page changes (Back from a
   * subpage, from a page a link opened), else the top; `dy` the same for the detail it opens (0.40). @param {import('./levels.js').Route} route
   * @param {{ y?: number, dy?: number }} [o] */
  function applyRoute({ view, params }, { y, dy } = {}) {
    if (isPending(view)) { afterLoad(view, () => applyRoute({ view, params }, { y, dy })); return; }   // 0.55: shown once loaded
    routeSeq++;
    const open = params.open || null;
    const key = pageKey(view, params);
    const viewChanged = key !== curKey;
    curKey = key;
    const paramsChanged = !viewChanged && viewParamsDiffer(cur.params, params);   // filter, tab, sort, range of the same view: redraw it
    cur.params = params;
    if (viewChanged) cur.view = view;
    const rangeChanged = routeSource();
    if (viewChanged) {
      cur.open = null; hideDetail(); closePop(false);
      renderView();
      if (!DESKTOP.matches) setDrawer(false);
      window.scrollTo(0, y || 0);
      /* the page below a subpage comes back where it was left; once more after layout (pictures with a fixed ratio, fonts) */
      if (y) requestAnimationFrame(() => { if (curKey === key && Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y); });
    }
    const openChanged = open !== cur.open || viewChanged;
    if (openChanged) {
      cur.open = open;
      if (!open) pushedOpen = false;
      open ? showDetail(open, { top: dy }) : hideDetail();
    }
    /* same view, other parameters (or a range the source took): one redraw like refresh(): focus, caret, scroll and the open detail stay;
       opening or closing a detail alone draws nothing */
    if (!viewChanged && (paramsChanged || rangeChanged)) {
      renderView({ keepField: true });
      if (cur.open && !openChanged) showDetail(cur.open, { keepScroll: true });
    }
  }
  /* back 'levels' (default): the history holds what Back should walk through – base entry (default view), the other view, one entry per open
     layer (detail, sheet, dialog, drawer); js/levels.js computes it. `model` is that stack, `phys` the browser's position in our entries (stamped
     into history.state), `guard` the extra entry below the base in an installed app that catches Back for the exit hint. History operations
     are batched per task (a layer that closes and one that opens in the same tap replace each other) and wait for a running traversal. */
  /** @type {import('./levels.js').Entry[]} */
  let model = [];
  let phys = 0, expected = 0, queued = false, touched = false, layerSeq = 0, exitUntil = 0;
  let inDetail = false;   // the last tap or key went into the open detail (0.40)
  const DETAIL_AT = '.tn-inspector, dialog.tn-sheet[data-kind="detail"]';
  const layerClose = new Map();
  const guard = () => (levels && cfg.exitHint !== false && APP_MODE.matches && Date.now() >= exitUntil ? 1 : 0);
  const state = () => ({ tnp: phys, tns: model.filter((e) => e.layer == null) });
  /** @param {import('./levels.js').Route} route
   * @param {{ how?: import('./levels.js').NavKind, stack?: boolean }} [o] how (0.40): 'top' a navigation entry, 'link' anything else (default),
   * 'replace' app.go({ replace }); stack: a detail opened from inside the open detail stacks on it (js/levels.js navStack) */
  function navigate(route, { how = 'link', stack = false } = {}) {
    if (!views.has(route.view)) route = { view: defaultView, params: {} };
    /* 0.55: a subpage still to load is loaded first – its parent may come from load() and decides the history stack */
    if (isPending(route.view) && isSub(route.view)) { const r = route; afterLoad(r.view, () => navigate(r, { how, stack })); return; }
    const dropped = model.filter((e) => e.layer != null);   // a route change closes sheets, dialogs and the drawer
    /* the entry shown keeps where it was scrolled to, the page and its open detail (0.40): Back onto it returns there */
    const here = model.filter((e) => e.layer == null).at(-1);
    if (here && cur.view) { here.y = Math.round(window.scrollY); here.dy = detailScroll(); }
    model = navStack(model, route, defaultView, { ...hashFns, how, stack, isSub, parent: parentOf(route) });
    for (const e of dropped) closeLayer(e.layer);
    applyRoute(route);
    schedule();
  }
  /** The toolbar's Back on a subpage: one page down, as it was left. Levels: the model's page below (the browser goes back there); otherwise the origin. */
  function backPage() {
    if (!levels) {
      const o = navView();
      if (!own) { api.go(o || defaultView); return; }
      const b = boardBack(showBack, hashOf(o));   // the board's own Back (its history), else the origin's hash
      if ('back' in b) b.back(); else location.hash = b.hash;
      return;
    }
    const next = pageBack(model, parseOwn);
    if (!next) return;
    const dropped = model.filter((e) => e.layer != null);
    model = next;
    for (const e of dropped) closeLayer(e.layer);
    const top = /** @type {import('./levels.js').Entry} */ (model.at(-1));
    applyRoute(parseOwn(top.hash), { y: top.y, dy: top.dy });
    schedule();
  }
  /** A subpage opened directly stands on its assumed parent; when the data arrives the parent may say better (a thing in a list the data names):
   * the entries below it follow, as long as nothing was opened from it. */
  function regraft() {
    const pages = model.filter((e) => e.layer == null);
    const i = model.indexOf(/** @type {import('./levels.js').Entry} */ (pages.find((e) => e.from)));
    if (i < 0 || model.slice(i + 1).some((e) => e.layer == null && !e.sub)) return;
    const r = parseOwn(model[i].hash), np = parentOf(r);
    if (np === model[i].from) return;
    model = [...subStackFor(r, defaultView, [], { ...hashFns, parent: np }), ...model.slice(i + 1)];
    schedule();
  }
  /** @param {number | undefined} id */
  function closeLayer(id) { const f = layerClose.get(id); layerClose.delete(id); f?.(); }
  /** A sheet, dialog or the drawer opened: one entry on top; returns its release. @param {() => void} close @returns {() => void} */
  function addLayer(close) {
    const id = ++layerSeq;
    layerClose.set(id, close);
    model = withLayer(model, id); schedule();
    return () => { if (!layerClose.has(id)) return; layerClose.delete(id); model = withoutLayer(model, id); schedule(); };
  }
  function schedule() { if (!queued) { queued = true; queueMicrotask(sync); } }
  function sync() {
    queued = false;
    if (expected) return;   // a traversal is running: popstate syncs again
    /* entries are only added once the user has touched the page: Chrome's back button skips entries a page adds before any user activation */
    const ua = /** @type {any} */ (navigator).userActivation;
    const p = plan({ phys, stack: model, guard: guard(), canPush: ua ? ua.hasBeenActive : touched });
    const top = model[model.length - 1].hash;
    if (p.go) { expected++; phys += p.go; history.go(p.go); return; }
    /* the entry the pushes start from is stamped first: a page that loads with a user activation already (navigated by a tap elsewhere, by a
       test driver) pushes at once, and its own entry would otherwise keep a null state – Back onto it was taken for a foreign entry and went
       nowhere (found while measuring the subpage Back table, 0.32) */
    if (p.push && typeof history.state?.tnp !== 'number') history.replaceState(state(), '', location.hash || top);
    for (let i = 0; i < p.push; i++) { phys++; history.pushState(state(), '', top); }
    if (p.push) return;
    history.replaceState(state(), '', top);
  }
  function onPop() {
    const st = history.state, want = () => model.length - 1 + guard();
    const ours = typeof st?.tnp === 'number';
    if (expected && ours) { expected--; phys = st.tnp; if (!expected) sync(); return; }   // our own history.go()
    if (!ours || st.tnp > phys) {
      /* 0.55: a subpage still to load is loaded first, then this entry is folded in as below (the model and the position change together) */
      const want0 = readHash(location.hash).view;
      if (isPending(want0) && isSub(want0)) { afterLoad(want0, onPop); return; }
      /* an entry the browser added (typed URL, location.hash, a link we did not catch) or Forward: folded into the model without a traversal (a
         history.go() here races with the next fragment navigation); entries below it that the model does not need stay as they are */
      phys = ours ? st.tnp : location.hash === model[model.length - 1]?.hash ? phys : phys + 1;   // the same URL again replaces the entry, it adds none
      navigate(readHash(location.hash));
      phys = Math.min(phys, want());
      return;
    }
    const step = backStep(model, Math.max(1, phys - st.tnp));   // the same position again: an entry folded in above, one step back as well
    model = step.stack;
    for (const e of step.closed) if (e.layer != null) closeLayer(e.layer);
    const top = model[model.length - 1];
    applyRoute(parseOwn(top.hash), top.layer == null ? { y: top.y, dy: top.dy } : {});   // back onto a page or detail: where it was left
    phys = Math.min(st.tnp, want());
    if (step.exit && guard()) {   // installed app, Back on the default view: the hint; a second Back within EXIT_MS leaves, after that the guard is back
      exitUntil = Date.now() + EXIT_MS;
      toast(t('shell.backAgain'), { duration: EXIT_MS });
      setTimeout(schedule, EXIT_MS);
    } else if (step.exit) { history.back(); return; }   // Back on the default view leaves the page, also from an entry folded in above the base
    sync();
  }
  if (levels) {
    setBackHook(addLayer);
    /* the shell keeps the scroll position of each page itself (y on its entries, a new page at its top); the browser's own restoration would put
       a page back where it stood when its entry was last left – for the page below a subpage that is the top (the subpage scrolled up before the
       entry was pushed), so the toolbar's Back landed there after the history step (0.38.1, found by: board) */
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.addEventListener('popstate', onPop);
    /* the first touch or key adds the entries a deep link (or the installed app's guard) is missing; navigator.userActivation where it exists */
    const act = (/** @type {Event} */ e) => { if (e.isTrusted) touched = true; };
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'keydown']) window.addEventListener(ev, act, { capture: true });
    for (const ev of ['click', 'keyup']) window.addEventListener(ev, schedule);
    /* where the last tap or key went: app.open() from inside the open detail stacks the new detail on it, from the list it replaces (0.40) */
    for (const ev of ['pointerdown', 'keydown', 'click']) document.addEventListener(ev, (e) => { inDetail = e.target instanceof Element && !!e.target.closest(DETAIL_AT); }, { capture: true });
    /* links to #/view go through the model: from the navigation the top level, from the content one entry more (Back returns) */
    document.addEventListener('click', (e) => {
      const a = /** @type {Element} */ (e.target).closest?.('a[href^="#/"]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.getAttribute('target')) return;
      e.preventDefault();
      navigate(readHash(a.getAttribute('href')), { how: navEl.contains(a) ? 'top' : 'link', stack: !!a.closest(DETAIL_AT) });
    });
  } else if (!own) window.addEventListener('hashchange', onRoute);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog:modal')) return; // Esc closes only the topmost layer: an open sheet first
    if (appEl.dataset.drawer === 'open') setDrawer(false);
    else if (cur.open && inspectorMode()) closeDetail();
  });

  /** @type {App} */
  const api = {
    el: appEl,
    get view() { return cur.view; },
    get openId() { return cur.open; },
    go(view, { open, params, replace } = {}) {
      // a detail opens only through `open`; an `open` inside params (a copy of an older route) is dropped
      if (params) params = viewParams(params);
      // back 'levels': the history follows the levels (js/levels.js); same view with other params replaces; replace: a subpage takes the top one's place
      if (levels) { if (!open && view === cur.view && !params) return shown(view); navigate({ view, params: { ...params, ...(open ? { open } : {}) } }, { how: replace ? 'replace' : 'link', stack: inDetail }); return shown(view); }
      // back 'history': one history entry per call; with open, “Back” only closes the detail and does not stay in the new view
      if (open) { location.hash = hashOf(view, { ...params, open }); pushedOpen = view === cur.view; }
      else if (view !== cur.view) location.hash = hashOf(view, params);
      else if (params) { history.replaceState(history.state, '', hashOf(view, params)); onRoute(); }   // same view, other params: replace
      return shown(view);
    },
    open(id, { stack } = {}) {
      if (levels) { navigate({ view: /** @type {string} */ (cur.view), params: { ...cur.params, open: id } }, { stack: stack ?? inDetail }); return; }
      location.hash = hashOf(cur.view, { ...cur.params, open: id }); pushedOpen = true;
    },
    closeDetail,
    /** What the toolbar's Back does (0.38.1): on a subpage the page below as it was left, elsewhere one step back – e.g. a form page after Save. */
    back() { if (cur.view && isSub(cur.view)) backPage(); else history.back(); },
    /** Redraw the view (and open detail), e.g. after new data. */
    refresh() { if (!cur.view) return; renderView({ keepField: true }); if (cur.open) showDetail(cur.open, { keepScroll: true }); },
    setCount(id, n, tone) { counts.set(id, n == null ? null : { n, tone }); renderNav(); },
    /** The detail another view defines, for a view that shows things it does not own: `detail: (id, ctx) => ctx.app.detailOf('jobs', id, { link: true })`. link: add "Open in <view>" (the only way to move to the other view). */
    detailOf(viewId, id, { link = false } = {}) {
      const v = views.get(viewId);
      /* 0.55: a view still to load: loading now, the detail itself once its parts are there */
      if (v && isPending(viewId)) { loadView(viewId).then(() => api.refresh(), (e) => console.warn('tarn view load:', e)); return { title: v.label, body: loading() }; }
      /* 0.55.1: the detail follows that view's source (watchDetail); a source that never loaded (its view not shown yet) loads now */
      if (v) detailFrom.add(viewId);
      const vs = v?.source?.state;
      if (vs && vs.data == null && !vs.loading && !vs.error) v?.source?.reload();
      const d = v?.detail?.(id, /** @type {ViewContext} */ (ctx(v)));
      if (!v || !d) return null;
      return link ? { ...d, body: [d.body, toolbarRow(button(t('shell.openInView', { view: v.label }), { variant: 'ghost', go: 'view', onClick: () => api.go(viewId, { open: id }) }))] } : d;
    },
    get isDesktop() { return DESKTOP.matches; },
    get range() { return range; },
    show(view, { params = {}, open = null, origin = null, back = null } = {}) {
      showOrigin = origin;
      showBack = typeof back === 'function' ? back : null;
      applyRoute({ view: views.has(view) ? view : defaultView, params: { ...viewParams(params), ...(open ? { open } : {}) } });
    },
    search: gsearch ? { open: (o) => gsearch.open(o), close: () => gsearch.close(), refresh: () => gsearch.refresh(), get mode() { return gsearch.mode; }, get isOpen() { return gsearch.isOpen; } } : null,
    setRange(id) {
      const r = findRange(id, ranges, range.id);
      if (!cur.view || (r.id === range.id && cur.params.range === r.id)) return;
      const params = { ...cur.params, range: r.id };
      if (levels) { navigate({ view: cur.view, params }); return; }
      history.replaceState(history.state, '', hashOf(cur.view, params)); onRoute();
    },
  };

  if (cfg.icon && typeof cfg.icon === 'object') favicon(cfg.icon); else if (cfg.favicon) favicon(cfg.favicon);
  (cfg.root || document.body).append(appEl);
  if (wantsViewportDebug()) viewportDebug();   // ?tn-debug=viewport: live viewport figures (js/viewport-debug.js); nothing without the parameter
  syncSidebarA11y();
  if (levels) {
    /* reload: the stack and position stamped into history.state come back (open sheets do not); a fresh load (deep link, notification) starts
       with the one entry the browser has – the missing lower entries follow with the first touch (all at once; docs/shell.md "Back") */
    const st = history.state;
    if (typeof st?.tnp === 'number' && Array.isArray(st.tns) && st.tns.length) { phys = st.tnp; model = st.tns; }
    navigate(readHash(location.hash));
  } else if (own) renderNav();   // the board shows the first view with app.show()
  else onRoute();
  if (cfg.source || cfg.views.some((v) => v.source || v.load)) setInterval(() => { if (!activeSrc) return; srcState = activeSrc.state; renderFresh(); renderBanners(); }, 15_000);
  /* The navigation from the data of views that are not shown (0.34): a view with its own source and a count, hidden or entries function redraws
     the navigation when that source brings new data (shown, the view's redraw does it); countEvery loads the source in the background while the
     view is not shown, so that its counter needs no second source and no setCount. 0.55: the first of those loads and the views with load()
     wait until the first view has its data (whenStarted) – the start view's requests and scripts come first */
  for (const v of cfg.views) if (!isPending(v.id)) { watchCount(v); watchDetail(v); }
  const startWork = cfg.views.some((v) => v.load || (v.source && v.countEvery));
  if (startWork) navEl.setAttribute('aria-busy', 'true');
  whenStarted(async () => {
    started = true;
    for (const v of cfg.views) if (!isPending(v.id)) tickCount(v);
    for (const v of cfg.views) {
      if (!isPending(v.id)) continue;
      try { await loadView(v.id); } catch (e) { console.warn('tarn view load:', e); }
      await new Promise((res) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => res(null), { timeout: START_IDLE_MS }) : setTimeout(res, NEXT_TASK_MS)));
    }
    await Promise.allSettled(firstLoads);
    navEl.removeAttribute('aria-busy');
  });
  return api;
}
