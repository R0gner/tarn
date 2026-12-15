# Checks

The tools that let an agent (or a person) test an interface without looking at it: `verify` (everything in one command), `lint`, `tempo`, `shoot`, and
the same checks for a board that lives outside the kit. For anyone who changes the kit or hands in a board. An optional experimental layer, the
[visual judge](visual-judge.md), is described separately; it is never part of these.

What a script can check lives as a script in `tools/`. **Name the check before the code** (command and expected output), hand in only with a green
`verify`, and give evidence as a command plus a path.

## verify

```sh
node tools/verify.mjs                     # everything: tests, lint, types, geometry, overlays, snapshots, inventory
node tools/verify.mjs --types             # only the type check (about a second)
node tools/verify.mjs --quick             # subset: phone and desktop, dark only
node tools/verify.mjs --only geometry --pages board --views jobs --sizes phone
node tools/verify.mjs --only overlay --scenarios combobox,form-submit
node tools/verify.mjs --changed [<rev>]   # dev loop: only the pages and views the changed files can affect; the full run stays mandatory
node tools/verify.mjs --full --selftest   # the full run, then the positive control: known faults and all mutants must be red
node tools/verify.mjs --selftest --base-report <out>/report.json   # positive control on the report of a full run of exactly this tree
node tools/verify.mjs --jobs 2            # parallel workers (default min(4, cores/2))
node tools/verify.mjs --attach http://127.0.0.1:<port>   # use a running Chrome (own tab, serial)
node tools/verify.mjs --board <board folder> --base http://127.0.0.1:<port>   # a board outside the kit, see below
node tools/verify.mjs --list              # checks, pages, sizes, mutants
```

Output is at most 10 lines; exit code **0 green · 1 finding · 2 measurement refused or environment broken**. The full report (`report.json`) and images are
written only on findings, as paths in the output folder (`--out`, else a temp folder that is deleted when green). `--update` rewrites the snapshots and
checks nothing else (“baseline written”, not green): deliberate only, with the reason in the commit message.

It starts its own headless Chrome (throw-away profile, own PID) and hands it the kit files straight from the repo over CDP (`Fetch.fulfillRequest`, same
bytes and CSP headers as `serve.py`): no HTTP server, no network, so it works in sandboxes that cannot open connections. Tasks are spread over `--jobs`
workers and merged in task order, so findings and snapshots do not depend on `--jobs`. With `--attach` a running Chrome is used instead: the way to go
when focus, frames or a headed browser matter.

**CI:** `.github/workflows/verify.yml` runs `node tools/verify.mjs --ci` on every push and pull request (ubuntu-latest, Node 22, the preinstalled Chrome).
`--ci` always starts its own headless Chrome (`--no-sandbox`, throw-away profile) and refuses `--attach` and `--base`. `.github/workflows/pages.yml`
(manual only) publishes the gallery, the sample board and the start page as a static site.

### The checks

| Check | What it does |
|---|---|
| `tests` | `node --test tests/*.test.mjs` |
| `lint` | `tools/lint.mjs`, below (0.37: rule `icon`, a literal symbol name the kit does not have; `commit-message`: commit texts since the last release tag without ticket numbers of a board or board names, skipped without git or a tag) |
| `types` | TypeScript as a pure type checker over the JSDoc types of `js/` (`jsconfig.json`: `checkJs`, `strict` except `noImplicitAny`). The version is pinned in `tools/verify/types.mjs` (`TS_VERSION`) and fetched with `npx` on demand; offline the check is skipped with a note. Every file starts with `// @ts-check`; new building blocks need typed options |
| `geometry` | per page × size × theme × view (read from the navigation) and open detail: a child sticks out of its container, the page is wider than the viewport, text is cut off without “…” (or with an ellipsis that has no room for one letter and “…”, 0.37), text boxes or flex/grid siblings overlap, siblings in a row are misaligned, words are broken letter by letter (`wordbreak`), a chart axis label is cut at the chart edge or touches its neighbour (`axis`), a scroller traps the swipe (`scroll-trap`), a timeline scrolls sideways, a touch target is smaller than 32 px (Tarn's own minimum, guideline rule 17; hit area measured by `elementFromPoint`; with a mouse the minimum is 24 px, not checked), a translation is missing (`i18n`), a page lacks `<link rel="icon">` or a title “View · Board” (`identity`), a toolbar crowds out the view title at 360–599 px (`toolbar-title`), a section heading sticks to the block above (`section-gap`: a gap smaller than the heading's own gap to its content), a dropdown trigger with text (`aria-haspopup` menu or listbox) has no chevron (`trigger-chevron`; `menu()` adds it to a text button by itself), a plain list row's toggle is not in the middle of the row (`row-middle`, 0.39), a toggle in a row with measurements is not centred on the title's first line (`first-line`, 0.37), a symbol with a name the kit does not have (`icon`, 0.37), console errors (since 0.37 also a ResizeObserver loop, which Chrome only hands to `window.onerror`), and the content rules (`prose`, `banner-info`, `info-length`, `go-symbol`, `one-icon`, `primary-once`, below). Contrast below 4.5 is a warning only |
| `overlay` | opens menu, toast, tooltip, info explanation, detail, sheet, sidebar, board switcher and install button with real input (tap, click, hover, long press), also from an open sheet, and checks: on top (`elementFromPoint`), not inert, focus in the menu or modal sheet. A scenario marked `steady` (its control does not change what the view contains: the range menu, a range choice) also records the boxes of the view's blocks every frame and on every DOM change; a block that moves, resizes, appears or disappears is `overlay-shift`. Plus behaviour cases (panel from the right closes by swipe, Esc and Back; a menu does not close on a height change but on a width change; Esc closes a menu inside a sheet first; a phone menu is a bottom sheet from the bottom edge, its disabled entry's reason under the label and uncut, Back closes only the sheet (`menu-sheet`), and a toast of a menu item stays after the sheet is gone (`menu-sheet-toast`); a tooltip stays on touch; combobox, confirm over a sheet, filter sheet, form submit; notifications flow; Back by levels on the real history of the test Chrome: `back-views`, `back-detail`, `back-deeplink` (these press the browser's own Back, Alt+Left, so entries Chrome's history intervention skips count as missing), `back-sheet`, `back-confirm`, `back-viewer` (image viewer over a detail: Back closes the viewer, then the detail), `back-drawer`, `exit-hint` (installed app, emulated `display-mode`); subpages and paths (0.32, sample board): `back-sub` (a host's page opened from the overview: the overview stays marked, Back in the toolbar – on the phone in place of the burger –, the page at its top; Back returns to the overview where it was scrolled to), `sub-back-button` (the toolbar's Back goes one page down and adds no entry), `sub-deeplink` (an old address through the board's `redirect`, written as the new path; the subpage stands on its parent; a job's detail on it; Back, Back, Back: page, parent, default view), `path-deeplink` (a detail addressed by a path, `#/jobs/<id>`), `back-unstamped` (the page's own entry has no state of the shell when the missing entries are pushed – a page loaded with a user activation: Back still walks down), `sub-back-scroll` (the toolbar's Back returns to the page below where it was scrolled to), `hero-head` (a subpage that starts with `hero({ head: true })`: on the phone the picture at the screen's top edge under a transparent toolbar without its title, Back round on the veil inside the picture, toolbar opaque with the title once the picture is scrolled away and transparent again at the top; wider only the title waits; the same page without a picture keeps the normal toolbar); the way back (0.40, sample board): `back-stack` (a job linked in another job's report opens on top of it, its head shows Back; Back returns to the first detail where it was scrolled to, then the list, then the default view), `detail-back-button` (the Back in a stacked detail's head goes one level down), `back-link` (“Open in Jobs” from a detail in place on the overview: Back returns to the overview with the detail open, where the page was scrolled to), `back-tab` (a switch that writes a view parameter replaces: Back leaves the view), `back-depth` (twelve stacked details: seven Backs reach the default view, `MAX_LEVELS` 8); `drawer-current`, `timeline-pan`; image viewer: `image-viewer` (paging by keys and swipe without wrapping, the image fits, Esc and a tap beside close, focus back on the thumbnail), `image-column` (the image page: a tap on the third image opens the viewer there, Back closes it and leaves the page where it was, the images lie one under the other and are never wider than the content), `image-zoom` (double taps step 1× → 2× → 3.5× → 1× and never close; on touch the next image is loaded and in view during a drag, a zoomed image pans inside its limits, does not close on a drag down and pages only beyond its edge, the new image at 1×; a pinch zooms; zoomed, a fast drag glides on without paging, a new finger holds it, none with reduced motion; a single tap beside closes only after the double-tap wait); rating and switches (0.33): `rating-field` (a tap on a star's halves, a drag that the number follows and that sets on release, on touch a vertical drag that scrolls and keeps the value, the ×, the keys, a failed save that goes back – each read back from the stars, the number and the board's `onChange`), `toggle-button` (the name visible below the symbol, a tap on and off, `'mixed'` turns on, a tap while saving is ignored, a failed save goes back); media: `media-grid` (steps of 24 cards while scrolling, picture boxes sized before their images load, a redraw keeps the drawn cards, arrow keys by column, a tap opens the detail in the view), `media-rail` (arrows with a mouse land on a card's start and are disabled at the ends, none on touch and none when everything fits; a sideways swipe scrolls the row, a vertical one the page, a flick coasts on after the finger lifts – no snapping on touch (0.41); pictures load only near the visible part of the row); what sticks at the top of the content (0.41): `sticky-top` (a tab bar first in the content, a table head first in a tab's pane inside a wrapper, a table head and a table's head row first in the content: the same place below the toolbar at the top of the page and 200 px further down), `sticky-top-filter` (the sample board's main filter bar and table from 600 px); global search (0.35): `global-search` (from 600 px: “/” focuses the toolbar field, groups in the board's order, arrows and `aria-activedescendant`, Enter opens the hit and keeps the query as a recent one, the field keeps the last query, the empty field offers the recent ones, hits of a fast source while a slow one runs, a late answer of an older query never replaces the newer one, a failure with Try again, nothing found, Esc closes, clears, leaves), `global-search-phone` (the full-screen search: focus in its field, Back closes it and changes nothing else, a pick leaves no entry behind – Back returns to where the search began (0.40; before: the detail, then the start view) –, on a view with a main filter bar only that bar's search in the toolbar), `global-search-mode` (a view's own mode, `app.search.open({ mode })` with a pick that stays open, back to the view's mode after closing, none on a view with `search: false` – where `app.search.open({ mode })` still shows its field and focuses it, and closing hides it again)); 0.46 `overlay-scroll`: with an input overlay open (menu, sheet menu, range menu, filter popover, combobox list, board switcher, info explanation; 0.48 the toolbar's source list `fresh-sources` and the global search pop-up `global-search`, in a board run `search-field`) a wheel outside it on a desktop size (a swipe outside on a phone where the overlay is a bottom sheet) leaves `scrollY` and the overlay's place at its anchor unchanged – the page behind it does not scroll, while scrolling inside the overlay (a long list) still works; 0.48 `overlay-anchor`: an anchored dropdown (menu, `menu-left`, `range-menu`, `sheet-menu`, info, combobox, `thead-wide`, `fresh-sources`, `global-search`, `board-switcher`) lies in the layout area of its trigger and hangs on it – left edge of the trigger while that side has room, else its right edge, else pushed into the area, wider than its area only inside the viewport – from 700 px, where it is a dropdown and not a bottom sheet (also the generic `menu` scenario of a board run); `table-mode-switch` (0.56: a width change across the list threshold switches table ↔ list without a resize observer loop (console error) and keeps the focus on its row) |
| `snapshots` | per page × view (plus open details) × `phone` and `desktop` a text outline (element, role, `tn-*` and `is-*` classes, text, box rounded to 4 px) under `tests/snapshots/`, clock fixed to 2026-11-09 10:00 (Europe/Berlin). A difference is a finding with a diff file. All declared fonts are loaded before measuring and every image has loaded or failed (lazy images are loaded first) |
| `tempo` | animation inventory: `document.getAnimations()` during every test interaction. Only `transform` and `opacity`, durations equal motion tokens, duration within the class budget, plus endless animations. Runs headless |

### Content

The `geometry` check also runs the rules of [what goes on a view](dashboard-guidelines.md) that a machine can measure (`tools/verify/probe-content.js`), on every
view, not in details, sheets or other overlay layers:

| Rule | Fails when |
|---|---|
| `prose` | a card, section, tile or row holds more always-visible running text than its limit: card 100, section 60 (title and footer; its cards count on their own), tile 40, row 120 characters (a media card counts as a row). A text run counts as prose from 5 words on; data does not count: values (`.tn-num`), table cells, logs, chat messages, code, Markdown, key–value facts, form fields, buttons, badges, charts |
| `go-symbol` | an element with `go: 'view'` (`data-go="view"`) does not show the visible link symbol or still shows the chevron; an element that stays in the view (`data-go="detail"`) shows the link symbol; an element that opens a subpage (`data-go="sub"`, 0.32) shows the chevron or the link symbol, or no arrow (a `mediaRow`/`mediaCard`/hero picture shows none); a hero picture with `go` that still shows the zoom cursor is a finding (mutant `hero-go-zoom`); a list row that opens a detail shows no chevron (also beside a toggle of its own, 0.25). A button (`.tn-btn` with `data-go`) shows no arrow at all: the link symbol, the subpage arrow or the chevron is a finding – a button names its target in its text. Found by the icon's path. Whether a row's handler really stays in the view cannot be seen without running it; a board checks that in its own test (e.g. a list of allowed `app.go()` calls) |
| `one-icon` | a visible text button (`.tn-btn`, not `.tn-btn-icononly`) shows more than one `svg` symbol: a button carries at most one, its `icon` before the text or its `iconAfter` behind it – never both, and no trigger adds a second one |
| `banner-info` | a banner with tone `info` or `off` sits on a view: a note that is there whatever the data says. Status banners (`warn`, `bad`) and the shell's data banners are not affected |
| `info-length` | the text behind an “i” (`card({ info })`, `section(…, { info })`) is longer than `INFO_MAX` (280 characters) |
| `primary-once` | (0.39) more than one visible primary button (`button({ variant: 'primary' })`) in one area: a card, a section, a form (its submit), a sheet or dialog, the inspector, or the view outside these. The accent marks the one thing to do there; the others are `default` or `ghost`. A gallery state demo (`.g-state`) does not count |

The limits come from measuring the gallery and the sample board: the longest prose on the sample board is a problem row's reason (92 characters, data
from the collector) and a deploy run message in a card (66); tiles hold no prose at all. A board that needs more for a reason states it in its exceptions file
(match on `rule` and `view`). The gallery is excepted for `prose` and `banner-info` in the views that demonstrate long texts and every banner tone. What a machine
cannot check: rules 1, 6 and 8 to 13 of the guide (one question, state not process, a number once, overview first, control names, unavailable actions, nothing opens unasked, unsaved input) not at all; rules 2, 3, 4 and 7 only by
length and placement (a short disclaimer in a row passes), never by meaning.

**Pages and sizes:** the gallery, the sample board in en, de and fr, and the starter page in en and de, in the sizes `phone` 390×844 (touch), `desktop`
1440×900, `phone-s` 340×740, `tablet-s` 700×900 (touch), `desktop-s` 1000×800, each in dark and light; `--sizes` also takes `WxH[@DPR][t]`. The pages
`gallery-comfortable`, `starter-comfortable` and `starter-de-comfortable` run the same checks with `data-density="comfortable"` plus the strict rule
`touch48`: every interactive element at least 48 px, no hit-area extension, disabled controls and inline links included; checkbox and toggle count as
their whole row. `touch48` is never covered by an exception. `--changed` checks a page's comfortable twin with it. Since 0.31 `touch48` also holds
inside a comfortable container of a compact page (a view with `density: 'comfortable'`, its detail, its overlays): only the controls inside it, the
frame around it stays compact (gallery view “Density per view”, mutant `density-view-small-targets`). `gallery-comfortable` checks the core views and
cards, rows, media, table, actions, feedback, states and tabs (a board found chips, column-head buttons and row toggles below 48 px there; mutant
`comfortable-target-min-lost`).

**Exceptions and mutants:** known faults and justified exceptions are listed in `tools/verify/exceptions.json` (each with a reason), mutants in
`tools/verify/mutants.mjs`. `--selftest` plants every mutant (CSS or JS injection, source patch, two type errors in a temp copy) and expects each to be
reported; it also sets up a copy of `example/` outside the repo as a foreign board, which must be green, and the same copy with an injected fault
(colour literal, `innerHTML`, a card wider than the page, an edited vendor file), which must be red. Without a browser it plants a core → shell import
(`layers`) and a missing gallery or documentation entry (`coverage`) in temp copies and expects each to be reported. Do not loosen or delete checks, budgets,
exceptions, mutants or snapshots without an explicit assignment; removing a fixed known fault from a list is welcome.

**Which check found which bug.** Pruning checks later (which are duplicates, which never find anything) needs data, and the CHANGELOG did not
record it. From 0.17.1 a CHANGELOG entry for a fault that a check found ends with one line:

```
found by: verify <rule>/<scenario or view>/<mutant or –>     e.g.  found by: verify overlay-behaviour/image-zoom/–
found by: selftest <mutant>                                   a stale mutant (the patch no longer applies, a mutant is no longer detected)
found by: review | board | user                                no check found it – the gap is the information
```

Several checks may be listed, separated by `;`. `rule` is the finding's rule (`overlap`, `clip`, `overlay-behaviour`, …), the second part the
scenario or view the finding names, the third the mutant that replays the fault if one exists (`–` if not). Count with
`grep -o 'found by: [^;]*' CHANGELOG.md | sort | uniq -c`.

## lint

`node tools/lint.mjs [-v]` (under a second) checks the static kit rules: colours, sizes, radii and durations only from `css/tokens.css`; transitions and
animations only `transform` and `opacity` (`background-color` on hover); no `innerHTML`, `outerHTML` or `insertAdjacentHTML`; no native `title`
attribute; JS timers without number literals; every exported block has a gallery entry (`gallery`) and a documentation entry (`docs`: an inline code span in `docs/*.md` that begins with its name, not in a fenced code block); no emoji; visible texts through `t()` (`i18n`); every HTML page has
an icon and a title (`page`); core files never import shell files (`layers`); every `css/` and `js/` file is classified in `tools/lib/kit-files.mjs`
(`classified`); `data-density` appears only in `css/tokens.css`, and code never sets or reads it (`setAttribute`, `closest('[data-density…')`,
`dataset.density`) except `js/density.js` and `js/theme-init.js` (`density`, JS since 0.31: a view says `ViewDef.density`, the kit passes it on); a literal symbol name that is not in `js/icons-data.js` (`icon`, 0.37: `icon('…')`, `iconButton('…')`, `{ icon | iconPressed | iconMixed | iconAfter: '…' }`); a `button()` call whose options literal sets both `icon` and `iconAfter` (`one-icon`: a button carries at most one symbol). Exceptions: `tools/lint/allow.json`, each with a reason.

## A board outside the kit

A board that lives in its own repository checks itself with the tools of a kit checkout. The board describes itself in one file in its own folder,
`tarn-board.json` (all paths relative to that folder; only `name` and `pages` are required):

```json
{
  "name": "Homelab board",
  "pages": [
    { "id": "main", "path": "/?lang=en", "details": ["jobs?open=a1"] },
    { "id": "main-de", "path": "/?lang=de", "sizes": ["phone", "desktop"], "themes": ["dark"] }
  ],
  "kit": "vendor/tarn",
  "kitUrl": "/tarn/js/tarn.js",
  "clock": "2026-11-09T09:00:00Z",
  "snapshots": "verify/snapshots",
  "exceptions": "verify/exceptions.json",
  "search": { "query": "backup" },
  "lint": { "dirs": ["."], "skip": ["vendor", "verify"], "allow": "verify/lint-allow.json", "messages": ["messages.js"] }
}
```

- **`pages`** as in the kit's `tools/verify/targets.mjs`: `id` (used in findings and snapshot paths), `path` (URL path and query; pin the language with
  `?lang=`), `details` (hashes without `#/`, checked as extra states, e.g. an open detail), `views` (the views to check; without it they are read from the
  sidebar – a page without shell navigation needs it, a board moving view by view names only its new views and the generic overlay scenarios still run,
  0.34), `sizes`, `themes` and `density` (narrower than the default: five sizes, dark and light, compact).
- **`clock`** is the fixed time of the snapshots. `exceptions` and `lint.allow` have the format of the kit's `tools/verify/exceptions.json` and
  `tools/lint/allow.json` (each entry with a reason); a missing file means no exceptions. A mistake in the file is reported with the field name (exit 2).
- **`search`** (0.38) is for a board with the global search (`createApp({ search })`): `query` is a text its fixtures answer with at least one hit,
  `view` optionally the view the search starts on (default: the view of the shell page). The overlay scenarios `search-field` (from 600 px: the field
  in the toolbar, hits in groups, the pop-up on top, Esc closes it and the address stays) and `search-phone` (the full-screen search, focus in it,
  Back closes it and the address stays) type it; without `search` they do not run.
- A board that uses `timeline()` with `onItem`, or `heatRow()` with clickable cells, needs the kit's two touch exceptions in its own file: copy the
  entries `timeline-bars-touch` and `heat-cells-touch` from `tools/verify/exceptions.json`.

With the board's server running, from a kit checkout (any version at or newer than the board's copy):

```sh
node <kit>/tools/verify.mjs --board <board folder> --base http://127.0.0.1:<port>            # everything below, at most 10 lines, exit 0 / 1 / 2
node <kit>/tools/verify.mjs --board <board folder> --base http://127.0.0.1:<port> --update   # write the snapshot baseline (deliberately only); checks nothing else
node <kit>/tools/lint.mjs --board <board folder> [-v] [--write-known]                         # only the lint of the board's own files
```

| Check | What a board run does |
|---|---|
| `lint` | the board's own CSS, JS and HTML: token-only literals, transitions, no `innerHTML`, no number timers, no `title` attribute, no emoji, visible texts via `t()` (the files in `lint.messages` are exempt), symbol names known to its kit copy (`icon`, 0.37), favicon and title on every page |
| `vendor` | `tools/vendor.mjs --check` on the board's copy (`kit`): local changes, missing or foreign files are findings; names the kit version found (and notes a newer checkout); the server must deliver the same `VERSION` under the kit URL |
| `geometry` | the geometry and content rules above for every page, size, theme, view and detail |
| `snapshots` | text outline of every view and state against `snapshots`, with the board's fixed `clock` |
| `overlay` | the scenarios that are generic for any shell board: `sidebar` (below 1000 px), `detail` (the first `details` entry with `?open=`), `back` (0.34: that detail opened by a tap on its row or tile – `data-key` – else by its address; the browser's Back closes it and leaves the view where it was), `menu` (opened inside a sheet), `sheet`, and with `search` in the file `search-field` and `search-phone` (0.38). They run on the first page without `views`; when every page lists its views (a board moving to the kit view by view), on the first of them that has the shell (looked up in the browser), started on the view its path names (`/#/hosts`) |
| `tempo` | animation inventory: endless animations in every view and the animations of those scenarios |

Not part of a board run: the kit's own unit tests, kit lint, types, the gallery and the mutants. `--only`, `--skip`, `--pages`, `--views`, `--sizes`,
`--themes`, `--scenarios`, `--quick` and `--jobs` work as in the kit run. Snapshots live in the board (commit them with it); screenshots of findings,
diffs and `report.json` go to `--out` (default `<board folder>/.tarn-verify`, which carries its own `.gitignore`), never into the kit. Exit 2 (no verdict)
when the board server does not answer or Chrome cannot start. The page is fed from the board's server through Node over CDP (headers and CSP unchanged),
so the headless Chrome needs no network of its own.

## tempo

```sh
node tools/tempo.mjs --attach http://127.0.0.1:<port> [--cases menu-open,sheet-open] [--save state.json] [--compare state.json] [--table]
node tools/tempo-markdown.mjs --attach http://127.0.0.1:<port>      # a 50 KB report through markdown() under 4× CPU (budget 50 ms)
```

- **Cases** (`tools/tempo/cases.mjs`): `menu-open`, `switcher-open`, `toast-open`, `tooltip-open`, `datacard-open`, `combobox-open`, `filter-apply-1000`, `media-filter-1000`,
  `press`, `segment`, `tabs`, `sheet-open`, `sheet-close`, `detail-open`, `detail-close`, `sidebar-open`, `sidebar-close`, `sidebar-desktop`. Each case runs on
  `phone` (touch), `tablet-s` and `desktop` (mouse) as far as it applies (`--sizes`), with CPU 4× and 1× (`--cpu`), 2 warm-up (`--warmup`) and 7 measured
  runs (`--runs`); median and max.
- **Measured** from the triggering event: first visible change (10 %), half, done (98 %) via a rAF sampler of the real element state; handler and input
  to next frame (Event Timing); long animation frames.
- **Budgets** (4× CPU, `BUDGETS` and `GLOBAL` in `tools/tempo/cases.mjs`): first change ≤ 50 ms; menu, tooltip, toast, data card, combobox done ≤ 100;
  panel and sheet open ≤ 150, close ≤ 120 (+1 frame); segment and tab switch done ≤ 50; desktop panel and press ≤ 34; handler ≤ 16; no long animation frame
  > 50; input to frame (95th percentile) ≤ 100. The 1,000-row filter case has its own limits: handler 50, long frame 80, input to frame 120.
- Exit 0 within budget, 1 exceeded, 2 refused (tab not in front, spread of the first change over 2 frames even after a retry). The frame measurement needs
  a visible Chrome (`--attach`); `--inventory` runs headless.
- **Extend:** a new check is a module under `tools/verify/`, registered in `verify.mjs` (`CHECKS`); pages and sizes live in `tools/verify/targets.mjs`.

## shoot

Screenshots of a page in chosen sizes and colour schemes, with the same loading rules as verify:

```sh
node tools/shoot.mjs --out <folder-outside-the-repo> "http://127.0.0.1:18810/example/?lang=en#/overview" "http://127.0.0.1:18810/example/#/jobs?open=offsite-sync"
node tools/shoot.mjs --out <folder> --sizes phone --themes light "/starter/?lang=de"        # a path: answered from the repo, no server
node tools/shoot.mjs --out <folder> --base http://127.0.0.1:8795 "/#/overview"              # paths from a running server
node tools/shoot.mjs --out <folder> --attach http://127.0.0.1:<debug-port> http://…/        # a running Chrome opens the URLs
```

Three ways to get the page into the headless Chrome (without `--attach`): a **path** (`/starter/…`) is answered from the repo by CDP file delivery; the
**URL of a running server** (a board, any address) is fetched by Node and handed to Chrome over CDP, so Chrome needs no network of its own (all URLs of a
run share one origin); **`--direct`** lets Chrome open http(s) URLs with its own network stack.

- One PNG per URL × size (`phone` 390×844 @3 touch, `desktop` 1440×900; `--sizes tablet` or `800x600@1t`) × scheme (`dark`, `light`). `--full` takes the full
  page height (at most 6000 px), `--eval JS` runs a script after loading (a click, say) and waits again, `--wait MS` (default 700), `--prefix NAME`.
- It reports console errors (CSP violations, 404, exceptions), Chrome error pages and page overflow; exit 1 on problems. `--out` is required and must be
  outside the repo.
- **If `--attach` hangs at `Page.navigate`:** a sandbox that inherits the desktop session's `DBUS_SESSION_BUS_ADDRESS` can make a self-started Chrome block on
  its first D-Bus call. The kit's own Chrome is started without that variable (`chromeEnv()` in `tools/lib/cdp.mjs`). A Chrome you start yourself needs
  `env -u DBUS_SESSION_BUS_ADDRESS google-chrome --headless=new --remote-debugging-port=…`.
