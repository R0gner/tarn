# Changelog

Format after [Keep a Changelog](https://keepachangelog.com/); versions follow [SemVer](https://semver.org/).
While the major version is 0, minor versions may change the API; every change is listed here.

## 0.34.0

Gaps found by the first views moved onto the kit (FUN-230, Heimkino board move; K7): a whole tile as a button, counters from a view's own data,
decimal sizes, names without spaces that break, a sheet's foot that wraps, a locked option with its reason, and `verify --board` for boards that move
view by view.

### Added
- **`card({ onClick, go, label, key, selected })`**: the whole card is one button – a tile of a thing that is more than one row (name, bar, trend, marks).
  A transparent button under the content takes the tap anywhere on the card, Enter and Space, and draws the focus ring around the card; the symbol of
  `go` sits top right (chevron for the detail); `label` names it (default: the title, else the content); `key`/`selected` as on `metricRow` (the shell
  marks the card whose detail is open: aria-current, the tint beside an inspector). Controls inside the card (a menu, a link) keep their own tap.
- **`count(ctx)`, `hidden(ctx)` and `entries(ctx)` see the view's own `source`** (merged with the app's, as `render` sees it) also while another view is
  shown; **`ViewDef.countEvery`** (ms) loads that source in the background while the view is not shown (first right after the start). A counter from the
  view's data needs no second source and no `app.setCount` any more.
- **`createApp({ bytes: 'decimal' })` / `setByteUnits('decimal')`**: `fmtBytes` counts 1000 (1 GB = 10⁹ B, as `df -H` and most command-line tools);
  default stays binary. `getByteUnits()`.
- **`segmented()` option `{ disabled, reason }`**: an option that exists but cannot be chosen now – muted, `aria-disabled` with the reason as its
  description; a tap changes nothing and shows the reason in the hint (also on hover and focus); the arrow keys and the swipe step over it.
- **`breakable(text)`** and the pure `softParts(text)`: break opportunities after `.`, `_`, `/`, `\` in words of more than 20 characters (a release,
  a file, a path); `metricRow({ wrapTitle })`, `mediaRow` titles and `facts` titles use it themselves. Copy, hint and accessible name keep the text.
- Gallery: `card({ onClick })` (a tile with bar, trend and marks; a card with a menu; selected), a release-name row and `breakable()` under *Rows and
  facts*, a locked segmented option under *Controls*, a sheet with three long buttons under *States and sheets*; *Data sources* counts its nodes from
  its own source (`count` + `countEvery`).
- verify: overlay scenarios `card-click`, `count-view-source`, `segmented-disabled`, `sheet-foot-wrap`; mutants `card-click-content-eats`,
  `card-click-no-ring`, `card-click-inner-dead`, `count-without-view-source`, `count-every-late`, `seg-disabled-selectable`, `seg-disabled-silent`,
  `seg-disabled-keys`, `sheet-foot-nowrap`, `row-title-unbreakable`. Tests: `tests/format.test.mjs` (decimal bytes, rounding into the next unit,
  softParts), `tests/contrast.test.mjs` (tag text on a selected row), `tests/board.test.mjs` (scenarios on a page with views).
- **`verify --board`: generic scenario `back`** – the first detail opened by a tap on its row or tile (`data-key`), else by its address; the browser's
  Back closes it and leaves the view where it was (address without `?open=`, the same navigation entry marked).
- Docs: components.md (card, segmented, wrapTitle/breakable, fmtBytes), shell.md (`bytes`, counters from the view's data), data.md, checks.md (board
  overlay scenarios, `views`), AGENTS.md (block table: a tile of a thing).

### Changed
- **`verify --board` on a board whose pages all list their `views`** (a board moving to the kit view by view checks only its new views): the generic
  overlay scenarios (sidebar, detail, back, sheet, menu) run on the first such page that has the shell (looked up in the browser), loaded without the
  hash of its path and started on the view it names (`/#/trackers`). Before: “overlay 0 scenarios”. The selftest's board control checks it (the
  sample copy as a views board runs them; a swallowed `popstate` makes `back` red). found by: board (Heimkino tracker page, FUN-229)
- `fmtBytes`: a value that rounds up to the next step is shown in it (1023.7 KB → “1 MB”, 99.97 GB → “100 GB”) instead of “1,024 KB”.
- Snapshots gallery and gallery-comfortable rewritten (intended): every view (the Data sources entry carries its counter), rows, cards, controls, states.

### Fixed
- Tag text in the light theme on a selected row (a category tag in the marked tile or row) was 4.38–4.47:1; the twelve `--tn-<hue>-text` tokens are
  0.005–0.01 darker in light, ≥ 4.5:1 there too. found by: verify contrast/tracker/– (board run, warning)
- A sheet's foot with several long buttons ran out of the sheet on a phone; the buttons now wrap onto rows that fill the width. found by: board (FUN-227)
- A wrapping row title without spaces (a release name) was cut off at the right instead of breaking; `.tn-clamp` and `.tn-facts-title` break such a
  word as a last resort, `breakable()` first after its dots. found by: board (FUN-227)
- verify `detail-current-row`: a thing listed twice in one view (a failing job that is also up next, on some days) was a false finding; every row of
  the open thing carries aria-current and no other. found by: verify overlay-behaviour/detail-current-row/–

## 0.33.0

Rating and switches with a name: stars to rate a thing and the switches of a thing's page – Watchlist, Seen, Favourite (FUN-228, Heimkino board move; K5).

