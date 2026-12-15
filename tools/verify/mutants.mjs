// tarn · mutants for verify --selftest (positive control).
// Each mutant injects a known fault (CSS or script, or a patch of a kit source file: patch: [{ file, from, to }]) and must produce a new finding of the expected rule.
// Checked only on the named views, dark.
export const MUTANTS = [
  {
    // 0.29 rail: a group heading wraps in the narrow rail and pushes every icon below it down when the sidebar folds
    id: 'rail-heading-grows',
    check: 'overlay', scenarios: ['sidebar-rail'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    css: '.tn-app[data-rail][data-sb="closed"] .tn-nav-group { white-space: normal; }',
  },
  {
    // 0.29 rail: a long counter ("240 GB") keeps its text on the folded rail and sticks out of it (a dot expected)
    id: 'rail-long-counter',
    check: 'overlay', scenarios: ['sidebar-rail'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    css: '.tn-app[data-rail][data-sb="closed"] .tn-nav-item .tn-badge-long { width: auto; min-width: var(--tn-sz-22); height: auto; padding: 0 var(--tn-s1); font-size: inherit; border-radius: var(--tn-r-sm); background: none; }',
  },
  {
    // 0.29 rail: folded means hidden again (the state before 0.29) – no icons to tap
    id: 'rail-hidden',
    check: 'overlay', scenarios: ['sidebar-rail'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    css: '.tn-app[data-rail][data-sb="closed"] .tn-sidebar { visibility: hidden; }',
  },
  {
    // 0.29 About: the sheet names only the board, not the kit it runs on
    id: 'about-without-kit',
    check: 'overlay', scenarios: ['about'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "rows.push([t('shell.aboutKit'), `Tarn ${VERSION}`]);", to: '' }],
  },
  {
    // 0.29 notifications({ events }): the switch moves, but the server never hears of the choice
    id: 'notif-events-not-sent',
    check: 'overlay', scenarios: ['notifications'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/notifications-data.js', from: 'await backend.events(sub.endpoint, chosen(model.events) || []);', to: '' }],
  },
  {
    // 0.37: the table watches its wrap again – a width change that switches between table and list changes the wrap's height inside the
    // observer's callback, a ResizeObserver loop (only an error event on window; verify reports it as a console error since 0.37)
    id: 'table-resize-loop',
    // 0.56: the first fit no longer switches on a phone (the table starts as a list), so the first draw is quiet in every size; a later width
    // change across the list threshold still switches the mode (overlay scenario table-mode-switch, desktop)
    check: 'overlay', scenarios: ['table-mode-switch'], sizes: ['desktop'], expect: ['console'],
    patch: [{ file: 'js/table.js', from: 'new ResizeObserver(refit).observe(ruler);', to: 'new ResizeObserver(refit).observe(wrap);' }],
  },
  {
    // 0.37: the tile grid watches itself again – a new column count changes its height inside the callback (tablet, tiles with charts)
    id: 'tiles-resize-loop',
    page: 'gallery', views: ['themes'], sizes: ['tablet-s'], expect: ['console'],
    patch: [{ file: 'js/components.js', from: '  new ResizeObserver(fit).observe(ruler);', to: '  new ResizeObserver(fit).observe(el);' }],
  },
  {
    // 0.39: the toggle of a plain list row stands at the title's first line again (as 0.37 had it) – a check above the row's middle, beside a
    // chevron in the middle
    id: 'action-first-line',
    page: 'gallery', views: ['table'], sizes: ['phone'], expect: ['row-middle'],
    css: '.tn-table-wrap.is-list .tn-table tbody tr > td[data-m="action"] { align-self: start !important; grid-row: 1 !important; margin-block: calc((var(--tn-sz-1lh) - max(var(--tn-sz-28), var(--tn-target-min))) / 2) !important; }',
  },
  {
    // 0.37, kept in 0.39 for rows with measurements: their toggle is centred over the whole row and leaves the title's first line
    id: 'action-metrics-centred',
    page: 'gallery', views: ['table'], sizes: ['phone'], expect: ['first-line'],
    css: '.tn-table-wrap.is-list.has-metrics .tn-table tbody tr > td[data-m="action"] { align-self: center !important; grid-row: 1 / -1 !important; }',
  },
  {
    // 0.43: a row's value in a list row with measurements has no place in the grid again (before 0.43: an area the template does not name) – it
    // falls into a line of its own below the measurements and chips, the row grows by a line
    id: 'value-own-line',
    page: 'gallery', views: ['colours'], sizes: ['phone'], expect: ['first-line'],
    css: '.tn-table-wrap.is-list.has-metrics .tn-table tbody tr > td[data-m="value"] { grid-area: gone !important; }',
  },
  {
    // 0.37: the row's own state name is dropped – the dot says the kit's “OK” where the board says “Seeding”
    id: 'table-status-name-lost',
    check: 'overlay', scenarios: ['table-status-name'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/table.js', from: "statusDot(st || 'unknown', stName ? { title: stName } : undefined)", to: "statusDot(st || 'unknown')" }],
  },
  {
    // 0.37: the narrow head's count gets only what the sort leaves (before 0.37) – “52” drawn as “5”, no room for “…”
    id: 'thead-count-squeezed',
    page: 'gallery', views: ['table'], sizes: ['desktop'], expect: ['clip'],
    css: '.tn-thead:not(.is-wide) .tn-thead-text { flex: 1 1 0% !important; margin-right: 0 !important; } .tn-thead:not(.is-wide) .tn-thead-sort { flex-shrink: 1 !important; }',
  },
  {
    // 0.37: a sort name with no room left keeps a sliver of text instead of showing the arrow alone
    id: 'thead-sort-sliver',
    page: 'gallery-comfortable', views: ['media'], sizes: ['phone'], expect: ['clip'],
    css: '.tn-thead-sort.is-short .tn-thead-sorttext { display: block !important; }',
  },
  {
    // 0.37: the wide head's filter buttons shrink with the search field – an options button's chevron sticks out (and a yes/no label)
    id: 'thead-filters-shrink',
    page: 'gallery', views: ['density'], sizes: ['tablet-s'], expect: ['overflow', 'clip'],
    css: '.tn-thead-field { flex-shrink: 1 !important; }',
  },
  {
    // 0.37: a symbol name the kit does not have (a board asked for “trash”) – an empty button, no word about it
    id: 'icon-unknown',
    page: 'gallery', views: ['table'], sizes: ['phone'], expect: ['icon'],
    patch: [{ file: 'gallery/gallery.js', from: "render: (r) => iconButton('check', { label: `Seen: ${r.title}`", to: "render: (r) => iconButton('trash', { label: `Seen: ${r.title}`" }],
  },
  {
    // 0.38: the hint takes the label's room again (“Relea…”), the fault of a board's menu entry up to 0.37
    id: 'menu-hint-squeezes',
    check: 'overlay', scenarios: ['menu-hints'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/widgets.js', from: "b.classList.add('is-stacked');", to: 'void 0;' }],
  },
  {
    // 0.46: the dropdown of menu() no longer holds the page – a wheel outside it scrolls the page behind, the menu then hangs over foreign content
    id: 'menu-scrolls-page',
    check: 'overlay', scenarios: ['menu'], sizes: ['desktop'], expect: ['overlay-scroll'],
    patch: [{ file: 'js/widgets.js', from: '    unlock = holdScroll();', to: '' }],
  },
  {
    // 0.48: the toolbar's source list (the pop-up at the freshness text) did not hold the page up to 0.47 – a wheel outside it scrolled the page behind
    id: 'sources-scroll-page',
    check: 'overlay', scenarios: ['fresh-sources'], sizes: ['desktop'], expect: ['overlay-scroll'],
    patch: [{ file: 'js/shell.js', from: '    popUnlock = holdScroll();', to: '' }],
  },
  {
    // 0.48: the pop-up of the global search did not hold the page up to 0.47
    id: 'search-scrolls-page',
    check: 'overlay', scenarios: ['global-search'], sizes: ['desktop'], expect: ['overlay-scroll'],
    patch: [{ file: 'js/search.js', from: '      popUnlock = holdScroll();', to: '' }],
  },
  {
    // 0.48: the dropdown of a menu on a button at the left edge of the content is right-aligned at the button and ignores the area of its
    // trigger again – it runs over the sidebar; the new default (start, inside the area) is lost
    id: 'menu-crosses-sidebar',
    check: 'overlay', scenarios: ['menu-left'], sizes: ['desktop'], expect: ['overlay-anchor'],
    patch: [
      { file: 'js/widgets.js', from: "export function menu(anchor, items, { align = 'start', label } = {}) {", to: "export function menu(anchor, items, { align = 'end', label } = {}) {" },
      { file: 'js/overlay.js', from: '  const bounds = within ? overlayBounds(within) : { left: 0, right: vw };', to: '  const bounds = { left: 0, right: vw };' },
    ],
  },
  {
    // 0.37: a row forgets its place when its page is taken out and put back (Back from a subpage onto a kept view)
    id: 'media-rail-back-lost',
    check: 'overlay', scenarios: ['media-rail-back'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/media.js', from: 'new ResizeObserver(back).observe(track);', to: 'new ResizeObserver(sync).observe(track);' }],
  },
  {
    id: 'tile-overlap',
    page: 'gallery', views: ['cards'], sizes: ['phone', 'desktop'], expect: ['overlap'],
    css: '.tn-tiles > :nth-child(2) { margin-left: -60px; }',
  },
  {
    // 0.35: a live update of a table with order 'keep' draws every row anew (before 0.35: 1.3 s per update for 151 rows on a phone, 4× CPU)
    id: 'table-live-redraw',
    check: 'overlay', scenarios: ['table-live-keep'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/table.js', from: "if (opts.order === 'keep' && !resort && rows.length && patch(keepOrder(order, sorted(), key))) return;", to: '' }],
  },
  {
    // 0.34 (K7): count(ctx) of a view that is not shown sees the current view's data (before 0.34) – its own source is not asked
    id: 'count-without-view-source',
    check: 'overlay', scenarios: ['count-view-source'], sizes: ['desktop'], expect: ['overlay-behaviour', 'overlay-missing'],
    patch: [{ file: 'js/shell.js', from: 'const s = !v || v.id === cur.view ? srcState : (sourceOf(views.get(v.id))?.state ?? null);', to: 'const s = srcState;' }],
  },
  {
    // 0.34 (K7): countEvery does not load the source after the start – the counter waits until the view is opened once
    id: 'count-every-late',
    check: 'overlay', scenarios: ['count-view-source'], sizes: ['desktop'], expect: ['overlay-behaviour', 'overlay-missing'],
    patch: [{ file: 'js/shell.js', from: '    firstLoads.push(Promise.resolve(tick()));\n', to: '' }],
  },
  {
    // 0.34 (K7): the content of a tappable card takes the taps itself – a tap on its chart does nothing
    id: 'card-click-content-eats',
    check: 'overlay', scenarios: ['card-click'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    css: '.tn-card-btn > :not(.tn-card-hit) { pointer-events: auto !important; }',
  },
  {
    // 0.34 (K7): a tappable card shows no focus ring
    id: 'card-click-no-ring',
    check: 'overlay', scenarios: ['card-click'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    css: '.tn-card-hit:focus-visible { outline: none !important; }',
  },
  {
    // 0.34 (K7): the controls inside a tappable card are dead – the card swallows their taps
    id: 'card-click-inner-dead',
    check: 'overlay', scenarios: ['card-click'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-card-btn button:not(.tn-card-hit) { pointer-events: none !important; }',
  },
  {
    // 0.34 (K7): a locked segmented option can still be chosen by a tap
    id: 'seg-disabled-selectable',
    check: 'overlay', scenarios: ['segmented-disabled'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/controls.js', from: 'if (o.disabled) { if (o.reason) flashTooltip(b, o.reason); return; } set(o.value, true);', to: 'if (o.disabled && o.reason) flashTooltip(b, o.reason); set(o.value, true);' }],
  },
  {
    // 0.34 (K7): a tap on a locked option says nothing – the reason only on hover
    id: 'seg-disabled-silent',
    check: 'overlay', scenarios: ['segmented-disabled'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/controls.js', from: 'if (o.disabled) { if (o.reason) flashTooltip(b, o.reason); return; }', to: 'if (o.disabled) { return; }' }],
  },
  {
    // 0.34 (K7): the arrow keys land on a locked option
    id: 'seg-disabled-keys',
    check: 'overlay', scenarios: ['segmented-disabled'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/controls.js', from: 'if (allowed(i)) break; }', to: 'break; }' }],
  },
  {
    // 0.34 (K7): a sheet's foot keeps three long buttons in one row – on a phone they run out of the sheet
    id: 'sheet-foot-nowrap',
    check: 'overlay', scenarios: ['sheet-foot-wrap'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-sheet-foot { flex-wrap: nowrap !important; }',
  },
  {
    // 0.34 (K7): a wrapping title without spaces (a release name) is cut off at the right instead of breaking after its dots
    id: 'row-title-unbreakable',
    page: 'gallery', views: ['rows'], sizes: ['phone'], expect: ['clip'],
    css: '.tn-clamp { overflow-wrap: normal !important; }',
    patch: [{ file: 'js/primitives.js', from: 'const parts = softParts(text);', to: 'const parts = [text];' }],
  },
  {
    id: 'row-title-no-ellipsis',
    page: 'gallery', views: ['rows'], sizes: ['phone', 'desktop'], expect: ['clip'],
    css: '.tn-row-title { text-overflow: clip; }',
  },
  {
    // TN-26 follow-up: the measurement line as one row of max-content cells (each row its own grid) runs out of the card with five measurements
    id: 'metrics-one-line',
    page: 'gallery', views: ['table'], sizes: ['phone', 'phone-s'], expect: ['overflow'],
    css: '.tn-table-wrap.is-list .tn-table td.tn-td-metrics { grid-template-columns: none !important; grid-auto-flow: column; grid-auto-columns: max-content; }',
  },
  {
    // 0.19 card({ bleed }): the phone list may reach the screen edge by the page edge (--tn-page-x), not further
    id: 'bleed-too-far',
    page: 'gallery', views: ['table'], sizes: ['phone'], expect: ['overflow'],
    css: '.tn-card-bleed { margin-inline: calc(-2 * var(--tn-page-x)) !important; }',
  },
  {
    // 0.19 card({ bleed }): only on a phone – a desktop card that bleeds sticks out of its section
    id: 'bleed-desktop',
    page: 'gallery', views: ['table'], sizes: ['desktop'], expect: ['overflow'],
    css: '.tn-card-bleed { margin-inline: calc(-1 * var(--tn-page-x)); }',
  },
  {
    // 0.25: the row reads only e.target.closest() again – a click on a toggle whose icon is swapped before the click reaches the row opens the row
    id: 'row-toggle-opens-row',
    check: 'overlay', scenarios: ['row-toggle-click'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/table.js', from: ", /** @type {any[]} */ (e.composedPath())", to: '' }],
  },
  {
    // 0.33 ratingField(): the stars set the value on release only – nothing follows the finger while it drags (the board's old stars on touch)
    id: 'rating-drag-dead',
    check: 'overlay', scenarios: ['rating-field'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/inputs.js', from: "    stars.addEventListener('pointermove', (e) => { if (!inactive() && (pressed || e.pointerType === 'mouse')) show(at(e)); });\n", to: '' }],
  },
  {
    // 0.33 ratingField(): a save that fails keeps the new stars – the page says 5, the server still has 3
    id: 'rating-no-rollback',
    check: 'overlay', scenarios: ['rating-field'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/inputs.js', from: "if (!ok) { cur = old; paint(); } });", to: '});' }],
  },
  {
    // 0.33 ratingField(): the stars take every touch (touch-action: none) – a thumb that starts a scroll on them is stuck
    id: 'rating-scroll-trapped',
    check: 'overlay', scenarios: ['rating-field'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-rating-stars { touch-action: none !important; }',
  },
  {
    // toggleButton(): a tap while the last change is still being saved is not ignored (it flips again). The scenario holds the demo's failing
    // save until it has checked that tap – before, the save's 0.4 s of wall-clock time could run out first on a loaded host
    id: 'togglebtn-busy-tap',
    check: 'overlay', scenarios: ['toggle-button'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/primitives.js', from: "const flip = onToggle ? (/** @type {MouseEvent} */ e) => {\n    if (b.getAttribute('aria-busy') === 'true') return;", to: "const flip = onToggle ? (/** @type {MouseEvent} */ e) => {" }],
  },
  {
    // 0.33 toggleButton(): a save that fails keeps the new state
    id: 'togglebtn-no-rollback',
    check: 'overlay', scenarios: ['toggle-button'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/primitives.js', from: "kept.then((ok) => { b.removeAttribute('aria-busy'); if (!ok) show(old); });", to: "kept.then(() => { b.removeAttribute('aria-busy'); });" }],
  },
  {
    // 0.33 toggleButton(): the name is gone, a bare symbol is left (an icon button without its hint)
    id: 'togglebtn-unlabelled',
    check: 'overlay', scenarios: ['toggle-button'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-togglebtn-label { display: none !important; }',
  },
  {
    // 0.23: tableHead({ sort }) on a list: the sheet picks an option, but the board is never told – the list keeps its order
    id: 'thead-list-sort-dead',
    check: 'overlay', scenarios: ['thead-list-sort'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/tablehead.js', from: 'listSort?.onChange?.({ ...next });', to: '' }],
  },
  {
    // 0.23: a bleed card in a swipe pane cut off by the pane's sideways clip (the fault of 0.19–0.22, Markt-Scout board)
    id: 'segpane-clips-bleed',
    check: 'overlay', scenarios: ['segpane-bleed'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-segpane-swipe:has(.tn-card-bleed) { margin-inline: 0 !important; padding-inline: 0 !important; }',
  },
  {
    // 0.23: the swipe pane that holds a bleed card reaches beyond the screen
    id: 'segpane-bleed-too-far',
    check: 'overlay', scenarios: ['segpane-bleed'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-segpane-swipe:has(.tn-card-bleed) { margin-inline: calc(-2 * var(--tn-page-x)) !important; }',
  },
  {
    // 0.47.2 (hero): a bleed hero in a swipe pane cut off by the pane's sideways clip (the fault of 0.47.0–0.47.1)
    id: 'segpane-clips-hero-bleed',
    check: 'overlay', scenarios: ['segpane-hero-bleed'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-segpane-swipe:has(.tn-hero-bleed) { margin-inline: 0 !important; padding-inline: 0 !important; }',
  },
  {
    // 0.47.2 (hero): the swipe pane that holds a bleed hero reaches beyond the screen
    id: 'segpane-hero-bleed-too-far',
    check: 'overlay', scenarios: ['segpane-hero-bleed'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-segpane-swipe:has(.tn-hero-bleed) { margin-inline: calc(-2 * var(--tn-page-x)) !important; }',
  },
  {
    // TN-26 follow-up 2: the measurement value cut with “…” again (round 9 F1: “Prozesse 1…” for 1,287, “Running since 1 min …”)
    id: 'metric-value-ellipsis',
    page: 'gallery', views: ['table'], sizes: ['phone', 'phone-s'], expect: ['metric-cut'],
    css: '.tn-lv { flex-wrap: nowrap; } .tn-lv-v { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
  },
  {
    id: 'button-misaligned',
    page: 'gallery', views: ['table'], sizes: ['phone', 'desktop'], expect: ['align'],
    css: '.tn-toolrow > .tn-btn:nth-child(2) { position: relative; top: 3px; }',
  },
  {
    // earlier banner fault: a long path without a break opportunity sets the minimum width, the column grows beyond the card
    id: 'banner-path-overflow',
    page: 'gallery', views: ['states'], sizes: ['phone', 'phone-s'], expect: ['overflow', 'page'],
    css: '.tn-banner-text { overflow-wrap: normal; } .g-demo, .g-stage-col { grid-template-columns: none; }',
  },
  {
    // earlier overlay fault: the menu hangs on the body instead of in the sheet and is not in the top layer → under the sheet, inert
    id: 'overlay-below-sheet',
    check: 'overlay', scenarios: ['sheet-menu'], sizes: ['phone', 'desktop'], expect: ['overlay-missing', 'overlay-top', 'overlay-inert'],
    js: `(() => { const orig = Element.prototype.append;
      Element.prototype.append = function (...a) { return orig.apply(a[0]?.classList?.contains('tn-menu') && this.matches('dialog') ? document.body : this, a); };
      HTMLElement.prototype.showPopover = function () {}; return true; })()`,
  },
  {
    // address bar fault: the menu closes on every resize, even when only the height changes
    id: 'menu-closes-on-height-change',
    check: 'overlay', scenarios: ['menu-height'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    js: `(() => { window.addEventListener('resize', () => document.querySelectorAll('.tn-menu').forEach((m) => m.remove())); return true; })()`,
  },
  {
    // tooltip fault on touch: disappears immediately on release
    id: 'tooltip-gone-on-release',
    check: 'overlay', scenarios: ['tooltip-stays'], sizes: ['phone'], expect: ['overlay-behaviour'],
    js: `(() => { document.addEventListener('pointerup', () => document.querySelectorAll('.tn-tooltip').forEach((t) => { t.hidden = true; }), true); return true; })()`,
  },
  {
    // timeline too wide for the container: scrolls sideways (opt-in scrolling accidentally active)
    id: 'timeline-scrolls-sideways',
    page: 'gallery', views: ['charts'], sizes: ['phone', 'desktop'], expect: ['scroll-x'],
    css: '.tn-tl-grid { min-width: 900px; }',
  },
  {
    // identity: board without a favicon and with a meaningless title
    id: 'board-without-favicon-and-title',
    page: 'board', views: ['overview'], sizes: ['phone'], expect: ['identity'],
    js: `(() => { document.querySelectorAll('link[rel~="icon"]').forEach((l) => l.remove()); Object.defineProperty(document, 'title', { get: () => 'Board', set() {}, configurable: true }); return true; })()`,
  },
  {
    // “Install as app” stays visible in standalone mode too
    id: 'install-button-always-visible',
    check: 'overlay', scenarios: ['install'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    js: `(() => { const fix = () => { const b = document.querySelector('.tn-install'); if (b && b.hidden) b.hidden = false; };
      new MutationObserver(fix).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] }); return true; })()`,
  },
  {
    // board switcher without a mark for the current board (aria-current is removed)
    id: 'switcher-without-current',
    check: 'overlay', scenarios: ['board-switcher'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    js: `(() => { new MutationObserver(() => document.querySelectorAll('.tn-board[aria-current]').forEach((a) => a.removeAttribute('aria-current')))
      .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current'] }); return true; })()`,
  },
  {
    // a word is chopped letter by letter: narrow banner with a long German compound
    id: 'word-broken-by-letter',
    page: 'gallery', views: ['rows'], sizes: ['phone', 'desktop'], expect: ['wordbreak'],
    css: '.g-narrow-s .tn-banner { width: 96px; }',
  },
  {
    // missing translation: a German key is gone from the catalog and the board asks for it (the "i18n" rule must report it)
    id: 'missing-translation',
    page: 'board-de', views: ['overview'], sizes: ['phone'], expect: ['i18n'],
    js: `(async () => { const m = await import(new URL('../js/i18n.js', location.href).href); delete m.KIT_CATALOGS.de['shell.language']; m.t('shell.language'); return true; })()`,
  },
  {
    // after choosing a pill the control is replaced (as if the sheet were re-rendered): the focus is lost, the keyboard user starts again
    id: 'focus-lost-on-choice',
    check: 'overlay', scenarios: ['filter-sheet'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/filterbar.js', from: "onclick: () => toggle(def, o.value) },", to: "onclick: (e) => { toggle(def, o.value); const b = e.currentTarget; b.replaceWith(b.cloneNode(true)); } }," }],
  },
  {
    // 0.28: a tap on a value in a filter button's popover does nothing (the list is drawn, the choice never reaches the state)
    id: 'thead-fpop-dead',
    check: 'overlay', scenarios: ['thead-wide'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/filterbar.js', from: 'onclick: () => { toggle(def, o.value); if (def.single && onPick) onPick(); },', to: 'onclick: () => { if (def.single && onPick) onPick(); },' }],
  },
  {
    // 0.28: the layout switch of the head changes its mark but the board is never told: the rows stay a table
    id: 'thead-layout-dead',
    check: 'overlay', scenarios: ['thead-wide'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/tablehead.js', from: 'onChange: (v) => { layoutValue = v; paintLayout(); opts.layout?.onChange?.(v); paintSort(); },', to: 'onChange: (v) => { layoutValue = v; paintLayout(); paintSort(); },' }],
  },
  {
    // 0.51: the narrow line of a head shows the switch of all layouts again (two icons) – on a phone it cut the sort name short
    id: 'thead-layout-switch-narrow',
    check: 'overlay', scenarios: ['thead-layout-narrow'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/tablehead.js', from: 'const layoutBtn = layoutOpts.length > 1 ? iconButton(', to: 'const layoutBtn = layoutOpts.length > 99 ? iconButton(' }],
  },
  {
    // 0.51: the stuck tab bar is only as wide as the content again – a bleed card's rows or a bleed hero's picture show at its sides
    id: 'segbar-band-content-width',
    check: 'overlay', scenarios: ['sticky-top'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-content > .tn-segset > .tn-segbar { margin-inline: 0 !important; padding-inline: 0 !important; }',
  },
  {
    // 0.31 density per view: overlays no longer take the density of what they open from – a menu from a comfortable view is compact (small targets)
    id: 'density-overlay-unscoped',
    check: 'overlay', scenarios: ['density-view'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/overlay.js', from: '  scopeDensity(el, from);\n', to: '' }],
  },
  {
    // 0.31: the shell forgets the view's density on its content – the comfortable view looks compact
    id: 'density-view-unscoped',
    check: 'overlay', scenarios: ['density-view'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "    scopeDensity(content, v.density === 'comfortable' ? 'comfortable' : 'compact');\n", to: '' }],
  },
  {
    // 0.31: a comfortable container takes the comfortable toolbar height for its sticky offsets while the frame's toolbar stays compact (a sticky table
    // head inside the view hangs 12 px below the toolbar)
    id: 'density-frame-toolbar',
    check: 'overlay', scenarios: ['density-view'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'css/tokens.css', from: '  --tn-toolbar-h: inherit;\n', to: '' }],
  },
  {
    // 0.31 search field: the text starts at a fixed 30 px while the icon grows with the density (comfortable: the icon covers the placeholder)
    id: 'search-icon-over-text',
    check: 'overlay', scenarios: ['density-view'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    css: '.tn-search > .tn-input { padding-left: 30px; }',
  },
  {
    // 0.31: the controls of a comfortable view in a compact page shrink back to their compact size: touch48 also holds inside such a view
    id: 'density-view-small-targets',
    page: 'gallery', views: ['density'], sizes: ['phone', 'desktop'], expect: ['touch48'],
    css: '[data-density="comfortable"]:not(:root) { --tn-target-min: 0px; --tn-hit: 28px; }',
  },
  {
    // 0.31: chips, column-head sort buttons and toggles in rows kept their compact size in the comfortable density (34, 31, 28 px)
    id: 'comfortable-target-min-lost',
    page: 'gallery-comfortable', views: ['table', 'media'], sizes: ['phone', 'desktop'], expect: ['touch48'],
    css: ':root[data-density="comfortable"] { --tn-target-min: 0px; }',
  },
  {
    // comfortable density: one kind of icon button shrinks below 48 px (e.g. a local override of the size)
    id: 'comfortable-target-shrunk',
    page: 'gallery-comfortable', views: ['buttons'], sizes: ['phone', 'desktop'], expect: ['touch48'],
    css: '.tn-iconbtn { width: 40px; height: 40px; }',
  },
  {
    // Tarn's own touch minimum is 32 px (guideline rule 17): an icon button shrunk to 28 px on touch, hit area included, is reported (`touch`); the kit's
    // 34 px segmented buttons and 36 px buttons stay green (base pass)
    id: 'touch-target-below-32',
    page: 'gallery', views: ['buttons'], sizes: ['phone'], expect: ['touch'],
    css: '.tn-iconbtn { width: 28px; height: 28px; min-width: 0; min-height: 0; } .tn-iconbtn::before, .tn-iconbtn::after { display: none; }',
  },
  {
    // comfortable density: the token itself is lowered (every control that follows --tn-hit gets small)
    id: 'comfortable-hit-token-lowered',
    page: 'gallery-comfortable', views: ['buttons', 'inputs'], sizes: ['phone', 'desktop'], expect: ['touch48'],
    css: ':root[data-density="comfortable"] { --tn-hit: 40px; --tn-input-h: 40px; --tn-btn-sm-h: 30px; }',
  },
  {
    // earlier toggle fault: the checked thumb travels a fixed 24 px and leaves its track (phone: 8 px outside, touching the label)
    id: 'toggle-thumb-leaves-track',
    page: 'gallery', views: ['inputs'], sizes: ['phone', 'desktop'], expect: ['contained'],
    css: '.tn-tick-input:checked + .tn-toggle-track > .tn-toggle-thumb { transform: translateX(24px); }',
  },
  {
    // the old overview: a problem row moves to the owning view instead of opening the detail where the user is
    id: 'row-leaves-view',
    check: 'overlay', scenarios: ['detail-in-place'], sizes: ['desktop'], expect: ['overlay-behaviour', 'overlay-missing'],
    patch: [{ file: 'example/board.js', from: ": { onClick: () => ctx.app.open(p.id) }),", to: ": { onClick: () => ctx.app.go('jobs', { open: p.id }) })," }],
  },
  {
    // the old x axis: a tick every 90 px whatever the labels, the label anchored by a fixed 20 px margin – with wider labels they touch and leave the chart
    id: 'axis-labels-crowd',
    page: 'gallery', views: ['charts', 'datasources'], sizes: ['phone', 'desktop'], expect: ['axis'],
    patch: [{ file: 'js/charts/scale.js', from: 'gap = 10, minSpacing = 72 }', to: 'gap = -40, minSpacing = 20 }' }],
  },
  {
    // a range change keeps the data of the old range but the charts are not marked: 1 h of data under "7 d" as if it were current
    id: 'range-keeps-old-data',
    check: 'overlay', scenarios: ['range-change'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "if (activeSrc.state.refreshing) content.setAttribute('aria-busy', 'true');", to: "if (false) content.setAttribute('aria-busy', 'true');" }],
  },
  {
    // the range control without its chevron (0.7.x): clock and "1 d" next to the freshness text read as status, not as a selector
    id: 'menu-no-chevron',
    page: 'gallery', views: ['datasources'], sizes: ['phone', 'desktop'], expect: ['trigger-chevron'],
    patch: [{ file: 'js/widgets.js', from: "&& !anchor.querySelector(CHEVRON)) {", to: "&& false) {" }],
  },
  {
    // a reload that answers at once shows nothing: no minimum time for the turning icon
    id: 'reload-invisible',
    check: 'overlay', scenarios: ['fresh-sources'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: 'const MIN_SPIN = 600;', to: 'const MIN_SPIN = 0;' }],
  },
  {
    // the old behaviour (0.7.x): a range change drops the data, the view draws its loading state for a moment and the blocks jump
    id: 'range-drops-data',
    check: 'overlay', scenarios: ['range-change'], sizes: ['phone', 'desktop'], expect: ['overlay-shift'],
    patch: [{ file: 'js/data.js', from: 'p.st.refreshing = p.st.data != null; p.st.error = null;', to: 'p.st.data = null; p.st.error = null; p.st.fetchedAt = null;' }],
  },
  {
    // the shell no longer keeps the focused field across a redraw (the old behaviour: the filter bar is rebuilt, the focus is gone)
    id: 'redraw-loses-focus',
    check: 'overlay', scenarios: ['filter-refresh'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "refresh() { if (!cur.view) return; renderView({ keepField: true });", to: "refresh() { if (!cur.view) return; renderView();" }],
  },
  {
    // the 0.7.0 redraw: a focused row lost the focus when new data arrived
    id: 'redraw-loses-row',
    check: 'overlay', scenarios: ['row-refresh'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "if (row != null) [", to: "if (row == null && row != null) [" }],
  },
  {
    // the 0.7.0 menu: a disabled item carried the disabled attribute and was left out of the arrow keys
    id: 'menu-disabled-hidden',
    check: 'overlay', scenarios: ['menu-disabled'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/widgets.js', from: "'aria-disabled': it.disabled ? 'true' : null,", to: "disabled: !!it.disabled," }],
  },
  {
    // the 0.7.0 faults: a click beside a type-to-confirm dialog cancelled it; Enter during an input method composition confirmed or chose
    id: 'confirm-typed-outside',
    check: 'overlay', scenarios: ['confirm-typed'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/confirm.js', from: "if (e.target === d && !typed) done(false);", to: "if (e.target === d) done(false);" }],
  },
  {
    id: 'ime-enter',
    check: 'overlay', scenarios: ['confirm-typed', 'combobox-ime'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/inputs-data.js', from: "export const imeComposing = (e) => !!e.isComposing || e.keyCode === 229;", to: "export const imeComposing = (e) => false;" }],
  },
  {
    // the 0.7.0 fault: overlays clamped against documentElement.clientWidth, which still counts the scrollbar gutter html reserves while the page
    // does not scroll; a hint at the right edge reached into the gutter and was cut
    id: 'overlay-gutter',
    check: 'overlay', scenarios: ['edge-scrollbar'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/overlay.js', from: "return w > 0 ? Math.min(d.clientWidth, Math.floor(w)) : d.clientWidth;", to: "return d.clientWidth;" }],
  },
  {
    // the 0.7.0 fault: a parameter change on the same view (a switch that calls app.go(view, { params })) changes the hash but draws nothing
    id: 'param-no-redraw',
    check: 'overlay', scenarios: ['param-redraw'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "if (!viewChanged && (paramsChanged || rangeChanged)) {", to: "if (!viewChanged && rangeChanged) {" }],
  },
  {
    // a media row whose title stops after two lines (the 0.9.2 Markt-Scout rows cut long listing titles)
    id: 'media-row-two-lines',
    check: 'overlay', scenarios: ['media-row'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/components.js', from: "lines = [], onClick, go, label, selected, key, titleLines = 3, className } = {}) {", to: "lines = [], onClick, go, label, selected, key, titleLines = 2, className } = {}) {" }],
  },
  {
    // the 0.9.1 table: only the "Show more" button loads more rows
    id: 'table-no-auto-more',
    check: 'overlay', scenarios: ['table-load-more'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/table.js', from: '    drawMore();\n    watchMore();\n', to: '    drawMore();\n' }],
  },
  {
    // the 0.9.1 detail head: the title in one line ending in "…"
    id: 'detail-title-ellipsis',
    check: 'overlay', scenarios: ['detail-long-title'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "const inspTitle = h('h2', { class: 'tn-sheet-title' });", to: "const inspTitle = h('h2', { class: 'tn-sheet-title tn-ellipsis' });" },
      { file: 'js/sheet.js', from: "const titleEl = h('h2', { class: 'tn-sheet-title' });", to: "const titleEl = h('h2', { class: 'tn-sheet-title tn-ellipsis' });" }],
  },
  {
    // the 0.9.0 fault: ctx.params holds the open detail and go() takes it from params; a switch built from them reopens a detail that was
    // closed meanwhile (both guards off – each alone already keeps the detail closed)
    id: 'stale-open-in-params',
    check: 'overlay', scenarios: ['param-stale-open'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: 'params: viewParams(cur.params), open: cur.open', to: 'params: cur.params, open: cur.open' },
      { file: 'js/shell.js', from: '      if (params) params = viewParams(params);\n', to: '' }],
  },
  {
    // go() that takes `open` from params as well
    id: 'go-open-from-params',
    check: 'overlay', scenarios: ['param-stale-open'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: '      if (params) params = viewParams(params);\n', to: '' }],
  },
  {
    // the opposite: every route of the same view redraws it, also opening or closing a detail and the same parameters again
    id: 'param-redraw-always',
    check: 'overlay', scenarios: ['param-redraw'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "const paramsChanged = !viewChanged && viewParamsDiffer(cur.params, params);", to: "const paramsChanged = !viewChanged;" }],
  },
  {
    // the old tile grid: every tile one cell, so five tiles leave an empty cell in the last row
    id: 'tiles-ragged',
    page: 'gallery', views: ['cards'], sizes: ['phone', 'desktop'], expect: ['tiles-ragged'],
    css: '.tn-tiles[data-fit] > * { grid-column: span 1 !important; }',
  },
  {
    // a problem row's reason ends in "…" although the row asked to wrap it
    id: 'row-sub-wrap-ellipsis',
    page: 'gallery', views: ['rows'], sizes: ['phone-s'], expect: ['wrap-sub'],
    css: '.tn-row-sub-wrap { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
  },
  {
    // the browser prompt for the permission appears when the sheet opens, not after a tap on the button (browsers punish that, Safari refuses it)
    id: 'notifications-ask-on-open',
    check: 'overlay', scenarios: ['notifications'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/notifications-data.js', from: "if (!sub) return set({ kind: env.permission() === 'denied' ? 'blocked' : 'off', message: null });", to: "if (!sub) { env.requestPermission(); return set({ kind: env.permission() === 'denied' ? 'blocked' : 'off', message: null }); }" }],
  },
  {
    // the install entry is absent where the browser has no install prompt (iPhone, Safari): no way to find out how to install
    id: 'install-hint-absent',
    check: 'overlay', scenarios: ['install-hint'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour', 'overlay-missing'],
    patch: [{ file: 'js/shell.js', from: "installBtn.hidden = isStandalone() || (!installEvent && !manual());", to: "installBtn.hidden = isStandalone() || !installEvent;" }],
  },
  {
    // the old phone toolbar: theme, density and language as three separate buttons next to the reload button and the freshness text
    // (no single settings entry): the view title of the gallery is cut to “Foundati…” on a 390 px phone. Since 0.24 those buttons do not exist
    // (settings live in the sidebar foot), so the mutant puts three icon buttons back into the toolbar, shows the reload button and gives the
    // freshness text the width of the old “Updated now” (about 120 px)
    id: 'toolbar-crowded',
    page: 'gallery', views: ['foundations', 'themes'], sizes: ['phone'], expect: ['toolbar-title'],
    css: '.tn-hide-phone { display: inline-grid !important; } .tn-toolbar .tn-fresh { min-width: var(--tn-sz-120) !important; }',
    js: `(() => { const fix = () => { const tb = document.querySelector('.tn-toolbar'), s = document.querySelector('.tn-settings-entry');
      if (!tb || !s || tb.querySelector('.tn-mut-crowd')) return; for (let i = 0; i < 3; i++) { const c = s.cloneNode(true); c.className = 'tn-iconbtn tn-mut-crowd'; tb.append(c); } };
      fix(); new MutationObserver(fix).observe(document.body, { subtree: true, childList: true }); return true; })()`,
  },
  {
    // sections squeezed together again (an app's plain wrapper div before 0.26.1, or a grid without gap): the heading sticks to the block above
    id: 'section-gap-zero',
    page: 'gallery', views: ['foundations'], sizes: ['phone', 'desktop'], expect: ['section-gap'],
    css: '.tn-content, .tn-stack, .tn-section-fold { gap: 0 !important; row-gap: 0 !important; } .tn-section { row-gap: var(--tn-s2) !important; margin-block-start: 0 !important; }',
  },
  {
    // a section nested in a section (gap 8 px) after a card: before 0.26.2 the nested heading sat 8 px under the card (margin 0, only the parent's gap)
    id: 'section-gap-nested',
    page: 'gallery', views: ['cards'], sizes: ['phone', 'desktop'], expect: ['section-gap'],
    css: ':is(.tn-section, .tn-section-fold) > * + .tn-section { margin-block-start: 0 !important; }',
  },
  {
    // the settings entry back in the toolbar (before 0.24 on every phone screen): it takes the title's room for a rarely used choice
    id: 'settings-in-toolbar',
    check: 'overlay', scenarios: ['settings'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    js: `(() => { const fix = () => { const tb = document.querySelector('.tn-toolbar'), s = document.querySelector('.tn-settings-entry');
      if (tb && s && s.parentElement !== tb) tb.append(s); }; fix(); new MutationObserver(fix).observe(document.body, { subtree: true, childList: true }); return true; })()`,
  },
  {
    // the settings entry as a gear icon button on the right of the install entry again (0.24-0.25), not a normal entry above Notifications
    id: 'settings-gear-button',
    check: 'overlay', scenarios: ['settings'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    js: `(() => { const fix = () => { const s = document.querySelector('.tn-settings-entry'), foot = s?.closest('.tn-sidebar-foot');
      if (!s || !foot || s.classList.contains('tn-mut-gear')) return; s.classList.add('tn-mut-gear'); s.style.width = 'auto'; foot.append(s); }; fix(); new MutationObserver(fix).observe(document.body, { subtree: true, childList: true }); return true; })()`,
  },
  {
    // earlier starter fault: the language switch shrinks in a full header row and scrolls sideways (comfortable phone: “Deutsch” cut off)
    id: 'segmented-squeezed',
    page: 'starter-comfortable', views: ['page'], sizes: ['phone-s'], expect: ['scroll-x'],
    css: '.st-header { flex-wrap: nowrap; } .st-header > .tn-seg { flex: 0 1 auto; min-width: 0; }',
  },
  {
    // 0.27: sending leaves the text in the field (the person sends the same message twice by accident, Send stays on)
    id: 'chat-send-keeps-draft',
    check: 'overlay', scenarios: ['chat'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/chat-data.js', from: "setDraft('', 'send');", to: '' }],
  },
  {
    // 0.27: the own message is not put into the history at once (it only shows when the board's list brings it back)
    id: 'chat-own-message-late',
    check: 'overlay', scenarios: ['chat'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/chat-data.js', from: 'messages: () => mergeMessages(server, local),', to: 'messages: () => mergeMessages(server, []),' }],
  },
  {
    // a second submit while the first one runs is not ignored: the action is sent twice
    id: 'double-submit',
    check: 'overlay', scenarios: ['form-submit'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/form.js', from: "if (pending) return;", to: "" }],
  },
  {
    // the old history: every view change adds an entry, so Back walks through everything the user visited instead of going to the default view
    id: 'view-change-pushes',
    check: 'overlay', scenarios: ['back-views'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    // (0.40: a tap on a navigation entry is a link like any other – it adds an entry instead of starting over at the top level)
    patch: [{ file: 'js/shell.js', from: "{ how: navEl.contains(a) ? 'top' : 'link',", to: "{ how: 'link'," }],
  },
  {
    // a deep link that adds its lower entries at load, before any user activation: Chrome's back button skips them, so Back leaves the board
    id: 'deeplink-seeds-untouched',
    check: 'overlay', scenarios: ['back-deeplink'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: 'canPush: ua ? ua.hasBeenActive : touched', to: 'canPush: true' }],
  },
  {
    // a sheet that takes no history entry: Back passes it by and changes the view underneath, the sheet stays open
    id: 'sheet-ignores-back',
    check: 'overlay', scenarios: ['back-sheet'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/sheet.js', from: "const release = opts.back === false ? null : backLayer(() => close('back'));", to: 'const release = null;' }],
  },
  {
    // an image viewer that takes no history entry: Back passes it by and closes the detail underneath (in an installed app: the app)
    id: 'viewer-ignores-back',
    check: 'overlay', scenarios: ['back-viewer'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/images.js', from: "const release = opts.back === false ? null : backLayer(() => close('back'));", to: 'const release = null;' }],
  },
  {
    // the 0.8.2 head: counter and close button straight on the picture (light grey, no background), unreadable on a light image
    id: 'viewer-controls-no-veil',
    check: 'overlay', scenarios: ['image-viewer'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'css/components.css', from: 'border-radius: var(--tn-pill-h); background: var(--tn-bg-sunken); color: var(--tn-text);', to: 'border-radius: var(--tn-pill-h); color: var(--tn-text-2);' }],
  },
  {
    // the 0.8.3 controls: a half-transparent black veil, a slightly different black over the viewer's grey margin
    id: 'viewer-controls-dark-veil',
    check: 'overlay', scenarios: ['image-viewer'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'css/components.css', from: '  background: var(--tn-bg-sunken); color: var(--tn-text);\n}', to: '  background: var(--tn-media-veil); color: var(--tn-text-on-media);\n}' }],
  },
  {
    // the 0.8.4 paging buttons: a full 44 px circle right at the screen edge
    id: 'viewer-nav-at-edge',
    check: 'overlay', scenarios: ['image-viewer'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'css/components.css', from: 'padding: calc((var(--tn-viewer-btn) - var(--tn-sz-36)) / 2); background-clip: content-box;', to: '' }],
  },
  {
    // an image column whose viewer always starts at the first image, whatever image was tapped
    id: 'image-column-opens-first',
    check: 'overlay', scenarios: ['image-column'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/images.js', from: 'openImageViewer(list, { index: i, returnFocus:', to: 'openImageViewer(list, { index: 0, returnFocus:' }],
  },
  {
    // a viewer whose arrow keys wrap round from the last image to the first
    id: 'viewer-wraps',
    check: 'overlay', scenarios: ['image-viewer'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/images.js', from: 'const to = stepIndex(cur, m, dir);', to: 'const to = (cur + dir + m) % m;' }],
  },
  {
    // a zoomed image that does not pan: every drag goes to the carousel, so it pages before the image's edge is reached
    id: 'viewer-pages-before-edge',
    check: 'overlay', scenarios: ['image-zoom'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/images.js', from: 'lim: on.limits(zoom.s) });', to: 'lim: { x: 0, y: 0 } });' }],
  },
  {
    // the 0.8.0 fault: the neighbours are not loaded ahead, so a drag pulls in an empty (black) slide
    id: 'viewer-no-neighbours',
    check: 'overlay', scenarios: ['image-zoom'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/images.js', from: 'for (const k of neighbours(cur, m)) load(k);', to: '' }],
  },
  {
    // a single tap that acts at once: the first half of a double tap beside the image closes the viewer
    id: 'viewer-doubletap-closes',
    check: 'overlay', scenarios: ['image-zoom'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/images.js', from: 'tapTimer = setTimeout(() => { tapTimer = null; lastTap = null; on.tap(target); }, DOUBLE_TAP_MS);', to: 'on.tap(target);' }],
  },
  {
    // the 0.8.1 behaviour: a zoomed image stops where the finger lifts, however fast the drag was (no glide)
    id: 'viewer-no-fling',
    check: 'overlay', scenarios: ['image-zoom'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/images.js', from: "if (ok && done.mode === 'pan') fling(e.timeStamp);", to: '' }],
  },
  {
    // a glide that ignores reduced motion
    id: 'viewer-fling-ignores-reduced-motion',
    check: 'overlay', scenarios: ['image-zoom'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/images.js', from: "if (tokenMs('--tn-t-close') <= 0) return;", to: '' }],
  },
  {
    // a glide that a new finger does not stop
    id: 'viewer-fling-not-held',
    check: 'overlay', scenarios: ['image-zoom'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/images.js', from: 'held = raf !== 0;   // a new finger holds a gliding image where it is; that press is no tap (it must not close the viewer)\n    stopFling();', to: 'held = raf !== 0;' }],
  },
  {
    // double taps that wrap from 3.5× to 2× instead of going back to 1×
    id: 'viewer-zoom-no-reset',
    check: 'overlay', scenarios: ['image-zoom'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/images-data.js', from: 'return steps[0];\n}', to: 'return steps[1];\n}' }],
  },
  {
    // content that leaves sideways moves to the browser (no touch-action pan-y): it takes the touch as a pan and cancels it, no swipe switches.
    // (A swipe that ignores sideways scrollers is no mutant here: Chromium hands such a touch to the scroller and cancels the pointer anyway; the
    // check in js/swipe.js covers browsers that do not, the scenario checks the behaviour.)
    id: 'swipe-no-touch-action',
    check: 'overlay', scenarios: ['segmented-swipe'], sizes: ['phone'], expect: ['overlay-behaviour'],
    // (0.15.0: .tn-main holding a swipe area has pan-y too, and touch-action intersects over the ancestors: both go, or the fault does not appear)
    patch: [{ file: 'css/core.css', from: '.tn-segpane-swipe { touch-action: pan-y pinch-zoom; overflow-x: clip; }', to: '.tn-segpane-swipe { overflow-x: clip; }' },
      { file: 'css/core.css', from: '.tn-main:has(.tn-segpane-swipe) { touch-action: pan-y pinch-zoom; }', to: '' }],
  },
  {
    // parts that wrap round: a swipe to the right on the first part shows the last one instead of a rubber band
    id: 'swipe-wraps',
    check: 'overlay', scenarios: ['segmented-swipe'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/swipe-data.js', from: 'return to < 0 || to >= n ? index : to;', to: 'return (to + n) % n;' }],
  },
  {
    // 0.12 fault (Homelab Board storage snapshots): aria-current only from drawing; opening or switching a detail draws nothing anew
    id: 'current-row-only-drawn',
    check: 'overlay', scenarios: ['detail-current-row'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "    for (const el of /** @type {NodeListOf<HTMLElement>} */ (content.querySelectorAll('[data-key][aria-current]')))", to: '    if (0) for (const el of /** @type {NodeListOf<HTMLElement>} */ (content.querySelectorAll(\'[data-key][aria-current]\')))' },
      { file: 'js/shell.js', from: "      el.setAttribute('aria-current', 'true');\n", to: '' }],
  },
  {
    // 0.10.1 fault (owner, Host-Jobs → Crontab): only the content takes the swipe; in the empty room below a short part a sideways swipe does nothing
    id: 'swipe-ignores-empty-room',
    check: 'overlay', scenarios: ['segmented-swipe-empty-room'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/swipe.js', from: "if (!listening) { listening = true; document.addEventListener('pointerdown', emptyRoomDown); }", to: '' }],
  },
  {
    // 0.10.1 fault: the neighbour being pulled in is clipped only sideways; a long one makes the page taller while the finger holds it
    id: 'swipe-neighbour-grows-page',
    check: 'overlay', scenarios: ['segmented-swipe-empty-room'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/swipe.js', from: 'let cap = Math.max(', to: 'let cap = 1e6 + Math.max(' }],
  },
  {
    // a swipe that moves the content with the finger although the user asked for reduced motion
    id: 'swipe-ignores-reduced-motion',
    check: 'overlay', scenarios: ['segmented-swipe'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/swipe.js', from: "const still = () => tokenMs('--tn-t-close') <= 0;", to: 'const still = () => false;' }],
  },
  {
    // a short flick no longer switches: the release speed is out of reach. Only on tablet-s the 160 px swipe is shorter than a quarter of the
    // pane (about 650 px wide), so there it switches by speed alone – the case that used to depend on how loaded the host was
    id: 'swipe-flick-ignored',
    check: 'overlay', scenarios: ['segmented-swipe'], sizes: ['tablet-s'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/swipe-data.js', from: 'export const PANE_SPEED = 0.4;', to: 'export const PANE_SPEED = 40;' }],
  },
  {
    // 0.30 mediaGrid(): a grid that draws every card at once (no steps) – 1,000 covers in one go
    id: 'media-grid-draws-all',
    check: 'overlay', scenarios: ['media-grid'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/media.js', from: 'items, draw, { ...o, step });', to: 'items, draw, { ...o, step: 0 });' }],
  },
  {
    // 0.30 mediaCard(): a picture box without its aspect ratio waits for the image (and jumps when it loads; a lazy image has no height at all)
    id: 'media-image-jumps',
    check: 'overlay', scenarios: ['media-grid'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    css: '.tn-mcard-media, .tn-mcard[data-ratio] .tn-mcard-media { aspect-ratio: auto !important; }',
  },
  {
    // 0.30 mediaGrid(): the arrow keys ignore the columns – Down moves to the neighbour instead of the card below
    id: 'media-grid-keys',
    check: 'overlay', scenarios: ['media-grid'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/media.js', from: 'gridMove(i, e.key, gridColumns(tops), list.length)', to: 'gridMove(i, e.key, 1, list.length)' }],
  },
  {
    // 0.30 mediaRail(): the browser's lazy loading alone fetches about two screens of a row at once
    id: 'media-rail-loads-all',
    check: 'overlay', scenarios: ['media-rail'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/media.js', from: '  lazyAlong(track);\n', to: '' }],
  },
  {
    // 0.41: a table head at the top of the content starts below the room above it and the card's border, slides up and only then sticks
    id: 'sticky-head-gap',
    check: 'overlay', scenarios: ['sticky-top'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: '    pullHead(acc);\n', to: '' }],
  },
  {
    // 0.41: a tab bar or the main filter bar first in the content keeps the room above it at the top of the page and slides up before it sticks
    id: 'sticky-bar-gap',
    check: 'overlay', scenarios: ['sticky-top', 'sticky-top-filter'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    css: '.tn-content > .tn-segset > .tn-segbar, .tn-content > .tn-filterbar.is-main { margin-top: calc(-1 * var(--tn-s2)) !important; }',
  },
  {
    // 0.43: a table in a wrapper below a table head (a grid/table switch) loses the rule that lifts its head row over the head – it sticks at the
    // head's own height again and slides behind it
    id: 'thead-wrapped-under-head',
    check: 'overlay', scenarios: ['sticky-top'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [
      { file: 'css/components.css', from: ',\n.tn-thead ~ * .tn-table-wrap .tn-table th', to: '' },
      { file: 'css/components.css', from: ',\n.tn-content .tn-thead ~ * .tn-table-wrap .tn-table th', to: '' },
      { file: 'css/components.css', from: ',\n.tn-card .tn-thead ~ * .tn-table-wrap .tn-table thead th', to: '' },
    ],
  },
  {
    // 0.41 mediaRail(): mandatory snapping on touch ends a flick's coast at the next card (about half as far) – the row feels as if it stopped
    id: 'media-rail-snaps-touch',
    check: 'overlay', scenarios: ['media-rail'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-mrail-track { scroll-snap-type: x mandatory !important; }',
  },
  {
    // 0.48: a touch screen at a desktop width (a touch laptop, a touch monitor) is not a phone – the old coarse rule hid the arrows of a row and of
    // an image strip there; the scenario emulates touch at 1440 px and 390 px
    id: 'rail-arrows-hidden-on-touch',
    check: 'overlay', scenarios: ['rail-arrows-touch'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    css: '@media (pointer: coarse) { .tn-rail-arrow { display: none !important; } }',
  },
  {
    // 0.49: the arrows of a sideways row lie over the row's edges (absolute); in the flow they stand above it, out of the track's box and in the
    // space of the row's heading – the scenario measures the forward arrow inside the track
    id: 'rail-arrows-in-head',
    check: 'overlay', scenarios: ['rail-arrows-touch'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    css: '.tn-rail-arrow { position: static !important; }',
  },
  {
    // 0.49: with a mouse the arrows of a sideways row rest invisible and fade in while the row is hovered; always visible they cover the pictures
    // at every glance – the scenario reads the computed opacity before hovering
    id: 'rail-arrows-always-on-mouse',
    check: 'overlay', scenarios: ['media-rail'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    css: '.tn-rail-arrow { opacity: 1 !important; }',
  },
  {
    // 0.49: a touch screen has no hover – arrows that only fade in on hover would never show there (the old board's touch laptop case)
    id: 'rail-arrows-hover-only-on-touch',
    check: 'overlay', scenarios: ['rail-arrows-touch'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    css: '@media (any-pointer: coarse) { .tn-rail-arrow { opacity: 0 !important; } }',
  },
  {
    // 0.30 mediaRail(): overflow-x auto alone makes overflow-y auto; a card a few px taller than the row's box (here a negative margin) then lets a
    // vertical swipe on the row move the row instead of the page
    id: 'media-rail-scrolls-vertically',
    page: 'gallery', views: ['media'], sizes: ['phone'], expect: ['scroll-y'],
    css: '.tn-mrail-track { overflow-y: auto !important; } .tn-mrail-track > .tn-mcard { margin-block-end: calc(-1 * var(--tn-s1)); }',
  },
  {
    // 0.30 mediaRail({ bleed }): the row reaches the phone's screen edge by the page edge, not further
    id: 'rail-bleed-too-far',
    page: 'gallery', views: ['media'], sizes: ['phone'], expect: ['overflow'],
    css: '.tn-mrail-bleed .tn-mrail-track { margin-inline: calc(-2 * var(--tn-page-x)) !important; }',
  },
  {
    // 0.30 mediaRail({ bleed }): only on a phone – on a desktop a bleeding row sticks out of the content
    id: 'rail-bleed-desktop',
    page: 'gallery', views: ['media'], sizes: ['desktop'], expect: ['overflow'],
    css: '.tn-mrail-bleed .tn-mrail-track { margin-inline: calc(-1 * var(--tn-page-x)); }',
  },
  {
    // 0.51: the view's tab bar reaches the phone's screen edge by the page edge, not further
    id: 'segbar-band-too-far',
    page: 'gallery', views: ['viewtabs'], sizes: ['phone'], expect: ['overflow'],
    css: '.tn-content > .tn-segset > .tn-segbar { margin-inline: calc(-2 * var(--tn-page-x)) !important; }',
  },
  {
    // 0.51: only on a phone – on a desktop the tab bar's band sticks out of the content
    id: 'segbar-band-desktop',
    page: 'gallery', views: ['viewtabs'], sizes: ['desktop'], expect: ['overflow'],
    css: '.tn-content > .tn-segset > .tn-segbar { margin-inline: calc(-1 * var(--tn-page-x)); }',
  },
  {
    // 0.42 hero({ bleed }): the picture reaches the phone's screen edge by the page edge, not further
    id: 'hero-bleed-too-far',
    page: 'gallery', views: ['media'], sizes: ['phone'], expect: ['overflow'],
    css: '.tn-hero-bleed { margin-inline: calc(-2 * var(--tn-page-x)) !important; }',
  },
  {
    // 0.42 hero({ bleed }): only on a phone – on a desktop a bleeding hero sticks out of the content
    id: 'hero-bleed-desktop',
    page: 'gallery', views: ['media'], sizes: ['desktop'], expect: ['overflow'],
    css: '.tn-hero-bleed { margin-inline: calc(-1 * var(--tn-page-x)); }',
  },
  {
    // 0.45 hero({ head: true }): the toolbar keeps its title over the hero picture – a second title on the page, hidden while the hero title is in view
    id: 'hero-head-title-visible',
    check: 'overlay', scenarios: ['hero-head'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    css: '.tn-app[data-hero-head] .tn-toolbar-title { opacity: 1 !important; visibility: visible !important; }',
  },
  {
    // 0.45 hero({ head: true }): the picture does not start at the screen's top edge – the toolbar height and the content's room stay above it
    id: 'hero-head-gap',
    check: 'overlay', scenarios: ['hero-head'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '@media (max-width: 599px) { .tn-app[data-hero-head] .tn-content { margin-top: 0 !important; } }',
  },
  {
    // 0.45 hero({ head: true }): the Back button over the picture has no veil – the white symbol can vanish on a light picture
    id: 'hero-head-back-no-veil',
    check: 'overlay', scenarios: ['hero-head'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-app[data-hero-head]:not([data-hero-scrolled]) .tn-toolbar .tn-iconbtn { background-color: transparent !important; }',
  },
  {
    // 0.47 hero({ go: 'sub' }): the picture leads to the thing's page but shows the zoom cursor
    id: 'hero-go-zoom',
    page: 'gallery', views: ['media'], sizes: ['desktop'], expect: ['go-symbol'],
    css: '.tn-hero-btn[data-go] { cursor: zoom-in !important; }',
  },
  {
    // earlier timeline fault: overflow-x auto alone makes overflow-y auto; the bars' hit area sticks out a few px below the grid, so a vertical
    // swipe on the timeline scrolled the timeline by about a millimetre and the page did not move
    id: 'timeline-scrolls-vertically',
    page: 'gallery', views: ['charts'], sizes: ['phone'], expect: ['scroll-y'],
    css: '.tn-tl-scroll { overflow-y: visible !important; } .tn-tl-grid { overflow-y: visible !important; }',
  },
  {
    // the half fix: overflow-y hidden on the scroller, but the bars' hit area still sticks out below the grid (scrollHeight 5–10 px above
    // clientHeight at phone size); focus or scrollIntoView on a bar in the last row moves the box vertically
    id: 'timeline-hidden-overflow',
    page: 'gallery', views: ['charts'], sizes: ['phone'], expect: ['scroll-y'],
    css: '.tn-tl-grid { overflow-y: visible !important; }',
  },
  {
    // the same fault, driven by a real finger: the vertical swipe on the old timeline moves the timeline and not the page
    id: 'timeline-catches-pan',
    check: 'overlay', scenarios: ['timeline-pan'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-tl-scroll { overflow-y: visible !important; } .tn-tl-grid { overflow-y: visible !important; }',
  },
  {
    // earlier chrome fault: a long press on the board title or the view title selects it (the text was selectable like content)
    id: 'title-selectable',
    page: 'board', views: ['overview'], sizes: ['phone', 'desktop'], expect: ['select-chrome'],
    css: '.tn-toolbar, .tn-sidebar-head, .tn-toolbar-title, .tn-brand { user-select: text !important; -webkit-user-select: text !important; }',
  },
  {
    // the other side of the same rule: a too wide rule takes content along, table cells can no longer be selected and copied
    id: 'cells-unselectable',
    page: 'gallery', views: ['table'], sizes: ['phone', 'desktop'], expect: ['select-chrome'],
    css: '.tn-table td { user-select: none; -webkit-user-select: none; }',
  },
  {
    // earlier drawer fault: a tap on the entry of the view already shown changes nothing, the drawer stays open
    id: 'drawer-stays-on-current',
    check: 'overlay', scenarios: ['drawer-current'], sizes: ['phone'], expect: ['overlay-behaviour'],
    // (both ways the shell closes it: the drawer listener and, with back 'levels', a route change that closes the open layers)
    patch: [{ file: 'js/shell.js', from: "if (!DESKTOP.matches && appEl.dataset.drawer === 'open' && ", to: "if (false && " },
      { file: 'js/shell.js', from: 'const dropped = model.filter((e) => e.layer != null);', to: 'const dropped = [];' }],
  },
  {
    // earlier log fault: the log box kept the swipe to itself, so a sheet (or the page) did not scroll while the finger was on the log – also when the log had nothing to scroll
    id: 'log-traps-scroll',
    page: 'gallery', views: ['feedback'], sizes: ['phone', 'desktop'], expect: ['scroll-trap'],
    css: '.tn-log { overscroll-behavior: contain; }',
  },
  {
    // the explanation hangs on the body instead of in the sheet and is not lifted into the top layer → under the sheet, inert
    id: 'info-below-sheet',
    check: 'overlay', scenarios: ['sheet-info'], sizes: ['phone', 'desktop'], expect: ['overlay-missing', 'overlay-top', 'overlay-inert', 'overlay-behaviour'],
    patch: [{ file: 'js/components.js', from: "    showOverlay(el, undefined, btn);\n    unlock = holdScroll();\n    placeOverlay(el, btn.getBoundingClientRect(), { within: btn });", to: "    document.body.append(el);\n    unlock = holdScroll();\n    placeOverlay(el, btn.getBoundingClientRect(), { within: btn });" }],
  },
  {
    // an explanation under a list on the overview (docs/dashboard-guidelines.md rule 2): always-visible running text beyond the section limit
    id: 'prose-on-view',
    page: 'board', views: ['overview'], sizes: ['phone', 'desktop'], expect: ['prose'],
    patch: [{ file: 'example/board.js', from: "section(t('board.sec.problems'), { count: problems.length },", to: "section(t('board.sec.problems'), { count: problems.length, footer: 'This list shows every job and host that is red or yellow right now, worst first. Tap a row to see why.' }," }],
  },
  {
    // a disclaimer banner that is on the view whatever the data says (rule 3)
    id: 'disclaimer-banner',
    page: 'board', views: ['overview'], sizes: ['phone', 'desktop'], expect: ['banner-info'],
    patch: [{ file: 'example/board.js', from: "  return [\n    tiles(", to: "  return [\n    banner('Note: the values on this page are estimates and may be incomplete.', { tone: 'info' }),\n    tiles(" }],
  },
  {
    // an info text far over INFO_MAX: a manual instead of a key (rule 5)
    id: 'info-too-long',
    page: 'gallery', views: ['cards'], sizes: ['phone', 'desktop'], expect: ['info-length'],
    patch: [{ file: 'gallery/gallery.js', from: "info: 'Bars are runs today. A red edge marks an overlap with a heavy run.' }", to: "info: 'Bars are runs today. A red edge marks an overlap with a heavy run. '.repeat(6) }" }],
  },
  {
    // TN-22/HL-72: a row, tile or button marked go: 'view' shows the chevron again – the jump into another view is no longer visible beforehand
    id: 'go-view-chevron',
    page: 'gallery', views: ['rows'], sizes: ['phone', 'desktop'], expect: ['go-symbol'],
    patch: [{ file: 'js/primitives.js', from: "view: 'arrow-up-right', sub:", to: "view: 'chevron-right', sub:" }],
  },
  {
    // a button with go draws the arrow of the view it opens behind its own symbol again – two symbols in one button
    id: 'button-two-icons',
    page: 'gallery', views: ['buttons'], sizes: ['phone', 'desktop'], expect: ['one-icon'],
    patch: [{ file: 'js/primitives.js', from: 'const after = ic ? null : iconAfter;', to: "const after = go === 'view' || go === 'sub' ? GO_ICONS[go] : ic ? null : iconAfter;" }],
  },
  {
    // K3 (0.32): a subpage forgets where it was opened from – it always stands on its parent, Back from a host opened on the overview goes to Hosts
    id: 'sub-forgets-origin',
    check: 'overlay', scenarios: ['back-sub'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/levels.js', from: 'out = subStackFor(route, defaultView, pages, { ...fns, parent, replace:', to: 'out = subStackFor(route, defaultView, [], { ...fns, parent, replace:' }],
  },
  {
    // K3: the navigation marks nothing on a subpage (the subpage is no entry, its origin is not marked)
    id: 'sub-nav-unmarked',
    check: 'overlay', scenarios: ['back-sub'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: 'if (!isSub(cur.view)) return cur.view;', to: 'return cur.view;' }],
  },
  {
    // K3: Back from a subpage returns to the top of the page below instead of where it was left
    id: 'sub-scroll-lost',
    check: 'overlay', scenarios: ['back-sub'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: 'applyRoute(parseOwn(top.hash), top.layer == null ? { y: top.y, dy: top.dy } : {});', to: 'applyRoute(parseOwn(top.hash));' }],
  },
  {
    // 0.38.1: the toolbar's Back on a subpage returns to the top of the page below instead of where it was left (the browser's own scroll
    // restoration that caused it on the board does not reproduce in headless Chrome: there the entry keeps the position it was scrolled to)
    id: 'sub-back-button-scroll-lost',
    check: 'overlay', scenarios: ['sub-back-scroll'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: 'applyRoute(parseOwn(top.hash), { y: top.y, dy: top.dy });', to: 'applyRoute(parseOwn(top.hash));' }],
  },
  {
    // 0.40: a detail opened from inside the open detail replaces it (one detail level, as before 0.40) – Back from the job a report names closes both
    id: 'detail-no-stack',
    check: 'overlay', scenarios: ['back-stack'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "stack: !!a.closest(DETAIL_AT) });", to: 'stack: false });' }],
  },
  {
    // 0.40: Back onto a detail starts it at its top instead of where it was left
    id: 'detail-scroll-lost',
    check: 'overlay', scenarios: ['back-stack'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: 'open ? showDetail(open, { top: dy }) : hideDetail();', to: 'open ? showDetail(open) : hideDetail();' }],
  },
  {
    // 0.40: the Back in a stacked detail's head does nothing
    id: 'detail-back-dead',
    check: 'overlay', scenarios: ['detail-back-button'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "onClick: () => history.back(), className: 'tn-sheet-back'", to: "onClick: () => {}, className: 'tn-sheet-back'" },
      { file: 'js/sheet.js', from: 'onclick: () => onBack?.() }', to: 'onclick: () => {} }' }],
  },
  {
    // 0.40: a link into another view starts over at the top level (as before 0.40) – Back from "Open in Jobs" goes to Jobs, the overview's detail is gone
    id: 'link-replaces',
    check: 'overlay', scenarios: ['back-link'], sizes: ['phone', 'desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/levels.js', from: 'out = [...pages.slice(0, low), { hash: build(route.view, open ? route.params : rest) }];', to: 'out = stackFor(route, defaultView, pages[0], fns);' }],
  },
  {
    // 0.40: a tab adds an entry – Back walks through the tabs instead of leaving the view
    id: 'tab-pushes',
    check: 'overlay', scenarios: ['back-tab'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/levels.js', from: "if (open === shown) { /* the same detail (or none): parameters only */ }", to: 'if (open === shown) mine = [...run, ...mine.slice(-1)];' }],
  },
  {
    // 0.40: no limit – the way back grows with every stacked detail
    id: 'no-depth-limit',
    check: 'overlay', scenarios: ['back-depth'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/levels.js', from: '  return capped(out, max);\n', to: '  return out;\n' }],
  },
  {
    // K3: the toolbar's Back on a subpage does nothing
    id: 'sub-back-button-dead',
    check: 'overlay', scenarios: ['sub-back-button'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "onClick: () => backPage(), className: 'tn-toolbar-back'", to: "onClick: () => {}, className: 'tn-toolbar-back'" }],
  },
  {
    // K3: paths are read but not written – app.go() and the history write #/jobs?open=… and #/host?id=… again
    id: 'paths-not-built',
    check: 'overlay', scenarios: ['path-deeplink', 'sub-deeplink'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: 'const hashOf = (view, params = {}) => buildHash(view, params, rules);', to: 'const hashOf = (view, params = {}) => buildHash(view, params);' }],
  },
  {
    // K3: the board's redirect is never asked – an old address opens the default view
    id: 'redirect-ignored',
    check: 'overlay', scenarios: ['sub-deeplink'], sizes: ['phone'], expect: ['overlay-behaviour', 'overlay-missing'],
    patch: [{ file: 'js/shell.js', from: 'try { moved = cfg.redirect?.(String(hash', to: 'try { moved = null && cfg.redirect?.(String(hash' }],
  },
  {
    // 0.32: the entry the pushes start from keeps a null state – Back onto it is taken for a foreign entry and stays where it is
    id: 'push-unstamped',
    check: 'overlay', scenarios: ['back-unstamped'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "if (p.push && typeof history.state?.tnp !== 'number') history.replaceState(state(), '', location.hash || top);", to: '' }],
  },
  {
    // 0.39: a second primary button in one card – two actions in the accent, neither is the one to do
    id: 'primary-twice',
    page: 'gallery', views: ['themes'], sizes: ['phone'], expect: ['primary-once'],
    patch: [{ file: 'gallery/gallery2.js', from: "button('Reload', { icon: 'refresh' }), button('Save', { variant: 'primary' })", to: "button('Reload', { icon: 'refresh', variant: 'primary' }), button('Save', { variant: 'primary' })" }],
  },
  {
    // K3 (0.32): the way onto a subpage shows the chevron – it looks like a detail that opens in place, the page change comes as a surprise
    id: 'go-sub-chevron',
    page: 'gallery', views: ['rows'], sizes: ['phone', 'desktop'], expect: ['go-symbol'],
    patch: [{ file: 'js/primitives.js', from: "sub: 'arrow-right' })", to: "sub: 'chevron-right' })" }],
  },
  {
    // round 12b: a phone row with measurements and a watch toggle opens a detail but hides its chevron again (as up to 0.24)
    id: 'metric-row-no-chevron',
    page: 'gallery', views: ['table'], sizes: ['phone'], expect: ['go-symbol'],
    patch: [{ file: 'css/components.css', from: "/* a row that opens something keeps its symbol on the phone too", to: ".tn-table-wrap.is-list.has-metrics:not(.is-go-view) .tn-table td.tn-td-go { display: none; }\n/* a row that opens something keeps its symbol on the phone too" }],
  },
  {
    // 0.35 global search: the run of an older query is neither aborted nor ignored – a late answer to “slow” replaces the newer “slo”
    id: 'gsearch-stale',
    check: 'overlay', scenarios: ['global-search'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/search.js', from: 'function abort() { seq++; ctrl?.abort(); ctrl = null; clearTimeout(timer); }', to: 'function abort() { clearTimeout(timer); }' }],
  },
  {
    // 0.35 global search: the arrow keys mark nothing (no hit can be chosen by keyboard)
    id: 'gsearch-keys-dead',
    check: 'overlay', scenarios: ['global-search'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/search.js', from: '      mark(stepActive(act, n, d), true);\n', to: '' }],
  },
  {
    // 0.35 global search: hits of a fast source wait for the slow one (update() ignored)
    id: 'gsearch-partial-hidden',
    check: 'overlay', scenarios: ['global-search'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/search.js', from: 'update: (g) => { if (live()) setShown(g, query, true); }', to: 'update: () => {}' }],
  },
  {
    // 0.35 global search: the full-screen search takes no Back level – Back leaves the view instead of closing it
    id: 'gsearch-back-leaves',
    check: 'overlay', scenarios: ['global-search-phone'], sizes: ['phone'], expect: ['overlay-behaviour', 'overlay-missing'],   // Back leaves the page: the search icon is gone
    patch: [{ file: 'js/search.js', from: "    full.release = backLayer(() => close('back'));\n", to: '' }],
  },
  {
    // 0.35 global search: on the phone the global search icon stays beside the main filter bar's (two searches in the toolbar)
    id: 'gsearch-yield-lost',
    check: 'overlay', scenarios: ['global-search-phone'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '@media (max-width: 599px) { .tn-gs.is-yielding { display: flex !important; } }',
  },
  {
    // 0.35 global search: a mode opened for one task sticks after the search closed (the field keeps “Add a book …” on the shelf view)
    id: 'gsearch-mode-sticks',
    check: 'overlay', scenarios: ['global-search-mode'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/search.js', from: "    mode = viewMode;\n    input.value = queries.get(keyOf(viewMode)) || '';\n", to: "    input.value = queries.get(keyOf(viewMode)) || '';\n" }],
  },
  {
    // 0.39 global search: on a view with search: false the “Add …” button opens nothing on a desktop (the mode's field stays hidden)
    id: 'gsearch-off-mode-hidden',
    check: 'overlay', scenarios: ['global-search-mode'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/search.js', from: 'if (viewOff && !PHONE.matches) { slot.hidden = false; fit(); }', to: 'void 0;' }],
  },
  {
    // 0.39 global search: the field a mode showed on a view with search: false stays after the search closed (two searches on that view)
    id: 'gsearch-off-field-stays',
    check: 'overlay', scenarios: ['global-search-mode'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/search.js', from: '    slot.hidden = viewOff;   // a view', to: '    void 0;   // a view' }],
  },
  {
    // round 11b: the phone toolbar search does not reach the filter bar (typing filters nothing)
    id: 'toolbar-search-deaf',
    check: 'overlay', scenarios: ['toolbar-search'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "i.dispatchEvent(new Event('input', { bubbles: true }));", to: "void 0;" }],
  },
  {
    // round 11b: the main filter bar scrolls away with the content on a wide screen (not fixed under the toolbar)
    id: 'filterbar-scrolls-away',
    check: 'overlay', scenarios: ['toolbar-search'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    css: '.tn-content .tn-filterbar.is-main { position: static !important; }',
  },
  {
    // round 11b: the empty search field closes on the tap on the filter icon beside it (blur before the click), the sheet never opens
    id: 'toolbar-search-blur-closes',
    check: 'overlay', scenarios: ['filter-sheet'], sizes: ['phone'], expect: ['overlay-behaviour', 'overlay-missing'],
    patch: [{ file: 'js/shell.js', from: "if (tsInput.value || tsHeld || (to && (tsBox.contains(to) || !appEl.contains(to)))) return;", to: "if (tsInput.value) return;" }],
  },
  {
    // round 11: the 0.16 press feedback, the pressed state on every touch pointerdown (a row lit up at the start of each scroll or swipe)
    id: 'press-on-touchdown',
    check: 'overlay', scenarios: ['touch-press'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/press.js', from: "if (e.pointerType === 'touch') { touch = { el, x: e.clientX, y: e.clientY, id: e.pointerId }; return; }", to: "if (e.pointerType === 'touch') touch = { el, x: e.clientX, y: e.clientY, id: e.pointerId };" }],
  },

  {
    // round 11 (HL board, phone): the row's hover colour for every pointer – Chrome on Android keeps :hover on the last tapped row, so after a
    // detail closed by swipe or Back (no further tap) the row stayed lit
    id: 'row-hover-touch',
    check: 'overlay', scenarios: ['detail-mark-cleared'], sizes: ['phone'], expect: ['overlay-behaviour'],
    css: '.tn-row-btn:hover, .tn-table-wrap.is-list.tn-table-click tbody tr:hover, .tn-table-click tbody tr:hover td { background: var(--tn-hover) !important; }',
  },
  {
    // a close path that does not reach the list: hiding the detail leaves the mark on the row
    id: 'mark-kept-on-close',
    check: 'overlay', scenarios: ['detail-mark-cleared'], sizes: ['desktop'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/shell.js', from: "    if (sheet) { closing = true; sheet.close('api'); closing = false; sheet = null; }\n    markSelected();", to: "    if (sheet) { closing = true; sheet.close('api'); closing = false; sheet = null; }" }],
  },
  {
    // round 11: the phone's direction button that does not flip (the 0.16 sort: only picking the same column again flipped it)
    id: 'sort-dir-dead',
    check: 'overlay', scenarios: ['table-sort-dir'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/table.js', from: "onClick: () => setSort(flipSort(s)),", to: "onClick: () => setSort(s)," }],
  },
  {
    // 0.20: the head's search icon that does nothing (no field, no focus, typing filters nothing). Leaving out only the focus call is
    // not visible in headless Chrome: the click of the tap lands on the search field's label that has just appeared under the finger and focuses it
    id: 'thead-search-dead',
    check: 'overlay', scenarios: ['table-head'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/tablehead.js', from: "className: 'tn-thead-searchbtn', onClick: () => openSearch() }", to: "className: 'tn-thead-searchbtn', onClick: () => {} }" }],
  },
  {
    // 0.21: the “Only active” box that does not follow the chips (stays unticked while exactly Sending + Loading are chosen)
    id: 'filter-check-no-mirror',
    check: 'overlay', scenarios: ['filter-checks'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/filterbar.js', from: "sync.push(() => box.setValue(presetOn(state.f[def.key], preset.values)));", to: "sync.push(() => box.setValue(false));" }],
  },
  {
    // 0.20: a tap on the current column in the sort sheet that keeps the direction (the old menu: the same column only stayed checked)
    id: 'thead-sort-no-flip',
    check: 'overlay', scenarios: ['table-head'], sizes: ['phone'], expect: ['overlay-behaviour'],
    patch: [{ file: 'js/tablehead.js', from: "onclick: () => { setSort(nextSort(s, c)); sh?.close('api'); },", to: "onclick: () => { setSort(s && s.key === c.key ? s : nextSort(s, c)); sh?.close('api'); }," }],   // 0.23: setSort (table or list)
  },
];
