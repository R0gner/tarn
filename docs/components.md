# Components

The building blocks a view is made of: primitives, layout, cards and rows, tables, feedback, menus, sheets, Markdown. For a board author who picks parts
from the [gallery](https://r0gner.github.io/tarn/gallery/) and needs the exact options. Charts, inputs, filters, forms and notifications have their own
pages ([charts](charts.md), [inputs and actions](inputs-and-actions.md), [notifications](notifications.md)).

All functions return DOM elements and are imported from `/tarn/js/tarn.js` (the primitives and inputs also from `/tarn/js/core.js`). Status is always one
of `'ok' | 'warn' | 'bad' | 'unknown' | 'pending' | 'info' | 'off'`; colour comes only through these names or chart colour tokens, never as a literal.
The option lists below follow the JSDoc types in `js/`, which the type check (`verify --types`) keeps true. Every block has a gallery entry with all states.

## Helpers

| Function | Does |
|---|---|
| `h(tag, attrs, ...kids)` | creates an element (`class`, `style` objects, `on…` handlers, `aria-*`); children may be nodes, strings, arrays, `null` |
| `s(tag, attrs, ...kids)` | the same for SVG elements |
| `cls(...parts)` | joins class names, dropping falsy parts |
| `mount(el, ...kids)` | replaces the children of `el` |
| `$`, `$$` | `querySelector` / `querySelectorAll` as array |
| `icon(name, { size = 16, label })` | a Lucide icon from `icons/`; with `label` it has a role and name, otherwise it is decorative. `ICON_NAMES` lists what exists, see [identity](identity.md) |
| `tokenMs(name)` | a duration token (`--tn-t-open`, …) as milliseconds |

There is no `innerHTML` anywhere; text is set as text.

## Primitives

| Function | Options |
|---|---|
| `statusDot(status, { label, title })` | traffic-light dot; with `label` the text sits next to it |
| `mark(icon, { tone = 'ok', label })` | (0.39) a state as a symbol in its tone, no surface – the green check of a done or seen row (`mark('check', { tone: 'ok', label: t('…seen') })`), a yellow star beside a rating (`tone: 'rating'`), a pink heart (`'love'`). Not a button; `label` is its accessible name (without it the text beside it must say the state). Tones: [colours](design.md#colours) |
| `badge(text, { tone = 'neutral', count, color })` | `tone`: a status, `'neutral'` or `'accent'`; `count: true` for a counter; `color` (0.39): a category colour instead of a tone – a category's counter (`badge('12', { color: colorOf(id), count: true })`) |
| `tag(text, { color, key, label, progress })` | a category in its colour (a source, a host): `color` one of `CATEGORY_COLORS`; without it `key` (0.39) gives the key's stable colour (`categoryColorFor(key)`); without both neutral. `label` the full name for screen readers when `text` is short (`tag('NB', { color: 'blue', label: 'nas-b' })`). Colour tells categories apart, it never means a status – that is `badge({ tone })`. A stable colour per category: one `categoryPalette({ fixed, order })` for the whole board (0.39; `categoryColor(i)` over an order the board fixes, 0.19) – see [colours](design.md#colours). `progress: 0..1` (0.21): a bar along the chip's lower edge, the full hue up to the share – a download's “↓ 51 %” is its own bar (the surface stays the 15 % tint, so the text keeps its contrast) |
| `tags(...chips)` | chips of one thing side by side (0.21): wraps, small gap, no separator – `tags(tag('Backups', { color: 'teal' }), tag('nas-b', { color: 'blue' }), badge('Read-only', { tone: 'warn' }))`; a table column with `mobile: 'tags'` draws this line below the measurements itself |
| `button(label, o)` | `variant` `'default' \| 'primary' \| 'ghost' \| 'danger'`, `icon`, `iconAfter`, `go: 'view' \| 'sub'`, `onClick`, `disabled`, `type`, `title` (the name and hint of an icon-only button), `small`, `className`. At most one symbol: with both `icon` and `iconAfter` only `icon` is drawn. `go` marks where the button leads (`data-go`) and draws no arrow – the text names the target (see “Where a tap leads” below) |
| `iconButton(name, { label, hint, onClick, disabled, pressed, className, onToggle, iconPressed, tone })` | `label` is required (aria-label and hint); `pressed` makes it a toggle button; `tone` (0.39) colours the symbol and its surface while pressed (a row's seen check: `tone: 'ok'`, green; without it a pressed button is a quiet surface). `onToggle(pressed, e)` makes it a toggle that flips its own `aria-pressed` on a click and shows `iconPressed` while pressed (watch: `iconButton('eye-off', { label: t('…watch'), iconPressed: 'eye', pressed, onToggle })`); the label stays the same, the state is `aria-pressed`. When saving fails, `onToggle` returns `false` or a promise that rejects (or resolves to `false`): the button goes back to its old state; while the promise runs it is `aria-busy` and ignores further clicks. On touch every icon button has a target of at least 44 px, also when it is drawn smaller (in a table row 28 px); inside a `table({ onRow })` row it does not open the row |
| `toggleButton({ icon, label, iconPressed, iconMixed, pressed, onToggle, disabled, className, tone })` | (0.33) a switch with its name below the symbol – a thing's *Watchlist*, *Seen*, *Favourite*. `pressed` `true`, `false` or `'mixed'` (partly on; a tap turns it on); on = accent (symbol in the accent on its tint) or its own `tone` (0.39: `'love'` for a heart, `'ok'` for seen, `'rating'` for a star, a status or a category colour), `iconPressed` shows it in the symbol too (`heart` → `heart-filled`). Saving and roll-back as `iconButton({ onToggle })`; `el.setPressed(v)` without `onToggle`, `el.pressed`. See [inputs and actions](inputs-and-actions.md#switches-with-a-name) |
| `segmented({ options, value, onChange, label, small, pane?, swipe? })` | 2–5 options `{ value, label?, icon?, title?, count?, tone?, disabled?, reason? }`; `count` shows a counter behind the label, coloured by `tone` as in the sidebar; an icon-only option needs `title`. `disabled: true` (0.34) locks an option that exists but cannot be chosen now: muted, the arrow keys and the swipe step over it, a tap changes nothing and shows `reason` in the hint (also on hover and focus; screen readers get it as the description) – say why in a few words (“The old release is kept for 3 more days”) instead of hiding the option or explaining it below the control. `el.setValue(v)` (no `onChange`), `el.value`. With `pane: (value) => content` it returns the control with the content of the chosen option below it ([Swipe between parts](#swipe-between-parts)); `swipe: true` adds the touch gesture |
| `tabs({ tabs, value, onChange })` | `tabs: [{ id, label, count?, tone?, render? }]`; sub-areas inside a detail. `el.setValue(id)` |
| `progress({ value, tone, label, showValue })` | `value` 0–1, `null` = indeterminate |
| `tooltip(el, text)` | the small hint, see [design language](design.md#hover-hints-and-overlays); `hideTooltip()` closes it. `text` may be a function asked when the hint shows (`null`: none; 0.29) |

`STATUS_TEXT` (status names in the active language) and `STATUS_RANK` (sort order, worst first) are exported next to the formatters.

## Layout

| Function | Does |
|---|---|
| `tiles(...tiles)` | grid of `statTile`s that fits any count: rows close by themselves (a short last row stretches), two columns on a phone. `tiles({ className }, …)` |
| `cols(...kids)` | columns side by side when there is room, stacked otherwise. `cols({ min: 280 }, a, b, c)` sets the minimum column width |
| `stack(...kids)` | vertical stack with the default spacing |
| `toolbarRow(...kids)` | button group inside a card or detail |
| `card({ title, sub, actions, flush, bleed, footer, info, className, onClick, go, label, key, selected }, ...kids)` | the container; `onClick` (0.34) makes the whole card one button – a tile of a thing (a host, a project) that is more than one row: a tap anywhere on it, Enter or Space, the focus ring around the card, the symbol of `go` top right (chevron for its detail); `label` names it (default: the title), `key`/`selected` as on `metricRow` (the shell marks the card whose detail is open); controls inside (a menu, a link) keep their own tap; put no row with its own `onClick` inside; `flush: true` removes the padding for lists and tables; `bleed: true` (0.19): the view's main list reaches the screen edges on a phone (< 600 px: no page padding, border and radius beside the rows; the rows keep `--tn-page-x` as inner padding, so their text lines up with the content above) – only at page level, never in a sheet or another card; also inside a page-level `segmented({ pane, swipe: true })` (0.23: the swipe pane reaches the screen edges itself); `footer` is one quiet line under the content (“+13 frequent runs hidden”); `info` see below |
| `section(title, { count, actions, footer, info, className, fold, onTitle, go }, ...kids)` | a titled group without a box, optional counter; `fold: 'id'` (folded) or `{ id, open: true }` makes the title row a button that folds the content, the state survives redraws by id (0.12.0). `onTitle` makes the title the way to all of the section's things (all chapters, all images, a whole catalog) – the same heading button as `mediaRail()`, the counter stays beside it and `actions` on the right; `go: 'sub'` shows the arrow onto a subpage, `go: 'view'` the link symbol into another view. With `fold` the title row already folds and `onTitle` is ignored. Sections one under the other have a 16 px gap above every heading but the first, in a grid (`stack()`) or a plain wrapper alike (0.26.1; also nested in a section or fold, where the parent gap of 8 px is topped up to 16 px, 0.26.2) |

**`info`: an explanation behind a small “i”.** For a display that cannot be read without a key (what a colour, an edge or an axis means): a string or node
(boards pass `t()` text), a few plain sentences, at most `INFO_MAX` (280) characters. The “i” sits next to the title; a tap, Enter or Space opens the text
in a floating layer (above sheets, like a menu), Escape, a tap outside, Tab and a width change close it, the focus goes back to the “i”. Closed by default.
Never a disclaimer or a method note ([what goes on a view](dashboard-guidelines.md)). A chart gets its explanation through the card or section around it.
`infoButton(text)` is the button on its own, for a place the kit does not cover yet.

## Rows, lists and facts

| Function | Options |
|---|---|
| `keyFigures({ lead, items, label })` | the top of a detail (0.22): `lead` = the one answer in large type over the whole width (`{ value, sub, tone }`, e.g. a download's “14 h 50 min left” with “done tomorrow 12:18” below), `items` = up to four figures side by side (`{ label, value, sub, tone }`; in one row, also on a phone). No box, no tap; an item without a value is left out; a value is never cut (it wraps). A number shown here does not appear again in the facts below |
| `statTile({ label, value, unit, sub, status, onClick, go, chart, compact })` | a key figure; `sub` may be text or a `sparkline`; `chart` is drawn under value and sub over the whole width (`sparkline`, `usageBar({ head: false })`) and never takes the status colour; `compact: true` puts label and value on one line (sub and chart below) for a narrow tile; with `onClick` the whole tile is the button (chevron); `go: 'view'` when the tile stands for a view and opens it (link symbol instead of the chevron) |
| `metricRow({ title, sub, value, valueSub, status, onClick, go, chevron, mono, label, selected, key, wrapSub, wrapTitle })` | one row; with `onClick` the whole row is the button with a chevron on the right (`go: 'detail'`, the default: the detail opens in this view); `go: 'view'` puts the link symbol there instead – the row leads into another view (see “Where a tap leads” below); `wrapSub` lets the sub line wrap (a problem row's reason must be readable in full); `wrapTitle` gives the title up to two lines before it ends in “…” (long names, e.g. listing titles on a phone); a name without spaces (a release, a file, a path) breaks after `.`, `_`, `/` and never runs out of the row (0.34: `breakable(text)` does it for `wrapTitle`, `mediaRow` titles and `facts` titles; use it for such a name anywhere else that wraps); `key` identifies the row for the selection in the inspector |
| `mediaRow({ media, title, lines, onClick, go, key, selected, label, titleLines })` | a row with a picture (a listing, a product, a camera): the picture on the left, the title over the whole remaining width (up to `titleLines` lines, default 3, then “…” with the full text as hint), below it the lines the board gives (a value line, a line of badges and facts); with `onClick` the whole row is the button. No chevron, no status dot and no value column: on a phone those take the title’s room – put the value into a line and the state into a badge (a dot next to a verdict word says the same twice). `go: 'view'`: the link symbol at the end (a jump must be visible) |
| `list(items, render, { empty, zebra })` | rows from items; `empty` is the text for no items |
| `growList(items, render, { load, more, key, step, id, empty, zebra })` | a list that is never cut: draws `step` rows (default 50) at first and the next ones while the reader scrolls; with `load(offset)` (→ array, or `{ items, more }`) and `more: true` it asks the board for the rest by itself (loading row, error with “Try again”). `key` drops rows that arrive twice, `id` keeps drawn and loaded rows across redraws. Use it for every list that can be longer than a screen – and in folded sections, where the whole list belongs. Never a “Show more” button, never a “26 more” line that cannot be tapped |
| `kv(pairs, { mono })` | key–value pairs `[key, value, class?]`; `null` pairs and empty values are dropped |
| `facts(title, ...kids)` | a titled group inside a detail, usually around `kv` |
| `banner(text, { tone = 'info', action })` | a notice or error line on top of a view or detail |
| `empty({ title, text, action, compact, icon })` | nothing to show |
| `error({ title, text, onRetry, compact })` | a failure with a retry button; the function is also exported as `errorState({ … })` |
| `loading({ rows = 3, tiles = 0, label })` | skeleton for a view that has no data yet |

Detail layout, top to bottom: `banner()` → (0.22) what matters now, `keyFigures()` with its chart → `facts('Status', kv(…))` → history (`heatRow`, chart) → `facts('Events', log(…))` → `facts('Technical', kv(…, { mono: true }))` →
actions (`toolbarRow`, `menu`).

## Cards with pictures

Things that are recognised by their picture – a book, a device, a person – as upright cards: in a **grid** that grows while the reader scrolls, or
in a **row** that scrolls sideways. A list row with a small picture beside a long title stays `mediaRow()` (listings, search hits).

```js
const card = (b) => mediaCard({
  image: b.cover, title: b.title, lines: [String(b.year)], key: b.id, onClick: () => app.open(b.id),
  badge: b.loan ? badge(t('books.onLoan'), { tone: 'warn' }) : null,       // one state on the picture, top left
  corner: rating(b),                                                       // one small value, bottom left
  action: iconButton('bookmark', { label: t('books.mark', { title: b.title }), pressed: b.marked, onToggle }),   // one toggle, top right
});
card({ flush: true, bleed: true }, head, mediaGrid(rows, card, { id: 'books', key: (b) => b.id, label: t('books.title') }));   // under a table head
mediaRail(rows.slice(0, 20), card, { title: t('books.new'), count: rows.length, onTitle: () => app.go('books'), go: 'view', bleed: true });
```

| Function | Options |
|---|---|
| `mediaCard({ image, ratio, round, title, lines, badge, corner, action, onClick, go, key, selected, label, titleLines })` | one thing upright: the picture in a fixed aspect ratio (`ratio` `'2:3'` cover, the default · `'16:9'` a still, an episode, a device · `'1:1'` a portrait, a logo; `round: true` draws a 1:1 picture as a circle), below it the title (`titleLines` 1–3, default 2, then “…”) and the board's `lines` (one line each: a year, a reason). `image`: a URL or `{ src, alt }` (`alt` is data; default empty, the title says it). On the picture at most `badge` (top left, a `badge(text, { tone })` for a state), `corner` (bottom left, a short value) and `action` (top right, one control such as a toggle; it does not open the card) – both marks sit on the media veil, so a tone stays readable on any picture; “on” of the action is the accent. With `onClick` the whole card is the button; no chevron (a picture says that it opens), `go: 'view'` puts the link symbol after the title. `MEDIA_RATIOS` lists the ratios |
| `mediaGrid(items, card, { min, key, id, load, more, step, empty, label })` | cards in columns of at least `min` px (default 150, a 16:9 grid 260; a phone takes 64 % of it, so covers stand three abreast at 390 px; comfortable density 180 and 320, two covers abreast on a phone – tokens `--tn-media-w`, `--tn-media-w-wide`), the columns share the rest. Never cut, like `growList()`: 24 cards at first and per step while the reader scrolls (`step`), `load(offset)` + `more` ask the board for the rest, `key` drops doubles, `id` keeps the drawn cards across redraws (the scroll position stays). Arrow keys move between the cards (Up/Down by a row), Home/End to the first and last drawn card. Inside a `card({ flush })` it keeps the card's padding |
| `mediaRail(items, card, { title, count, info, onTitle, go, label, width, bleed, empty })` | a titled row of cards that scrolls sideways and, with a mouse, snaps to a card (0.41: on touch it does not snap – a flick coasts on like the page does vertically; mandatory snapping ended the coast at the next card, about half as far); heading as `section()` (`onTitle` makes the title a button, e.g. to the whole catalog, `go: 'view'` when it leaves the view). Two round arrow buttons stand over the row's left and right edge, vertically on the first card's picture (0.49: before, small in the heading) and page through it from 700 px – on a touch screen at that width too (a laptop, a monitor with touch); with a mouse they are invisible until the row is hovered or holds a keyboard focus, on touch they always show, at an end the arrow there is disabled and invisible, and a row whose cards all fit has none; only a narrower touch screen without a fine pointer (`any-pointer: fine`) keeps the finger alone. Left/Right/Home/End move the focus. `width`: the card width (default 150, 16:9 260, comfortable 180 and 320; a phone 64 %). `bleed: true` at page level reaches the phone's screen edges like `card({ bleed })`. All its cards are drawn; their pictures load when they come near the visible part of the row. It keeps its place when its page is taken out and put back (0.37: a board that keeps its view's node under a subpage – Back shows the row where it was left, no board helper needed) |
| `hero({ image, title, kicker, sub, onImage, imageLabel, bleed, head, go }, ...kids)` | the head of a thing's page (0.42): its wide picture across the full width without a card frame, the title (`h2`, `--tn-fs-hero`) on the picture's lower edge on the media veil, `kicker` one short line above it (a series above its season), `sub` one below it (an original title). `kids` follow the title – chips (`tags()`), one line of text, the page's actions (`toolbarRow()`): below the picture while the hero is narrower than 600 px, on the picture's veil where it is wider (then the area is at least 3:1 and grows with the text). `onImage` makes **only the picture** a button (`imageLabel` names it, e.g. “Show images”): a tap on the title, a chip or the text never opens it, a link or button in `kids` keeps its own target. `go: 'sub'` (0.47) with `onImage` makes the picture a teaser that leads to the thing's page instead of opening its images: it shows the pointer, not the zoom cursor, and a button with the same target in `kids` names the page. `bleed: true` at page level reaches the phone's screen edges. `head: true` (0.45) makes the hero the page's head: put it first in the view's content (wrappers without own spacing are fine). On a phone its picture starts at the screen's top edge under the transparent toolbar, which hides its title and freshness text and draws its buttons as round buttons on the media veil; once the picture has scrolled under the toolbar the toolbar becomes opaque with its title. Wider the layout stays as it is and only the toolbar's title waits while the picture is in view. No picture or a broken one falls back to the normal toolbar (title and Back visible) – the hero then keeps the calm surface with the title on it. See [shell](shell.md#a-hero-as-the-page-head) |

- **No jump:** the picture box has its size before the picture arrives (aspect ratio); no picture or a broken one leaves the calm surface with the title on it.
- **Pictures load late:** every picture is `loading="lazy"`; in a row a picture gets its source only when its card comes within half a row width of the
  visible part (the browser alone would fetch about two screens of a row at once).
- **The head:** a grid and a table of the same things share one `tableHead({ table, search: 'field', filtersShown: 'auto', layout })` (the layout switch
  grid/table); the board draws the grid in the table's order (`tbl.getSort()`, `tn-table-sort`). Gallery: “Cards with pictures”.
- **Detail:** a card opens its thing's detail in the view (`app.open(id)`, `key` marks it as selected); a thing big enough for a page of its own is a
  later kit topic (subpages).
- Pure parts (`mediaRatio`, `mediaImage`, `gridColumns`, `gridMove`, `railTarget`, `railEnds`, `MEDIA_STEP`) in `js/media-data.js`, unit tests
  `tests/media.test.mjs`; overlay scenarios `media-grid` and `media-rail`; tempo case `media-filter-1000`.

## Table

```js
table({
  columns: [{ key, label, get?, render?, align?: 'right', width?, mono?, wrap?, sortable?: true,
             mobile?: 'title' | 'suffix' | 'value' | 'sub' | 'metric' | 'tags' | 'action' | 'hide', short?, listLabel?, optional?, firstDir?, hidden?, sortList?, wide? }],
  rows, rowKey?, onRow?, status?: (row) => Status, sort?: { key, dir }, onSort?, selected?: key,
  empty?: 'text', caption?, pageSize?: 50, sortBar?: true, order?: 'sort' | 'keep',
})  // → element with .update({ rows, selected, resort? }), .getSort(), .setSort(s), .sortColumns(), .isList()
```

- Sortable, sticky header, zebra rows, tappable rows (`onRow`: the whole row is the button). `get(row)` gives the sort value and the default text,
  `render(row)` the cell content.
- Cells do not wrap except the title column and columns with `wrap: true` (schedules, long texts).
- It becomes a list (`.is-list`) when the container is narrower than 600 px or the columns no longer fit. `mobile` assigns a column its place
  there; without it the first column is the title, the last right-aligned one the value (unless a column is a `metric`), the rest the sub line (joined with “·”).
  The title takes up to two lines before it ends in “…”.
- **A suffix** (`mobile: 'suffix'`, 0.43): a short, quiet fact right after the title on its line – the year after a book's name, a version
  after a package. In list mode it stands inside the title cell (in its two-line clamp, never alone on a line of its own), in a wide table it is a
  normal column. Not for anything long or that must be read in full: that is the sub line or a chip.
- **The value in a row with measurements** (0.43): a column `mobile: 'value'` stands on the title's first line, right of it (left of a toggle and
  the chevron) – a rating beside a book's name. Before 0.43 it had no place in that row and fell into a line of its own below the chips. verify
  rule `first-line`.
- **A thing with measurements** (services, containers, processes, devices: a name, a state, two to four numbers, maybe a toggle) – the one recommended row:
  `status` for the dot (its name is the state, so no “running” text beside it); the measurements `mobile: 'metric'` – in list mode they stand under
  the title over the full width as label + value pairs in a fixed column order (CPU at the same place in every row; `short` is the label there, e.g.
  `short: 'RAM'` for “Memory”; a missing value shows “–”); a state text only when it is not the normal one (a column whose `get` returns `null` for the
  normal state lands in the sub line); one control `mobile: 'action'` (e.g. the watch toggle `iconButton('eye-off', { iconPressed: 'eye', onToggle })`)
  top right beside the title. A row that opens a detail keeps its chevron at the far right, the toggle left of it (0.25; before, such a list had no
  chevron and a phone row did not say that a tap opens anything). On a desktop it is a normal table.
- **Where the toggle stands** (0.39): in a plain list row (no measurements) in the middle of the row, over title, chips and sub line, like the chevron
  beside it – a check is the row's state (0.37 put it at the title's first line, a two-line row's check looked lifted). verify rule `row-middle`. In a
  row with measurements it stays at the title's first line: that line is as tall as the toggle and the dot, the title and the chevron are centred on
  it (0.37); verify rule `first-line`. A check that says done or seen wears `tone: 'ok'` (green).
- **The state with the board's own name** (0.37): `status: (row) => ({ tone: 'ok', label: 'Running' })` – the dot keeps the tone's colour and is named
  by the board's word (screen reader, snapshot) instead of the kit's general “OK”. A plain tone (`status: (row) => 'ok'`) keeps the kit's name. With
  `statusWide: false` the wide table shows its own state column, the phone list the named dot before the title (a jobs list: “Running”).
- **The measurement line** (two to six metrics) is one grid with **one column template for the whole list**, so the same measurement stands at the
  same x in every row. The rule, measured once the rows are drawn (again on a width change and when more rows load): each measurement needs its
  label plus the value width that 80 % of the real values reach (`METRIC_FIT_SHARE`; a “–” does not count, 0.19 – in a download list 95 of 104 rows have no
  rate, and the dash made every real rate move below its label; label + dash still fit on one line); as many measurements stand side by side as fit, each track as wide as
  the widest measurement in it, at most six; then the lines are balanced (five where four fit → 3 + 2). More measurements wrap to a second line
  of the same grid, aligned like the first. Spare room is shared in proportion to the needs. **A measurement is never cut** (a cut number is a
  wrong number: “1…” reads as 1): a value that does not fit beside its label in this row moves below the label, in its own cell at the same x
  (only this row gets taller, the cells of the line keep their first lines on one baseline); still too wide, it wraps at its spaces. No track is
  narrower than the longest unbreakable piece of any of its values (“1,287”), so a number is never broken; only that piece counts, not the
  outlier's full width, so one outlier does not push the whole list to one measurement per line. It never takes two cells, since that would move
  every later measurement in that row. verify rule `metric-cut` (label or value wider than its box). Pure parts: `metricNeed`, `metricLayout`,
  `metricTemplate` in `js/table-data.js`.
- `optional: true` (0.19) on a metric that only some rows have (the progress of a download while the others are complete): an empty value (`null`/`''`)
  leaves its place in the grid empty instead of label + “–”; the other measurements keep their x. Use it for “not applicable”, never for “unknown” (that stays “–”).
- In list mode a cell that is not there takes no room (0.19): without `status`, value, chevron or action the title and the measurements start at the row's
  edge (an empty grid column no longer keeps its 12 px gap).
- `listLabel: true` puts the column label in front of a value or sub-line value in list mode where the number alone does not say what it is
  (“Size 45 GB”); default: only metrics carry their label.
- A control inside a row (a button, a link, a field) does not open the row: neither its click nor Enter/Space on it.
- **Sorting in list mode:** the header is hidden there, so a sort button above the rows names the column (“Sorted by CPU”)
  and opens a menu of the sortable columns (another one starts in its default direction, numbers descending); beside it an arrow button shows the
  direction (aria-label “Ascending”/“Descending”) and flips it with one tap. It appears when at least two columns are sortable.
- `firstDir` (0.20): the direction a first tap on a column sorts in. Default: numbers (right-aligned) descending, text ascending; a date column that is
  not right-aligned (“Added”) gives `firstDir: 'desc'` so the newest come first.
- **Chips line** (`mobile: 'tags'`, 0.21): a column whose cell is a chip (`tag()`, `badge()`, or several in a `tags()`) stands in list mode in a line of its own
  between the measurements and the sub line: every tags column with a value, side by side and wrapping, **no separator** (the sub line joins with “·”,
  which reads as a blob of text when it carries five things). A column without a value adds nothing; a row without any chip has no line. In a wide table the
  cells stay normal cells. Colour the chips by what they tell: a category in its colour (`tag`), a warning as `badge({ tone: 'warn' })`, a progress as
  `tag(text, { progress })`. The row of a download list: dot (state) + name, three measurements, then area (Library / Archive in their own colours),
  source, “Read-only”, “Verified” and the progress of a transfer as chips. `short: ''` on a metric: a measurement **without a label** whose value says
  what it is (“S 12 / L 3”); the grid keeps its place.
- `whenSorted: true` (0.22): a column the list row does not show (`mobile: 'hide'`, or `hidden` with a `render`) appears labelled in the row while the list
  is sorted by it – at the end of the chips line, right-aligned (a list without chips: first in the sub line). Who sorts the download list by size sees
  “Size 61.9 GB” in every row; otherwise the row keeps its three measurements. Not for the default sort (every row would carry it all the time).
- `wide: false` (0.43): the opposite of `mobile: 'hide'` – a chip, measurement or sub-line value only the list row shows; the wide table has no column
  for it. For what a phone row needs and a wide table has no room for (the sources of a thing as chips beside many other columns). Title, suffix,
  value and toggle are drawn in their own cell and keep it. Pure part: `wideColumns` in `js/table-data.js`.
- `sortList: false` (0.21): the column is not offered in the phone's sort list (a `tableHead`'s sort sheet and the table's own sort bar) – for what a phone
  filters rather than sorts (a state, an area, a source); a wide table's header still sorts by it. Together with `hidden: true` the sheet can offer exactly
  the keys that make sense (name, rate, size, state, added).
- `hidden: true` (0.20): a sort key without a column of its own – no header, no cell, but it is offered for sorting (the list's sort and a `tableHead`'s
  sort sheet; the head's sort button stays visible in table mode while the table is sorted by it). For a stable default order (“added”) whose date
  would only take the name's room in a wide table.
- **Live lists that do not jump** (`order: 'keep'`, 0.20): with values that change every few seconds (transfer rates) a sorted list reorders on every
  update and rows jump under the finger. With `order: 'keep'` an `update({ rows })` keeps the rows where they are (new rows go to their sorted place,
  gone rows drop out); a sort change, `update({ rows, resort: true })` (a filter or search changed) and the first draw sort as usual. Pick a stable
  default sort for such a list (name, added), so even the first order means something. Pure part: `keepOrder` in `js/table-data.js`.
  Such an update works **in place** (0.35): when the rows are the same in the same order, only the drawn rows whose content changed are replaced, the
  others stay the same elements (focus, the rows drawn so far, the table/list mode and the scroll position stay; a tap hands over the fresh row), and only
  the replaced rows' measurements are measured again. A 151-row download list polled every 2.5 s cost 1.3 s per update on a phone (4× CPU) before,
  now about 0.1 s. Rows added or gone, a new sort or `resort` draw the list anew as before. verify scenario `table-live-keep`.
- The element fires `tn-table-sort` (detail: the sort) when its sort changes and `tn-table-mode` (detail: `{ list }`) when it turns into a list or back;
  `sortBar: false` leaves out its own sort bar (a `tableHead()` carries the sort, see below).
- `pageSize` rows are drawn at first (default 50, `0` = all); the next ones load by themselves when the footer comes near the visible area while scrolling (`IntersectionObserver`), the *Show more* button stays as the fallback. Drawing rows, not filtering, is what costs time.
- Sorting uses `sortRows()` (stable, numbers and dates numerically, text in the locale's natural order, empty values last).

## Table head

```js
const tbl = table({ columns, rows, rowKey, onRow, sort: { key: 'added', dir: 'desc' }, sortBar: false, order: 'keep' });
const head = tableHead({
  table: tbl, placeholder: t('downloads.search'), filters,                      // the same filter definitions as filterBar
  count: (s) => '104 downloads · 3.82 TB', info: (s) => '↑ 4.7 MB/s · ↓ 8.6 MB/s',   // first line; optional second, quieter line
  onChange: (s) => { tbl.update({ rows: filter(s), resort: true }); head.refresh(); },
});
card({ flush: true, bleed: true }, head, tbl);   // the head sits in the card, straight above its table
// live data: tbl.update({ rows: filter(head.state) }); head.refresh();
```

`tableHead()` (0.20) is the head of a table or list in **one line**: on the left what the rows are and add up to (`count`, optionally a second line `info`),
on the right the sort (column + arrow), a search icon and a filter icon (with the number of active filters). It is the head of its table – in the same card,
above the rows, with the table's own column headers below it on a wide screen – and it stays on top while the list scrolls (`sticky: false` to let it
scroll away). The table may also stand in a wrapper element below the head (a grid/table switch, 0.43); its head row sticks right below the head too.
Built for the phone: no search field, no filter bar, no tiles above the list; the rows start right under one line.

- **Search:** the icon turns the line into a search field (focus at once, so a phone opens its keyboard); the rows filter while typing and the line shows
  the `count` (e.g. “12 of 104”); ✕ or Escape clears and closes it. Not inside the filter sheet: there the result is hidden behind the sheet.
- **Sort:** one button names the column and shows the direction as an arrow. It opens a sheet with every sortable column; a tap sorts by that column in
  its first direction (`firstDir`) and closes the sheet, a tap on the current column turns the direction. While the table is a table (wide screens) its
  column headers sort and the button hides.
- **The count** (0.51) is a quiet caption in body size (`--tn-text-2`), not a heading: the sort and the buttons beside it are what a reader works.
- **A crowded line** (0.37): the count is what the line says – it keeps its width and the sort name shortens first (with “…”); with no room left even
  for one letter and “…” the sort button shows only its arrow (its name stays in its label). Only then does the count shorten, with “…”. Before, the
  count got what the sort left: “52” was drawn as “5” with no “…” (gallery, phone). verify's `clip` rule counts an ellipsis that has no room
  for one letter and “…” as a cut.
- **A list without a table** (0.23: `metricRow`, `mediaRow`, several groups below one head): `tableHead({ sort: { options: [{ key, label, short?, align?,
  firstDir? }], value: { key, dir }, onChange(sort) } })` gives it the same button and sheet; the board sorts its rows itself (`sortRows`) in `onChange`
  and keeps the choice where it keeps its filter. The button stays on every width (a list has no column headers); `head.getSort()` reads the state.
- **Filter:** the filter sheet of `filterBar` (one group per filter, controls by data type, see [inputs and actions](inputs-and-actions.md#filters)); active
  filters stand as removable chips in a second line of the head.
- `head.state` is `{ q, f }` as in `filterBar`; `head.set(state)`, `head.refresh()` (after new rows: count, info, chips), `head.openSearch()`, `head.closeSearch()`.
- Inside the shell the head sticks under the toolbar; the shell's toolbar search belongs to `filterBar` – a view uses one of the two.
- **At the top of the content** (0.41) the head starts where it sticks: when its card is the first thing in the content (below a tab bar too, also inside
  a wrapper of the board's own) the shell pulls the card up over the room above it and its own top border (`.tn-card.is-pulled`, `--tn-pull`), so the
  head does not slide a few px up before it sticks. The same for a table's own head row first in a card. verify scenario `sticky-top`.

**The wide head** (0.28): `tableHead({ search: 'field', filtersShown: 'auto', layout })` for a view whose filters a reader should see at a glance on a
wide screen (a library, a big list with five or more filters). Where the line has room, it reads from left to right:

```
[ (search) Search books     ]  [Shelf ▾] [Rating ▾] [✓ Favourite] [Added ▾]          [Added ↓]  [▦|☰]   1,204 books
```

- **Search field on the left** (`search: 'field'`): always open, typing filters at once, Escape clears it. Where the line has no room it is the search icon
  of the phone line.
- **Filters in the line** (`filtersShown: 'auto'`): one button per filter in the order of the definitions. A yes/no filter is a toggle (a tap filters, a
  second tap stops it). Every other type opens a popover under its button with the control of the filter sheet: `options` a list with ticks (several
  at once, `single` closes after the choice; above 8 values or with `combo` a search above the list), `range` the slider, `time` the presets, `tri`
  the segment; the checkboxes placed `into` it and `checks` stand below, “Clear” at the bottom. The popover is a kit overlay (above sheets); Escape, a
  tap outside, Tab out of it and a width change close it, the focus goes back to the button. An active button is marked and names its choice (one
  value: “Shelf: Fiction”; several: their number). The chips line is left out (the buttons show the same), the filter icon too.
- **Sort, layout and count on the right.** The count may shorten with “…” before anything else does.
- **Where it has no room** (measured: the head's own width, not a breakpoint, so a head in a narrow card is narrow on a desktop) it is the phone line:
  count, sort, layout button, search icon, filter icon with the sheet of all filters, chips. The measurement leaves out the values of active filters (they shorten
  with “…” instead), so a choice in the head never flips it; only a width change does. The head fires `tn-thead-mode` (detail `{ wide }`) when it flips,
  `head.isWide()` reads it.
- **Layout switch** (`layout: { value, options: [{ value, icon, label }], onChange(value) }`): two to five layouts of the same rows (a grid of covers and a
  table) as an icon switch (the label is its name for a screen reader and the hint). The board draws the rows in `onChange`; `head.getLayout()`,
  `head.setLayout(v)` (no onChange). The narrow line (0.51) carries **one button** instead of the switch: it shows the icon of the next layout and
  names it (“Show as Table”), a tap draws that layout (two layouts: the other one; more: the next in the order). The switch of two icons took about
  twice the room and cut the sort name short on a phone; the wide line keeps the switch. verify scenario `thead-layout-narrow`. With a table and a layout switch, the sort button stays visible while the table is not on the page (another layout
  has no column headers): it sorts the table (`tn-table-sort`), and the board orders its grid by `tbl.getSort()`.
- Without these options nothing changes: `filtersShown` defaults to `'sheet'` (only the filter icon), `search` to the icon.

```js
const head = tableHead({
  table: tbl, search: 'field', filtersShown: 'auto', placeholder: t('books.search'), filters,
  layout: { value: 'grid', options: [{ value: 'grid', icon: 'grid', label: t('books.grid') }, { value: 'table', icon: 'list', label: t('books.table') }],
    onChange: (v) => body.replaceChildren(v === 'grid' ? grid() : tbl) },
  count: (s) => t('books.count', { n: rows(s).length }),
  onChange: (s) => { tbl.update({ rows: rows(s), resort: true }); head.refresh(); },
});
card({ flush: true, bleed: true }, head, body);
```

## Feedback and overlays

| Function | Options |
|---|---|
| `toast(text, { tone = 'info', action, duration = 4000 })` | brief message above everything; `action: { label, onClick }`; `duration: 0` stays until closed |
| `menu(anchor, items, { align = 'start', label })` | popover menu on a button; `align` is the preferred edge (start: the button's left edge; the overlay stays in the layout area of the button, a 4 px fallback, see [design](design.md) “Hover, hints and overlays”); below 700 px the same entries open as a bottom sheet (`kind: 'menu'`, title `label` or the anchor's name; swipe down, Esc and Back close it), above as a dropdown; items `{ label, hint?, icon?, onClick, danger?, disabled?, checked? }`; in the dropdown a short `hint` (a key) stands at the right end of the label's line, while the reason of a disabled item is always a line of its own under the label and wraps (0.42); in the sheet every hint is a line under the label and the label wraps. A text button as anchor carries one symbol only: it gets the chevron and an icon it brought goes (icon-only triggers stay as they are). A tap outside only closes the dropdown (0.20: on touch the tap no longer reaches the row below); 0.46: neighbouring entries are separated by a hairline (a `-` separator keeps its space and stays the stronger break), and the page behind an open menu does not scroll |
| `usageBar({ used, total, label, format = fmtBytes, warnAt = 0.8, badAt = 0.9, sub, segments, head = true, legend = false, rest })` | fill level; turns warn/bad at the limits; `segments: [{ value, label, color? }]` splits it; `head: false` leaves the head row (label, “x of y · pct”) away where a tile already shows both – the label still names the bar for screen readers; `legend: true` (with `segments`) lists swatch, label and value under the bar and leaves out empty segments; `rest: { label, value?, tone? }` adds the free track (total − segments, or the given value) as the last legend entry, its swatch in `--tn-usage-rest` (the empty track carries the same colour as a faint tint) |
| `log(entries, { max = 200, wrap, newestFirst = true, empty, time })` | event list in monospace; entries `{ t (epoch ms), level?: 'info'\|'warn'\|'bad'\|'ok'\|'debug', text, src? }`; `time`: `'auto'` or `'time'` |
| `dataCard(el, () => content, { onItem })` | the hover/tap card for content you only see by pointing; `onItem` is the element's own action (on touch the second tap) |
| `confirm(…)`, `actionRun(…)` | see [inputs and actions](inputs-and-actions.md) |

### Sheets

`openSheet({ title, sub, body, footer, kind, onClose })` → `{ el, body, update(opts), close(reason) }` (`sub`: a text or, 0.22, a node – the thing's chips under its title, `tags(statusDot(…, { label }), tag(…))`, the same chips as its list row; the same holds for a view's `detail()` `sub`) opens a modal dialog: a bottom sheet below 700 px (swipe down
closes), a panel from the right from 700 px (swipe right, scrim, Esc and Back close). `body` and `footer` are nodes, strings or arrays. `onClose(reason)` fires once with
`'x' | 'esc' | 'scrim' | 'swipe' | 'api'`. `update({ title, sub, body, footer, keepScroll })` changes only the keys present. `kind` goes to `data-kind`
(a styling hook). The shell uses the same sheet for details below 1000 px.

**The page behind stays put** while a sheet, dialog, image viewer or the drawer is open, and since 0.46 while any overlay that takes input is open (the
menu dropdown, a filter popover, the combobox list, the board switcher, the info explanation; since 0.48 also the toolbar's source list and the global
search pop-up): the page is locked (`holdScroll()` in `js/overlay.js`, counted;
`lockScroll()` in `js/sheet.js` uses it), the dialog is modal (a tap on the backdrop closes the sheet and reaches nothing behind it), and since 0.20 a
one-finger move is cancelled unless it scrolls a box that can still scroll that way (the sheet's content, a long list in a popover). That holds on iOS,
which ignores `overflow: hidden` on the page, and inside an iframe, where a blocked scroll would otherwise move the parent page. Swiping a bottom sheet down
still closes it. Pure part: `edgeBlocked` in `js/swipe-data.js`.

### Images

`imageStrip(images, { label, onOpen, className, column })` draws a row of thumbnails of the same size (4:3, cropped) that scrolls sideways, with scroll snap for a mouse (0.41: none on touch, a flick coasts on).
A horizontal row stands in a wrapper (`div.tn-imgstrip-wrap`) and carries the same two round arrow buttons as `mediaRail()` over its left and right
edge, vertically centred on the thumbnails (chevron left/right; the labels “Previous image”/“Next image”; 0.49: before, a right-aligned line above
the strip). One click pages about a visible width, the arrows are disabled and invisible at the ends, and they are – like `mediaRail()`'s – only
hidden on a narrow touch screen without a fine pointer (below 700 px); with a mouse they fade in while the strip is hovered or holds a keyboard
focus. `className` stays on the row (the `ul`), the wrapper comes without one. On a phone the finger scrolls the row; the arrow keys still move the
focus.
`images` are URLs or `{ src, thumb?, alt?, width?, height? }` (`thumb`: a smaller file for the row; `alt`: what the image shows, data, not translated;
`width`/`height`: the image's pixel size when known, which reserves its place before it loads); entries
without `src` are dropped, and **an empty list draws nothing** (`imageStrip()` returns `null`, `h()` skips it). The row is a list named "Images"; every
thumbnail is a button "Image n of m" (with `alt`: "Front view, image n of m"), the arrow keys, Home and End move along the row. A tap opens the viewer
at that image; `onOpen(index, images)` replaces that.

`column: true` makes the strip an image page: the images lie large one under the other at the full content width, each in its own aspect ratio and
never cropped (a 2:3 poster beside a 16:9 still), with the strip's corners and a token gap between them. It never scrolls sideways, so it has no
arrows; the wrapper is not drawn. A known `width`/`height` reserves the space
before the image loads, otherwise a calm 16:9 surface holds it until the image is there; from the third image on they load lazily. The large `src` is
used (never `thumb`), Up and Down (instead of Left and Right), Home and End move the focus, and a tap opens the viewer at that image. On a wide screen
the column stops at the width at which a 16:9 image still fits the window's height and stays left-aligned with the content around it.

`openImageViewer(images, { index, label, onChange, onClose, returnFocus, back })` → `{ el, show(i), close(reason), index() }` (or `null` for an empty
list) shows the images large above everything: a modal dialog over the whole screen, always dark, with the counter "n / m" (hidden for one image), *x*
and previous/next buttons (hidden at the ends; the list does not wrap). Counter, *x* and the buttons lie over the picture and do not zoom with it; each
wears the viewer's own background, opaque (`--tn-bg-sunken` in the dark scheme, light text): on the margin beside an image of another aspect
ratio they melt into it, over the picture they stay readable. The counter is a pill with a camera icon, *x* a round button of at least 44 px; the
paging arrows show a circle of 36 px inside a target of at least 44 px, 10 px from the screen edge plus the safe area. The head keeps clear of the
status bar and a notch (safe area).

- Paging: a carousel – every image is a slide on one track that follows the finger (touch, pen and mouse), so the previous or next image slides in
  while you drag; on release the track settles on the new image or back (short, the closing duration; instant with reduced motion). The arrow keys,
  Home/End and the buttons page with the same slide. The neighbours of the current image are loaded and decoded ahead (`img.decode()`), so a drag
  never pulls in an empty slide.
- Zoom: pinch about the fingers' centre; a double tap (double click) at a spot steps 1× → 2× → 3.5× and back to 1×; the wheel (with or without
  Ctrl, also a trackpad pinch) zooms at the pointer; `+` steps in, `-` or `0` goes back to 1×. Zoomed, a drag pans the image inside its limits (it
  never leaves an empty edge) and a drag down does not close; only a drag beyond the image's left or right edge moves on to the neighbour, which
  starts at 1×. At 1× a horizontal drag pages and a drag down closes.
- Fling: zoomed, a drag released while still moving fast glides on in that direction and slows down exponentially (time constant `FLING_TAU`,
  325 ms, like the scrollers of iOS and Android; the speed is measured over the last 100 ms of the drag, 0 when the finger rested before it lifted).
  Towards a near edge it slows down softly and comes to rest at the edge, never beyond. A new finger holds the image where it is (that press is no
  tap, so it never closes the viewer); the wheel, paging and another zoom stop it too. It never pages – only a drag beyond the edge does. No glide
  at 1× (there the carousel settles) and none with reduced motion.
- Closing: *x*, Esc, a single tap beside the image (it waits for the double-tap time first, so a double tap never closes), a swipe down at 1× and **Back**: inside a `createApp()` page the viewer takes one history entry like a sheet
  ([Back](shell.md#back)), so the Android back button of an installed app closes the viewer first, then the detail it was opened from. `back: false`
  opts out. `onClose(reason, index)` fires once with `'x' | 'esc' | 'scrim' | 'swipe' | 'api' | 'back'`.
- After closing the focus goes back to the opener; the strip moves it to the thumbnail of the image shown last (`returnFocus(index)` for your own opener).
- An image that does not load shows "The image could not be loaded"; a thumbnail that does not load stays an empty tile.
- The pure helpers (`normalizeImages`, stepping, preloading, the swipe decision, zoom steps, pan limits, zooming about a point, the hand-over at the
  edge, double taps, the fling: `releaseVelocity`, `flingStart`, `flingStep`) are in `js/images-data.js`; unit tests `tests/images.test.mjs`, overlay scenarios `image-viewer`, `image-zoom` and `back-viewer`
  ([checks](checks.md)).

Do not open images with `<a target="_blank">` in a board: in an installed app that leaves the app, and Back closes it.

## Markdown

`markdown(text, { compact, images, className })` shows agent reports: headings, paragraphs, **bold**, *italic*, ~~strikethrough~~, `code` and code blocks
(scroll sideways), quotes, nested lists, task lists, GFM tables (scroll sideways), rules, links and autolinks.

- Own parser, no library, never HTML from strings: **raw HTML in the text appears as text**. `parseMarkdown()` (returns an AST) and `renderMarkdown()`
  (builds the DOM) are in `js/markdown.js`.
- Links only `http`, `https`, `mailto` and relative (`javascript:`, `data:` and `//host` become plain text); external ones get
  `rel="noopener noreferrer"`. Images are off (alt text is shown); with `images: true` only relative paths load.
- `compact` is the dense variant for sheets and the inspector. From 20,000 characters the block sets `.is-long` (`content-visibility: auto`), so only
  the visible part is laid out; `node tools/tempo-markdown.mjs` measures a 50 KB report against a 50 ms budget at 4× CPU.

## Chat

`createChat({ send, maxlength, staleAfterSec, onDraft })` is the conversation with an agent or a service inside a board (0.27). The kit draws; **how messages
travel is the board's job** (any backend: it only has to take a text and to deliver a list). Create the controller once for the page, as a module-level
constant, so messages and input text survive a redraw of the view.

```js
const chat = createChat({ send: ({ id, text }) => post('/api/chat', { id, text }) });   // rejects → “Not sent” with “Send again”
chat.setMessages(data.messages, { working: data.working });                             // on every fetch (polling is fine)
const el = chat.view({ agentName: 'Assistant', title: 'Assistant' });                   // as often as the view is drawn
chat.setDraft('Go ahead with:\n- …');                                                   // fill the input from outside
```

- **Messages** `{ id, role: 'agent' | 'me' | 'error', text, at }` (ms; `atMs` also works), oldest first. The other side's text is shown as Markdown
  (`markdown()`, compact), own text as plain text, an `error` message (the board's own notice, e.g. “no answer”) in the bad tone.
- **Sending**: Send button or Ctrl/Cmd+Enter; the field empties, the own message appears at once with “Sending …” → “Sent”. The same `id` comes back in the
  board's list, which is how the kit knows the board has seen it (own copy is replaced by the board's). A message that stays missing for `staleAfterSec`
  (120) shows “Not picked up yet”; a failed one shows “Not sent” and a button “Send again” (same `id`, so the board counts it once).
- **Working**: `setMessages(list, { working: true })` or an own message on its way shows “Working …” under the last message.
- **Input from outside**: `chat.setDraft(text)` / `chat.draft()`; `onDraft(text)` is called on every change (typing, `setDraft`, sending empties it). What
  the text is made of (e.g. lines from ticked items) is the board's business, not the kit's.
- `chat.view({ title, sub, actions, agentName, meName, placeholder, emptyText, workingLabel, sendLabel, className })` → a card; `.focus()` and
  `.scrollToEnd()`. The log is `role="log"` (announced politely), scrolls inside the card (the page does not jump) and stays at the end while the reader is there.
- Not yet (the data shape leaves room): older messages loaded on scroll, copy as Markdown, streaming, attachments, voice.

## Format and sort helpers

`fmtNum(n, digits, min?)` (at most `digits`, at least `min` decimals: `fmtNum(9.9, 2, 2)` → “9.90”), `fmtPct(ratio, digits)`, `fmtBytes(b)` (binary, or decimal with `createApp({ bytes: 'decimal' })` / `setByteUnits('decimal')`), `fmtDuration(sec)`, `fmtAgo(sec)`, `fmtTime`, `fmtDate`, `fmtDay`, `fmtShort`, `fmtFull`
and `fmtWhen(t, now)` format with the active locale and time zone; they return “–” for `null`. `getByteUnits()` reads the page's counting
(`'binary'` or `'decimal'`, the value `setByteUnits()` and `createApp({ bytes })` set). `softParts(text)` cuts a long name without spaces into its
break opportunities after `.`, `_`, `/` and `\` (only words over 20 characters; the parts joined are the text again). `sortRows(rows, get, dir)`,
`compareValues(a, b)`, `matchQuery(text, query)` (all words, accent- and case-insensitive) are the matching sort and search helpers;
`collator.compare(a, b)` is the natural (digits compare by value), accent- and case-insensitive string order in the active locale that they build on.

## Swipe between parts

`segmented({ options, value, onChange, label, pane: (value) => content, swipe: true })` – the tabs of a view (e.g. Lists · Searches · Strategy)
with their content: the control on top, below it the content `pane(value)` draws (anew on every switch; `.tn-segset`, the same gap as `stack()`).
With `swipe: true`, on touch a sideways swipe on the content switches to the neighbouring option:

- The neighbour is drawn when the finger pulls it in and comes from the side of the swipe; it follows the finger and settles on release (closing
  duration); the marker of the active option glides from option to option at the same time. A slow drag switches from a quarter of the width, a
  flick from 30 px at 0.4 px/ms. `onChange(value)` fires once the new part is in (a board that keeps the tab in the URL draws the view anew then,
  as after a click).
- Vertical scrolling has priority: the gesture decides its axis after 10 px, sideways only when clearly flatter than about 34° (`|dx| ≥ 1.5 |dy|`);
  the content leaves only vertical panning and pinch zoom to the browser (`touch-action: pan-y pinch-zoom`).
- A touch that starts in something that scrolls sideways by itself (a table, an image strip, a row of chips), in a field or in an element with
  `data-tn-noswipe` belongs to it and switches nothing.
- At the first and the last part a rubber band (the content moves a little and springs back), no wrap.
- Reduced motion: nothing follows the finger, nothing slides; a swipe switches on release.
- Mouse, pen, keyboard and clicks are unchanged. When the page is scrolled past the top of the content, the new part is shown from its start.

Pure parts (axis, rubber band, release, marker, sideways scrollers) in `js/swipe-data.js`, unit tests `tests/swipe.test.mjs`; overlay scenario
`segmented-swipe` (mutants `swipe-wraps`, `swipe-no-touch-action`, `swipe-ignores-reduced-motion`, `swipe-flick-ignored`).

## Where a tap leads (`go`)

A tap on a row or tile opens the detail **in the view you are in**: the chevron (`go: 'detail'`, the default with `onClick`). A tap that leads
**into another view** shows the link symbol (`arrow-up-right`) instead: `go: 'view'` on `metricRow`, `statTile`, `mediaRow`, `mediaCard`, the title of `mediaRail` and `section`, `table` (all
rows). A `button` carries `go: 'view' | 'sub'` too, but shows **no symbol**: a view change is what a reader expects of a button, and its text
names the target (“Open in Jobs”; `detailOf(…, { link: true })` sets `go` and the text by itself) – a button carries at most one symbol, its own
`icon` or `iconAfter`. `go` is
never guessed from `onClick`; set it where the handler calls `app.go()`. A tap that opens a **[subpage](shell.md#subpages)** – the page of one thing,
one level deeper, Back returns here – shows the arrow (`arrow-right`): `go: 'sub'` on rows, tiles and tables (0.32; the toolbar's Back on the subpage is the
arrow pointing the other way). A picture says by itself that it opens: `mediaRow` and `mediaCard` show no symbol for `'detail'` and `'sub'`, only
the link symbol for `'view'`. The element carries `data-go`; verify (`go-symbol`) checks that a `go: 'view'` element shows the link symbol and no
chevron, a `'sub'` one the arrow (a picture none) and neither of the others, that a `detail` one shows no link symbol, and that a button shows
no arrow at all (`one-icon`: at most one symbol in a text button). `GO_ICONS` names the
symbols, `goMark(go)` draws one for a row of your own, `goOf(go)` is the value an element stands for.

A row that opens its detail here **and** offers a jump keeps the row tap in the view; the jump is a labelled button in the detail
(`button(t('…'), { go: 'view' })`, or the shell's “Open in …” from `detailOf`), not a second button on the row: the row is one `<button>`
(no button may sit inside it), and a small second target beside the value on a 360 px row is hit by mistake. The button names the target view
in its text, carries no arrow and has the full touch height.

