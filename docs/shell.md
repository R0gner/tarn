# The shell

`createApp()` builds the frame of a board: sidebar, toolbar, views, hash routing, the detail panel, language and theme controls, the board switcher.
This page is for whoever assembles a board: the options, how views and details work, how the layout adapts, language and time zone, theme and density,
several boards. Data comes from a [`dataSource`](data.md); the blocks you put into a view are in [components](components.md).

## createApp

```js
import { createApp, dataSource } from '/tarn/js/tarn.js';

const source = dataSource({ url: '/api/snapshot', interval: 30_000, staleAfter: 120 });
const app = createApp({
  title: () => t('board.title'),
  icon: { icon: 'server', color: 'purple' },
  source,
  views: [
    { id: 'overview', label: () => t('nav.overview'), icon: 'layout-grid', render: (ctx) => viewOverview(ctx) },
    { id: 'jobs', label: () => t('nav.jobs'), icon: 'list', render: viewJobs, detail: jobDetail, count: (ctx) => ctx.data?.failing },
  ],
});
source.start();
```

| Option | Meaning |
|---|---|
| `views` | array of views (below); required. The first one is the start view |
| `defaultView` | id of the start view (default: the first) |
| `title` | string or function; becomes the page title `View · Board` |
| `source` | the app's source: a [`dataSource`, `promSource` or `combineSources`](data.md); the toolbar shows its freshness, the source list and the reload button |
| `ranges`, `range` | presets of the [time range](#time-range) control (default 1 h, 6 h, 24 h, 7 d, 30 d) and the id at start (default: the first preset) |
| `icon` | board icon next to the title: a URL (file from `tools/brand.mjs`) or `{ icon, color }`, which also sets the favicon |
| `favicon` | `{ icon, color }` for the page icon only |
| `boards`, `categories`, `boardId` | board switcher, see [Several boards](#several-boards) |
| `locale`, `fallbackLocale`, `locales`, `messages`, `timeZone` | language and time zone, see [Languages](#languages-and-time-zones) |
| `bytes` | `'binary'` (default, 1 KB = 1024 B) or `'decimal'` (1 GB = 10⁹ B, as `df -H` and most command-line tools): how `fmtBytes` counts on this page |
| `densitySwitch` | `true` adds a compact ↔ comfortable choice to the settings sheet |
| `notifications` | `{ api, … }` adds the Notifications entry to the sidebar, see [notifications](notifications.md) |
| `toolbarExtra` | one extra element in the toolbar (a board's own action; the kit's settings live in the sidebar foot) |
| `back` | `'levels'` (default): Back goes by levels, see [Back](#back); `'history'`: every view change is a history entry (before 0.6.0) |
| `exitHint` | `false` turns off the "Press back again to close" hint of an installed app (default on; only with `back: 'levels'`) |
| `inspector` | `false` shows details as a panel or sheet on every width instead of the inspector on wide screens |
| `root` | element the app is built into (default `document.body`) |
| `rail` | `true`: on a desktop the folded sidebar stays as a rail of icons, see [Icon rail](#icon-rail); `{ motion: false }` without the slide (0.29) |
| `about` | `{ text, version, links }` or a function returning it: adds the entry “About” to the sidebar foot, see [About](#about) (0.29) |
| `router` | `'board'`: the board keeps its own hash router and calls `app.show()`, see [Own router](#own-router-migration) (0.29) |
| `paths` | addresses with paths: `[{ path: 'catalog/item/:id', view: 'item', params? }]`, read and written, see [Paths](#paths) (0.32) |
| `redirect` | `(hash) => newHash \| null`: the board's old addresses, asked before a hash is read, see [Paths](#paths) (0.32) |
| `search` | the search over everything in the toolbar: `{ run(q, { signal, mode, update }), placeholder?, suggest?, modes?, recent?, min?, debounce? }`, see [Global search](#global-search) (0.35) |

`title`, `boards`, `categories`, view `label` and `group` may be functions: they run after the language is set, so they can call `t()`.

### Views

```js
{ id, label, group?, icon?, hidden?, count?(ctx), render(ctx) → Node, detail?(id, ctx) → { title, sub?, body? } | null, source?,
  entries?(ctx) → [{ key, label, params?, icon?, count?, active? }], title?(ctx) → string, info?(ctx) → (() => void) | null,
  sub?: true, parent?: viewId | (ctx) → viewId, search?: false | modeId, load?() → Promise<parts | module> }
```

- `sub: true` (0.32) makes the view a [subpage](#subpages): the page of one thing, one level above the page it was opened from; `parent` is the view
  it stands on when it is opened directly.
- `group` is a heading in the navigation; consecutive views with the same `group` share it. `hidden: true` keeps a view reachable (`app.go`) but out of
  the navigation.
- `hidden` may also be a function `(ctx) => boolean` (0.29): the entry shows only while it has something, e.g. a problems view that disappears when
  there are none. Like `count(ctx)` it is derived from the data, and it is asked whenever the navigation is drawn (every view render and `app.setCount()`).
- A view whose `render(ctx)` returns **the node it returned before** keeps it in place (0.29): the shell does not re-insert it, so scroll positions
  inside it, an iframe, a playing video and the focus survive a redraw. For a view that keeps its own DOM (a board moving onto the kit, see
  [Own router](#own-router-migration)); a normal view builds a new node every time.
- **Groups that fold** (0.11.0): `createApp({ navGroups: { orders: { label: () => t('nav.orders'), collapsible: true, collapsed?: false } } })` and
  `group: 'orders'` on the views. The heading becomes a button with a chevron; a tap folds the group, the choice is kept per browser
  (`localStorage` `tn-nav-<id>`). Without an entry in `navGroups` the group is the plain heading it always was (`group` is then its text).
- **One entry per thing** (0.11.0): a view with `entries(ctx)` appears in the navigation as those entries instead of one, e.g. one per order. Each links to
  the view with its `params` (`#/order?m=nas`) and is active while the view shows exactly those params (or when `active: true`; useful when the view
  falls back to a default without the param). The entries are derived from `ctx.data` like counters; the list follows every new data. An empty list
  shows nothing; put a “New …” view (hidden from elsewhere) into the same group for the empty case.
- **Title from the data and ⓘ** (0.11.0): `title(ctx)` replaces the label in the toolbar and the page title (e.g. the order's name instead of
  “Order”). `info(ctx)` returns what a tap on the ⓘ next to the title does, typically `() => openSheet({ title, body })` with the details of the
  thing the view shows; return `null` to hide the button. No extra line above the content for this. A long title from the data ends in … on the phone
  (the ⓘ shows it in full); verify's `toolbar-title` rule checks only the board's own labels (0.12.1).
  `infoIcon` (0.14.0) changes the button's icon when it opens the thing's details rather than an explanation, e.g. `infoIcon: 'file-text'`
  for an order's text and terms; the ⓘ stays for explanations.
- **Global search on a view** (0.35): `search: false` hides it (a mode opened with `app.search.open({ mode })` still shows it for that task, 0.39.1),
  `search: '<mode>'` makes the toolbar's field search in that mode here, see [Global search](#global-search).
- **Density of a view** (0.31): `density: 'comfortable'` makes this one view comfortable inside a compact page, see
  [Density per view](#density-per-view).
- `count(ctx)` returns a number, `{ n, tone }` (tone is a status) or `null`; it is the counter in the sidebar and is derived from `ctx.data`, never set as
  a side effect of `render()`. `app.setCount(id, n, tone)` is only for counters that cannot be derived from data (live events).
- **A counter from the view's own data** (0.34): `count(ctx)`, `hidden(ctx)` and `entries(ctx)` see the same `ctx.data` as the view's `render` – its own
  `source` merged with the app's – also while another view is shown. `countEvery: 30 * 60_000` loads that source in the background while the view is
  not shown (first after the start, see below), so the counter is there before the view was ever opened and stays current; no second source, no
  `setCount`. Without `countEvery` the counter shows what the source last loaded (nothing before the view was shown once).
- **Views loaded on demand** (0.55): `load: () => import('./views/jobs.js')` (a module whose default export is the rest of the view) or any function
  returning a promise of those parts. The definition keeps what the navigation and the history need (`id`, `label`, `group`, `icon`, `search`, `sub`; `paths`
  stay in `createApp`), everything else – `render`, `detail`, `source`, `count`, `countEvery`, `hidden`, `title`, `parent` – may come from `load`.
  The history follows a route at once as always; the shell shows such a view once its parts are there (`loading()` where nothing is shown yet, an
  error state with retry if the load fails; a later route replaces a waiting one), a subpage still to load is loaded before the route (its
  `parent` may come from `load`); `app.detailOf()` of a view still to load shows `loading()` and the detail once it is there. After the start (below) the shell loads
  every other such view one after another when the page is idle, so its counter comes and a tap on it shows it at once. A board with many views
  starts with the scripts of the first view only. A view whose entry hides itself (`hidden(ctx)`) can start with `hidden: true` in the definition
  until its parts are there.
- **The start** (0.55): what the first view does not need waits until it is up – its source has data or an error; a view without a source (it
  loads its data itself) 1.5 s; at most 5 s – then an idle moment: the first load of every `countEvery`, then the views with `load`. The first
  view's requests and scripts are not slowed down by the counters of the others. Until those first loads are done the navigation carries
  `aria-busy="true"` (its counters are being filled in; verify waits for it before a snapshot).
- `ctx = { app, view, params, open, data, src }`: `data` is the parsed data of the source, `src` its full [state](data.md#state), `params` the query part of
  the hash, `open` the id of the open detail.
- `source` is a source only this view needs (its queries do not run while another view is shown). The shell starts it when the view is shown and
  stops it when the view is left (a request in flight is aborted); the app does not call `start()` for it. While the view is shown it is merged with
  the app's source: `ctx.data` holds the keys of both (the view's win), the reload button, source list and banners cover both; the freshness text
  shows the age of the view's own source (`freshness: 'app'` on the view shows the app's instead). Sidebar counters
  (`count(ctx)`) see it too, `countEvery` keeps it loaded while the view is not shown (above). Details in [data](data.md#sources-of-one-view).
- Every view handles `!ctx.data`: `loading()` while there is none, `error({ onRetry })` when the load failed.
- The view is rebuilt on every new data (`app.refresh()`, every poll). The field the user is typing in keeps focus and caret, so a filter bar that is
  built again from the board's state does not interrupt typing.

### App object

| Call | Does |
|---|---|
| `app.go(view, { open?, params?, replace? })` | navigates (`#/view?open=id`); another view is one entry more, Back returns (0.40); same view with other `params` replaces the entry; `replace: true` lets the new page take the place of the top one instead of stacking on it (0.38.1 for a [subpage](#subpages): another season of the same series; 0.40 for any view): Back skips the one it replaced. Returns a promise (0.55) resolved once the view is shown – after its `load()` for a [view loaded on demand](#views): `await app.go('search-view'); app.search.open()` |
| `app.back()` | (0.38.1) what the toolbar's Back does: on a subpage the page below as it was left, elsewhere one step back – a form page after Save or Delete |
| `app.open(id, { stack? })` | opens the detail of `id` in the current view; from inside the open detail it stacks on it (0.40, see [Back](#back)) |
| `app.closeDetail()` | closes the detail |
| `app.refresh()` | redraws the current view and detail |
| `app.setCount(view, n, tone?)` | sets a sidebar counter |
| `app.detailOf(view, id, { link? })` | what another view's `detail()` returns, see [Detail in place](#detail-in-place) |
| `app.range` | the current [time range](#time-range) `{ id, seconds, label? }` |
| `app.setRange(id)` | sets the time range (as the toolbar control does) |
| `app.show(view, { params?, open?, origin?, back? })` | only with `router: 'board'`: shows this view (navigation entry, title, content, detail; `origin`: the entry a subpage marks; `back`: what the toolbar's Back on that subpage does, 0.36.1); see [Own router](#own-router-migration) |
| `app.search.open({ mode?, query? })`, `.close()`, `.refresh()` | the [global search](#global-search) (0.35; `app.search` is `null` without `createApp({ search })`) |
| `app.view`, `app.openId`, `app.isDesktop`, `app.el` | current view id, open detail id, wide layout, root element |

### Routing

The state lives in the hash: `#/<view>?open=<id>&<more>`. `parseHash(hash)` and `buildHash(view, params)` are exported. A link to a view or a detail is
an ordinary URL; links to `#/view` in content, typed URLs and `app.go()`/`app.open()` all go through the same navigation.

A view parameter is the way to keep a tab, filter or sort in the URL: `segmented({ value: ctx.params.tab || 'a', onChange: (v) => ctx.app.go('jobs',
{ params: { tab: v } }) })` and `render(ctx)` reads `ctx.params.tab` (the sample board's history view does it with `?cpu=48h`). When the parameters
other than `open` differ from the ones shown, the shell redraws the same view at once, the way `app.refresh()` does: the field being typed in keeps
focus and caret, the scroll position stays, an open detail is redrawn in place. The same parameters again draw nothing, opening or closing a detail
draws only the detail, a range change draws the view once. `app.go()` replaces the parameters it is given (`open` included): pass
`{ ...ctx.params, tab: v }` to keep the others. `ctx.params` never holds `open` (the detail is `ctx.open`), and `go()` opens a detail only through its `open` option – a copy of the params of a view drawn while a detail was open does not reopen it (0.9.1). Kit controls (`filterBar`, `tabs`, table sorting) do not write parameters; they keep their state in
the board and redraw themselves.

### Paths

`createApp({ paths, redirect })` (0.32) gives views addresses with paths, the kind that sit in notifications, bookmarks and messages:

```js
createApp({
  paths: [
    { path: 'catalog/item/:id', view: 'item' },                  // #/catalog/item/42 → view 'item', params { id: '42' }
    { path: 'catalog/item/:id/part/:n', view: 'part' },
    { path: 'jobs/:open', view: 'jobs' },                        // a detail by path: #/jobs/157 = #/jobs?open=157
    { path: 'catalog/new', view: 'catalog', params: { tab: 'new' } },   // a fixed parameter the path stands for
  ],
  redirect: (hash) => (hash.startsWith('#/books') ? hash.replace('#/books', '#/catalog') : null),   // old addresses
});
```

- A segment `:name` takes one value into `params.name` (`:open` is the detail); other segments must match as written. The first matching path
  wins; the query adds parameters (the path's win). A hash no path matches is read as before (`#/view?…`), so `#/view?open=id` keeps working.
- The same rules **write** the address: `app.go('item', { params: { id: 42, tab: 'chapters' } })` → `#/catalog/item/42?tab=chapters`. Of a view's paths the
  one whose names are all given (and whose fixed `params` match) and which takes the most of them is used; none fits → `#/item?id=42`. Links in the
  navigation, the Back levels and a deep link opened as `#/jobs?open=157` are written as the path (`#/jobs/157`).
- `redirect(hash)` is asked before every hash from outside is read (a typed or opened address, a link, a notification); a hash in return is read
  instead and the address bar shows the new one. It stays the board's own list of old addresses; the kit has none.
- A pattern that cannot work (empty segment, a name twice, no view) throws in `createApp()`. The pure functions are in `js/router.js`
  (`compilePaths`, `matchPath`, `pathFor`; `parseHash(hash, fallback, rules)`, `buildHash(view, params, rules)`), tests in `tests/router.test.mjs`.

### Time range

One range per app. The toolbar shows a control (clock, range, chevron: a selector, not status; “Last 24 hours” from 600 px, “1 d” on the phone; a kit menu with the presets) only while the shown view's source follows the range
(a `promSource` with a range query, or a `combineSources` over one); a board without such a source shows none. The choice is the view parameter
`range` (`#/metrics?range=7d`): choosing replaces the current history entry like a filter does, so it never adds a level for [Back](#back); a deep link
with `?range=` starts in that range. The shell hands the range to the source before the view renders: requests in flight are aborted and the old
range's data stays, marked `refreshing` (the charts are dimmed), until the new range arrives, so no block moves. Step, refresh and the presets' details: [data](data.md#time-range).

### Back

With `back: 'levels'` (the default) the browser's Back, and in an installed app the Android back button, goes back the way the user came, as in a
native app – one level per step, never through every tab and filter touched:

| Level | What |
|---|---|
| 0 | the default view (`defaultView`, else the first view) |
| 1 | any other view |
| 2 | an open layer: a detail (`?open=`), a sheet or panel (`openSheet`), a `confirm()` dialog, the image viewer (`openImageViewer`), the phone/tablet drawer |
| +1 | a [subpage](#subpages) (0.32): one level above the page it was opened from, with its own detail and layers on top |
| +1 | (0.40) a detail opened from inside the open detail (a job named in a report), a view a link or button in the content opened (“Open in …”) |

The rules (0.40; `navStack` in `js/levels.js`):

| You do | History | Back |
|---|---|---|
| tap an entry of the navigation (sidebar, phone drawer) | starts over at the top level: base entry (default view) and that view | the default view, then leaves |
| tap a row: its detail opens (inspector, panel or bottom sheet) | one entry on the view | closes the detail |
| tap something inside the open detail that opens another detail (`app.open()`, a link `#/view?open=…` to the same view) | one entry on the detail; its head shows a Back arrow | the first detail again, where it was scrolled to |
| tap another row in the list while details are open (the inspector beside it) | the new detail takes the place of the open ones | closes it |
| a link or button in the content into another view (“Open in Jobs”, a tile, `app.go()`), also with its detail | one entry on top | the view and detail it came from, where the page and the detail were scrolled to |
| a tab, filter, sort or range of the same view (`app.go(sameView, { params })`) | replaces the view's entries (its open details stay when the call keeps `open`) | leaves the view |
| ✕, Esc, a swipe on the detail | closes all details of the page down to it | – |
| `app.go(view, { replace: true })` | the new page takes the place of the top page and its details (a subpage: of the top subpage, 0.38.1) | what was below the replaced page |

- **Why a tab replaces:** a tab or switch inside a view is a way of looking at the same thing, not a place the user went to. Walking back through
  every tab touched would cost one Back per tap before the user leaves the view, and the tab is still in the address (a reload, a shared link keep
  it). Native tab bars do the same: the system Back leaves the screen, not the tab.
- **Depth:** the history holds at most `MAX_LEVELS` (8) entries below its layers. A longer way drops the oldest entries above the base entry: the
  start (the default view) and the last seven steps stay, so Back never needs more than eight presses to leave the board.
- Back with an open layer closes the topmost layer only and changes nothing else (a `confirm()` answers `false`). Back on the default view leaves
  the page. A view chosen in the navigation goes back to the default view; the base entry keeps the default view's own parameters and where it
  was scrolled to.
- `app.open(id, { stack })` decides itself where the last tap or key went: inside the open detail it stacks, elsewhere it replaces; `stack: true` or
  `false` overrides that (a board that opens a detail later, after a request). The kit's own link interception does the same for `<a href="#/…">`.
- Installed app (display-mode `standalone`, `minimal-ui` or `fullscreen`): Back on the default view first shows the toast "Press back again to
  close"; a second Back within 2.5 s leaves. A page cannot close an installed app reliably, so there is no dialog. `exitHint: false` turns it off.
- Deep links (`#/jobs`, `#/jobs?open=id`, also from a notification) get the missing lower entries, so Back walks down the levels. Chrome's
  history-manipulation intervention makes its back button skip entries a page adds before the user has activated it, so the shell adds them with
  the first touch, click or key (all at once). **Back before the first touch leaves the page directly**: in a browser tab to the page before, in
  an installed app it closes the app, without the exit hint. Measured in Chrome 157 with the browser's own Back (Alt+Left, which honours the
  intervention like the Android back button), on the example board:

  | Start | Then | Back, Back, Back |
  |---|---|---|
  | `#/jobs?open=offsite-sync` | nothing | page before |
  | `#/jobs?open=offsite-sync` | one tap | `#/jobs`, `#/overview`, page before |
  | `#/hosts` | nothing | page before |
  | `#/hosts` | one tap | `#/overview`, page before |
  | `#/overview` → `jobs` → `hosts` → `deploy` (taps) | – | `#/overview`, page before |
  | control: a script pushes `#/jobs` without activation | – | page before (`#/overview` skipped) |

- A subpage sits on the page it was opened from (with that page's detail, if one was open); Back returns there, where it was scrolled to. A subpage opened
  from a subpage sits on that one; one already in the stack (the same path) is returned to instead of added again, so a page is there at most once and
  the history does not grow with links that go round in a circle. Measured with the browser's Back (Alt+Left) in headless Chrome at phone size on the
  sample board, the page opened by the test driver (which counts as a user activation, so the lower entries are there at once):

  | Start | Then | Back, Back, Back |
  |---|---|---|
  | `#/overview` | tap a host row (`#/hosts/app-2`) | `#/overview` (where it was left), page before |
  | `#/hosts` | tap a host row | `#/hosts`, `#/overview`, page before |
  | `#/hosts` | tap `nas-b`, then a job on its page (`#/hosts/nas-b?open=offsite-sync`) | `#/hosts/nas-b`, `#/hosts`, `#/overview` |
  | `#/hosts` | tap a host row, then the toolbar's Back | `#/overview`, page before |
  | `#/hosts/nas-b` (deep link) | – | `#/hosts` (its parent), `#/overview`, page before |
  | `#/servers/nas-b` (old address, redirect) | – | `#/hosts`, `#/overview`, page before (opened as `#/hosts/nas-b`) |
  | `#/jobs/offsite-sync` (detail by path) | – | `#/jobs`, `#/overview`, page before |

  Without any user activation a deep link leaves on the first Back, as in the table above.

- A reload keeps the levels (they are stored in `history.state`); open sheets and dialogs are not restored. Forward is not broken, but nothing more
  is promised for it.
- Sheets and dialogs take a history entry only inside a `createApp()` page; on a plain page (core only) they take none. `openSheet({ back: false })`
  opts a sheet out; its `onClose` reason for Back is `'back'`.
- **A layer the board draws itself** (0.38.1; e.g. a map's three-step sheet that is a board block) takes the same level: `backLayer(close)` registers
  the layer's close function and returns the release (`const release = backLayer(() => hide())` when it opens) – Back calls the function and closes
  only that layer –, and `release()` when it closes another way (its ✕, a swipe). Without `createApp()` nothing happens. A board never pushes history
  entries of its own: the shell's model would not know them and Back would leave the view instead. A route change (another view, other parameters)
  closes open layers, so set the parameters first and open the layer after. Gallery: “A board's own layer”.
- `back: 'history'` keeps the behaviour before 0.6.0: every view change and every detail is its own entry.

The level logic is the pure module `js/levels.js` (unit tests in `tests/levels.test.mjs`); verify drives the real history in its overlay scenarios
`back-views`, `back-detail`, `back-deeplink`, `back-sheet`, `back-confirm`, `back-viewer` (image viewer over a detail), `back-drawer` and `exit-hint`, for subpages and
paths `back-sub`, `sub-back-button`, `sub-back-scroll`, `sub-deeplink`, `path-deeplink` and `back-unstamped`, for the way back (0.40) `back-stack`,
`detail-back-button`, `back-link`, `back-tab` and `back-depth` (see [checks](checks.md)).

## Layout behaviour

| Width | Sidebar | Detail (`#/view?open=id`) | Tables |
|---|---|---|---|
| ≥ 1000 px | fixed, collapsible (remembered in `tn-sb`); with `rail: true` folded to a rail of icons | inspector on the right, not modal | table |
| 700–999 px | overlay via burger | panel from the right over the list (modal, scrim; Back, Esc and swipe right close) | table, list in a narrow container |
| < 700 px | overlay via burger, swipe left closes | bottom sheet, swipe down closes, background locked | two-line list |

- Tables turn into the two-line list when their container is narrower than 600 px or the columns no longer fit (measured; no sideways scrolling).
- Touch targets are at least 40 px (`pointer: coarse`); `prefers-reduced-motion` switches motion off.
- Below 1000 px a tap on any navigation entry closes the drawer, also on the entry of the view already shown; Back closes it as well (see
  [Back](#back)). The desktop sidebar stays as it is.
- Shell chrome is not selectable and shows no touch callout: board title, view title and freshness text, navigation entries and group headings,
  tab and segment labels, badges inside controls. Content (table cells, values, detail text, logs, Markdown, code) stays selectable. verify rule
  `select-chrome`.
- Horizontal scrollers (timeline, tabs, segmented) never scroll vertically and their content fits the box exactly; a vertical swipe on them scrolls
  the page. verify rule `scroll-y`.
- Freshness text: a button that opens the source list of the view (name, age, refresh interval, note of every source; stale ones marked) with a
  reload button in it. It is not a reload button itself: a tap that seemed to do nothing was the complaint. Reload turns its icon for at least about
  half a second (reduced motion: no turning, the button is dimmed while busy).
- **Settings** (0.24, a normal entry since 0.26): theme, density and language are one settings entry, icon + label “Settings”, the first entry of the
  sidebar foot (on the phone the drawer): foot order top to bottom Settings · Notifications · About · Install, the last two drop out where a board does not use them
  or the app is installed; same row style as they. Folded to an [icon rail](#icon-rail) (`rail: true`) the foot entries keep their icons and name themselves in the hint; without it the folded sidebar is hidden. It opens one sheet. They are rarely changed, so they take no room in the toolbar on any width. A board's own toolbar action
  still goes in with `toolbarExtra`. verify scenario `settings`.
- Phone toolbar (< 600 px): burger, view title, freshness text and what the view needs (search icon). There is no reload
  button in the phone toolbar: tap the freshness text, then “Reload” in the source list. The freshness text gives way
  before the view title does; it shows only the age (“2 min ago”, 0.18.0; red when stale; the label and the source list say it in full).
  Do not add more toolbar buttons; verify rule `toolbar-title` fails when a toolbar crowds the title out.
- **Fixed controls** (0.18.0): what operates the content stays reachable while the content scrolls – the view's tab bar (`segmented({ pane })` or
  `tabs()` as a direct part of the view) and its main filter bar stick under the toolbar; each covers the content's width, rows scroll behind them, the
  sticky table head sits below them. On a phone a tab bar (and a main filter bar) that stands right in the content reaches the screen edges (0.51),
  like `card({ bleed })`: a bleed card or a bleed hero below it is that wide and showed beside the narrower band. verify scenario `sticky-top` measures
  it, the `overflow` rule allows the page edge on a phone and nothing wider. Inside a card, a sheet or the detail nothing sticks. At the top of the content (0.41) they start where they
  stick: the tab bar and the main filter bar reach up to the toolbar, the first card's sticky table head is pulled up over the gap (docs/components.md
  “tableHead”); nothing slides a few px up before it sticks. verify scenarios `sticky-top`, `sticky-top-filter`.
- **Main filter bar** (0.18.0): the first `filterBar()` of the view's content that is not in a card (and not `filterBar({ inline: true })`). On the
  phone its search row leaves the content: a search icon in the toolbar (a dot while a query is set, the number of active filters as a badge) turns
  the title into a search field with the filter icon and ✕ beside it; ✕ or Escape clear and close it, leaving it empty closes it. The chips and the
  count (“3 of 7”) stay in the content. From 600 px the bar stays in the content, fixed under the toolbar. Phone layout: two fixed rows (toolbar,
  tab bar) instead of three. verify scenario `toolbar-search`.

## Global search

`createApp({ search })` (0.35) puts one search over everything into the toolbar: a field at its end from 600 px with the hits in a pop-up under it;
on the phone a search icon that opens the search over the whole screen. The kit never searches itself: it calls the board's `run()` and draws
the groups it returns – the board decides what is found and what a pick does.

```js
const app = createApp({
  search: {
    placeholder: () => t('board.search'),           // the field's text; label: its accessible name (default the placeholder)
    run: async (q, { signal, mode, update }) => {   // from 2 characters (min), 200 ms after the last key (debounce); signal aborts it
      const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal }).then((x) => x.json());
      return [
        { id: 'hosts', label: t('board.hosts'), items: r.hosts.map((x) => ({ key: x.id, title: x.name, lines: [x.ip], icon: 'server',
          go: 'sub', onPick: () => app.go('host', { params: { id: x.id } }) })) },
        { id: 'jobs', label: t('board.jobs'), items: r.jobs.map((j) => ({ key: j.id, title: j.name, icon: 'list',
          go: 'view', onPick: () => app.go('jobs', { open: j.id }) })) },
      ];
    },
    suggest: ({ mode }) => recentlyOpened(),        // the empty field (the recent queries come from the kit)
    modes: { watch: { placeholder: () => t('board.watchAdd'), stay: true } },   // other uses of the same field
  },
  views: [
    { id: 'map', …, search: 'map' },                // here the toolbar searches in the mode 'map' (its own places)
    { id: 'chat', …, search: false },               // here there is no global search (the view's own field takes the keys)
  ],
});
app.search.open({ mode: 'watch' });                 // from the view's “Add …” button
```

A hit (`items`) is one row: `title`, up to two `lines` (a text, chips with `tags()`), a picture `media: { image, ratio: '2:3' | '1:1' | '16:9',
round }` (a missing image leaves an empty surface, `round` shows the initials there) or an `icon`, an `action` button at its end (`{ icon, label, onClick }`
closes the search and jumps; `{ icon, label, pressed, iconPressed, onToggle }` is a switch that saves like `iconButton({ onToggle })` and keeps the
search open), `onPick`, `go` (`'view'` or `'sub'`: the symbol at the end, as on a row), `key`, `label`. A group is `{ id, label, items, note }`;
`note` is one line for a source that did not answer (“Catalogue not reachable”). Hits are data: they are not translated.

- **Asking:** from `min` characters (default 2), `debounce` ms after the last key (default 200). A new key aborts the run in flight (`signal`); an
  answer of an older query never replaces a newer one. `update(groups)` shows the hits of a fast source while a slow one still runs (“Searching …” stays
  at the end). While the search is open its answers are kept per mode and query (Backspace shows them at once); closing drops them, the next search
  asks again.
- **The list:** groups in the board's order, every hit `run()` returns (a list is never cut: return the ones that matter; the pop-up scrolls). Old hits
  stay, dimmed, until the new ones arrive. One line each for “Searching …”, “No matches for “…””, and “Search failed” with Try again.
- **The empty field:** the recent queries – the last six that led to a pick, per board (`localStorage`; `recent: false` turns them off) – and what
  `suggest({ mode, signal })` returns (asked once per opening).
- **Keys:** `/` anywhere outside a field and a dialog opens the search (the field on a desktop, the full screen on a phone). ↓ and ↑ mark a hit
  (PageDown/PageUp five), Enter picks the marked one or, without one, the first hit of the current query. Esc closes the pop-up, the next Esc clears the
  field, the next leaves it; Tab leaves it.
- **A pick** closes the search first, then runs `onPick({ query, mode })`: an `app.go()` in it replaces the full-screen search's history entry, so
  Back from the page the hit opened returns to where the search began. The query is kept as a recent one. `stay` (on the hit or the mode) keeps the
  search open for adding several things; call `app.search.refresh()` after a change that alters the hits.
- **Phone:** the search covers the screen (a modal dialog: Back closes it, as a sheet), with Back, the field and ✕ in a bar like the toolbar; the
  keyboard opens with it. A toolbar too narrow for the title and the field (a desktop with the inspector open) shows the icon as well (0.38).
- **Own router** (`router: 'board'`): the shell adds no history entries, so Back does not close the full-screen search by itself; a board that
  keeps its own history gives it an entry (a board: `views/search.js`).
- **One search per view in the toolbar.** A view's own list search stays where it is: a `tableHead` search lives in the list's head; a main filter bar
  (`filterBar()`) holds the toolbar's search icon on the phone, so the global search icon steps aside on that view (from 600 px the global field is in
  the toolbar, the filter bar in the content). `ViewDef.search: false` hides the global search on a view; `search: '<mode>'` makes the toolbar's field
  search in that mode while the view is shown. A board whose search over everything belongs to one view only gives every other view `search: false`:
  then no view shows two searches.
- **A mode on a view without the search** (0.39.1): `app.search.open({ mode })` still works on a view with `search: false` – e.g. its “Add …” button
  next to its own list search. From 600 px the field appears in the toolbar for that task and goes again when the search closes; on the phone it is
  the full-screen search as everywhere. `open()` without a mode does nothing there, and neither does “/”.
- `app.search`: `open({ mode?, query? })`, `close()`, `refresh()`, `mode`, `isOpen` (`null` without `createApp({ search })`).
- **Checks:** pure part `js/search-data.js` (`tests/search.test.mjs`); overlay scenarios `global-search` (desktop and tablet: `/`, groups, arrows,
  Enter, Esc, partial hits, a late answer of an old query, failure), `global-search-phone` (full screen, Back, a pick that leaves no entry behind) and
  `global-search-mode` (a view's mode, `app.search.open({ mode })`, a pick that stays). The gallery searches its views, books and authors.

## Icon rail

`createApp({ rail: true })` (0.29): on a desktop (≥ 1000 px) the toggle folds the sidebar to a rail of icons instead of hiding it.

- **Every icon keeps its place.** Navigation entries, the foot entries (Settings, Notifications, About, Install) and the board icon sit at the same left inset
  in both states, and a group heading keeps its height (one line, no wrapping) and turns into a thin line: nothing above an icon changes height, so no
  icon moves when the rail folds or unfolds (verify scenario `sidebar-rail` compares every icon's position to the pixel).
- Folded, the labels fade out; an entry names itself in the small hint (mouse, keyboard focus, long press); a counter sits on the icon's corner. A counter
  of three characters or more (a text such as "240 GB") becomes a dot in its tone there, and the hint names it ("Torrents · 240 GB"). The rail
  stays a normal navigation (not inert): a tap on an icon goes to the view.
- **Motion:** the columns change at once (the content reflows once), the content slides from its old place to the new one (transform only, the
  `--tn-t-open` / `--tn-t-close` tokens) and the labels fade. `rail: { motion: false }` turns the slide off; reduced motion turns it off anyway.
- Phone and tablet keep the drawer with labels; the rail is a desktop form only. The choice is remembered in `tn-sb` as before.

## About

`createApp({ about: { text, version, links } })` (0.29) adds the entry “About” (info icon) to the sidebar foot: Settings · Notifications · About · Install.
It opens a sheet with the board's title, `text` (its purpose in one or two sentences), `version` (the board's own version or build) next to the kit's
version (“Tarn 0.29.0”, always), and `links` as rows: `{ label, href, sub? }`; `#/view` closes the sheet and shows the view, `http(s)` opens a new
tab. `about` may be a function, asked each time the sheet opens (a build number that changes). verify scenario `about`.

## Own router (migration)

A board that moves onto the kit view by view may keep its own hash router for a while: `createApp({ router: 'board' })` (0.29).

- The shell then neither reads nor writes the URL: no `hashchange` listener, no Back levels, no click interception. Navigation entries are still
  links to `#/<view>`; the board's router follows the hash change and tells the shell what to show with `app.show(view, { params, open })` –
  navigation mark, toolbar title, page title, content, detail. `app.go()`, `app.open()` and closing a detail set `location.hash`; the board's
  router answers with `show()` again.
- Until the first `show()` only the navigation is drawn. Back behaves like `back: 'history'` (one entry per hash the board sets).
- A subpage (`sub: true`) shown with `app.show(view, { params, origin })` marks `origin` (default its `parent`) in the navigation; its toolbar Back
  sets `#/<origin>`. Paths and `redirect` are the board's business here; they take effect once the shell owns the URL.
- When the board's router pushed the subpage onto the page it came from, it passes what Back does: `app.show(view, { params, origin, back: () =>
  history.back() })` (0.36.1). The toolbar's Back then calls it, and the board's router shows the origin as it was left (its scroll position, an open
  detail) instead of a new `#/<origin>` entry that starts at the top. A deep link (nothing below the subpage) passes no `back`. The choice is `boardBack`
  in `js/levels.js`.
- The usual pairing: every old view is a kit view whose `render()` returns one container with the old DOM (the same node every time, see
  [Views](#views)), `hidden(ctx)`/`count(ctx)` for the navigation, `app.setCount()` when the board's own data changes. When all views are kit views,
  drop `router` and let the shell own the URL.

## Viewport check

`?tn-debug=viewport` in the address (also after the hash, `#/view?tn-debug=viewport`) opens a small overlay at the bottom (0.18.0, `js/viewport-debug.js`):
display mode, innerHeight, visualViewport (height, offset, page top, scale), html client/scroll height, body and `.tn-app` heights, the measured
100vh/dvh/svh/lvh, safe-area insets, scroll position, the three elements reaching furthest below the viewport (“below: +48 div.tn-app”) and every
scroll container that scrolls. It follows resize, scroll and DOM changes; ✕ closes it until the next load. Without the parameter nothing is created.
Use it on the device where a page scrolls although its content fits: `dvh` larger than `inner` points at a viewport unit, an entry under “below” at the element.

## Detail in place

A row that stands for a thing **another view owns** (an overview's problem list, failed runs, a timeline in the history) opens that thing's detail in
the view the user is in. The overview stays where it is; Back and Esc close the detail and return to it. Moving to the owning view is an explicit step: a
link inside the detail; Back from there returns to the overview with the detail open (0.40). Rows of the owning view (the jobs table) open the same detail as before.

```js
views: [
  { id: 'overview', label: …, render: viewOverview,
    detail: (id, ctx) => ctx.app.detailOf('jobs', id, { link: true }) || ctx.app.detailOf('hosts', id, { link: true }) },
  { id: 'jobs', label: …, render: viewJobs, detail: jobDetail },
  { id: 'hosts', label: …, render: viewHosts, detail: hostDetail },
]
// in the overview: metricRow({ key: p.id, …, onClick: () => ctx.app.open(p.id) })      // not ctx.app.go('jobs', { open })
```

`app.detailOf(view, id, { link })` returns what that view's `detail(id, ctx)` returns (`null` when the view has no detail or does not know the id).
`link: true` adds the button “Open in <view>” (`app.go(view, { open: id })`) under the detail. The detail follows that view's data (0.55.1): its
`detail(id, ctx)` sees the view's own source like its counter does, a source that never loaded loads now, and new data redraws the open detail –
opened before the owning view's data was there, it shows the thing once it is. `app.go(view, { open })` stays for an explicit jump (a
link, a command). The sample board's overview and history follow the pattern; overlay scenario `detail-in-place` checks it.

## Subpages

A thing whose page is too big for a detail (a book with its chapters and pictures, a host with its charts and jobs) gets a **subpage** (0.32): a view with
`sub: true`, usually with a path for its id.

```js
createApp({
  paths: [{ path: 'hosts/:id', view: 'host' }],
  views: [
    { id: 'hosts', label: …, render: viewHosts },
    { id: 'host', sub: true, parent: 'hosts', label: () => t('board.host'), title: (ctx) => hostOf(ctx)?.name, render: viewHost,
      detail: (id, ctx) => ctx.app.detailOf('jobs', id, { link: true }) },
  ],
});
// a row that opens it: metricRow({ …, go: 'sub', onClick: () => ctx.app.go('host', { params: { id: x.id } }) })
```

- **It lies on top of the page it was opened from** – Hosts, the overview, another subpage, a detail. That page's entry stays marked in the navigation
  (the subpage is never an entry of its own), the toolbar shows the subpage's `title(ctx)` from the data, and Back – the browser's, the phone's, or the
  arrow the toolbar shows in front of the title (on the phone in place of the burger) – returns to that page **where it was left**: its scroll position,
  its open detail. Lists that should come back at their length use `growList({ id })` / `mediaGrid({ id })`.
- **Opened directly** (deep link, notification, reload without state) it stands on `parent` (a view id, or a function of `ctx` – `ctx.params` are the
  subpage's, `ctx.data` may still be empty; default the default view). While nothing has been opened from it, the shell asks `parent` again when
  new data arrives, so a thing the data places in another list moves under that one.
- **Another thing of the same subpage is another page**: the path decides (`#/hosts/a` → `#/hosts/b` stacks, Back returns to `a`); a query
  parameter (a tab) replaces like on a view. Without a path a subpage is one page whatever its query.
- A new subpage starts at its top. Its own detail (`?open=`) and sheets sit on it as layers and close first. `#/view?open=` and details are
  unchanged; a subpage is for what a detail cannot hold, not instead of one.
- **Where a tap leads:** a row, tile or button that opens a subpage says so with the arrow (`go: 'sub'`, see [components](components.md#where-a-tap-leads-go)).
- `back: 'history'` and `router: 'board'` show subpages as well; there the navigation marks `parent` (or the `origin` of `app.show()`) and the
  toolbar's Back goes to that view. The level logic is `subStackFor`, `originOf` and `pageBack` in `js/levels.js` (tests in `tests/levels.test.mjs`).
- A thing's page may start with `hero({ head: true })` – the picture itself is the page's head, see [A hero as the page head](#a-hero-as-the-page-head).

## A hero as the page head

A subpage of one thing (a book, a device, a place) can start with `hero({ head: true, bleed: true, … })` instead of a title above a picture
(0.45; `hero()` in [components](components.md#cards-with-pictures)). The hero must be the **first block of the view's content** – a wrapper is
fine as long as it adds no room of its own (`div > stack > hero`). The shell checks this after every drawing and every change of the content and
marks the app (`data-hero-head`); it also observes the picture (`data-hero-scrolled`).

- **Phone (< 600 px):** the picture starts at the screen's top edge; the content is pulled up by the toolbar height and its own top room. The
  toolbar lies over the picture, transparent and without its separator line; its title and freshness text are hidden (the title stands large in
  the picture) and its buttons – Back on a subpage, otherwise the burger, also a search button – are round with the media veil (`--tn-media-veil`,
  `--tn-text-on-media`). As soon as the picture is under the toolbar the toolbar takes its normal surface and separator, shows title and freshness
  text again and drops the veil; scrolling back makes it transparent again (short transition, none with reduced motion).
- **Wider (≥ 600 px):** the toolbar and the hero keep their normal layout (spacing, rounded corners); only the toolbar's title is hidden while
  the picture is in view and returns when it is scrolled away.
- **No picture, a broken one or a notice above the content:** no head mode, the normal toolbar with title and Back stays (the fallback). The
  toolbar's `h1` stays in the document and is only hidden (`opacity`/`visibility`) while the hero's `h2` is in view.
- Back is unchanged: no extra history entries and no Back of its own in the hero; the toolbar's Back is the shell's usual one.
  verify scenario `hero-head` (phone and desktop, with the fallback page); mutants `hero-head-title-visible`, `hero-head-gap`,
  `hero-head-back-no-veil`.

## Languages and time zones

The interface is multilingual; the repository is English. Kit texts ship in **en, de, es, fr** (`js/locales/`, English is the source). Board texts go
through the same layer:

```js
createApp({
  title: () => t('board.title'),
  messages: { en: { 'board.title': 'Maintenance' }, de: { 'board.title': 'Wartung' } },   // board texts, same fallback rule
  locales: ['en', 'de'],        // languages the board offers (default: those with messages, else all kit languages)
  // locale: 'de',              // force one language (then there is no language menu)
  // fallbackLocale: 'de',      // for browsers none of whose languages is offered (default 'en'); the menu stays
  // timeZone: 'Europe/Berlin', // default: the browser's
  // bytes: 'decimal',          // fmtBytes counts 1000 (GB = 10⁹ B) instead of 1024; default 'binary'
});
```

- **Choice:** forced `locale` (or `?lang=de` in the URL, for previews and tests) > the choice stored from the language menu (`tn-locale`) >
  `navigator.languages` matched against the offered languages > `fallbackLocale` > English. `<html lang>` is set.
- **The rule itself:** `resolveLocale({ locale, locales, languages, stored, fallback })` is the pure function behind that choice: it returns
  `{ locale, offered, forced }` and limits the result to the offered locales; without a match the fallback if it is offered, else `'en'`.
- **Language choice** (settings sheet in the sidebar foot): offered only when more than one language is offered and none is forced. “Automatic” is the first
  entry; a choice is stored and applied by reloading.
- **Texts:** `t(key, vars)` with `{name}` placeholders and plural forms (`{ one, other }` with `vars.count`). A missing key shows English and warns in the
  console; verify reports it. `setLocale()`, `getLocale()`, `addMessages()`, `KIT_LOCALES`, `LOCALE_NAMES` are exported. Data (job names, agent reports) is
  not translated. Never put visible text into code: always `t()` (lint rule `i18n`, key-parity test `tests/i18n.test.mjs`).
- **Formats:** `fmt*()`, chart axes and relative times use `Intl.NumberFormat`, `DateTimeFormat` and `RelativeTimeFormat` with the active locale and time
  zone (`setTimeZone()`, `getTimeZone()`). There is no own number or date format. Durations use unit names from the catalog. Sizes count binary
  (1 KB = 1024 B) unless the board says `bytes: 'decimal'` (0.34; a page without the shell calls `setByteUnits('decimal')`): one board, one way of
  counting – the same as its server and its command-line tools, so that “48.3 GB” on the board is “48.3 GB” in `df -H`.

## Theme and density

- **Theme:** system, light or dark. Chosen in the settings sheet (sidebar foot); the choice is stored as `tn-theme` and applied by
  `js/theme-init.js` before the first paint (`data-theme` on `<html>`).
- **Density:** `compact` (default) or `comfortable` (car screens, big fingers: larger type, more space, every interactive element ≥ 48 px).
  `<html data-density="comfortable">` (a plain page sets it itself, like `starter/`), `setDensity('comfortable', { persist: true })` (stored as
  `tn-density`, applied by `theme-init.js`) or `createApp({ densitySwitch: true })`. `DENSITIES` lists both values; `getDensity()` reads the one in
  effect on the page (`'compact'` or `'comfortable'`). It does not depend on the pointer. Components never branch on the
  density (lint rule `density`); the values are tokens, see [design language](design.md#density).

### Density per view

One board, two densities (0.31): a view says `density: 'comfortable'` and gets the comfortable values while the frame and the other views stay
compact – e.g. the reading views of a library board loose and big, its operations views dense.

```js
createApp({ views: [
  { id: 'library', label: 'Library', density: 'comfortable', render, detail },   // type 17 px, rows 56 px, every control ≥ 48 px
  { id: 'backups', label: 'Backups', render, detail },                             // compact as the page
] })
```

- **What becomes comfortable:** the view's content, its detail (inspector, panel, bottom sheet) and everything that opens from the view: sheets
  (`openSheet`, the filter and sort sheets of the table head), `confirm`, the image viewer, menus, toasts, hints, data cards, the info popover,
  filter popovers and the combobox list. An overlay takes the density of the element it opens from (a menu from a row of the view is comfortable,
  the sources pop-up of the toolbar compact); one without such an element (toast, sheet, confirm) takes the shown view's.
- **What stays as the page:** sidebar, toolbar (the view's title, freshness, toolbar buttons), the settings, notification and About sheets, the
  board switcher. Sticky parts inside the view keep the frame's toolbar height, the inspector its width.
- **The page's choice wins:** with the comfortable density chosen in the settings (`densitySwitch`) or set on `<html>`, everything is comfortable; a
  view can only become more comfortable, never denser (`density: 'compact'` changes nothing). There is no third density.
- Components still never ask for the density; the kit passes it on (`js/density.js`, the attribute is set only there; lint rule `density` covers CSS
  and JS). The values are the tokens of the comfortable block, applied to a container (`css/tokens.css`).
- **Checks:** verify holds every control inside a comfortable container to `touch48` (≥ 48 px, no exceptions), also in a compact page; the scenario
  `density-view` opens a menu, a toast and the detail of the gallery view “Density per view” and checks the frame stays compact. A board names
  nothing extra in `tarn-board.json`: its comfortable views are found by their attribute.

## Several boards

Whoever runs several boards gives each an icon in the sidebar header and lets the title become a switcher:

```js
createApp({
  title: 'Maintenance',
  icon: './favicon.svg',                       // URL (the file from tools/brand.mjs) or { icon: 'server', color: 'blue' }
  boardId: 'maintenance',                      // current board (accent ring, aria-current)
  boards: '/boards.json',                      // or directly [{ id, name, href, icon?, category? }, …]
  categories: [{ id: 'operations', label: 'Operations' }, { id: 'home', label: 'Home' }],   // optional, order
});
```

- **When:** from two boards in the same host group. Without `boards` (or with a single entry) the title stays static; with `icon` alone only the icon
  precedes it. Entries may point to pages without Tarn (plain link).
- **`icon`:** a URL shows the file (the `<link rel="icon">` stays in the HTML); an object `{ icon, color }` also sets the favicon, one way for tab and
  header. Boards without an icon get a letter tile in a fixed colour from the name.
- **Data:** `boards` is an array or `{ boards, categories }`. A string is a JSON file of the **same origin**, loaded on first open and cached; a load error
  shows a hint in the switcher. One shared JSON file per host group keeps the list in one place. Entries without `id`, `name` or `href`, with a duplicate
  `id` or with an unsafe address (only http, https, relative) are dropped (console hint); an unknown or missing category lands under “Other”; without
  `categories` the grid is flat. `normalizeBoards()` is the function behind it.
- **Use:** tiles are real links (middle click and Ctrl-click open a new tab). From 700 px a popover under the title (up to 70 vh, scrolls inside), below a
  bottom sheet. Enter/Space opens, arrow keys and Home/End move through the grid, Esc closes and returns focus to the title. A one-word tile name gets an
  ellipsis plus hint, several words wrap at word boundaries up to two lines. `boardSwitcher()`, `boardGrid()` and `boardIcon()` are exported for use
  outside `createApp`.
- **Checks:** `tests/boards.test.mjs`, overlay scenarios `board-switcher` and `detail-board-switcher`, tempo case `switcher-open`, mutant
  `switcher-without-current`.
