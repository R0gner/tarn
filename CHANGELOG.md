# Changelog

Format after [Keep a Changelog](https://keepachangelog.com/); versions follow [SemVer](https://semver.org/).
While the major version is 0, minor versions may change the API; every change is listed here.

## 0.56.0

Faster tables on phones, and the free part of a usage bar has a colour of its own.

### Changed
- **Tables on narrow screens:** a table starts directly as a list instead of laying out the wide table first; a row holds only the cells of the
  active mode (no hidden wide cells, no duplicated tags, metrics or sub lines). Metric widths and the wide/narrow decision of the table head are
  measured on a hidden probe instead of restyling every row; on narrow containers after the first paint, widths from the `ResizeObserver` entry.
  Focus survives a mode change. About a third fewer DOM nodes and roughly 35–50 % less time to a painted table with 70–90 rows on a throttled phone.
- **Shell:** the pull-to-refresh head waits for the first table fit; the full timestamp label is set after the first paint.
- **Tile grid:** reads its width from the `ResizeObserver` entry instead of forcing a layout before writing the spans.
- **Formatting:** numbers, bytes, relative times and the collator no longer resolve the time zone; date formatters take the browser zone without
  resolving its name unless `setTimeZone()` set one (new `timeZoneSetting()`). `fmtAgo` says “now” from the catalog (`common.now`, en/de/es/fr).

### Added
- **`--tn-usage-rest`:** a distinct colour for the free rest of a usage bar (light and dark), outside the segment palette. The legend swatch uses it
  in full, the empty track as a light tint. Contrast checked in `tests/contrast.test.mjs` (≥ 6:1 on cards, clear distance to `graphite`).
  found by: board

## 0.55.1

A detail in place follows the data of the view that owns it.

### Fixed
- **`app.detailOf()` with data still to come:** a detail opened in place from another view (`detailOf('jobs', id)`) used the owning view's data as it
  was at that moment. Since 0.55 that view's source loads after the start (or only with the view), so a detail opened early stayed in its loading
  state. Now `detailOf()` loads a source that never loaded, and new data of that source redraws the open detail.
  found by: board

## 0.55.0

Faster start of a board with many views: a view can be loaded on demand, and what the first view does not need waits until it has its data.

### Added
- **ViewDef `load`:** `load: () => import('./views/x.js')` (or a promise of the view's parts): the definition keeps label, group, icon, search and
  `sub`, the rest (render, detail, source, count, countEvery, hidden, title, parent) comes from `load` on first need. The history model follows every
  route at once as before; the shell shows such a view once its parts are there (`loading()` meanwhile where nothing is shown yet,
  `errorState({ onRetry })` if the load fails, a later route replaces a waiting one; a subpage still to load is loaded before its route),
  `app.detailOf()` of a view still to load answers with `loading()` and redraws once it is there, and after the start the shell loads every
  other such view one after another at idle moments. A board measured with 15 views: the start needs the scripts of one view instead of all of them.
- **`app.go()` returns a promise** resolved once the view is shown (at once for a loaded view, after `load()` otherwise): code that acts on the new
  view – opens its search, a sheet – awaits it.
- Example board: the view History is loaded on demand (`load`), so verify walks that path on every run.

### Changed
- **The start:** the first background load of `countEvery` (before: right after createApp) and the loading of views with `load` wait until the
  first view is up – its source has data or an error, a view without a source 1.5 s, at most 5 s – and then for an idle moment
  (`requestIdleCallback`); the navigation is `aria-busy` until those first loads are done. Up to now a board with many counters sent all their requests at once with the first view's, and a slow server answered the
  first view last. docs/shell.md “Views”.

### Checks
- Mutant count-every-late follows the code (the first background load is now in `tickCount`).

## 0.54.0

A compact stat tile: label and value on one line, so a tile with a usage bar and its legend needs about half the height; the legend of a usage bar can
name the free track as well.

### Added
- **statTile `compact`:** `statTile({ compact: true, … })` puts label and value on one baseline (`.tn-stat-head`, the value in `--tn-fs-lg`) and
  tightens the tile's padding; sub and chart follow below, the chart without its extra gap. As a button the legend below uses the full width, only the
  head line leaves room for the way symbol. Without `compact` the tile is unchanged.
- **usageBar `rest`:** with `legend: true` and `segments`, `rest: { label, value?, tone? }` ends the legend with the free track: swatch in the
  track's colour (`.tn-usage-rest-sw`), label, value (default total minus the segments; a given `value` wins; a negative rest is shown with a true
  minus sign). `tone` colours the value with a status token and adds the status text for screen readers. Inside a compact tile the bar, legend and
  head sit closer together (line height 1.2).
- Gallery: the statTile demo has a third storage tile (compact, free track in the legend); docs/components.md and the block table in AGENTS.md
  name both options.

### Checks
- tests/usage.test.mjs: compact markup (head with label and value, none without `compact`), rest entry (sum, given value, minus sign, tone and status
  text, absent without legend or rest).
- Snapshots gallery cards (normal, comfortable; phone and desktop) rewritten with verify --update – the new demo tile, the cards after it shift.

## 0.53.1

verify gives the same verdict on a loaded host: the checks that were now and then red under CPU load wait for states and carry exact event times
instead of depending on how fast the host answers, verify leaves no temporary folders behind, and the selftest budget is re-based to the
grown matrix.

### Fixed
- **verify, gestures with exact event times:** the kit reads a gesture's speed and a double tap from the events' own `timeStamp`; events sent over
  CDP without one were stamped on arrival, so a loaded host made a swipe slow or split a double tap. `segmented-swipe` sends its touch events through
  the new `finger()` helper with the times of a calm host (a held release keeps the real time) – on `tablet-s` the 160 px swipe is shorter than a
  quarter of the pane and switches by speed alone (found by: verify overlay-behaviour/segmented-swipe/swipe-flick-ignored); `image-zoom` stamps the
  desktop double click too and sends the four events of a double tap at once, so the viewer's real single-tap timer cannot fire between them
  (found by: verify overlay-behaviour/image-zoom/–).
- **verify, waits for states instead of fixed pauses:** `segmented-swipe` waits for the panes to rest with an upper bound of 2000 ms (was 350),
  `segmented-swipe-empty-room` replaces its fixed 350/100 ms pauses with the same wait; `media-rail` and `rail-arrows-touch` scroll the row back until it
  has rested for two frames inside the viewport (at most 5 s; were four fixed 200 ms tries, after which the row could still be pushed off screen by the
  grids growing above it: found by: verify overlay-top/media-rail/–), and the flick in `media-rail` waits for the coast to rest per animation
  frame (8 frames and 150 ms; was 150 ms of wall clock, which a renderer without frames passed mid-coast: found by: verify
  overlay-behaviour/media-rail/–); `toggle-button` holds the demo's failing save until it has checked the tap during
  the save (the demo's 0.4 s are wall-clock time; found by: verify overlay-behaviour/toggle-button/togglebtn-busy-tap). Upper bounds only: a fault still fails.
- **verify snapshots settle images:** before the outline every image has loaded or failed (lazy images are switched to eager first). Before, whether a
  lazy image had started, finished or failed (`is-broken`, the ratio of a column image) depended on Chrome's lazy-load threshold, its network estimate and
  the moment (found by: verify snapshot/gallery-comfortable states/–). The baselines already showed the settled state; no snapshot changed.
- **verify leaves no temporary folders:** a green `--selftest` without `--full` (`--mutants`, `--base-report`, `--changed`) returned before removing its
  automatic output folder, and a run ended by a signal or exit 2 kept it; every way out now removes it unless a red report stays (`--out` is never
  touched), and a green run no longer names a report path in a removed folder. The headless Chrome's `SingletonSocket` folder in `$TMPDIR`
  (`com.google.Chrome.*`) goes with its throw-away profile (`chromeSocketDir()`; found by: review).

### Checks
- **Selftest budget 240 → 360 s** (at 4 or more workers, still a flag and never a failure): 240 s was set at 0.16 for 78 mutants and 148 overlay
  scenarios (190 s then); the matrix has grown to 178 mutants and 270 scenarios (about 1.8 times the worker seconds), so every recent full selftest
  was flagged (300–400 s). docs/ci-speed.md, stage 5.
- New mutants `swipe-flick-ignored` (a short flick no longer switches, tablet-s) and `togglebtn-busy-tap` (a tap while saving flips again): both cases
  depended on the host's speed before and had no mutant.
- Unit tests `tests/verify-gesture.test.mjs` (planned event times of `finger()`) and `tests/verify-tmp.test.mjs` (no folders left in `TMPDIR`).

## 0.53.0

One new icon: `book-plus`, a book with a plus, for adding an entry to a diary or a log.

### Added
- **Icon `book-plus`** (Lucide 1.70.0, unmodified; `icons/book-plus.svg`, `js/icons-data.js`, `icons/SOURCES.md`, `package.json` `files`): for a button
  that adds an entry to a thing's diary or log (`button(label, { icon: 'book-plus' })`). The gallery's icon section shows it.

### Checks
- Snapshots gallery foundations (normal, comfortable; phone and desktop) rewritten with verify --update – one more icon cell, the rows of the
  phone's icon grid shift.

## 0.52.0

A stat tile can carry a small chart under its value, and a usage bar can name its segments in a legend – a "free" tile shows how the space is split.

### Added
- **statTile `chart`:** any node (a `usageBar({ head: false })`, a sparkline) drawn under value and sub over the whole width of the tile
  (`.tn-stat-chart`). It never takes the status colour; without `chart` the tile is unchanged.
- **usageBar `head`:** `head: false` leaves the head row away (label left, "x of y · pct" right) where the surrounding tile already shows both.
  The label still names the bar for screen readers (`role="group"` with `aria-label`, or a hidden label when it is a node).
- **usageBar `legend`:** with `segments`, `legend: true` lists swatch, label and value of each segment under the bar. Segments of 0 are left out
  of the legend; colours stay with their position, so a segment keeps its colour when another one is empty.

### Fixed
- **usageBar in a narrow tile:** the grid of the bar has `minmax(0, 1fr)` as its column, so a long legend or sub line wraps instead of making the
  bar wider than its tile.

### Checks
- `tests/usage.test.mjs`: legend (entries, format, empty segments, stable colours), `head: false` (no head row, group name) and the tile's chart
  (position, no status colour, unchanged without it).
- Gallery: a "Free" tile with a usage bar and legend under Stat tiles, a fifth usage bar with legend; snapshots gallery cards and feedback
  (normal, comfortable; phone and desktop) rewritten with verify --update – only those two demos are new, the rest shifts.

## 0.51.0

On a phone the table head fits one line again – one layout button instead of two icons, a quiet count – and a stuck tab bar covers the screen's width, so a bleed card or picture no longer shows beside it.

### Changed
- **tableHead, narrow line:** one layout button (`.tn-thead-layoutbtn`) instead of the two-icon switch. It shows the icon of the next layout and
  names it (“Show as Table”, locale key `thead.layoutTo` in de/en/es/fr); a tap draws that layout (two layouts: the other one, more: the next in
  the order). `head.setLayout(v)` updates it. The switch took about twice the room and cut the sort name short on a phone; the wide line keeps it.
- **tableHead count:** a quiet caption in body size and `--tn-text-2` instead of bold text – it names the rows, the sort and the buttons are what a
  reader works.
- **Stuck tab bar and main filter bar on a phone:** a `segmented()` pane bar, `tabs()` or main filter bar that stands right in the content reaches the
  screen edges below 600 px (margin and padding by `--tn-page-x`). A bleed card or a bleed hero below it is that wide, and with a band only as wide as
  the content their rows and pictures showed beside the stuck bar while scrolling. Wider screens keep the content's width.

### Fixed
- **log():** the source shortens with “…” before a line gets wider than the log. With a long time (“yesterday 10:05 PM”) and a long source a narrow
  log stuck out of its column.

### Checks
- verify scenario `thead-layout-narrow` (one button on the narrow line, its name and icon follow the layout, the wide line keeps the switch); scenario
  `sticky-top` measures the tab bar's band (screen edges on a phone, content width wider); the `overflow` rule allows the tab bar the page edge on a
  phone, like a bleed card. Mutants `thead-layout-switch-narrow`, `segbar-band-content-width`, `segbar-band-too-far`, `segbar-band-desktop`.
- Snapshots gallery table, media, density and viewtabs rewritten (the new head and band). The gallery's crowded head in a narrow card is 17em
  wide instead of 23em: with one layout button the wider card had room for everything, and the mutant `thead-count-squeezed` (count squeezed by
  the sort) was no longer seen.

## 0.50.0

Every exported building block has a documentation entry, and lint keeps it that way; the kit's texts, demos and commit messages carry no board's vocabulary or ticket numbers.

### Added
- **Lint rule `docs`** (kit only): every block exported from `js/tarn.js` needs an entry in `docs/*.md` – an inline code span that begins with its
  name (`keyFigures({ … })`, `CATEGORY_COLORS`); fenced code blocks do not count. Exceptions per module in `tools/lint/allow.json` `docsModules`
  (empty). Together with `gallery` it means: a new block without a gallery entry or without a docs entry is red.
- **Positive control** of both rules in `verify --selftest` (`tools/verify/coverage.mjs`, no browser): on a temp copy a removed docs entry, a removed
  gallery call and a new block without either must each be found.
- **Rule `commit-message`** in verify's lint stage (`tools/lib/commits.mjs`): the messages of the commits since the last release tag must not
  carry a ticket number of a board's project (`FUN-1`, `W2C-1`, `HL-1`) or a board's name; skipped without git or without a tag (a shallow clone).
- Docs entries for `backLayer()`, `promValue()`, `DENSITIES`, `getDensity()`, `resolveLocale()`, `softParts()`, `getByteUnits()`,
  `collator` and `errorState()`.
- AGENTS.md: section “Commits” – messages, comments, demos and docs in the kit's own words, without ticket numbers, board names or one board's details.

### Changed
- Gallery demos, docs examples and source comments use neutral examples (hosts, books, archives, backups) instead of one board's trackers, films
  and areas. No code changed. The gallery's locked segmented option reads “After backup”; verify scenario `segmented-disabled` reads its new texts.
  Snapshots of the gallery pages whose demo texts changed were rewritten.

## 0.49.0

The two arrow buttons of a sideways row and of an image strip stand over the row's edges again: round, 44 px (48 comfortable), vertically on the first picture, faded in while a mouse hovers the row and always there on touch.

### Changed
- **`mediaRail()` and a horizontal `imageStrip()` put their arrows over the row again.** Two round buttons (`tn-rail-arrow`, 44 px compact and
  48 px comfortable, on the media veil) sit `position: absolute` in a wrapper around the scroller – `.tn-mrail-body` in `mediaRail()`, the existing
  `div.tn-imgstrip-wrap` for the strip – over the row's left and right edge (`--tn-s2` inset), vertically on the middle of the first card's picture
  (`--tn-rail-arrow-y`, measured by `js/media.js`; the strip uses 50 %). The heading of a row no longer carries them (`section()` gets no `actions`)
  and the strip no longer has a line above it. With a mouse the arrows rest at opacity 0 and fade in while the row is hovered or holds a keyboard
  focus; a touch screen (`any-pointer: coarse`) always shows them. The width rule stays: from 700 px, and below while a fine pointer is there; a
  narrow touch screen without one has none. At an end the arrow there is `disabled` and `visibility: hidden`, so a row whose cards all fit shows
  neither; `railTarget()`/`railEnds()` and the focus hand-over are unchanged.
- **Removed classes:** `.tn-mrail-nav` and `.tn-imgstrip-nav` (and their `[hidden]` and display rules) are gone; `.tn-imgstrip-wrap` is no longer a
  flex column with a line above the strip. A board that styles or targets those classes must switch to `.tn-rail-arrow` / `.tn-rail-prev` /
  `.tn-rail-next` (and `.tn-mrail-body` for the row).
- The arrows take their size from the new token `--tn-rail-arrow` (`var(--tn-sz-44)`, comfortable `var(--tn-sz-48)`); the symbols are 20 px, the
  opacity transition runs on `--tn-t-open` (0 ms under reduced motion).
### Added
- verify scenario `media-rail` reads the new buttons (`.tn-rail-next` / `.tn-rail-prev`): the start arrow is disabled and invisible, the visible
  arrow pages to a card's start, a row that fits shows none – and with a mouse the forward arrow has opacity 0 before the row is hovered and 1 after.
- Scenario `rail-arrows-touch` (touch at 1440×900 and 390×844) now checks where the arrows sit: the forward arrow lies inside the track's box, over
  its right half, vertically on the first picture, not in the row's heading, and a hit in its middle reaches it; after one step the back arrow
  mirrors it on the left. On touch the forward arrow is fully visible without a hover.
- Mutants `rail-arrows-in-head` (the arrows fall out of the row into the flow above it), `rail-arrows-always-on-mouse` (the arrows never rest
  invisible) and `rail-arrows-hover-only-on-touch` (a touch screen would have to hover to see them); `rail-arrows-hidden-on-touch` targets `.tn-rail-arrow`.
- Gallery “Cards with pictures”: the demo texts describe the new place and visibility of the arrows.

## 0.48.0

Anchored menus and popovers stay in the area of their trigger and begin at its left edge, every input pop-up holds the page, and sideways rows show their arrows on a touch screen at tablet and desktop width.

### Changed
- **An anchored popover stays in the layout area of its trigger.** `placeOverlay()` takes `within` (the trigger) and keeps the overlay in the area the
  trigger stands in – the main column with its toolbar, the sidebar, the inspector or an open sheet – cut with the viewport. `align` is the preferred
  edge: `'start'` (the trigger's left edge) begins there while that side has room, otherwise the overlay closes with the trigger's right edge, otherwise
  it is pushed into the area with a 4 px margin. Only an overlay wider than its area goes to the viewport, 4 px inside (as before). `menu()` now
  defaults to `align: 'start'`; the info explanation, filter popover, combobox list, board switcher, source pop-up and the global search pass their
  trigger as `within`.
- **`mediaRail()` shows its arrow buttons from 700 px, on a touch screen too.** The rule that hid them on `pointer: coarse` is gone: a touch laptop or
  a monitor with touch at tablet/desktop width pages with the arrows like a mouse does. Only a narrow touch screen without a fine pointer
  (`max-width: 699.98px and (not (any-pointer: fine))`) keeps the finger alone; the flick coasts on as before (no scroll snap on touch). The fit and
  end states stay: hidden when everything fits, disabled at an end.
### Added
- Gallery: Feedback › “menu() at the left edge of the content” – a text button at the left edge whose menu is wider than the button and stays in the
  main column.
- verify rule **`overlay-anchor`**: an anchored dropdown lies in the area of its trigger and hangs on it (left edge, else right edge, else pushed in;
  wider than its area: the viewport); checked with the menu scenarios (`menu`, `menu-left`, `range-menu`, `sheet-menu`), `info`, `combobox`, `thead-wide`,
  `fresh-sources`, `global-search` and `board-switcher` from 700 px (below, the menu is a bottom sheet), also in the generic `menu` scenario of a board
  run. Mutant `menu-crosses-sidebar`.
- **A horizontal `imageStrip()` pages with two arrow buttons** above the thumbnails (right-aligned, chevron left/right, labels `media.prev` and
  `media.next`): one click moves about a visible width, disabled at the ends, gone when everything fits, the same visibility rule as `mediaRail()`.
  The strip stands in a wrapper `div.tn-imgstrip-wrap` (the `ul` keeps `opts.className`); `column: true` has no arrows and no wrapper. The
  `railTarget()`/`railEnds()` logic of js/media-data.js is reused. Gallery “Cards with pictures”: a long strip demo.
- verify scenario `rail-arrows-touch` (emulates 1440×900 with touch and 390×844 with touch: arrows and paging on the row and the strip, none on the
  phone) and mutant `rail-arrows-hidden-on-touch`. Scenario `media-rail` now expects arrows at tablet-s (700, touch) and pages there too.
### Fixed
- **The dropdown of `menu()` ran over the sidebar**: a menu on a text button at the left edge of the content was right-aligned at the button (the old
  `align: 'end'` default) and reached into the sidebar, although there was room on its right. It now begins at the button's left edge and stays in the
  main column.
  found by: board
- **The toolbar's source list and the global search pop-up hold the page too.** Up to 0.47 a wheel or swipe outside the pop-up at the
  freshness text (sources, Reload) or the search hits scrolled the page behind it; both now take `holdScroll()` while they are shown, like every
  other overlay that takes input. verify `overlay-scroll` covers `fresh-sources` and `global-search` (board run: `search-field`), mutants
  `sources-scroll-page` and `search-scrolls-page`. A `steady` scenario ignores the check's own scaffolding (`data-verify-ignore`) when the view redraws.
  found by: board
- **A touch laptop or a desktop monitor with touch had no arrows on a sideways row** (mediaRail, and imageStrip had none at all): the coarse-pointer
  rule hid them although the window was wide. The arrows now follow the width and `any-pointer: fine`.
  found by: board

## 0.47.2

verify accepts the swipe pane of a bleed hero as well: its geometry check, a new overlay scenario and two mutants cover it.

### Fixed
- **verify, the swipe pane of a bleed hero** (0.47.2): the geometry check now treats a swipe pane that holds `.tn-hero-bleed` as bleed, like the
  pane of a bleed card; the new overlay scenario `segpane-hero-bleed` checks that the picture reaches both screen edges, is not cut off and the
  pane stays on the screen; the mutants `segpane-clips-hero-bleed` and `segpane-hero-bleed-too-far` prove both cases.


## 0.47.1

A bleed hero in a swipe pane reaches the screen edges.

### Fixed
- **`hero({ bleed: true })` in `segmented({ pane, swipe })`** (0.47.1): the swipe pane clips sideways and cut the hero off by the page edge
  on a phone; a pane that holds a bleed hero now reaches the screen edges itself, as it already did for a bleed card.

## 0.47.0

A hero picture can lead to the thing's page: a teaser on an overview opens the page, not the image viewer.

### Added
- **`hero({ go: 'sub' })`** (0.47): a hero picture can lead to the thing's page (a teaser on an overview) instead of opening its images.
  `go` works together with `onImage`, the picture button carries `data-go="sub"` and shows the pointer instead of the zoom cursor; a button
  with the same target in `kids` names the page.
- verify rule **`go-symbol`**: a hero picture counts as a picture (`data-go="sub"` needs no arrow); a hero picture with `go` that still shows
  the zoom cursor is a finding. Mutant `hero-go-zoom`.

## 0.46.0

A button carries at most one symbol, a menu opens as a sheet from below on a phone, and an open menu or popover holds the page behind it.

### Changed
- **`button({ go })` draws no arrow any more.** `go: 'view' | 'sub'` only marks where the button leads (`data-go`): a view change is what a reader
  expects of a button, its text names the target. Rows, tiles, tables, the titles of `mediaRail` and `section` and text links keep their symbol.
  With both `icon` and `iconAfter` only `icon` is drawn: a button carries at most one symbol.
- **`menu()` below 700 px opens a bottom sheet** (`openSheet({ kind: 'menu' })`, titled with `label` or the anchor's name) instead of the dropdown:
  the same entries as full-width rows, the label wraps, every hint (the reason of a disabled entry) is a line of its own under it. Swipe down, Esc and
  Back close it; a real width change closes it like the dropdown. From 700 px the dropdown stays. Opened by a tap the list holds the focus (no ring
  on an entry), by a key the first or checked entry.
- **A text trigger of `menu()` carries the chevron only**: an icon the button brought goes (`menu(button('Manage backup', { icon: 'settings' }))` →
  “Manage backup ⌄”). The kit's own sort trigger of a phone table and the range selector in the toolbar lost their leading icon as well.
- **Menu entries are separated by a hairline** (`--tn-sep`, on the entry's edge, no height change), in the dropdown and in the sheet, as the kit's
  lists do. An explicit `'-'` separator keeps its air above and below and stays the stronger break between groups.
- **The scroll lock lives in the core**: `holdScroll()` (js/overlay.js) returns a release; counted, so a menu inside a sheet and the sheet share
  it. `lockScroll(on)` of js/sheet.js stays and uses it.

### Added
- verify rule **`one-icon`**: a visible text button with more than one symbol. Rule `go-symbol`: a button with `go` that still shows an arrow.
  Mutant `button-two-icons`. Lint rule **`one-icon`**: a `button()` call whose options literal sets both `icon` and `iconAfter` (kit and boards).
- verify scenarios **`menu-sheet`** (phone: a bottom sheet at the screen's bottom edge, a disabled entry's reason under its label and uncut, Back
  closes only the menu sheet; wide: a dropdown) and **`menu-sheet-toast`** (a toast of a menu item stays after the sheet is gone).
- verify **`overlay-scroll`**: with an input overlay open (menu, sheet menu, range menu, filter popover, combobox list, board switcher, info
  explanation) a wheel outside it on a desktop size, a swipe outside on a phone, leaves `scrollY` and the overlay at its anchor unchanged, while a
  long list inside the overlay still scrolls. Mutant `menu-scrolls-page`.
- Gallery: Buttons › “button() with go”; Feedback › the menu demos with a disabled entry and a long reason. Sample board: the job's “More actions”
  menu has a disabled “Restore” with its reason.

### Fixed
- **The page behind an open menu or popover scrolled**: a swipe beside an open menu moved the page and left the menu hanging over other content.
  The menu dropdown, filter popovers, the combobox list, the board switcher and the info explanation now hold the page while they are open, like the
  sheet always did; tooltip, data card and toast take no input and hold nothing.
  found by: board
- **A toast shown by a menu item while its sheet closes** went with the closing dialog: `overlayHost()` skips a dialog that is closing
  (`data-closing`).
  found by: review
- **The kit's sort trigger and range selector** showed an icon and the chevron, two symbols in one button.
  found by: verify one-icon/gallery table/–
- **`verify --board`**: the generic menu scenario measures a phone's menu with the sheet's budget (`panel`), since it is a sheet there.
  found by: board

## 0.45.0

A thing's page: its big picture is the page's head, a section's heading leads to all of its things, and its pictures get a page of their own.

### Added
- **`hero({ head: true, … })`** (js/media.js, docs/shell.md “A hero as the page head”): the hero is the head of its page. It must start the
  view's content (wrappers without own room are fine). On a phone the picture begins at the screen's top edge under the transparent toolbar; the
  toolbar hides title and freshness text and draws its buttons round on the media veil (`--tn-media-veil`, `--tn-text-on-media`). Once the
  picture has scrolled under the toolbar the toolbar returns with its surface, separator, title and freshness text; scrolling back makes it
  transparent again (short transition, none with reduced motion). Wider the layout stays and only the toolbar's title waits while the picture is
  in view. Without a picture or with a broken one the normal toolbar stays (fallback); the toolbar's `h1` stays in the document, hidden only
  while the hero's `h2` is in view. No extra history entry, Back unchanged. Gallery: the device page under “Cards with pictures” (with and
  without a picture).
- verify: overlay scenario `hero-head` (phone and desktop, plus the fallback page); mutants `hero-head-title-visible`, `hero-head-gap`,
  `hero-head-back-no-veil`.
- **`section(title, { onTitle, go })`**: the title becomes a button to all of the section's things (a cast, all images, a whole catalog) – the
  same heading button as `mediaRail({ onTitle })` (shared `sectionTitleButton()`), the counter stays beside it, `actions` on the right; `go: 'sub'`
  shows the arrow, `go: 'view'` the link symbol. With `fold` the title row already folds and `onTitle` is ignored. verify (`go-symbol`, `touch`)
  covers the new button; gallery: Cards › “section({ onTitle, go })”.
- **`imageStrip(images, { column: true })`**: the image page of a thing – large images one under the other at the full content width, each in its
  own aspect ratio and never cropped, the strip's corners and a token gap; a known `width`/`height` reserves the place, otherwise a calm 16:9
  surface until the image loads, from the third image on lazily. The large `src`, Up/Down for the focus, a tap opens the viewer at that image; on a
  wide screen the column stops where a 16:9 image still fits the window. Gallery: States › “imageStrip() and openImageViewer()”. verify: overlay
  scenario `image-column` (the third image opens the viewer at 3 / 4, Back closes it and leaves the page where it was, no image wider than the
  content, the images stacked), mutant `image-column-opens-first`.

## 0.43.0

A dense list row for things with a name, a year and many chips: the year after the title, a value on the title's line.

### Added
- **`mobile: 'suffix'`** for a table column: a short quiet fact right after the title on its line in list mode (a year after a name, a version), inside
  the title's two-line clamp; a wide table keeps it as its own column. Gallery: Colours › “A dense row: a suffix, a value, measurements, chips”.
- **`wide: false`** for a table column: the opposite of `mobile: 'hide'` – a chip, measurement or sub-line value only the list row shows, no column
  in the wide table (a phone row's chips that a wide table has no room for). Pure part `wideColumns()`, unit test.

### Fixed
- **A value in a row with measurements** (`mobile: 'value'` beside `mobile: 'metric'` columns) stands on the title's first line, right of the title.
  The grid of such a row had no place for it: it fell into an implicit line of its own below the measurements and chips and made every row one
  line taller. It is one line high, its content centred on the line (a mark beside a number on the text baseline made the line 3 px taller).
  verify rule `first-line` checks the value as well, mutant `value-own-line`.
  found by: board
- **A mark in the toggle's place of a row with measurements** (`mobile: 'action'` with `mark('check')` instead of a toggle) is centred on the title's
  first line like a toggle; it sat at the top of that line, 6 px above the title.
  found by: verify first-line/gallery colours/–
- **A table in a wrapper below a `tableHead()`** (a grid/table switch): its head row sticks right below the table head; before it stuck at the head's
  own height and slid behind it. verify scenario `sticky-top` checks it, mutant `thead-wrapped-under-head`.
  found by: board

## 0.42.0

The head of a thing's page as a kit part, and readable reasons in a menu.

### Added
- **`hero({ image, title, kicker, sub, onImage, imageLabel, bleed }, ...kids)`** (js/media.js, docs/components.md “Cards with pictures”): the head of
  a thing's own page – its wide picture across the full width without a card frame, the title on the picture's lower edge on the media veil, the
  chips, a line of text and the page's actions below the picture on a phone and on the picture's veil where the hero is 600 px or wider (then at
  least 3:1). Only the picture is a button (`onImage`, named by `imageLabel`): a tap on the title, a chip or the text never opens it.
  `bleed: true` reaches the phone's screen edges at page level. Token `--tn-fs-hero` (26 px, comfortable 34 px). Gallery: “Cards with
  pictures” → hero() (at page level with bleed, and its states).
- verify: the overflow rule lets `hero({ bleed })` reach the screen edges on a phone like `card({ bleed })` and `mediaRail({ bleed })`, no further and
  not on a desktop; mutants `hero-bleed-too-far`, `hero-bleed-desktop`.

### Changed
- `menu()`: the reason (`hint`) of a disabled item always stands on its own line under the label; beside the label a reason squeezed label and
  reason into two narrow columns on a phone. The fit check of a hint runs again once the menu sits at its place. found by: board

## 0.41.0

Rows that scroll sideways coast on after a flick on touch, and what sticks at the top of a page starts where it sticks.

### Changed
- **mediaRail() and imageStrip() do not snap on touch** (`pointer: coarse`): a flick coasts on like the page does vertically. With mandatory
  snapping the coast ended at the next snap point – measured with a touch flick of 120 px in 60 ms on a long row: 405 px after the finger lifted
  with snapping, 756 px without – and a slow swipe jumped a whole card; on a phone the row felt as if it stopped right after release. A mouse
  keeps the snap (arrows, wheel). verify scenario `media-rail` measures a flick on touch, mutant `media-rail-snaps-touch`.
  found by: user
- **Sticky controls and table heads at the top of the content start where they stick.** At the top of the page the tab bar and the main filter
  bar sat a few px lower (the content's top room: 4 px on a phone, 8 px from 600 px) and a sticky table head below that room and its card's
  border (13 px on a phone, 17 px from 600 px, 13 px below a tab bar): scrolling, they slid up by that much and only then stuck. Now the tab bar
  and the main filter bar reach up to the toolbar, and the shell pulls the first card of the content up over the gap when it starts with a sticky
  table head (`tableHead()` or a table's head row) and nothing but fixed controls lies above it – also inside a wrapper of the board's own in a
  tab pane (`.tn-card.is-pulled`, `--tn-pull`; its top corners square). verify scenarios `sticky-top` and `sticky-top-filter` compare the
  place below the toolbar at the top of the page and 200 px down; mutants `sticky-head-gap`, `sticky-bar-gap`.
  found by: user

### Fixed
- verify `overflow`: a sticky table cell is no longer reported as sticking out of its row. A page opened scrolled to a section further down
  showed the head row of a table above it moved down by sticky positioning – inside its table, on purpose; a board needed an exception for it.
  found by: board

## 0.40.0

Back as in a native app: it goes back the way the user came – a detail on a detail, a jump into another view and back again – instead of one
detail level per view.

### Changed
- **Back goes the way the user came** (`navStack` in `js/levels.js`, docs/shell.md “Back”, a table of the rules):
  - a detail opened from inside the open detail (a row or a link `#/view?open=…` in it, `app.open()`) stacks on it; Back returns to the first
    detail where it was scrolled to. Before, it replaced it and Back closed both.
  - a link or button in the content into another view (“Open in …”, a tile, `app.go()`, a hit of the global search, an address set from outside
    while the board is open) is one entry more; Back returns to the view and detail it came from, page and detail where they were scrolled to.
    Before, the new view replaced the one below: Back went to the new view's list, then to the default view, and the view the user came from
    was gone.
  - an entry of the navigation (sidebar, phone drawer) still starts over at the top level; a tab, filter, sort or range of the same view still
    replaces (Back leaves the view – a tab is a way of looking at the same thing, not a place the user went to).
  - ✕, Esc and a swipe close all details of the page; a row of the list while details are stacked (the inspector beside it) takes their place.
  - at most `MAX_LEVELS` (8) entries: a longer way drops the oldest entries above the base entry.
  found by: board
- `app.go(view, { replace: true })` works for any view (0.38.1: subpages only); `app.open(id, { stack })` overrides where the tap came from
  (a board that opens a detail after a request).

### Added
- **Back in the head of a stacked detail** (inspector, panel and bottom sheet alike): one level down, like the browser's Back. The button is in the
  head only while there is a detail below; `openSheet({ onBack })` / `sheet.update({ onBack })` give a sheet of your own the same arrow. Gallery
  states: “A detail on another detail”.
- verify scenarios on the sample board: `back-stack`, `detail-back-button`, `back-link`, `back-tab`, `back-depth`, and `sub-back-scroll` (the
  toolbar's Back on a subpage returns to where the page below was scrolled to – the 0.38.1 fix had only the board's own test; the browser's own
  scroll restoration behind it does not reproduce in headless Chrome, the scenario checks the result). Mutants `detail-no-stack`,
  `detail-scroll-lost`, `detail-back-dead`, `link-replaces`, `tab-pushes`, `no-depth-limit`, `sub-back-button-scroll-lost`. The sample board's
  jobs “Media library scan” and “Thumbnail generation” link each other in their reports.

### Checks
- `global-search-phone`: a pick is one entry more, Back returns to where the search began (before: the hit's detail, then the start view).
- `view-change-pushes`, `sub-forgets-origin`, `sub-scroll-lost` patch the moved code (same faults).

## 0.39.1

A board that keeps its search over everything on one view only.

### Fixed
- **`app.search.open({ mode })` works on a view with `search: false`**: from 600 px the call focused the field inside the hidden toolbar slot, so
  nothing opened – an “Add …” button on a view that has only its own list search did nothing on a desktop (the phone's full-screen search
  worked). The field now shows for that task and goes again when the search closes; `open()` without a mode and “/” still do nothing there.
  docs/shell.md “Global search”. The overlay scenario `global-search-mode` opens a mode on the sample board's view without the search and checks
  the field, its focus and that closing hides it; new mutants `gsearch-off-mode-hidden` and `gsearch-off-field-stays`. found by: board

## 0.39.0

A colour concept: categories, statuses, ratings and actions each have their colour, so a page is no longer grey on grey with every action in the
accent (docs/design.md “Colours”, gallery page *Colours*).

### Added
- **A colour per key**: `categoryPalette({ fixed, order })` returns the board's one `colorOf(key)` – a fixed colour (name or position), else the
  position in the board's order, else `categoryColorFor(key)`, a stable hash (FNV-1a) of the key's text: the same colour on every view and in every
  session. `tag(text, { key })` takes the key's hash colour without a palette; `badge(text, { color })` is a category's badge (a counter per source).
- **Rating tokens**: `--tn-rating` (yellow, stars) and `--tn-love` (pink, a heart), each with `-text` and `-bg`; fill ≥ 3:1 against the card and
  on its own surface, text ≥ 4.5:1, light and dark (tests/palette.test.mjs).
- **Tones for switches**: `toggleButton({ tone })` and `iconButton({ tone })` wear their own colour while on – `'love'` a pink heart, `'ok'` a green
  check, `'rating'` a yellow star, any status or category colour (`ACTION_TONES`); without a tone “on” stays the accent.
- **`mark(icon, { tone, label })`**: a state as a symbol in its colour (the green check of a done row, a yellow star beside a rating).
- **verify content rule `primary-once`**: more than one primary button in one card, section, form, sheet, detail or view outside these. Mutant `primary-twice`.
- **Gallery page *Colours*** (Core · Tokens): the palette in both schemes, a palette per key, the tones, switches in their tone, an action group with
  one primary action, a list with coloured chips and a green check. Symbol `swatch-book` (Lucide).

### Changed
- **ratingField's stars are `--tn-rating`** (yellow) instead of the accent.
- **A plain list row's toggle stands in the middle of the row** (over title, chips and sub line, like the chevron beside it); 0.37 had put it at the
  title's first line, where a check looked lifted above the row's middle. Rows with measurements keep it at the title's first line. verify rule
  `row-middle` (mutant `action-first-line`); `first-line` now checks rows with measurements only (mutant `action-metrics-centred` replaces
  `action-row-centred`). found by: board
- **A list row's action column is as wide as a toggle in every row**: a row without its mark (a check only on done rows) or with a smaller `mark()`
  keeps the column, the values of every row end at the same x.

## 0.38.1

From a board's clean-up after its move onto the kit: the board dropped its own router and lets the shell own the URL; three things it
needed for that were missing, and Back from a subpage lost the scroll position of the page below.

### Added
- **`backLayer(close)` is exported**: a layer the board draws itself (e.g. a map's three-step sheet) takes one Back level like a sheet, Back
  closes it first; the function returns the release for when it closes another way. Before, only the kit's own sheets, dialogs and the image
  viewer had it, and a board's own `history.pushState` made Back leave the view (the shell's model did not know the entry). Gallery: “A board's own
  layer”; docs/shell.md “Back”. found by: board
- **`app.go(view, { params, replace: true })`**: a subpage takes the place of the subpage on top instead of stacking on it – another item of the
  same kind chosen on the subpage; Back returns to the page it was opened from. `subStackFor(…, { replace })` in `js/levels.js`, unit test. found by: board
- **`app.back()`**: what the toolbar's Back does (a subpage returns to the page below as it was left, elsewhere one step back), for a form page that
  closes itself after Save or Delete. found by: board

### Fixed
- **The toolbar's Back on a subpage returns to the page below where it was left**: the shell scrolled it there, then the browser's history step
  put back the scroll position it had saved for that entry – the top, when the entry was pushed after the subpage had scrolled up (a deep link
  whose first touch opens a subpage). In levels mode the shell now sets `history.scrollRestoration = 'manual'`: it keeps the position of each
  page itself. The sample board does not show it (its pages render at once); the board's own browser test does. found by: board
- **Lint `i18n` no longer reads code between two string literals as text**: the rule matched quotes pairwise across the code, so the closing quote
  of an empty string and the opening quote of the next literal enclosed what stood between them; with a regular expression there
  (`.replace(/x/g, '').replace(/ß/g, 'ss')`) it reported „).replace(/ß/g, “ as visible text, and the board had to rewrite correct code to get past
  it. Literals are now read left to right as a tokenizer does, regular expression literals are skipped (`stringLiterals()` in `tools/lint.mjs`,
  also used by the `emoji` rule). A real literal with an umlaut next to a regex is still found, and so is one with the other quote inside
  ("it's Müll", which the old pattern missed). found by: board

## 0.38.0

From the Heimkino board's move of its release search and global search (FUN-243 B11, FUN-241).

### Added
- **verify --board checks the global search with the board's own query**: `tarn-board.json` `"search": { "query": "…", "view"? }` adds the overlay
  scenarios `search-field` (from 600 px: the toolbar field, hits in groups, the pop-up on top, Esc closes it, the address stays) and `search-phone`
  (the full-screen search with the focus in its field; Back closes it, the address stays). Before, a board's global search was not checked at all; the
  kit's own scenarios run only on the gallery. The sample board searches its jobs and hosts (`createApp({ search })`), the foreign-board control of
  the selftest types “backup”.

### Fixed
- **The toolbar's search field gives the view's title its room**: where the field (at least 120 px) would leave the title less than that, it
  becomes the search icon of the phone (it opens the full-screen search); measured on the toolbar's width, back to the field when there is room.
  Before, a desktop with the inspector open cut the title to a sliver (“Jobs” in 18 px, the sample board with a search). found by: verify
  clip/board jobs?open=offsite-sync/–
- **A menu item's label is never cut for its hint**: where label and hint do not fit side by side, the hint stands below the label (a description);
  a short hint (a key, a reason) stays at the right end of the line. Before, the hint took the label's room: the Heimkino menu “Release verwalten” read
  “Relea…”, “Ver…”, “To…” beside three-line descriptions. Gallery: “Manage backup” in Menus and feedback. verify scenario `menu-hints`, mutant
  `menu-hint-squeezes`. found by: board

## 0.37.0

Gaps the Heimkino board found while moving its views (FUN-239, K8: B4 torrents, B5 gallery, B9 detail pages, B6 agent): every one was worked
around in the board or listed as an exception there; the kit now does it, and a check says when it comes back.

### Added
- **`table({ status })` may return `{ tone, label }`**: the row's dot keeps the tone's colour and is named by the board's word (“Seeding”) instead of
  the kit's general “OK” – on the phone the dot before the title is the state. A plain tone keeps the kit's name. Gallery: the transfers list.
  verify scenario `table-status-name`, mutant `table-status-name-lost`. found by: board
- **lint rule `icon`**: a literal symbol name the kit does not have (`icon('trash')`, `iconButton('trash', …)`, `{ icon | iconPressed | iconMixed |
  iconAfter: '…' }`); a board run checks against the names of its own kit copy. `icon()` marks an unknown name (`data-icon-missing`) and verify's
  geometry rule `icon` names it at run time. Before, an unknown name drew an empty symbol without a word (the Heimkino board asked for `trash`).
  Mutant `icon-unknown`. found by: board
- **verify reports a ResizeObserver loop** as a console error: Chrome hands it only to `window.onerror`, so the console rule never saw it.
- **verify rule `first-line`**: a list row's toggle not centred on the title's first line. **`clip`** also counts an ellipsis that has no room for one
  letter and “…” (it shows a cut piece of the text and no “…”). The `align` rule takes a deliberate negative margin (a box reaching past its line
  equally on both sides) as the aligned box.

### Changed
- **A list row's toggle stands at the title's first line** (`mobile: 'action'`): its centre on the centre of that line, also with a two-line title and a
  sub line (before: centred over the whole row, a two-line episode title's check sat under its first line). Rows without measurements do not get taller;
  in rows with measurements the dot, the title and the chevron are centred on the toggle. Gallery: episodes list. Mutant `action-row-centred`.
  found by: board (Heimkino season page, listed as an exception there)
- **The narrow `tableHead` line keeps its count**: the sort name shortens first, with no room for a letter and “…” the sort button shows only its arrow;
  only then does the count shorten (with “…”). Before, the count got what the sort left and “52” was drawn as “5”. Gallery: a crowded head in a narrow
  card. Mutants `thead-count-squeezed`, `thead-sort-sliver`. found by: board (Heimkino gallery, phone)
- **The wide `tableHead` line**: the search field gives way before the filter buttons, a yes/no filter button never shrinks (a chosen filter's count
  badge is not part of the measurement; at a medium tablet width a yes/no label stuck out 3 px, an options button's chevron 8 px). Mutant
  `thead-filters-shrink`. found by: board (Heimkino agent › fund, FUN-238)

### Fixed
- **No ResizeObserver loop** from `table`, `tableHead`, `tiles` and `timeline`: each watched the element whose height its own callback changes (a table
  turning into a list at its first draw on a phone, a head turning wide, a new column count, the timeline's rows). They follow a ruler now
  (`widthRuler()` in `js/dom.js`: as wide as the element, one line high, out of the layout). Mutants `table-resize-loop`, `tiles-resize-loop`.
  found by: board (Heimkino season/episode tables, agent › actions; the board's browser test ignored the message)
- **`mediaRail` keeps its place** when its page is taken out and put back (a board that keeps its view's node under a subpage: Back showed the row at
  its start). Scenario `media-rail-back`, mutant `media-rail-back-lost`. found by: board (Heimkino `rails.js`)
- The global search's “Searching …” line asked for the symbol `loader-circle`, which the kit does not have: an empty spinner since 0.36.0, now `spinner`.
  found by: lint icon/js/search.js/–

## 0.36.1

Back from a subpage under the board's own router returns to the page as it was left (FUN-237, Heimkino board move; B9).

### Added
- **`app.show(view, { back })`** (`router: 'board'`): what the toolbar's Back on that subpage does. A board whose router pushed the subpage onto the
  page it came from passes `back: () => history.back()`; the toolbar's Back then calls it and the board's router shows the origin with its scroll
  position and open detail. Without `back` (a deep link, nothing below) Back sets `#/<origin>` as before. The choice is the pure `boardBack` in
  `js/levels.js` (tests/levels.test.mjs); docs shell.md “Own router”.

### Fixed
- Under `router: 'board'` the toolbar's Back on a subpage always set a new `#/<origin>` entry, so the origin started at its top instead of where it
  was left (the Heimkino gallery lost its scroll position from a film page). found by: board

## 0.36.0

One search over everything in the toolbar (FUN-235, Heimkino board move; K6): the board says what is found, the kit draws it, on every view and
every width.

### Added
- **`createApp({ search })`**: from 600 px a field at the end of the toolbar with the hits in a pop-up under it, on the phone a search icon that opens
  the search over the whole screen (a modal dialog with one Back level). The kit calls `run(q, { signal, mode, update })` – from `min` characters
  (default 2), `debounce` ms after the last key (default 200), aborted when the query changes; an answer of an older query never replaces a newer
  one – and draws the groups it returns: `{ id, label, items, note }`, a hit `{ key, title, lines, media: { image, ratio, round }, icon, action, onPick,
  go, stay, label }`. `update(groups)` shows the hits of a fast source while a slow one runs. The empty field offers the recent queries (the last six
  that led to a pick, per board; `recent: false`) and `suggest({ mode, signal })`. Keys: `/` opens it, ↓/↑ (PageDown/PageUp) mark a hit, Enter picks,
  Esc closes, clears, leaves. A pick closes the search before `onPick` runs, so a jump replaces the full-screen search's history entry. One line each
  for searching, nothing found and a failure with Try again.
- **Modes** of the same field: `search.modes: { id: { placeholder, label, run?, suggest?, min?, stay? } }`; `ViewDef.search: '<mode>'` makes the toolbar
  search in that mode on a view (a map searching its own places), `ViewDef.search: false` hides the global search on a view; `app.search.open({ mode,
  query })`, `close()`, `refresh()`, `mode`, `isOpen` (an “Add …” button of a view; `stay` keeps the search open for adding several things).
- **One search per view in the toolbar:** on the phone a view's main filter bar keeps the toolbar's search icon; the global icon steps aside there.
- Pure part `js/search-data.js` (`normalizeGroups`, `stepActive`, `addRecent`, the answer cache, `isSearchKey`) with `tests/search.test.mjs`;
  kit texts `search.*` in en, de, es, fr.
- Gallery: the gallery searches its views, books and authors (a slow source, “slow” then “slo”, “fail”, “down”, “zzz”), the shelf as the mode of
  *Cards with pictures*, none on *Chat*, a demo under *Shell and boards* with “Add a book to the reading list” as a mode that stays open.
- verify: overlay scenarios `global-search`, `global-search-phone`, `global-search-mode`; mutants `gsearch-stale`, `gsearch-keys-dead`,
  `gsearch-partial-hidden`, `gsearch-back-leaves`, `gsearch-yield-lost`, `gsearch-mode-sticks`. Docs: shell.md “Global search”, checks.md, the
  block table in AGENTS.md.

### Changed
- Gallery snapshots: the toolbar of every gallery view carries the search (field, on the phone the icon); *Shell and boards* has the new demo.
- `tests/gallery.test.mjs` reads the gallery's views from `const VIEWS` (the list now also feeds the gallery's search).

## 0.35.0

Live tables that stay cheap (FUN-234, the Heimkino torrent list): a table with `order: 'keep'` that is updated every few seconds replaces only the rows
that changed.

### Changed
- **`table({ order: 'keep' }).update({ rows })` works in place** when the rows are the same in the same order (a live update): the drawn rows whose
  content changed are replaced, every other row stays the same element; the rows drawn so far (`pageSize`), the table/list mode and the scroll position
  stay, and only the replaced rows' measurement cells are measured again (their widths are kept per cell until the width changes). A tap or Enter on a
  kept row hands the fresh row to `onRow`. Rows added or gone, a sort change and `update({ resort: true })` draw the list anew as before.
  Before, every update rebuilt all rows, measured the table and the list again and dropped the rows loaded while scrolling: 1.3 s per update for 151
  rows on a phone with 4× CPU throttling, every 2.5 s; now about 0.1 s (found by: board).
- The measuring classes of the measurement grid sit on the measured cells only, not on the whole table (a few new rows no longer lay out every row).

### Added
- verify: overlay scenario `table-live-keep` (the same rows again keep every row element and the mode; a selection replaces only its row); mutant
  `table-live-redraw`.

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