### Added
- **`ratingField({ max, step, value, clearable, readOnly, showValue, label, onInput, onChange })`**: a row of stars (default 5 in half steps; `step: 1` whole stars). A tap sets the step under it (left half of a star = the half, right half = the whole star, rounded up, never 0), a drag along the stars shows the value under the finger or the pressed mouse and sets it on release, a mouse shows the stars under the pointer before the click; on touch the stars let vertical scrolling through. The same choice again changes nothing. The small × after the number clears (it keeps its place while there is no rating), Delete/Backspace too; keys: arrows one step, Page keys a whole star, Home/End. One slider (`role="slider"`, `aria-valuetext` “3.5 of 5 stars”); `readOnly` only shows (`role="img"`). `onChange` may return `false` or a promise that rejects: the old value comes back (saving failed), further input waits (`aria-busy`). Usable in `field()` (the label names the stars by `aria-labelledby`) and `form()` (`type: 'rating'`). Pure functions `ratingScale`, `ratingValue`, `ratingAt`, `ratingStep`, `ratingIcons` in `js/inputs-data.js` (`ratingValue`, `ratingIcons` exported).
- **`toggleButton({ icon, label, iconPressed, iconMixed, pressed, onToggle, disabled })`**: a switch with its name below the symbol. `pressed` `true`, `false` or `'mixed'` (partly on, e.g. a season half seen; a tap turns it on). On is the accent (the symbol in the accent on its tint, as a chosen pill; no colours per switch); `iconPressed` shows it in the symbol too. Saving and roll-back as `iconButton({ onToggle })`; `el.setPressed(v)` sets the state without `onToggle`, `el.pressed` reads it.
- **Icons** `star`, `star-half`, `star-filled`, `heart`, `heart-filled` (Lucide 1.70.0). `tools/icons.mjs`: a manifest entry may be a list of layers `[{ lucide, fill? }]`; a filled layer is drawn in the current colour (Lucide has outlines only), `icons/SOURCES.md` lists every layer. `favicon()` and `tools/brand.mjs` give the glyph its colour as `currentColor`, so a filled symbol is filled in the accent.
- Tokens `--tn-rating-star` (24 px, touch 32, comfortable 48), `--tn-togglebtn-w` (72 px, comfortable 96), `--tn-sz-32`; texts `rating.label`, `rating.none`, `rating.value`, `rating.clear`, `rating.clearOf` (en, de, es, fr).
- Gallery: `toggleButton()` in all states and a row of a thing's switches (saving works, saving fails) under *Buttons and status*; `ratingField()` in all states (empty, half, whole stars, required, disabled, read only, saving fails) under *Inputs*.
- verify: overlay scenarios `rating-field` and `toggle-button` (every input read back: stars, number, the board's `onChange`; name, state, symbol); mutants `rating-drag-dead`, `rating-no-rollback`, `rating-scroll-trapped`, `togglebtn-no-rollback`, `togglebtn-unlabelled`. Tests in `tests/inputs.test.mjs`, `tests/icons.test.mjs`, `tests/favicon.test.mjs`.
- Docs: inputs-and-actions.md “Rating” and “Switches with a name”, components.md (primitives), design.md (tokens), getting-started.md, checks.md, AGENTS.md (block table).

### Changed
- `field()` names a control that is not a form element (the stars) through `aria-labelledby`; a click on the label focuses it.
- Snapshots gallery and gallery-comfortable (foundations: five new icons; buttons: toggleButton; inputs: ratingField) rewritten (intended).

### Fixed
- ratingField on a comfortable phone: five 48 px stars, the number and the × were 10 px wider than the card; a star now shrinks a little where the row has no room (the slider keeps its 48 px height). found by: verify overflow/gallery-comfortable inputs/–

## 0.32.0

Paths and subpages: addresses such as `#/hosts/nas-b` and pages of one thing that lie on top of the page they were opened from (FUN-225, Heimkino board move; K3).

### Added
- **`createApp({ paths })`**: addresses with paths, `[{ path: 'catalog/item/:id', view: 'item', params? }]`. A segment `:name` takes one value (`:open` is the detail), `params` are fixed values the path stands for. The same rules read and **write** the address: `app.go('item', { params: { id: 42 } })` → `#/catalog/item/42`; the navigation, the Back levels and a deep link `#/jobs?open=157` are written as the path (`#/jobs/157`); `#/view?open=` keeps working. A pattern that cannot work throws in `createApp()`. Pure functions `compilePaths`, `matchPath`, `pathFor` in `js/router.js`; `parseHash`/`buildHash` take the rules as a third argument.
- **`createApp({ redirect })`**: `(hash) => newHash | null`, the board's old addresses, asked before every hash from outside is read (typed, linked, from a notification); the address bar shows the new one.
- **Subpages: `ViewDef.sub: true`** (+ `parent`): the page of one thing that is too big for a detail. It lies one level above the page it was opened from – a view, a view with its detail open, another subpage: that page's navigation entry stays marked (a subpage is never an entry), the toolbar shows the subpage's `title(ctx)` and an arrow Back in front of it (on the phone in place of the burger), and Back – the browser's, the phone's or the toolbar's – returns to the page below **where it was left** (scroll position, open detail). Opened directly it stands on `parent` (a view or a function of `ctx`; default the default view), asked again when data arrives while nothing was opened from it. Another thing of the same subpage (another path) stacks, a page already in the stack is returned to (never twice), a query parameter replaces. Its own detail and sheets sit on it as layers. With `back: 'history'` and `router: 'board'` the navigation marks `parent` or the new `app.show(view, { origin })`.
- Pure level functions `subStackFor`, `originOf`, `pageBack` in `js/levels.js`; `stackFor` takes the shell's hash functions.
- **`go: 'sub'`**: a row, tile, table or button that opens a subpage shows the arrow (`GO_ICONS.sub` = `arrow-right`; `metricRow`, `statTile`, `table`, `button`, the `mediaRail` title); `mediaRow` and `mediaCard` carry `data-go="sub"` without a symbol, like their detail case. `goOf(go)` names the value an element stands for.
- Icons `arrow-left`, `arrow-right` (Lucide 1.70.0); text `shell.back` (en, de, es, fr).
- Sample board: a host is a subpage (`#/hosts/<id>`, parent Hosts; its jobs open their detail on it); host problem rows of the overview and the storage tile lead there (`go: 'sub'`); a job's detail has a path (`#/jobs/<id>`); an old address `#/servers/…` is redirected. Gallery rows: “opens a subpage” and a button with `go: 'sub'`.
- verify: overlay scenarios `back-sub`, `sub-back-button`, `sub-deeplink`, `path-deeplink`, `back-unstamped`; the `go-symbol` rule knows `'sub'`; mutants `sub-forgets-origin`, `sub-nav-unmarked`, `sub-scroll-lost`, `sub-back-button-dead`, `paths-not-built`, `redirect-ignored`, `push-unstamped`, `go-sub-chevron`; tests `tests/router.test.mjs`, subpage cases in `tests/levels.test.mjs`.
- Docs: shell.md “Paths”, “Subpages”, Back levels with a measured table for subpages and paths; components.md “Where a tap leads”; checks.md; AGENTS.md (principle 2, block table).

### Changed
- Sample board: the host detail is gone (a host is a page now); verify's board states `hosts?open=nas-b` and `overview?open=nas-b` are replaced by `hosts/nas-b` and `hosts/app-2?open=db-dump`. The scenario `detail-in-place` accepts the owning view's path (`#/jobs/<id>`) as well as `?open=`; mutants `view-change-pushes`, `go-view-chevron` and `row-leaves-view` follow the changed source.
- Snapshots gallery, gallery-de and gallery-comfortable (foundations: two new icons; rows: the new go states) and the new board states rewritten (intended).

### Fixed
- Back by levels: a page that loads with a user activation already (opened by a tap elsewhere, by a test driver) pushed its missing entries at once, before it had stamped its own entry; Back onto that entry was taken for a foreign one and stayed where it was. The entry is stamped before the first push. found by: review (measuring the subpage Back table; scenario `back-unstamped` and mutant `push-unstamped` added)

## 0.31.0

Density per view: one board, two densities – a view can be comfortable while the frame and the other views stay compact (FUN-226, Heimkino board move; K4).

### Added
- **`ViewDef.density: 'comfortable'`**: the view's content, its detail (inspector, panel, bottom sheet) and everything that opens from it get the comfortable values (type 17 px, rows 56 px, every control ≥ 48 px); sidebar, toolbar and the frame's own sheets (settings, notifications, About, board switcher) stay as the page. The page's choice always wins: a comfortable page stays comfortable everywhere, a view can only become more comfortable. Docs: shell.md “Density per view”, design.md “Density”.
- **Overlays take the density of what they open from**: `showOverlay(el, host, from)` and `openSheet({ from })` – a menu, hint, data card, info popover, filter popover or combobox list from a comfortable view is comfortable, the toolbar's sources pop-up compact; toast, sheets, `confirm` and the image viewer without such an element take the shown view's density. `js/density.js`: `setViewDensity`, `viewDensity`, `densityFrom`, `scopeDensity` (kit-internal; boards use `ViewDef.density`).
- `css/tokens.css`: the comfortable block also applies to a container; the container sets again what the page computed on `:root`/`<body>` (body type, page edge, phone edge) and keeps the frame's toolbar height, sidebar and inspector width (sticky offsets inside the view stay under the real toolbar).
- Tokens `--tn-target-min` (0 compact, 48 px comfortable: the least own box of a part drawn small on purpose) and `--tn-media-w`/`--tn-media-w-wide` (150/260 px compact, 180/320 px comfortable).
- Gallery view “Density per view” (`density: 'comfortable'` in the compact gallery): wide table head with chosen filters, table, row toggles, cards, menu, toast, confirm, hint, segmented, toggle; the detail of a row.
- verify: `touch48` also inside a comfortable container of a compact page (only its controls); overlay scenario `density-view` (menu, toast and detail of the view comfortable; sidebar and sources pop-up compact; sticky offsets use the frame's toolbar; the search icon leaves the text free; the next view compact again); mutants `density-overlay-unscoped`, `density-view-unscoped`, `density-frame-toolbar`, `search-icon-over-text`, `density-view-small-targets`, `comfortable-target-min-lost`. `gallery-comfortable` also checks the views cards, rows, media, table, actions, feedback, states and viewtabs.
- lint rule `density` also for JS: code never sets or reads `data-density` (only `js/density.js` and `js/theme-init.js`). Tests in `tests/density.test.mjs`, `tests/lint.test.mjs`.

### Fixed
- Comfortable density: chips (34 px), the sort buttons of a column head (31 px), a toggle in a table row and the action on a media card (28 px) and the title link of a media row (20 px) stay below 48 px; now `max(<compact size>, --tn-target-min)`, compact unchanged. found by: board (FUN-223, measured in the comfortable density); verify touch48/table,media/comfortable-target-min-lost
- Search field (filter bar, wide table head): the text started at a fixed 30 px while the icon grows with the density – in comfortable the icon covered the placeholder; the padding now follows the icon's edge, size and a gap (30 px compact as before, 40 comfortable). found by: board (FUN-223); verify overlay-behaviour/density-view/search-icon-over-text
- Table in list mode: the title kept the table column's 10em floor (170 px in comfortable type) and ran under the right-aligned value on a narrow phone; in the list the grid gives it the room. found by: verify overlap/table,density/–
- Media cards in the comfortable density: three cover columns at 390 px left 94 px per title at 17 px bold, a long word was cut without “…”; cards are wider (two columns on a phone), a word wider than the card breaks instead of being cut, the text of a round card without picture stays inside the circle (inset 15 %, at most the page spacing). found by: verify clip,wordbreak/media/–

### Changed
- Snapshots gallery, gallery-de and gallery-comfortable rewritten: the new navigation entry “Density per view” moves every view's sidebar; new snapshots for the new view and for the views gallery-comfortable now checks (intended).

## 0.30.0

Cards with pictures: a cover card, a grid that grows while scrolling and a sideways row (FUN-224, Heimkino board move; K2).

### Added
- **`mediaCard({ image, ratio, round, title, lines, badge, corner, action, onClick, go, key, selected, label, titleLines })`**: one thing upright – the picture in a fixed aspect ratio (`'2:3'` cover, `'16:9'`, `'1:1'`, `round`), title (2 lines, then “…”) and the board's lines below. On the picture only the kit's marks: `badge` top left, `corner` bottom left (both on the media veil, the tone's text on it) and one `action` top right (its “on” is the accent). No picture or a broken one: the calm surface with the title. The whole card is the button; `go: 'view'` shows the link symbol. `MEDIA_RATIOS`.
- **`mediaGrid(items, card, { min, key, id, load, more, step, empty, label })`**: cards in columns of at least `min` px (150, 16:9 260; a phone 64 %: three covers at 390 px); never cut – 24 cards per step while scrolling, `load`/`more` like `growList`, `id` keeps the drawn cards across redraws; arrow keys by column, Home/End. Meant under the same `tableHead` as a table (layout switch grid/table, 0.28).
- **`mediaRail(items, card, { title, count, info, onTitle, go, label, width, bleed, empty })`**: a titled row that scrolls sideways with snap; arrow buttons beside the title with a mouse (disabled at an end, gone when everything fits), none on touch; Left/Right/Home/End; never scrolls vertically; `bleed` reaches the phone's screen edges at page level. Its pictures get their source only within half a row width of the visible part (the browser's own lazy loading fetched about two screens of a row at once).
- Texts `media.rail`, `media.prev`, `media.next` (en, de, es, fr).
- Gallery view “Cards with pictures”: every card state (badge, corner, action on/off, selected, hover, pressed, no picture, broken picture, long title, `go: 'view'`, display only), the three ratios and round, the grid under the wide table head with a layout switch to a table (`?cards=1000`: a thousand books), grid states (16:9, loaded by the board, empty), rows (page-level bleed, 16:9 with arrows, round portraits, a row that fits, an empty row). Pictures: eight book covers `gallery/img/book-*.svg`.
- verify: overlay scenarios `media-grid` and `media-rail`; mutants `media-grid-draws-all`, `media-image-jumps`, `media-grid-keys`, `media-rail-loads-all`, `media-rail-scrolls-vertically`, `rail-bleed-too-far`, `rail-bleed-desktop`. The `prose` rule counts a media card as a row (120 characters); the bleed allowance of `card({ bleed })` holds for `mediaRail({ bleed })` as well (page edge, phone only). Tempo case `media-filter-1000`. `tests/media.test.mjs`.
- Docs: components.md “Cards with pictures”, AGENTS.md block table, checks.md.

### Changed
- `growList()` runs on an engine shared with `mediaGrid()` (`growInto(box, …)` in `js/growlist.js`); its behaviour is unchanged.
- Snapshots gallery, gallery-de and gallery-comfortable rewritten: the new navigation entry “Cards with pictures” moves every view's sidebar; the new view has new snapshots.

## 0.29.0

The frame for a board that moves onto the kit view by view (Heimkino board, FUN-220): an icon rail, an About entry, a choice of messages, the board's own router.

### Added
- **Icon rail: `createApp({ rail: true })`.** On a desktop the folded sidebar stays as a rail of icons instead of disappearing. Every icon – navigation, foot entries, board icon – keeps its place to the pixel in both states: entries sit at the same left inset, a group heading keeps one line and its height and turns into a thin line (the board this came from moved its icons whenever headings came and went). Folded, labels fade out, every entry names itself in the hint, a counter sits on the icon's corner, a tap on an icon navigates. Phone and tablet keep the drawer. Docs: shell.md “Icon rail”; gallery has `rail: true` and a demo in “Shell and boards”; verify scenario `sidebar-rail`, mutants `rail-heading-grows`, `rail-hidden`. found by: board (Max, 07.12., FUN-217)
- **Counters on the rail:** a counter sits on the icon's corner; one or two digits fit beside the icon, three characters and more (a text such as "240 GB") become a dot in its tone, the hint names it ("Torrents · 240 GB"). The `sidebar-rail` scenario sets a number and a text counter and checks that nothing sticks out of the rail, mutant `rail-long-counter`. found by: board (FUN-220, Torrents counter "240 GB" cut off on the rail)
- **Motion when the rail folds** (default with `rail`, `rail: { motion: false }` turns it off): the columns change at once, the content slides from its old place (Web Animations, transform only, `--tn-t-open`/`--tn-t-close`), labels fade (opacity). Reduced motion: none. found by: board (Max, 07.12.)
- **About entry: `createApp({ about: { text, version, links } })`.** An entry “About” (info icon) in the sidebar foot, order Settings · Notifications · About · Install; a sheet with the board's purpose, its version, the kit's version (always) and link rows (`#/view` closes the sheet and shows the view, http(s) opens a new tab). `about` may be a function. Texts `shell.about*` in de/en/es/fr. verify scenario `about`, mutant `about-without-kit`. found by: board (Max, 07.12.)
- **Which messages: `notifications({ api, events: [{ id, label, default? }] })`.** While notifications are on, the sheet shows one switch per kind of message; the subscription carries the chosen ids, a switch sends `POST <api>/events { endpoint, events }` (a failure puts it back and says so), the status answer may name the server's choice (`{ known, events }`). Texts `notif.events`, `notif.msg.eventsFailed`; gallery states “on, which messages” and “choice not saved”; mock backend knows `events`; `tests/notifications.test.mjs`; the `notifications` scenario checks the switches and the server call, mutant `notif-events-not-sent`. found by: board (Max, 07.12., push events instead of one switch)
- **The board's own router: `createApp({ router: 'board' })` + `app.show(view, { params, open })`.** The shell neither reads nor writes the URL; the board's router decides what is shown (nav mark, title, content, detail). For a board that keeps its deep links and sub-pages while its views move onto the kit one by one. docs/shell.md “Own router (migration)”. found by: board (FUN-220)
- `views[].hidden` may be a function of the data: an entry that only shows while it has something (a problems view). found by: board (FUN-220, “Überzählig”)
- A view whose `render()` returns the node it returned before keeps it in place: no re-insert, so inner scroll positions, frames and focus survive a redraw. found by: board (FUN-220)
- `tooltip(el, text)` takes a function for `text`, asked when the hint shows (`null`: no hint).
- Icons `compass`, `map`, `library` (library-big), `flask` (flask-conical), `arrow-down-up`, `radio-tower`, `bot`, `list-checks` (Lucide 1.70.0).

## 0.28.0

The table head with its filters visible on a wide screen, and a layout switch (FUN-223, Heimkino board: Library, Torrents, Catalogue, Jobs).

### Added
- **`tableHead({ search: 'field', filtersShown: 'auto', layout })`, the wide head.** Where the line has room (the head's own measured width, not a
  breakpoint): the search field on the left, the filters as buttons in the line, sort, layout switch and count on the right. A yes/no filter is a toggle;
  every other type opens a popover under its button with the control of the filter sheet (`options` a list with ticks, several at once, a search above
  8 values or with `combo`; `range` the slider; `time` the presets; `tri` the segment; checkboxes placed `into` it and `checks` below; “Clear”). The
  popover is a kit overlay (above sheets); Escape, a tap outside, Tab out of it and a width change close it, the focus goes back to its button. An active
  button names its choice (one value) or counts it (several); the chips line and the filter icon are left out. Where the line has no room the head is
  the phone line of 0.20 (count, sort, search icon, filter icon with the sheet of all filters, chips). The measurement leaves out the values of active
  filters (they shorten with “…”), so a choice never flips the head, only a width change does; `tn-thead-mode` (detail `{ wide }`) and `head.isWide()`.
- **`layout: { value, options: [{ value, icon, label }], onChange }`**: an icon switch between layouts of the same rows (a grid and a table) in the same
  head, `head.getLayout()`, `head.setLayout(v)`. With a table and a layout switch the sort button stays while the table is not on the page (no column
  headers to sort by).
- Without the new options nothing changes (`filtersShown` defaults to `'sheet'`, `search` to the icon).
- Gallery (Table and filter): “Wide head” with all five filter types and a grid/table switch, two filters with choices made, the same head in a narrow
  box. Text `thead.layout` (de, en, es, fr). Docs: components.md “The wide head”, inputs-and-actions.md, AGENTS.md (choosing building blocks).
- verify: overlay scenarios `thead-wide` (desktop: field left, count right, popover on top with the focus inside, a value filters at once and is named or
  counted on the button, Escape gives the focus back, toggle, slider, Clear, search field, grid and back, narrow box = phone line, no flip on a choice) and
  `thead-narrow` (phone: sheet with all five filters, chip); mutants `thead-fpop-dead`, `thead-layout-dead`. Pure parts with tests: `headNeed`
  (js/table-data.js), `topDefs` (js/filters-data.js).

### Changed
- The filter sheet's controls are built by `filterControls(defs, state, emit)` (js/filterbar.js, internal), shared by the sheet and the head's filter
  buttons; the sheet itself is unchanged.
- Snapshots gallery and gallery-de, view table (phone, desktop, open detail): the new section “Wide head” below “A list with a sort”; everything else
  only moves down.

## 0.27.0

A chat component (TN-25; first user: the Homelab Board, HL-60).

### Added
- **`createChat({ send, maxlength, staleAfterSec, onDraft })`**: a conversation with an agent or service in a board. Message list (the other side as Markdown, own messages as text, time, send state “Sending … / Sent / Not picked up yet / Not sent + Send again”), “Working …” state, error messages, input with Send button (Ctrl/Cmd+Enter), `chat.setMessages(list, { working })`, `chat.setDraft(text)`. The transport is the board's (callbacks only), the kit knows nothing about the other side. Own copy of a sent message is replaced by the board's copy with the same `id`. Data shape and API leave room for loading older messages and per-message actions (not built). Icon `send`; texts `chat.*` in de/en/es/fr; gallery view “Chat” (history, working, failed + error message, empty, text set from outside, live simulation); docs/components.md “Chat”; `tests/chat.test.mjs`; verify scenario `chat` (typing, send, working, reply, draft from outside), mutants `chat-send-keeps-draft`, `chat-own-message-late`. found by: board (Max, 03.12.)
- The chat history is at most 45 dvh high (35 dvh with touch, new token `--tn-sz-35dvh`), so the input and “Send” stay in the first screen next to a tab bar and a banner. found by: board UI check (Homelab Board chat, 03.12.)
- Verify rule `prose` does not count the text of a chat (`.tn-chat-log`): messages are data, not explanations (own messages are plain text and counted before). found by: board verify (Homelab Board chat, 03.12.)
- Animation inventory knows the spinner token: `--tn-t-loop-spin` (900 ms) counts as a token for endless animations of a static view (the chat's “Working …” spinner; before, only the skeleton and the indeterminate bar were known). found by: board verify (Homelab Board chat, 03.12.)

## 0.26.2

A nested section keeps the section gap too (Markt-Scout, round 16b).

### Fixed
- **A section inside a section or fold has 16 px above its heading, not 8 px.** 0.26.1 set the margin of `.tn-section` to 0 inside `.tn-section` and `.tn-section-fold` and relied on the parent's gap, which is only `--tn-s2` (8 px) there: in the Markt-Scout, “Zahlen” and “Pausiert” (a folding section after a card inside a section) sat 8 px under the card. Now a nested section after other content adds `--tn-s4` − `--tn-s2` (8 px) on top of the parent gap = 16 px; in `.tn-stack`, `.tn-content` and `.tn-cols` (gap 16 px) nothing is added, no double gap.
  verify: gallery case in cards (`section({ fold })`: card, then a folding section inside a section), mutant `section-gap-nested`. found by: Markt-Scout verify (section-gap)

## 0.26.1

A section heading no longer sticks to the block above it (Homelab Board, round 16).

### Fixed
- **A section that follows other content has a gap above its heading.** `.tn-section` had no outer spacing: only grid parents (`stack()`, the view content) put a gap between sections, so in a plain wrapper div (the Update-Manager's findings list: “Zu prüfen”, “Zielversion installiert”, “Zurückgestellt”, “Erledigt” + its “Anzeigen” button) every heading sat 0 px under the table above. Now `* + .tn-section { margin-block-start: var(--tn-s4) }` (16 px, compact; the heading to its own list stays at `--tn-s2` 8 px), and 0 inside `.tn-stack`, `.tn-content`, `.tn-cols`, `.tn-section` and `.tn-section-fold` (their own gap applies, no doubling); none above the first section. Board: 0 → 16 px.
  verify: new geometry rule `section-gap` (a section under other content has more room above its heading than between heading and content), mutant `section-gap-zero`. found by: board (Max, 30.11., Update-Manager desktop dark)

## 0.26.0

Settings as a normal sidebar entry (Homelab Board, round 15).

### Changed
- **The settings entry is a normal entry, not a gear button.** Since 0.24 it was an icon button on the right of the install entry; now it is an entry like Notifications and Install: icon + label “Settings” / “Einstellungen”, same row style, height and hover/focus (`.tn-settings-entry`, was `.tn-settings-btn`; the `.tn-sidebar-row` wrapper is gone). Order in the sidebar foot, top to bottom: Settings · Notifications · Install; the last two drop out where a board does not use them or the app is installed, settings is always there. The phone's drawer shows the same entry in the same place. What it opens (the settings sheet) and its accessible name are unchanged; the sidebar has no icon rail (closed = hidden), so there is no icon-only form. verify scenario `settings` checks the entry (icon + label, first in the foot, same height as its siblings, full row, no old gear button), mutant `settings-gear-button` puts it back as a button after the install entry; mutants `toolbar-crowded` and `settings-in-toolbar` follow the new class. Docs: shell.md, guideline rule 16, gallery “Settings: a sidebar entry”. found by: board (Max, 30.11.)

## 0.25.2

The last two contrast warnings of the board check and a missing mouse hit area (Homelab Board, round 14).

### Fixed
- **Sidebar counters of every tone have an opaque surface.** `.tn-nav-item .tn-badge-pending` was the only status tone without one: in the light sidebar the purple counter sat on the page tint (4.25:1, ok/warn/bad/info were fine since 0.25.1).
  tests/contrast.test.mjs (every tone has the nav surface). found by: board (`web/verify/run.sh`, contrast warning 1/2)
- **Small text on a selected row (dark) reaches 4.5:1.** The selected tint (white 6.5 %) lies over the card and lowers the contrast of what sits on it: `--tn-text-3` dark `0.64` → `0.67` (4.15 → 4.67 on a selected card row),
  dark status texts ok `0.70` → `0.715`, bad `0.725` → `0.74`, info `0.695` → `0.72`, pending `0.71` → `0.73` (ok/bad/info/pending 4.2–4.5 → ≥ 4.5 on page and card; warn was above). Light is unchanged (≥ 4.6 on a selected card row).
  tests/contrast.test.mjs: new surface "selected row" (card; dark also page) for badges and muted text; red with the old tokens. found by: board (contrast warning 2/2, desktop containers?open=wiki, dark); also seen in the Markt-Scout
- **The normal segmented switch got the 24 px mouse hit area as well.** 0.25.1 gave it only to `.tn-seg-sm`; the tabs of the board (“Befunde”, “Läufe”, “systemd-Timer”, “Crontab”, plain `.tn-seg`, drawn 22 px) had none.
  `.tn-seg-btn::before` under `not (pointer: coarse)`, no visual change; test in tests/contrast.test.mjs. found by: board (ui-probe audit, desktop, round 14 sweep)

## 0.25.1

Small text stronger, German days as "Tg.", and Tarn's compact tap-target size written down as a rule (Homelab Board, round 13).

### Changed
- **German days read "Tg."** (`unit.d`: "2 T 7 Std." → "2 Tg. 7 Std."; the filter pills "7 T." / "30 T." → "7 Tg." / "30 Tg."). The other languages keep their units (en/es "d", fr "j").
  tests/format.test.mjs, tests/i18n.test.mjs; snapshots rewritten (intended, gallery-de table phone and desktop: the unit is 12 px wider, the following column moves 4 px). found by: review (owner decision 29.11.)
- **Small text reaches 4.5:1 in both themes – tokens only, no per-component change.** Measured on the gallery and the sample board (light/dark, desktop) before → after:
  status badges light 4.09–4.10 (ok, warn, bad) → ≥ 4.6, info 4.33 → ≥ 4.6; dark bad 3.79–3.86 → 4.56, info 4.03 → 4.57, pending 3.81–4.16 → 4.62 (`--tn-*-text`);
  sidebar group labels and every muted dark text (`--tn-text-3`: group labels, tab counts, log time, section counts, tooltips) dark 3.6–4.0 → 4.6–5.5 (`oklch(0.56)` → `0.64`), light text-3 on the sunken page 4.0 → 4.6 (`0.55` → `0.52`);
  neutral badge in an active sidebar item light 4.06–4.10 → 4.62 (`--tn-text-2` `0.50` → `0.47`);
  filter count and primary button (white on `--tn-primary`) dark 3.14 → 4.53 (`oklch(0.57 0.17 256)`, no longer the accent; light stays 5.37);
  tag text light 3.8–4.1 off the card (page, zebra) → ≥ 4.55 (twelve `--tn-*-text` darker by 0.03–0.04 L). Dark tags, ok/warn badges in dark and the comfortable (high contrast) values are unchanged.
  New tests/contrast.test.mjs computes all of this from the tokens (five tests, red on 0.25.0). docs/design.md "Contrast". found by: board (UI check 24.11./29.11., audit contrast hints); tests/contrast.test.mjs
- **Tarn's own touch minimum is 32 px (24 px with a mouse), written down.** Guideline rule 17 (docs/dashboard-guidelines.md), AGENTS.md principle 9, docs/design.md "Compact on purpose": below the 44/48 px recommendation on purpose, for density;
  the kit's controls (segmented switch 34 px, sort/filter buttons 36 px on touch) stay as they are. verify `touch` (geometry) took 40 px: now `minTouch` 32 (hit area incl. touch extension, touch sizes); `touch48` of the comfortable density is unchanged.
  With a mouse the small segmented switch (drawn 22 px high) got an invisible hit area of 24 px (`.tn-seg-sm .tn-seg-btn::before`, `not (pointer: coarse)`), so the 24 px rule holds without a visible change; the ui-probe audit (desktop) no longer reports the view tabs and range switches.
  Mutant `touch-target-below-32` (gallery buttons, phone). found by: review (owner decision 29.11.); the 22 px switch by: board (ui-probe audit, desktop 24 px)

## 0.25.0

A phone row that opens a detail says so also beside its own toggle (Homelab Board, round 12b).

### Changed
- **A row with measurements and a toggle keeps its chevron.** In list mode a table with `mobile: 'metric'` columns hid the chevron (“the row is the
  button”), so a phone row of host services with the watch eye did not show that a tap opens its detail. With `onRow` the row now shows the chevron
  at the far right and the toggle (`mobile: 'action'`) left of it, in the title line; a row that leads into another view keeps its link symbol there
  as before. On touch the chevron stands 8 px further from the toggle (gap `--tn-s5`): the toggle's 44 px target reaches 8 px past its edge, and the
  strip right of it is 40 px for a tap on the row (measured at 360 px: toggle target 263–307, chevron strip 307–347, title 214 px). Guideline rule 15 (docs/dashboard-guidelines.md), docs/components.md. verify `go-symbol`: a list row with `data-go="detail"` and no
  visible chevron is a finding; mutant `metric-row-no-chevron` (gallery table, phone). found by: board (UI check 24.11.: Dienste rows on the phone)

### Fixed
- **A mouse click on a row's icon toggle opened the row as well.** `iconButton({ iconPressed, onToggle })` swaps its icon on click, so the clicked svg
  was out of the button before the click reached the row, `closest('button')` found nothing and the row opened its detail (desktop; a touch tap lands on
  the button's 44 px target and was fine). The row now reads the event's `composedPath()` (`opensRow(target, row, path)`, tests/table.test.mjs). verify
  scenario `row-toggle-click` (gallery, desktop), mutant `row-toggle-opens-row`. found by: board (UI validator 29.11., desktop Host-Dienste)

## 0.24.1

Tooling only (the kit's js/ and css/ are unchanged): two flaky spots of the check runner fixed, and the sleeps stage 3 (branch ci3) taken over.

### Tooling
- **verify overlay `image-zoom` (phone) no longer flakes.** Two causes, found by slowing the page's CPU (`Emulation.setCPUThrottlingRate` 25×: 4–6 of 10 runs red,
  0 of 10 after the fix; the same runs unthrottled were green, which is why it showed up only under load). 1: the wait for the image "to come to rest" kept its
  counter in the page between calls, so a call right after a release could return at once on the count of the call before, before the first frame of a
  glide (a script-driven glide is not in `getAnimations`); it is now judged per animation frame, from a fresh start on each call, in three frames in a
  row. 2: the fling gesture itself depended on the pauses this process sent between its touch events: past `FLING_IDLE` (40 ms) the release counted as a
  resting finger and there was no glide ("stops where the finger lifts, no glide"). The fast drag and the double tap (touch) now carry exact CDP
  timestamps. found by: verify (stage 2 follow-up, 1 of 5 single runs red under load, 24.11.2026)
- **A script error inside an overlay scenario names the scenario.** "measurement aborted – Cannot read properties of null (reading 's')" came from
  `image-zoom` reading the viewer's state after something had closed it (a late single tap after a double tap that missed its window): an unguarded
  `(await st()).s`. In `image-zoom` the state is now read through `st()`, which reports a gone viewer as an `overlay-missing` finding; every other script
  error in a scenario aborts as before, but with "overlay scenario <id> (<size>, open|assert): …" (`scenarioError`, tests/verify-overlay-errors.test.mjs).
  found by: a full run on 0.17.1 (aborted once, green on the retry)
- Branch ci3 merged: `segmented-swipe` and `form-submit` wait for conditions instead of fixed pauses (docs/ci-speed.md "Sleeps replaced").

## 0.24.0

Settings out of the toolbar (Homelab Board, round 12): theme, density and language are rarely changed, so they no longer take room in the toolbar on
any screen.

### Changed
- **Settings live at the bottom right of the sidebar.** The one settings entry (theme, density, language in one sheet) moved from the phone toolbar
  into the sidebar foot, on the right of the install entry; on the phone it is in the drawer (a tap closes the drawer and opens the sheet). From 600 px
  the three toolbar buttons (theme cycle, density, language menu) are gone too: the same sheet on every width. The toolbar keeps the title, the
  freshness text, the search icon and what the view brings; a board's own action still goes in with `toolbarExtra` (unchanged API). The phone title
  gets the room of one more button. Catalog keys `shell.themeSystem|Light|Dark|Switch`, `shell.densityCompact|Comfortable|Switch` removed (no
  longer shown). Guideline rule 16 (docs/dashboard-guidelines.md): the toolbar holds what the view needs now. verify scenario `settings` (was
  `settings-phone`: phone and desktop, the entry in the sidebar foot at the bottom right, the drawer closed behind the sheet), mutant
  `settings-in-toolbar`; mutant `toolbar-crowded` puts three buttons back into the phone toolbar itself; scenario `edge-scrollbar` adds a board's own
  menu and hint button at the toolbar's right edge (the kit has none there now). found by: board (Max, 29.11.)

### Added
- Gallery: “Tabs in a view” (Shell · App frame) – a tab bar as a direct part of the view with a bleed list in its pane, so geometry checks it on every
  size (the sideways bleed of 0.18.0 was found only by the Homelab Board check). Snapshots: new `gallery/viewtabs__phone|desktop`.

## 0.23.0

A board's watchlist in a swipe pane (Markt-Scout board, round 2): its page-level lists reach the screen edges also inside `segmented({ pane, swipe })`,
and a list that is not a table gets the table head's sort.

### Added
- **`tableHead({ sort })`: sort a list without a table.** `sort: { options: [{ key, label, short?, align?, firstDir? }], value: { key, dir }, onChange }` gives a
  head without `table` the same sort button and sheet as a table's (a tap sorts by the option in its first direction and closes the sheet, a tap on the
  current one turns it); the board sorts its rows in `onChange` (`sortRows`). The button stays on every width. New method `getSort()`. Before this a board
  with a list of `mediaRow`s (or several groups below one head) had no sort in the kit's pattern. Gallery: Table and filter, “A list with a sort”.
  verify scenario `thead-list-sort` (phone), mutant `thead-list-sort-dead`.

### Fixed
- **A bleed card inside a swipe pane was cut off by the page edge.** `segmented({ pane, swipe: true })` clips its pane sideways (the neighbour slides in
  beside it), so a `card({ bleed: true })` in it ended 12 px short of both screen edges on a phone. A swipe pane that holds a bleed card now reaches the
  screen edges itself and keeps its content where it was (padding of the page edge); the geometry probe allows it the page edge like a bleed card.
  verify scenario `segpane-bleed` (phone), mutants `segpane-clips-bleed` and `segpane-bleed-too-far`. found by: board (Markt-Scout, round 1: its own
  workaround in board.css plus a verify exception)

### Tooling
- Mutant `thead-sort-no-flip` patches the head's shared `setSort` (table or list) instead of the table call.

## 0.22.0

The top of a detail answers the question first (Heimkino board, a torrent's detail, FUN-151 round 5): a download shows how long it still takes and when
it is done, with the forecast in its chart; a seeding torrent its rate, ratio and the time its hold still runs – instead of a table where the time left
stood in the middle and the tracker and area were written twice.

### Added
- **`keyFigures({ lead, items, label })`** (components): the answer at the top of a detail, without boxes or taps. `lead` = one value in large type over
  the whole width with a quiet sub line (“14 h 50 min left” / “done tomorrow 12:18, at Ø 412 KB/s over the last hour”), `items` = up to four figures side
  by side (label, value, sub, `tone` colours the value); in one row, also on a phone (no container query: the first draft had one, and in a box that sizes to its content – a gallery state – the block collapsed to one letter per line; found by: verify overflow/gallery cards/–). An item without a value is left out
  (pure part `keyFigureItems`, `tests/tiles.test.mjs`); a value is never cut with “…”, it wraps. Gallery: Components → Cards and tiles “keyFigures()”, and
  Overlays “A detail with chips and key figures” (key figures, progress, chart with a forecast from now to the end, facts).
- **Sheet and detail `sub` as a node**: `openSheet({ sub: tags(statusDot('info', { label }), tag(…)) })` and a view's `detail()` → `{ sub }` (sheet and
  inspector) take a node – the thing's chips under its title, the same as in its list row; a text works as before.
- **`table` column `whenSorted: true`**: a column the list row does not show (`mobile: 'hide'`, or `hidden` with a `render`) appears labelled in the row
  while the list is sorted by it – at the end of the chips line, right-aligned, so it costs no line while it fits (a list without chips: first in the sub
  line). Pure part `sortedShown` (`tests/table.test.mjs`). Gallery: Table and filter, “sorted by size”.

### Changed
- Detail layout (AGENTS.md rule 3, docs/components.md): what matters now (`keyFigures()` with its chart) comes before the facts.

## 0.21.0

The row of a thing in a phone list reads at a glance (Heimkino board, torrent list, FUN-151 round 4): measurements first, then coloured chips side by side
instead of one grey line with “·” between six facts; the filter sheet mixes chips and checkboxes in one group.

### Added
- **Chips line in list mode: table column `mobile: 'tags'`**: a column whose cell is a chip (`tag()`, `badge()`, several in a `tags()`) stands in a line of its
  own between the measurements and the sub line – side by side, wrapping, **no separator**; a row without a chip has no line; a wide table keeps normal cells.
  Before this the only place for chips was the sub line, which joins its parts with “·”.
- **`tags(...chips)`** (core): chips of one thing side by side, small gap, wraps. **`tag(text, { progress })`**: a bar along the chip's lower edge (the
  full hue up to the share over a faint track) – a download's “↓ 51 %” is its own bar; the surface stays the 15 % tint, so the text contrast of
  `tests/palette.test.mjs` still holds (a stronger fill under the text broke it: 4.07:1 in light blue at 32 %, tried and replaced by the bar).
  Gallery: Primitives (`tag()`) and Table and filter (“Chips line”). Test: `tests/palette.test.mjs` “tag progress”.
- **Filter sheet: chips and checkboxes in one group**: `{ type: 'bool', into: 'tracker', check: '…' }` draws the checkbox inside the group of another filter (no
  heading of its own, its “Clear” clears both); an `options` filter takes `checks: [{ label, values }]` – a checkbox that stands for exactly those values
  (“Only active” = Seeding + Downloading): ticking chooses them, choosing anything else unticks it, so box and chips never disagree; it has no state of its
  own. Pure part `presetOn` (`tests/filters.test.mjs`). Gallery: “Chips line” head. verify scenario `filter-sheet` is unchanged; the new box is
  checked in `table-head`.
- **`table` column `sortList: false`**: not offered in the phone's sort sheet / sort bar (for what a phone filters rather than sorts: state, area, source);
  a wide table's header still sorts by it. With `hidden` the sheet offers exactly the sensible keys. **`short: ''`** on a metric: a measurement without a
  label (“S 12 / L 3”). **`table({ statusWide: false })`**: the status dot only in list mode (a wide table with a state column of its own spent 28 px on it).

### Changed
- Gallery table demo: a list with chips (area in its colour, source, hold as a warning chip, progress chip), a hidden sort key and the new filter checks.

## 0.20.0

The head of a table in one line (Heimkino board, torrent list on a phone, FUN-151 round 3): count, sort, search and filter above the rows instead of a
title, tiles, a search bar and a filter bar; sheets hold the page behind them also on iOS and inside an iframe.

### Added
- **`tableHead({ table, filters, count, info, onChange })`**: one line above its table – what the rows are and add up to (`count`, a quieter second line
  `info`), the sort as one button (column + arrow), a search icon and a filter icon with the number of active filters; active filters as chips below. It
  sticks on top while the list scrolls (the table's column headers stick under it). Search: the icon turns the line into a field with the focus in it
  (the keyboard opens), the rows filter while typing, ✕/Escape clear and close. Sort: a sheet with every sortable column, a tap sorts by it (first
  direction, then the sheet closes), a tap on the current one turns the direction; on a wide screen the column headers sort and the button hides. Filter:
  the filter sheet of `filterBar` (shared as `filterSheet()`). Gallery: “Table head” (Table and filter). Before this a phone list had a title, tiles, a search
  bar, a filter button, a count line and a sort bar with a column menu and a direction button above its first row (Max: “the head eats half the screen”).
- **`rangeSlider({ min, max, step | steps, value, unit, format })`** (core): a range with two thumbs on one track; `steps` for skewed data (sizes); a thumb at
  its end means no limit on that side. Keys on the thumbs (arrows, Page, Home/End), touch lets vertical panning through. Gallery: Inputs. Pure parts
  `sliderStops`, `stopIndex`, `rangeOfStops`, `grabThumb` (tests/inputs.test.mjs).
- **`table({ order: 'keep' })`**: a live update keeps the rows where they are (a list sorted by a rate no longer jumps every few seconds); new rows go to
  their sorted place, a sort change and `update({ rows, resort: true })` sort again. Pure part `keepOrder` (tests/table.test.mjs).
- **`table`**: column `firstDir` (the direction of a first tap; a date column `'desc'`), column `hidden` (a sort key without a column: no header, no
  cell; in the Heimkino torrent table a date column took 110 px from the names and made the rows 28 % taller), `sortBar: false`, methods `getSort()`, `setSort()`, `sortColumns()`,
  `isList()`, events `tn-table-sort` and `tn-table-mode`.
- **verify scenario `table-head`** (gallery, phone): search icon → focus in the field, typing filters, Escape clears and closes; the sort sheet sorts and
  turns the direction; a finger dragging on its backdrop does not scroll the page, a tap on the backdrop closes it without opening the row behind.
  Mutants `thead-search-dead` and `thead-sort-no-flip` prove that it goes red.
- **Slider thumbs have a 44 px touch target** around the drawn 26 px thumb (found by: verify touch/gallery inputs/–).

### Changed
- **Filter sheet by data type, denser**: `bool` is a checkbox (`check`: its text; the old segment All · Yes · No with `tri: true`); `range` with `min` and
  `max` (or `steps`) is a slider with two thumbs (number fields otherwise, as before); `options` above `pills` (default 8) show the first ones and “Show all
  n” instead of a combobox (`combo: true` keeps the combobox); smaller gaps between and inside the groups. verify scenario `filter-sheet` ticks the
  checkbox instead of pressing the Yes segment (same check: the choice becomes a chip); the gallery's host filter asks for `combo: true`, so the scenario
  still checks a combobox inside a sheet.
- **The lock no longer moves sticky elements**: `html.tn-locked` sets `overflow: hidden` on the root only; on `body` as well it made body a scroll container,
  and a sticky table head jumped away (to its unscrolled place) while a sheet was open. found by: board (FUN-151, measured head top −543 px with the sort sheet open)
- **Scroll lock holds on iOS and in an iframe**: while a sheet, dialog, the image viewer or the drawer is open a one-finger move is cancelled unless it
  scrolls a box that can still scroll that way (`edgeBlocked`, tests/swipe.test.mjs). Before, `overflow: hidden` alone held the page, which iOS ignores
  and which an iframe hands on to its parent page. Swiping a bottom sheet down still closes it. found by: board (FUN-151, phone)

### Fixed
- **A tap outside an open menu reached the row below** (touch): it closed the menu and opened the detail of the row under the finger. The click that follows
  such a tap is now eaten. found by: board (FUN-151, phone: the list's sort menu)

## 0.19.0

First real board user beyond the kit (Heimkino board, torrent list, FUN-151): phone lists edge to edge, category colours, a forecast in the line chart.

### Added
- **Category colours** (`CATEGORY_COLORS`, `categoryColor(i)`, `tag(text, { color, label })`): twelve hues a board gives its own categories (trackers,
  hosts, projects) – the five accents plus `--tn-red`, `-teal`, `-yellow`, `-cyan`, `-lime`, `-brown`, `-magenta`, each with a `--tn-<name>-text`
  token for text on its 15 % surface. Order most distinct first; the board fixes the assignment (an order of its own, never a hash, never a status).
  `tests/palette.test.mjs` measures them: fill ≥ 3:1 against the card, tag text ≥ 4.5:1 on its surface, any two hues ≥ 0.075 apart in OKLab, light and
  dark. Chart series take the same names (`.tn-c-red` …), so a tracker's line and its tag match. Gallery: “Category colours” (Foundations), `tag()`
  (Buttons and status). Before this a board had six accents for charts only and painted categories grey (the board kept its own hex colours).
- **`card({ bleed: true })`**: the view's main list reaches the screen edges on a phone (< 600 px): no page padding, card border and row padding side
  by side (Max: “outer margin, then card, then inner margin”), the rows keep the page edge as their inner padding (plus a notch's safe area). New
  token `--tn-page-x` (16 px, phone 12 px) for the page's side padding; the shell's content uses it (same values as before).
- **`table` column `optional: true`**: a metric only some rows have (progress while loading) leaves its place empty instead of label + “–”.
- **`lineChart` forecast and goal**: series `dashed: true` (a projection: dashed, never filled, dashed legend swatch, no data-card row where it has no
  value) and `refs: [{ y, label } | { x, label }]` (a goal level always inside the y axis; a moment such as now). Gallery: “Forecast and reference lines”.

### Changed
- **List mode: a cell that is not there takes no room.** The list rows' grid kept a 12 px column gap for an empty status, value, action or chevron
  column; the gap now belongs to the cell that is there (margin), so a list without a status dot starts its title at the row's edge (phone: +12 px for
  the title and the measurements per missing cell). Rows with all cells look as before.
- **Measurement width ignores placeholders.** `metricNeed` took the value width 80 % of the rows reach; in a list where most rows show “–” (95 of
  104 torrents without a rate) that was the dash, and every real rate moved below its label (two lines per row on the phone). Dashes and empty values
  no longer count among the values (`isBlankValue`); label + dash still fit on one line. found by: board (FUN-151 phone screenshot)
- **A labelled value in the sub line stays in the line.** `listLabel: true` on a sub column drew its label + value as a flex box, which started a
  new line inside the one-line sub (“Seeding · SpeedApp · Fonds ·” / “H&R until 28.11.”); it is inline now and ends in “…” like the rest of the
  line. found by: board (FUN-151 phone screenshot)

## 0.18.0

### Changed
- **Controls for the content stay fixed, the content scrolls** (round 11b, Max): the view's tab bar (`segmented({ pane })`, `tabs()` placed directly
  in the view) and its main filter bar stick under the toolbar; they span the content's width with the page background, rows scroll behind them, the
  table head sits below them (`--tn-stick`, stacked by the shell). `segmented({ pane })` puts its control into a full-width `.tn-segbar`.
- **Search as an icon in the toolbar on the phone** (round 11b, Max): the main filter bar (the first `filterBar()` of a view, not in a card, not
  `inline: true`) loses its search row on a phone; a search icon in the toolbar (dot for a query, badge with the number of active filters) turns the
  title into a search field with the filter icon and ✕ beside it (✕/Escape clear and close, empty closes). Two fixed rows instead of three. Variants
  tried at 360 × 780: search and filter as two toolbar icons (title cut to “S…”, settings pushed out of the toolbar), tabs inside the toolbar row (three
  tabs with counts need ~300 px, no room for the title), one compact row with tabs and icons (German tab labels overflow at 360 px). From 600 px the
  search field stays visible in the content (there is room) and sticks under the toolbar. New option `filterBar({ inline })`. Texts
  `filter.closeSearch`, `filter.searchFor`, `filter.titleN` (en, de, fr, es).
- **Phone toolbar: the freshness text shows the age alone** (“2 min ago”), so the title and the search icon fit at 360 px; stale data stays red
  and has its banner, the label and the source list keep the full text. (First draft kept “Stale · …” on the phone: “Update-Manager” was cut in
  the board's stale fixture. found by: verify toolbar-title/board updatemanager (stale)/–)

- **Viewport check `?tn-debug=viewport`** (round 11b, HL board as an installed PWA on a Samsung S23 scrolled by about a toolbar height although the
  content fit): a small closable overlay (`js/viewport-debug.js`, started by `createApp` only with the parameter) shows live innerHeight,
  visualViewport height/offset, html client/scroll height, body and `.tn-app` heights, the measured 100vh/dvh/svh/lvh, the display mode, the
  safe-area insets, the scroll position, the three elements that reach furthest below the viewport and every scroll container that scrolls.
- **`.tn-app` fills the small viewport (`min-height: 100svh`), `body` has no min-height any more** (was `100dvh` on both). Suspected cause of the
  phantom scroll: in standalone mode Chrome on Android can resolve `100dvh` larger than the visible area (system bars, `viewport-fit=cover`); `svh` is
  never larger than what is visible. Not reproducible headless; the overlay above shows on the phone whether `dvh` > innerHeight.

### Fixed
- The fixed bars first reached sideways to the content's edge (negative margins); nested in a tab pane they stuck out of it. found by: verify
  overflow/board updatemanager, hostjobs/– (Homelab Board; the kit's pages have no tab pane directly in a view)
- A static main filter bar (phone) painted over the fixed tab bar: `z-index` applies to a grid item even without `position`. found by: review
- The empty toolbar search field closed on the tap on the filter icon beside it (blur before the click), so the filter sheet never opened; the field
  now stays open while the focus goes to its own row or into a sheet. found by: verify overlay-missing/filter-sheet/–

### Tooling
- verify overlay scenario **`toolbar-search`** (board `jobs`): phone – no search row in the content, the icon opens a focused field, typing filters,
  a redraw keeps field and text, the filter icon opens the sheet, Escape clears and closes, the title comes back; wider – no icon, the filter bar
  stays under the toolbar after scrolling. `filter-sheet` opens the sheet through the toolbar on a phone, `filter-refresh` runs from 600 px (the phone
  part is in `toolbar-search`). Mutants `toolbar-search-deaf`, `filterbar-scrolls-away`, `toolbar-search-blur-closes`.
- Mutant `toolbar-crowded` gives the freshness text the width of the old “Updated now” back (with the short phone text the title was no longer
  crowded out and the mutant went undetected). found by: selftest toolbar-crowded

## 0.17.1

### Tooling
- **The checks wait for events, not for time** (stage 2 of the check-time plan, `docs/ci-speed.md`): the image viewer scenario `image-zoom` waits for the
  image to come to rest (no running animation, same position on three polls) instead of fixed pauses: phone 13.0 → 9.3 s, tablet-s 13.2 → 11.0 s, its
  7 mutants 26.6 → 16.7 s wall; the real animation times (zoom, glide) and the negative windows stay. `settle` in the geometry check needs 3 calm
  checks (counted in frames) instead of 4, and closing a detail no longer settles on its own: geometry 29.7 → 22.4 s wall, same findings. Not done: the
  other 130 fixed `sleep()` calls of `overlay.mjs` (one scenario per step, later).
- **`verify --selftest --changed [REV]`**: only the mutants the change can affect (a changed patched file always selects its mutant; otherwise the page and
  views of the mutant or of its scenario); all mutants, the base pass and the controls when `tools/` or anything shared changes. A change in
  `gallery-inputs.js` runs 3 of 82 mutants in 3 s, in `js/table.js` 42 in 31 s. A dev loop; the release still needs the full selftest (stamp).
  `tests/verify-changed.test.mjs` proves that every patched file selects its mutant and that a map that hides a change on purpose is reported.
- **Worker seconds per phase** at the end of every verify run (and `timing.phaseSeconds` in `report.json`); a full selftest above 240 s with 4 or more
  workers is flagged (`BUDGET:` line, `budget` in `report.json`; never a failure).
- **Which check found which bug**: CHANGELOG convention `found by: verify <rule>/<scenario or view>/<mutant or –>` (`AGENTS.md`, `docs/checks.md`).
- **CI**: no verify run on tag pushes (the tag is the tree main just verified); on a push to main a second job runs `--full --selftest --jobs 4`.
- **`.githooks/pre-push`** (tests, lint, types, about 3 s): `git config core.hooksPath .githooks` per clone, see `docs/releasing.md`.

## 0.17.0

### Changed
- **Press feedback on touch only after a real tap** (round 11, HL board on a phone): a row the thumb touched to start a scroll or a swipe lit up.
  Root cause: `js/press.js` set `.is-down` on every `pointerdown`, and the CSS also styled `:active`, which Chrome on Android sets at touchstart.
  Now the CSS styles only `.is-down`; under a mouse or pen it is set on `pointerdown` as before, on touch it is a short flash (`--tn-t-tap`,
  140 ms, new token) after the click of a tap whose finger moved at most 8 px (no `pointercancel`, no scroll); a keyboard click flashes too.
  Applies to every tappable element (buttons, rows, table rows, tiles, tabs, menu items). Scenario `touch-press`, mutant `press-on-touchdown`;
  `tests/press.test.mjs` keeps `:active` out of the kit's CSS (headless Chrome does not set it for a synthetic touch, so no mutant can show it).
- **Hover only for a pointer that hovers** (round 11): every `:hover` rule sits under `@media (hover: hover)`. Chrome on Android keeps `:hover`
  on the last tapped element; a row whose detail was closed by a swipe or by Back (no further tap) stayed lit with `--tn-hover` and looked
  still selected. The kit's own mark (`aria-current`, `is-selected` beside the inspector) was already cleared on every close path. The forced
  gallery states `.is-hover` stay unconditional. Clickable table rows get `touch-action: manipulation` like the other tappable rows.
  Scenario `detail-mark-cleared` (close button and Back, desktop also Escape), mutants `row-hover-touch`, `mark-kept-on-close`.
- **Sort direction on a phone** (round 11): in list mode the sort bar holds the column menu (“Sorted by CPU”, the menu only picks a column; the
  current one keeps its direction) and beside it an arrow button that shows the direction (aria-label “Ascending”/“Descending”) and flips it with
  one tap. Desktop header sorting unchanged. `pickSort()`/`flipSort()` in `table-data.js`; locale keys `table.asc`/`table.desc` replace
  `table.sortedAsc`/`table.sortedDesc`. Scenario `table-sort-dir`, mutant `sort-dir-dead`.

### Tooling
- **Release in one command** (TN-29): `tools/release.mjs` (dry run by default, `--yes` releases): preflight (clean tree, release branch,
  fetch, origin/main ancestor, the four versions agree and are newer than the newest tag, release notes build), then a green verify stamp for
  exactly this tree or the full selftest, ff main, annotated tag, atomic push. `docs/releasing.md` also lists the consumer (board) steps.
- **Verify stamp**: a green `verify --full --selftest` writes `<git common dir>/tarn-verify/stamps/<tree>.json` keyed on the content hash of
  all files (shared by all worktrees), so a release does not rerun a selftest that already ran green on the identical tree.
- `docs/ci-speed.md`: baseline of the check time (`--full --selftest` 349 s at `--jobs 2`, 190 s at 4, 143 s at 6) and the plan for stage 2.

## 0.16.0

### Added
- **Where a tap leads** (TN-22, owner's rule HL-72): `go: 'detail' | 'view'` on `metricRow`, `statTile`, `mediaRow`, `table` and `go: 'view'` on
  `button`. `'detail'` (the default with `onClick`) keeps the chevron: the detail opens in the view you are in. `'view'` shows the link symbol
  `arrow-up-right` instead: the tap leads into another view (an overview tile, a row that opens the thing where it lives, “Open in …”). Never
  guessed from `onClick`. `arrow-up-right`, not `external`: that one reads as “another website”. The element carries `data-go`.
  `GO_ICONS` and `goMark(go)` for rows of your own; a later third value (subpage) gets its own symbol. In a phone list with measurements
  (`table`, `mobile: 'metric'`) the link symbol stays visible (the chevron is hidden there). docs/components.md “Where a tap leads”,
  docs/dashboard-guidelines.md rule 15, gallery “Rows and facts”.
- verify rule `go-symbol` (content probe): a `go: 'view'` element without the visible link symbol or with the chevron, a `detail` one with the link
  symbol; found by the icon's path. Mutant `go-view-chevron`. Whether a handler stays in the view is not visible without running it: a board checks
  that in its own test.
- Icon `arrow-up-right` (Lucide).

### Changed
- The shell's “Open in …” button of `detailOf(…, { link: true })` shows the link symbol instead of the chevron.
- Sample board: the overview tiles and the job rows in a host detail are `go: 'view'`.

## 0.15.0

### Added
- **A thing with measurements in list mode** (`table()`): a column with `mobile: 'metric'` is a labelled measurement in the row's measurement
  line under the title, in a fixed column order (CPU at the same place in every row); `short` is its label there (default `label`), e.g.
  `{ key: 'mem', label: 'Memory', short: 'RAM', mobile: 'metric' }`. The line holds two to six measurements on one column template for the
  whole list: as many side by side as fit, balanced lines (five where four fit → 3 + 2), the second line aligned like the first.
  **A measurement is never cut**: a value that does not fit beside its label moves below it in its own cell (same x), still too wide it wraps
  at its spaces; a number is never broken. docs/components.md “The measurement line”.
- `mobile: 'action'`: one control top right of the row (e.g. a watch toggle); it does not open the row, neither by click nor by Enter.
  Generally, a button inside a row no longer opens the row.
- `listLabel` per column: show the column label in front of a value or sub value in list mode (“Size 45 GB”); default: only for metrics.
- **Sorting in list mode**: above a list with at least two sortable columns a sort button shows the current order (“Sorted by CPU” with the
  direction arrow) and opens a menu of the sortable columns; choosing the current one flips the direction. The default order is the table's `sort`.
- `iconButton({ onToggle, iconPressed })`: a toggle that flips its own `aria-pressed` and icon. `onToggle` returning `false` or a promise that
  rejects (or resolves to `false`) puts it back to its old state; while the promise runs it is `aria-busy` and ignores further clicks.
- Icons `eye` and `eye-off` (watch / not watched).
- verify: geometry rule `metric-cut` (a measurement label or value wider than its box), mutants `metric-value-ellipsis` and `metrics-one-line`;
  verify target `gallery-de` (the gallery's table view in German on the phone sizes).

### Fixed
- Swipe between parts (`segmented({ pane, swipe: true })`) works wherever it starts below the control, also in the empty room of the view down
  to the lower edge of the screen: the shell's `.tn-main` takes those touches for the one swipe area of the view (and has touch-action
  pan-y while it holds one); before, only the content itself took it (a short part ended halfway down the screen), and in the empty room the
  browser could take the sideways swipe as its own back gesture. Boards get it without a change.
- The neighbour being pulled in no longer makes the page taller: it is cut at the lower edge of what is visible (before, pulling a long part in
  from a short one grew the page, e.g. 780 → 1651 px, while the finger held it). The moves of a swipe are followed on the window, and a gesture
  whose view was drawn anew meanwhile leaves nothing behind.
- The empty room is found when a touch starts (one listener on the document, the view's one swipe area under `.tn-main`): an area mounted
  late (a part built after loading, a view put back from a cache) takes it too; nothing to register or clean up.
- verify scenario `segmented-swipe-empty-room` (the swipe demo alone, short part, a long neighbour): a swipe in the empty room near the lower
  edge switches, and the page does not grow while the neighbour is held; mutants `swipe-ignores-empty-room`, `swipe-neighbour-grows-page`.
- `aria-current` marks the row whose detail is open, and no other, also when opening or switching the detail draws nothing anew (the shell keeps
  it, in the inspector and on the phone alike; the highlight stays inspector only). Before, only drawing set it: it depended on data arriving
  afterwards and stayed on the row of the detail opened before. verify scenario `detail-current-row`, mutant `current-row-only-drawn`.

### Changed (for existing boards)
- In list mode the title of a row takes up to two lines before it ends in “…” (was one).
- In list mode a table with at least two sortable columns gets the sort button above its rows (44 px of height; desktop tables keep their header). Opt out by marking columns `sortable: false`.
- On touch every icon button has a hit area of at least 44 px (drawn size unchanged; in a table row the control is drawn at 28 px).
- Without the new options nothing else changes: a table without `mobile: 'metric'` keeps its list rows (title, sub, value, chevron).

## 0.14.0

### Added
- `views[].infoIcon`: the icon of the button next to the toolbar title when it opens the thing's details rather than an explanation (e.g.
  `'file-text'` for an order's text, terms and budgets); default `'info'`, which stays for explanations. Gallery "Entries per thing". docs/shell.md

## 0.13.0

### Added
- `growList(items, render, { load, more, key, step, id, empty, zebra })`: a list that is never cut. It draws 50 rows at first and the next ones
  while the reader scrolls (IntersectionObserver on the end of the list); with `load(offset)` and `more` it asks the board for the rest by itself
  (loading row, compact error with "Try again"). `key` drops rows that arrive twice, `id` keeps drawn and loaded rows across redraws of the view.
  Bookkeeping without the DOM in `js/growlist-data.js` (tests/growlist.test.mjs). Gallery "Cards and tiles". docs/components.md
- Icons `file-text` (a document: details of a thing, next to the ⓘ that stays for explanations) and `pin` (pinned rows).

### Changed
- New content rule 14 "A list is never cut" (docs/dashboard-guidelines.md) and principle 15 in AGENTS.md: every list shows all rows or grows by
  itself while scrolling; no "Show more" button, never a "26 more" line that cannot be tapped; a folded section holds the whole list. Found on the
  Markt-Scout ("26 more candidates" under 40 rows).

## 0.12.1

### Changed
- A toolbar title from the data (`views[].title(ctx)`, e.g. an order's long name) may end in … on the phone; the ⓘ next to it shows the details.
  verify's `toolbar-title` rule keeps holding the board's own view labels to the full width (the shell marks a data title with `data-title-data`).
  Found by the Markt-Scout with a real order name.

## 0.12.0

### Added
- `section(title, { fold })`: the title row becomes a button that folds the section's content (chevron, `aria-expanded`). `fold: 'id'` starts folded,
  `fold: { id, open: true }` open; the state is kept by id while the page lives, so a view drawn again on every poll keeps it. For quiet groups such as
  "More candidates", "Unseen" or "Routine" (Markt-Scout). Gallery "Cards and tiles". docs/components.md

## 0.11.0

### Added
- Navigation groups that fold: `createApp({ navGroups: { id: { label, collapsible, collapsed } } })`, views refer to a group by `group: id`. The heading
  of a collapsible group is a button with a chevron; the choice is kept per browser. Groups without an entry stay plain headings. docs/shell.md "Views"
- `views[].entries(ctx)`: a view appears in the navigation as one entry per thing it shows (e.g. per order), each linking to the view with its
  `params`, active while those params are shown (or `active: true`), with its own icon and counter. Built for the Markt-Scout (one entry per order).
- `views[].title(ctx)` (toolbar and page title from the data) and `views[].info(ctx)` (an ⓘ next to the title that opens, for example, a sheet with
  the details of what the view shows). New texts `shell.viewInfo`, `shell.viewInfoAbout` in all four languages.
- Gallery: the group "Shell · App frame" folds, and the view "Entries per thing" shows `entries`, `title` and `info`.

## 0.10.1

### Fixed
- A view opened again while its own source still fails showed its loading state until the next fetch of the app source (up to its
  interval): the second failure brought the same error, so nothing changed and the view was not drawn again. The shell now redraws the view
  when a load ends in an error, also an unchanged one (found by the Homelab Board's check with failing metrics, which opens that view twice).

## 0.10.0

### Changed
- The time range control reads as a selector: clock, range and chevron, the long form of the menu items (“Last 24 hours”) from 600 px, the short
  one (“1 d”) on the phone.
- The freshness text shows the age of the source the view mainly shows (its own source, else the app's; `views[].freshness: 'app'` overrides),
  not the oldest of both. Reload turns its icon while it runs (at least about 0.5 s, reduced motion respected), the text shows the new age at
  once, and a reload that brought nothing newer says so (toast; the source list names the source and shows its note).
- A range change keeps the old range's values until the new ones arrive (`state.refreshing`); the shell marks the content `aria-busy` and dims
  the charts. Before, `promSource.setRange()` dropped the data, the view drew its loading state for a moment and the blocks jumped. docs/data.md
  "Time range"

### Fixed
- A view whose own source fails completely after a view change shows its error with “retry” at once; before, the shell only redrew on new data, so
  the view kept its loading state until the app's next fetch (up to 60 s).
- Equal errors of a `promSource`'s queries are merged into one line with a count (`19 queries: HTTP 502`) instead of one line per query.

### Added
- `menu()` gives a text button as anchor the chevron (`chevron-down`) when it has none; verify rule `trigger-chevron` (geometry) finds a dropdown
  trigger with text and no chevron, mutant `menu-no-chevron`.
- The freshness text opens a source list: every source of the current view with name, age, refresh interval and note, stale ones marked, and a
  reload button (on the phone the only way to reload; the text is no reload button any more). `label`/`note` on `dataSource` and `promSource`,
  `parts` on `combineSources`, `interval` on every source. verify scenario `fresh-sources`, mutant `reload-invisible`. docs/shell.md
- verify `overlay-shift`: overlay scenarios marked `steady` record the boxes of the view's blocks before, during and after the interaction; a
  block that moves, resizes, appears or disappears is a finding (`range-menu`, `range-change`). New mutant `range-drops-data` (the old behaviour);
  `range-keeps-old-data` now drops only the refreshing mark.
## 0.9.3

### Added
- `mediaRow({ media, title, lines, onClick, key, selected, label, titleLines })`: a row with a picture – the picture on the left (a square,
  `--tn-mrow-media`, 72 px), the title over the whole remaining width (up to three lines, then "…" with the full text as hint), the board's
  lines below (a value line, a line of badges). The whole row is the button; no chevron, no status dot, no value column – on a phone those
  took the title's room (Markt-Scout listing rows: titles cut after a few words, a dot and a verdict word saying the same thing twice).
  Gallery Rows "mediaRow()", docs/components.md; overlay scenario `media-row`, mutant `media-row-two-lines`. `.tn-clamp-3`/`.tn-clamp-4`.

## 0.9.2

### Changed
- The title of a detail (inspector, panel, bottom sheet) and of `openSheet()` is always whole: it wraps over as many lines as it needs instead
  of ending in "…" (Markt-Scout: long listing titles were cut). The inspector head grows with it. Overlay scenario `detail-long-title`, mutant
  `detail-title-ellipsis`.
- `table()`: 50 rows at first instead of 20 (`PAGE_SIZE`), and the next ones load by themselves while scrolling – an `IntersectionObserver`
  draws the next step when the footer comes within 600 px (`MORE_AHEAD`) of the visible area; the *Show more* button stays as the fallback
  (no observer, or the user prefers to tap). `pageSize` keeps working (`0` = all). Overlay scenario `table-load-more`, mutant
  `table-no-auto-more`.

## 0.9.1

### Fixed
- Shell: `ctx.params` no longer holds `open` (the detail stays `ctx.open`), and `app.go(view, { params })` drops an `open` inside `params` – only
  the `open` option opens a detail. A view drawn while a detail was open (new data, `refresh()`) kept `open` in `ctx.params`; a switch built
  from it (`go(view, { params: { ...ctx.params, tab } })`) reopened the detail after it had been closed (Markt-Scout: close a listing with a
  swipe down, swipe to the next tab, the listing came back). Pure part `viewParams()` in `js/router.js` (unit test); overlay scenario
  `param-stale-open` with the mutants `stale-open-in-params` (the 0.9.0 state) and `go-open-from-params`. The sample board's history switch
  now keeps the other parameters (`{ ...ctx.params, cpu }`), as docs/shell.md recommends.

## 0.9.0

### Added
- Swipe between parts: `segmented({ pane, swipe })`. `pane: (value) => content` returns the control with the content of the chosen option below
  it (`.tn-segset`); `swipe: true` adds a touch gesture on that content: the neighbouring part comes in from the side of the swipe, follows the
  finger and settles on release, the marker of the active option glides along. Vertical scrolling has priority (axis after 10 px, sideways only
  when `|dx| ≥ 1.5 |dy|`; the content leaves pan-y and pinch zoom to the browser); a touch that starts in a sideways scroller (table, image strip,
  chips), a field or `[data-tn-noswipe]` switches nothing; a rubber band at the first and the last part, no wrap; with reduced motion nothing
  moves and the swipe switches on release. Clicks, keys and `onChange` are unchanged (it fires once the part is in). Pure parts in
  `js/swipe-data.js` (core), unit tests `tests/swipe.test.mjs`; gallery Controls "segmented() with panes and swipe"; overlay scenario
  `segmented-swipe` with the mutants `swipe-wraps`, `swipe-no-touch-action`, `swipe-ignores-reduced-motion`. Docs: docs/components.md
  "Swipe between parts".
- `metricRow({ wrapTitle: true })`: the title takes up to two lines before it ends in "…" (long listing titles on a phone; full text as hint).
  Gallery Rows "metricRow({ wrapTitle })".
- `fmtNum(n, digits, min)`: at least `min` decimals (amounts: `fmtNum(9.9, 2, 2)` → "9,90" instead of "9,9").

### Changed
- Image viewer: counter, *x* and the paging arrows wear the viewer's own background, opaque (`--tn-bg-sunken` in the dark scheme, light text)
  instead of the half-transparent black veil of 0.8.3 – on the grey margin beside an image of another aspect ratio the veil was a slightly
  different black that looked odd (Markt-Scout on Android); now they melt into the margin and stay readable over the picture. The paging
  arrows are smaller: a visible circle of 36 px inside a target of at least 44 px, 10 px from the screen edge plus the safe area (they sat at
  the edge and covered too much of the picture). The tokens `--tn-media-veil*` stay for boards.
- verify `image-viewer`: counter, *x* and next button must wear the viewer background (opaque, same colour), contrast ≥ 4.5 on it, buttons ≥ 44 px;
  the paging circle about 36 px and 8–14 px from the edge. Mutants `viewer-controls-no-veil` (adapted), `viewer-controls-dark-veil` (the 0.8.3
  veil), `viewer-nav-at-edge` (the 0.8.4 arrows).

## 0.8.4

### Added
- `dataSource({ revalidate, refreshOnShow })` for live backends (Markt-Scout: the dashboard reads straight from its database instead of a
  snapshot file). `revalidate: true` sends the ETag of the data held as `If-None-Match`; a `304` keeps the data – the same object, `parse` does
  not run – and confirms it as current (`fetchedAt` now, age 0), a `200` replaces it and remembers the new ETag. `refreshOnShow: true` fetches at
  once when the tab becomes visible again instead of only when the interval has passed; hidden tabs still never poll. Both default to `false`,
  so existing boards behave as before. Docs: docs/data.md "JSON: dataSource"; tests `tests/datasource.test.mjs`.

## 0.8.3

### Fixed
- Image viewer: the counter "1 / 2" and the *x* stood straight on the picture, thin and light grey – on a light photo, and on a zoomed one that
  reaches under the head, they were hard to see (Markt-Scout on Android). Now the counter is a dark pill with a camera icon, *x* and the paging
  arrows are dark round buttons; all three have a fixed veil `rgb(0 0 0 / .6)` behind white text and icons with thicker strokes, independent of
  the picture and its zoom (they lie above the stage and do not zoom). White on the veil over a white image is 5.7:1. The buttons are at least
  44 px (48 with the comfortable density) with every pointer; the head is the toolbar height plus a margin and keeps clear of the status bar and
  a notch (`env(safe-area-inset-*)`); the image frame starts below it as before.

### Added
- Tokens `--tn-media-veil`, `--tn-media-veil-hover`, `--tn-text-on-media` (controls over photos; same value in both themes). Icon `camera`
  (Lucide).
- verify: the `image-viewer` scenario checks counter, *x* and the next button – each has its own veil (alpha ≥ .5), contrast ≥ 4.5 over a white
  and over a black picture, buttons ≥ 44 px, none inside the zooming stage; mutant `viewer-controls-no-veil` (the 0.8.2 head).

## 0.8.2

### Added
- Image viewer fling: zoomed, a pan released while the finger still moves fast glides on in that direction and slows down exponentially (time
  constant 325 ms, `FLING_TAU`, like the iOS and Android scrollers), driven by `requestAnimationFrame`. In 0.8.1 the image stopped dead where the
  finger lifted. The speed is measured over the last 100 ms of the drag (0 when the finger rested 40 ms before it lifted, capped at 6 px/ms);
  towards a near edge the start speed is lowered so the glide comes to rest at the edge instead of hitting it. A new finger holds the image where
  it is (that press is no tap and never closes the viewer); the wheel, paging, another zoom and a resize stop it. It never pages (only a drag
  beyond the edge does), there is none at 1× (the carousel settles there) and none with reduced motion. Pure helpers in `js/images-data.js`:
  `releaseVelocity`, `flingStart`, `flingStep` (unit tests: speed window, rest, cap, decay, frame-size independence, limits, soft stop).
- verify: the `image-zoom` scenario checks the glide on touch (goes on after release, no paging, inside the limits), the hold by a new finger
  and no glide with reduced motion (emulated); mutants `viewer-no-fling` (the 0.8.1 behaviour), `viewer-fling-ignores-reduced-motion`,
  `viewer-fling-not-held`.

## 0.8.1

### Fixed
- Image viewer: paging by swipe showed black instead of the neighbour, then swapped the picture at once. The 0.8.0 viewer had a single `<img>`:
  a drag moved only that element over the dark dialog, so the side it uncovered was empty (nothing was there to slide in); on release the same
  element was sent back to the middle while its `src` was swapped, and the neighbour, preloaded only as a detached `new Image()` with
  `decoding: async`, was decoded when it was set, so the old image slid back and was replaced by a different one. Now the viewer is a carousel:
  every image is a slide on one track (slide i at i × 100 %), the track follows the finger so the previous or next image slides in while you
  drag, and on release it settles on the new image or back (closing duration, instant with reduced motion); keys and buttons page with the same
  slide. The current image and its neighbours get their file at once and are decoded ahead with `img.decode()`.

### Added
- Image viewer zoom: pinch about the fingers' centre; a double tap (double click) at a spot steps 1× → 2× → 3.5× → 1×; the wheel (also Ctrl+wheel,
  a trackpad pinch) zooms at the pointer; `+` steps in, `-`/`0` back to 1×. Zoomed, a drag pans inside the image's limits (no empty edge), a drag
  down does not close, and only a drag beyond the left or right edge hands the rest to the carousel and pages; the new image starts at 1×. At 1×
  a horizontal drag pages and a drag down closes as before. A single tap beside the image still closes, but only after the double-tap time
  (`DOUBLE_TAP_MS`, 300 ms), so a double tap never closes. Back (one history entry) is unchanged. Pure helpers in `js/images-data.js`:
  `nextZoomStep`, `clampScale`, `panLimits`, `clampPan`, `zoomAt`, `panHandoff`, `isDoubleTap`, `trackOffset` (unit tests in
  `tests/images.test.mjs`). The API of `imageStrip()`/`openImageViewer()` is unchanged.
- verify: overlay scenario `image-zoom` (double-tap steps, never closing on a double tap, the next image loaded and in view during a drag, pan
  limits, no close when zoomed, paging only beyond the edge with the new image at 1×, pinch, single tap closes after the wait); mutants
  `viewer-pages-before-edge`, `viewer-no-neighbours` (the 0.8.0 fault), `viewer-doubletap-closes`, `viewer-zoom-no-reset`. The `image-viewer`
  scenario reads the current slide.
- Icon `bookmark` (Lucide), for "keep/save for later" actions (Markt-Scout's *Save* button).

## 0.8.0

### Added
- Images: `imageStrip(images, { label, onOpen })` – a row of thumbnails of the same size that scrolls sideways (scroll snap), a list "Images" with
  buttons "Image n of m", arrow keys, Home and End along the row; an empty list draws nothing. A tap opens `openImageViewer(images, { index, onChange,
  onClose, returnFocus, back })` – the image large above everything (a modal dialog, always dark), counter "n / m", paging by swipe (touch, pen,
  mouse), arrow keys, Home/End and two buttons (no wrap), preloading of the neighbours; *x*, Esc, a tap beside the image, a swipe down and Back close
  it. The viewer takes one history entry like a sheet, so the Android back button of an installed app closes the viewer, then the detail, then the
  view – a board that opened photos with `<a target="_blank">` left the app instead, and Back closed it. After closing, the focus is on the thumbnail
  of the image shown last. No zoom (a pinch would fight the swipe). Pure helpers in `js/images-data.js` (`normalizeImages` is exported), unit tests
  `tests/images.test.mjs`; texts `images.*` in en/de/es/fr. Gallery: "States and sheets" shows several images, one, a thumbnail that does not load,
  the empty list and the viewer opened directly (sample images `gallery/img/`). Docs: docs/components.md "Images", docs/shell.md "Back" (level 2),
  AGENTS.md "Choosing building blocks".
- verify: overlay scenarios `image-viewer` (paging by keys and swipe without wrapping, the whole image fits below the head, Esc and a tap beside
  close, the focus comes back to the thumbnail) and `back-viewer` (a viewer over a detail: Back closes the viewer, then the detail, then the view);
  mutants `viewer-ignores-back` and `viewer-wraps`.

## 0.7.1

### Fixed
- A view parameter changed on the same view redraws the view at once (`app.go(view, { params })`, e.g. a `segmented()` that keeps its tab in
  the URL): before, the hash changed and the content stayed until the next data fetch. The redraw is the one of `app.refresh()` (focus and caret
  of the field being typed in, scroll position and an open detail stay); the same parameters again, opening or closing a detail draw nothing, a
  range change draws once. With `back: 'history'` the same call now replaces the entry as documented (it did nothing). docs/shell.md "Routing"
  says what a parameter change does. Overlay scenario `param-redraw` (clicks the sample board's CPU switch and reads the chart), mutants
  `param-no-redraw` and `param-redraw-always`; the mutant `redraw-loses-focus` now names the `refresh()` line it patches.
- Sample board: the history view's 24 h / 48 h switch is a view parameter (`#/history?cpu=48h`); the overview tile "Runs (7 days)" opened an
  unknown view (and landed on the overview) instead of History.
- AGENTS.md checklist: a control that changes what a view shows is clicked in the check, not only opened by link.
- Overlays at the right edge were cut by the scrollbar gutter on desktops with scrollbars that take space (Windows, Linux): while the page does not
  scroll, `html { scrollbar-gutter: stable }` reserves the gutter but `documentElement.clientWidth` still counts it, so a hint under the theme
  button reached 11 px into it (measured at 1440 px: page 1425 px, hint to 1436 px). All anchored overlays (tooltip, data card, menu, info popover,
  combobox list, board switcher) are now placed by one function in `js/overlay.js` (`placeOverlay()`, `viewWidth()`) against the root's laid-out
  box. Toasts were not affected (CSS-positioned). Overlay scenario `edge-scrollbar` (hint and menu at the right edge, page not scrolling and
  scrolling, with the test Chrome's space-taking scrollbars), mutant `overlay-gutter`.
- Enter in the `confirm({ typeToConfirm })` field and in the combobox search does nothing while an input method composes a character
  (`isComposing`, keyCode 229; `imeComposing()` in js/inputs-data.js, unit-tested). Overlay scenarios `confirm-typed` and `combobox-ime`, mutant
  `ime-enter`.
- `confirm({ typeToConfirm })`: a tap beside the dialog no longer cancels it (a half-typed name was lost); Esc, Back and *Cancel* still do. Dialogs
  without the field are unchanged. Mutant `confirm-typed-outside`.
- `menu()`: a disabled item is `aria-disabled` instead of `disabled`: it stays reachable with the arrow keys and is read by assistive tech, choosing
  it does nothing, its `hint` (the reason) keeps full contrast. The sample board's "Pause" on a job that is off says "Already off" (and gives
  feedback when it is available); the gallery menu shows the same case; dashboard-guidelines rule 11 points to it. Overlay scenario
  `menu-disabled`, mutant `menu-disabled-hidden`.
- A focused row (`metricRow`, table row) keeps the focus when the view is redrawn (`app.refresh()` after new data, a parameter change); before,
  the focus fell back to the page. Overlay scenario `row-refresh`, mutant `redraw-loses-row`.

## 0.7.0

### Added
- `promSource({ base, queries, interval?, staleAfter?, minStep?, maxPoints? })`: named PromQL queries against the Prometheus HTTP API
  (`GET {base}/api/v1/query` and `/api/v1/query_range`, same origin; VictoriaMetrics answers it as well). A range query (`range: true`) gives
  `{ x, series: [{ label, labels, values }] }` on one time grid with `null` in gaps, what `lineChart`/`barChart` take; an instant query gives rows
  `[{ label, labels, value }]`, `promValue(rows, match?)` picks the one number. `legend` is a template (`'{{instance}}'`) or a function of the
  labels; `expr` a string or a function of the current range. The step keeps a series at most about 300 points long (`minStep` as lower bound);
  without `interval` the refresh follows the range. Errors per query (HTTP, `status: "error"` with its text, not JSON, timeout): the other queries
  still update, the failing one keeps its last good data and the message names it; age is that of the oldest query.
- `promEscape(value, { regex? })` escapes label values for a PromQL string; `RANGE_PRESETS` (1 h, 6 h, 24 h, 7 d, 30 d).
- `combineSources({ a, b })`: one source with `data = { a, b }`; in error or stale when a part is (the message and `staleParts` name it, the stale
  banner says which part), age of the oldest part, every part keeps its last good data.
- Time range: one per app, a kit menu in the toolbar while the shown view's source follows the range (`createApp({ ranges?, range? })`,
  `app.range`, `app.setRange(id)`). Kept as the view parameter `range`; a choice replaces the history entry. Changing it aborts requests in flight
  and drops the old range's data before the view renders. Texts en/de/es/fr.
- Sources of one view: `views[].source` starts when the view is shown, stops when it is left, and is merged with the app's source for `ctx.data`,
  the freshness text and the banners. Queries of one view do not run while another view is shown.
- `dataSource({ timeout })` (default 30 s); `stop()` aborts a request in flight. All sources share one polling engine.
- Gallery view “Data sources” on a simulated Prometheus (`gallery/prom-sim.js`, a `fetch` replacement computed from the time asked for; also used by
  the unit tests, no request reaches a real metrics server).
- verify: overlay scenarios `range-menu` and `range-change` (the range choice replaces the history entry and the chart never shows the old
  range's data under the new label), mutant `range-keeps-old-data`.
- `card({ info })`, `section(title, { info })` and `infoButton(text)`: an optional explanation behind a small “i” next to the title, closed by
  default, opened in a kit overlay above sheets (tap and keyboard; Escape, a tap outside, Tab and a width change close it, the focus goes back to the
  “i”). `INFO_MAX` (280 characters). Kit text `common.info` in en/de/es/fr. Gallery entry in “Cards and tiles”.
- verify content rules in the geometry check (kit and `--board`), from docs/dashboard-guidelines.md: `prose` (always-visible running text from five
  words on beyond card 100, section 60, tile 40, row 120 characters; values, table cells, logs, code, Markdown and facts do not count), `banner-info`
  (an info or neutral banner on a view), `info-length` (an `info` text over `INFO_MAX`). Limits measured on the gallery and the sample board; the
  gallery views that demonstrate long texts and every banner tone are excepted (`gallery-demo-text`). Overlay scenarios `info` and `sheet-info`,
  mutants `info-below-sheet`, `prose-on-view`, `disclaimer-banner`, `info-too-long`.

### Changed
- Sample board: the deploy empty state is one line, the storage tile's sub line is “name · percent” instead of a sentence, the schedule explains its
  colours behind an “i”. Starter: the sent status no longer carries a demo note.

### Fixed
- `lineChart` time axis: the tick step follows the width and the labels (no label leaves the chart or touches its neighbour; a 7 d range on a
  phone showed one tick), labels through Intl (day and month for day steps and at local midnight, time of day otherwise) instead of a cut date
  (“11/12/”). New verify rule `axis` with mutant `axis-labels-crowd`.
- Source error texts of the kit (timeout, not JSON, unexpected response) go through the catalog (en/de/es/fr); `HTTP <status>` and a server's
  own `error` text stay as they are.

### Docs
- docs/data.md rewritten around the source kinds (JSON, PromQL, combined, view sources; stream planned), the two server options for the Prometheus
  API (reverse-proxy route with a sample, or a board backend with its own expressions) and a walk-through from a Grafana panel to a Tarn view;
  pointers in docs/charts.md, docs/building-a-board.md and the AGENTS.md building-block table. docs/shell.md: the time range (options `ranges`,
  `range`, `app.range`, `app.setRange`, the `range` parameter and its history rule) and `views[].source`.
- docs/dashboard-guidelines.md: what goes on a view – one question per view, no explanations, disclaimers or method notes on the screen (they go
  into the hand-in report), short labels with units, status as state, one-line empty states, a number once, overview first, a unique name for every
  control, unavailable actions shown with their reason, nothing opens unasked, no silent loss of input in a sheet; each rule with a do and a don't.
  Linked from the README, the docs index, AGENTS.md (principle 14, checklist) and docs/building-a-board.md; docs/checks.md “Content”.

## 0.6.1

### Fixed
- verify rule `scroll-y` no longer reports the scroller of an overlay layer (sheet body, inspector body, sidebar: the boxes that set
  `overscroll-behavior`). A detail whose content is a few px taller than the sheet scrolls by that much on purpose; the rule is meant for boxes
  inside the page (timeline, tabs, segmented). Found on the first board checked with 0.6.0: three detail panes were reported, none was a fault.
  The kit's own pages did not have a detail of that height, so the selftest did not see it.

## 0.6.0

### Added
- Back goes by levels, not through the history (`createApp({ back: 'levels' | 'history' })`, default `'levels'`). Levels: 0 = the default view,
  1 = any other view, 2 = an open layer (detail via `?open=`, sheet, panel, `confirm()` dialog, phone/tablet drawer). Back with an open layer
  closes the topmost layer only; Back on another view goes to the default view; Back on the default view leaves the page. The history never
  grows with use: default → A adds one entry, A → B replaces it, A → default returns to the base entry, a detail opened in A sits on top of A,
  “Open in …” from a detail replaces, same view with other parameters (`app.go(view, { params })`, filter, sort, tab) replaces. The base entry
  keeps the default view's parameters. Typed URLs, `location.hash = …`, in-content links to `#/view` (caught on click) and `ctx.app.go/open`
  are folded into the model. An entry the browser added itself (typed URL, `location.hash`) is folded without a traversal; entries below it that
  the model does not need stay, and a Back that reaches one of them on the default view leaves the page on its own. Forward is folded like a
  typed URL; nothing more is promised for it. `'history'` keeps the behaviour before 0.6.0 (every view change is an entry).
- Installed app (display-mode `standalone`, `minimal-ui` or `fullscreen`): Back on the default view first shows the toast “Press back again to
  close” (en/de/es/fr) and leaves on a second Back within 2.5 s; after 2.5 s the catching entry is set again. No dialog: a page cannot close an
  installed app reliably, a second Back can. On by default, off with `createApp({ exitHint: false })`.
- Deep links at level 1 or 2 (also from a notification) get the missing lower entries, so Back walks down the levels. Chrome's history
  manipulation intervention skips entries a page adds before the user ever activated it, so the shell adds them with the first touch or key
  (`navigator.userActivation.hasBeenActive`; all missing entries at once). **Back before the first touch** leaves the page directly: in a browser
  tab to the previous page, in an installed app it closes the app, without the exit hint. Measured in Chrome 157 with the browser's own Back
  (Alt+Left, which honours the intervention like the Android back button): deep link `#/jobs?open=…`, Back untouched → previous page; one tap,
  then Back → `#/jobs` → `#/overview` → previous page; an entry pushed by a script without activation is skipped by Back. A reload restores the stack from `history.state`
  (open sheets and dialogs are not restored).
- `openSheet({ back: false })`: a sheet without a history entry (the shell's own detail sheet lives in the URL). `onClose` reason `'back'`.
  Without `createApp()` (starter pages) sheets and dialogs take no entry, as before. Chrome on Android closes an open modal dialog on Back by
  itself (close request); the shell then removes its entry, the result is the same.
- Pure module `js/levels.js` (shell profile: `levelOf`, `stackFor`, `withLayer`, `withoutLayer`, `backStep`, `plan`) with `tests/levels.test.mjs`.
- verify overlay scenarios on the real history of the test Chrome: `back-views` (three view changes, one Back = default view, history grew by
  at most one entry), `back-detail` (detail, Back = same view without detail, Back = default view), `back-sheet`, `back-confirm`, `back-drawer`
  (each closes on Back, nothing else changes), `back-deeplink` (deep link, touch, Back, Back), `exit-hint` (installed app). Chrome 157 ignores
  the CDP emulated media feature `display-mode`; the scenario tries it and otherwise answers `matchMedia` for display-mode by a script added
  before the page loads. `back-views`, `back-detail` and `back-deeplink` press the browser's Back (Alt+Left through CDP), not `history.back()`,
  so entries the intervention skips count as missing. Mutants `view-change-pushes` (the growing history), `sheet-ignores-back` and
  `deeplink-seeds-untouched` (lower entries added at load, before any activation).

### Fixed
- Shell, phone and tablet drawer: a tap on any navigation entry closes the drawer, also on the entry of the view already shown (before, the hash
  did not change and the drawer stayed open). The desktop sidebar is unchanged. verify overlay scenario `drawer-current`, mutant
  `drawer-stays-on-current`.
- Shell chrome is no longer selectable: a long press or a stray tap on the board title (sidebar head), the view title or the freshness text
  in the toolbar, a navigation entry or group heading, a tab or segment label or a badge inside a control selects nothing and shows no touch
  callout (`user-select: none`, `-webkit-touch-callout: none` on sidebar head, navigation, sidebar foot, toolbar, tabs, segmented, buttons).
  Fields a board puts into the toolbar stay editable. Content (table cells, values, detail text, logs, Markdown, code) stays selectable.
  verify geometry rule `select-chrome` checks both sides; mutants `title-selectable` and `cells-unselectable`.
- `timeline()`: a vertical swipe that starts on a timeline scrolls the page. Before, the box scrolled itself by a few px (phone 390 px: 5 px
  compact, 10 px comfortable; measured scrollHeight 411/416 against clientHeight 406) and the page did not move: `overflow-x: auto` made
  `overflow-y` compute to `auto`, and in the narrow layout the enlarged hit area of the bars in the last row sticks out below the grid.
  `.tn-tl-scroll` now has `overflow-y: hidden` and `.tn-tl-grid` clips in both directions (`overflow: clip`), so the content fits the box
  exactly: measured at 390 px in compact and comfortable, the example board's timeline (history view) 499/499, the gallery timeline 406/406
  and a one-row timeline 67/67 (scrollHeight/clientHeight); a vertical touch drag on each scrolls the page by about 186 px and leaves the
  timeline at scrollTop 0. The horizontal pan of a wide timeline keeps working. The same fault was in `tabs()` (the tab strip was 1 px taller
  inside through the tab's -1 px margin over the border): the separator is now an inset shadow and the margin is gone (same height);
  `.tn-tabs` and `.tn-seg` get `overflow-y: hidden` as well.
- verify, geometry rule `scroll-y` (all pages and views): a scroller (`overflow-y` auto or scroll, also the one `overflow-x: auto` creates) must
  not be vertically scrollable by 1–24 px; a horizontal scroller with `overflow-y: hidden` must not hide 1–24 px either (focus or
  `scrollIntoView` would still move it). Mutant `timeline-hidden-overflow` (the scroller hidden, the grid not clipped) is detected. Not checked: the page itself and boxes that cap their own height with `max-height` (log, menus, list
  popups), where the amount depends on the data. Mutant `timeline-scrolls-vertically` restores the old timeline and is detected; overlay scenario
  `timeline-pan` (touch sizes) drives a real vertical and horizontal swipe, mutant `timeline-catches-pan`.

### Docs
- `docs/shell.md`: section "Back" (levels, history rules, exit hint, deep links and the measured behaviour of Chrome's history intervention),
  options `back` and `exitHint` in the `createApp` table, drawer, chrome selection and scroller behaviour under "Layout behaviour";
  `docs/checks.md` names the Back scenarios. README: one feature bullet for Back by levels. The comments in `gallery/gallery.js`,
  `example/index.html` and `starter/index.html` point to `docs/getting-started.md` instead of the README.

## 0.5.3

### Added
- The visual judge is back as an optional, experimental tool (`tools/judge.mjs`, `tools/lib/judge*.mjs`, `tests/judge.test.mjs`, README section
  "Visual judge"), restored unchanged from 0.5.1. It is never run by `verify`, `lint` or CI, needs its own API key from the environment
  (`TYPESAFEAI_API_KEY`, one provider so far: TypeSafe Jev) and is never a gate. Last calibration: 12 of 25 visible faults and 23 of 167 clean
  pictures marked. Further decision models may be added later.

## 0.5.2

### Added
- `segmented()`: an option takes `count` and `tone` and shows the counter behind its label, in the same form as the sidebar counter (a red 2 in
  the sidebar is a red 2 on the part that holds the two problems).
- `timeline()`: `conflictTone: 'warn'` paints conflicting rows and bars in the warning colour, for boards where an overlap is a risk and not a
  failure. The default stays red.

### Fixed
- README: the sections Inputs, Filters, Forms and actions, Identity, Notifications, Multiple boards and Licence are back. They were cut off by
  accident in 0.5.0 (the file ended in the middle of the Markdown section) while the code and AGENTS.md still pointed to them.

### Removed
- The visual judge (`tools/judge.mjs`, `tools/lib/judge*.mjs`, its tests and its README section) left the kit. On the calibration set it marked
  12 of 25 visible faults and 23 of 167 clean pictures, and it is tied to one provider. It stays on the branch `visual-judge` until a comparison
  of decision models gives a better result. `verify` never used it.

## 0.5.1

### Fixed
- `log()`: the box no longer keeps a swipe to itself (`overscroll-behavior: contain` removed). In a bottom sheet a finger on the log now scrolls the
  sheet; before, nothing moved, also when the log had nothing to scroll. Found on the first real board.

### Added
- verify, geometry rule `scroll-trap`: a scroller in the page content or inside another scroller must not set `overscroll-behavior`; only the one
  scroller of an overlay layer (sheet body, sidebar, inspector, popover) may. Mutant `log-traps-scroll` brings the old log back and is detected.

### Changed
- README “What belongs in the kit” and AGENTS rule 6: the kit is the shared base. A block only one board needs is built in that board from kit parts
  and tokens; it moves into the kit when a second board needs it. (Before: every missing block went into the kit first.)

## 0.5.0

Round 5.

### Stage V: verify for a board outside the kit
- `node <kit>/tools/verify.mjs --board <board folder | tarn-board.json> --base http://127.0.0.1:<port>` checks a running board server: its own CSS/JS
  lint, `vendor.mjs --check` on its kit copy (names the kit version found; the server must deliver the same `VERSION`), geometry (overflow,
  truncation, touch targets, i18n, identity, console), snapshots in the board's own folder with its fixed clock, the generic shell overlay
  scenarios (sidebar, detail, menu over a sheet, sheet) and the animation inventory. The kit's own tests, lint, types and mutants are not part of
  a board run; snapshots live in the board, images and `report.json` in `--out` (default `<board>/.tarn-verify`), never in the kit.
- The board describes itself in `tarn-board.json` (pages with `id`, `path`, `details`, optional `views`, `sizes`, `themes`, `density`; snapshot folder,
  exceptions file, fixed clock, kit copy, lint settings): `tools/lib/board.mjs`, README "Check: verify".
- `node tools/lint.mjs --board <…>` lints a board's own CSS, JS and HTML (tokens only, no `innerHTML`, texts via `t()`, timers, favicon/title)
  against the board's own allow file; its vendored kit copy is not linted. `--write-known` writes the board's inventory.
- The board run feeds the page from the board's server through Node (CDP `Fetch.fulfillRequest`, headers and CSP unchanged), so the own headless Chrome
  needs no network access of its own and `--jobs` works.
- Positive control in `verify --selftest`: a copy of `example/` set up outside the repo as a foreign board (vendor copy, static server) must be green,
  the same copy with injected faults (colour literal, `innerHTML`, a card wider than the page, an edited vendor file) must be red.
- Internal: exceptions, finding groups and finding screenshots moved to `tools/verify/rules.mjs` and `shots.mjs`; snapshots, overlay scenarios and the
  pool take the board's folder, pages and kit URL as options; `tests/version.test.mjs` accepts a top entry marked "(unreleased)".

### Stage N: notifications (browser half) and the phone toolbar
- `createApp({ notifications: { api } })` adds the entry "Notifications" (bell, sidebar) that opens a settings sheet; `openNotifications({ api })` is the same sheet without
  the shell, `notifications()` the controller, `createNotifications({ api, env })` the logic without a DOM (all browser APIs replaceable). States, each with its own text
  (en, de, es, fr): not supported · no https · iPhone/iPad not installed (Share → Add to Home Screen) · server does not push · server not reachable · service worker did not
  start · blocked (how to allow it again) · off (the button that asks; the browser prompt only ever after a tap) · on (test, turn off).
- Server interface, documented in the README so any backend can implement it: `GET <api>/key`, `POST <api>/status`, `/subscribe`, `/unsubscribe`, `/test`. Compatible with
  the parcel board's server as it is (status is a POST on purpose: the endpoint URL is a capability and stays out of URLs and logs; the brief's "GET status" is not used).
- New `js/push-sw.js`: a service worker for push only (`push` shows title, text, icon, `tag`; `notificationclick` focuses or opens the target); no offline cache, no fetch handler.
  The board serves it from its own root; scope and header are documented. Classified as shell, part of the vendor copy and the package.
- The install entry no longer disappears where the browser has no install prompt: on iPhone, iPad and Safari on the Mac it opens the Add-to-Home-Screen steps.
- **Phone toolbar (< 600 px):** theme, density and language move into one settings entry (sheet); the reload button gives way to the freshness text, the freshness text
  gives way before the view title (the gallery title was cut to "Foundati…" since the density button arrived). Verify rule `toolbar-title`, mutant `toolbar-crowded`.
- The sidebar foot is hidden only when all its entries are hidden (was: when any was); head, navigation and foot no longer shrink in a long sidebar, it scrolls.
- Icons `bell`, `bell-off`, `settings`, `share`, `square-plus`. Gallery: demo with every state, live sheets over mocked browser APIs and a mock backend (`gallery/mock-push.js`).
- Checks: overlay scenarios `notifications`, `install-hint`, `settings-phone`; `tests/notifications.test.mjs`; mutants `notifications-ask-on-open`, `install-hint-absent`, `toolbar-crowded`.
- Snapshots deliberately re-baselined: gallery and sample board on the phone (toolbar: settings entry instead of language/density/theme/reload), gallery on the desktop (class `tn-hide-phone`
  on the toolbar buttons), gallery `shell` (notifications demo).

### Stage G: gaps found by the first real board
- **verify (G12):** `load()` returned before the page had loaded: the load event it waited for could be the one of `about:blank`, so the page's scripts ran after the next
  step of the check (`document.readyState` was `loading` in 13 of 14 trial loads). It now returns when the requested document is complete. A snapshot of the shell's density button
  therefore depended on timing (GitHub's 2-core runner, one worker, measured "Compact"; the baseline had "Comfortable"). Every page now also starts from a clean origin (own Chrome: