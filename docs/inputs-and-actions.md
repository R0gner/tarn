# Inputs, filters, forms and actions

Everything a user types, filters or triggers: input fields with validation, the filter bar, forms that are sent, the confirmation before a dangerous
step and the live view of a running action. For a board author whose board does more than display. Never write a bare `<input>`, `window.confirm`,
`alert` or `prompt`; the kit parts below carry the validation, the touch sizes, the overlay layer and the translations.

```js
import { field, textField, numberField, select, combobox, checkbox, toggle, dateField, dateRange, ratingField,
         toggleButton, filterBar, matchFilters, form, confirm, actionRun, openSheet, toast } from '/tarn/js/tarn.js';
```

The input primitives and `form` also come from `/tarn/js/core.js` for plain pages; `filterBar`, `confirm` and `actionRun` belong to the shell.

## Inputs

All inputs share one contract (the root element is returned): `el.focusEl` (the focusable element), `el.getValue()`, `el.setValue(v)` (fires no
`onChange`), `el.setInvalid(bool)`, `el.setDisabled(bool)`; `input` and `change` events bubble as usual. On a phone the touch target is 44 px
(`--tn-input-h`). Numbers and dates use the native `<input>` (right keyboard and picker); only the combobox has its own popover (in the overlay layer, so
it works inside a sheet).

```js
field({ label: t('job.name'), help: t('job.nameHelp'), required: true }, textField({ value: job.name, placeholder: 'offsite-sync' }));
field({ label: t('job.timeout') }, numberField({ value: 30, unit: 'min', min: 1, max: 120 }));
field({ label: t('job.host') }, combobox({ options: hosts.map((x) => ({ value: x.id, label: x.name, hint: x.role })), value: 'nas-a' }));
field({ label: t('job.hosts') }, combobox({ options, multiple: true, value: [] }));                   // checkmarks, stays open
field({ label: t('job.period') }, dateRange({ from, to, onChange: ({ from, to }) => … }));             // presets today, 7d, 30d, month
checkbox({ label: t('job.dry'), help: t('job.dryHelp'), checked: true });   toggle({ label: t('job.enabled'), onChange: (on) => … });
```

| Input | Options (besides `className`, `name`, `label` = aria-label, `disabled`, `invalid`) |
|---|---|
| `textField` | `value`, `type` (`text search url email password tel`), `rows` (multi-line), `placeholder`, `maxlength`, `autocomplete`, `inputmode`, `mono`, `prefix`, `suffix`, `onInput`, `onChange` |
| `numberField` | `value`, `unit`, `min`, `max`, `step`, `placeholder`, `onInput`, `onChange` (both get `NaN` for text that is not a number) |
| `select` | `options: [{ value, label, disabled?, hint? }]`, `value`, `placeholder`, `onChange` |
| `combobox` | `options`, `value` (a value, or an array with `multiple`), `multiple`, `placeholder`, `searchPlaceholder`, `search`, `onChange` |
| `checkbox`, `toggle` | `checked`, `indeterminate`, `label`, `help`, `onChange(checked)` |
| `dateField` | `value` (`'YYYY-MM-DD'`, with `time: true` a local date-time), `min`, `max`, `onChange` |
| `dateRange` | `from`, `to`, `presets` (default `today`, `7d`, `30d`, `month`), `min`, `max`, `onChange({ from, to })` |
| `rangeSlider` | `min`, `max`, `step` or `steps` (stops for skewed data, e.g. sizes 0, 1, 2, 5, 10, 20, 50 GB), `value: { min?, max? }`, `unit`, `format`, `onInput(v)` (while dragging), `onChange(v)` (on release); a thumb at its end = no limit on that side (0.20) |
| `ratingField` | `value` (`null` = not rated), `max` (5), `step` (`0.5` half stars, or `1`), `clearable` (true), `readOnly`, `showValue` (true), `onInput(v)` (while dragging), `onChange(v)` – may return `false` or a promise that rejects to put the old value back (0.33, [Rating](#rating)) |

- **`field(opts, control)`** adds label, help and error text, `aria-describedby`, `aria-invalid` and **validation**:
  `rules: { required, min, max, minLength, maxLength, pattern, number, validate }`. It runs when a value is committed and re-runs while an error is shown.
  Rule texts come from the catalog (`validate.*`); a custom `validate(value)` returns its own text. The element has `validate()`, `setError(text)`,
  `setHelp(text)`.
- **`select` or `combobox`:** `select` is native and for up to about 8 options; more options → `combobox` (search field from 7 options, single or multiple
  choice, arrow keys and Enter, Esc closes the popover first, a list of more than 100 matches shows the first 100). On touch devices the search field is not
  focused automatically, because the keyboard would cover the list.
- Dates are calendar days (`'YYYY-MM-DD'`, no time zone); `dayStart(day, timeZone)` turns one into a point in time.
- Logic without DOM, exported for your own code and tests: `parseNumber` (decimal comma and point), `validateValue`, `filterOptions`, `rangeFromPreset`,
  `dayStart`, `isoDay`, `addDays`, `ratingValue` (a number snapped to the rating's step, `null` = not rated), `ratingIcons` (the symbol of every star).

## Rating

`ratingField()` (0.33) is a row of stars that rates one thing: a film, a book, a run. It works on its own (rate at once and save) and inside `field()`
and `form()` (`type: 'rating'`).

```js
ratingField({ value: film.stars, label: t('film.rating'), onChange: (v) => api.rate(film.id, v) });   // a rejected save puts the old stars back
field({ label: t('entry.rating'), required: true }, ratingField({ step: 1 }));                       // whole stars in a form
ratingField({ value: 4.5, readOnly: true });                                                         // shows a rating, nothing to tap
```

- **Tap and drag:** the left half of a star is the half, the right half the whole star (`step: 0.5`, rounded up, never 0). A drag along the stars shows the value
  under the finger or the pressed mouse (`onInput`) and sets it on release (`onChange`); with a mouse the stars under the pointer are shown before the click.
  The same choice again changes nothing. On touch the stars let vertical scrolling through: a thumb that starts a scroll on them scrolls the page.
- **Clear:** the small × after the number (it keeps its place while there is no rating, so nothing moves), or Delete/Backspace; `clearable: false` has neither.
  Several ratings on one view: give each its `label` (“Story”, “Picture”), the × is then named after it (“Clear rating: Story”).
- **Keys** on the stars (one slider, `role="slider"` with `aria-valuetext` “3.5 of 5 stars”): arrows one step, Page keys a whole star, Home one step, End all stars.
- **Saving:** `onChange` returns `false` or a promise that rejects (or resolves to `false`) when the save failed: the stars go back to the old value; while the
  promise runs further input is ignored (`aria-busy`). Say what went wrong with a `toast`.
- **Look:** filled stars in the accent, empty ones an outline, the number beside them (`showValue: false` leaves it out). One star is `--tn-rating-star` (24 px,
  touch 32, comfortable 48). The symbols `star`, `star-half` and `star-filled` are icons of their own, e.g. for a rating in a list cell: `icon('star-filled')` and the number.

## Switches with a name

`toggleButton({ icon, label, iconPressed?, iconMixed?, pressed, onToggle })` (0.33) is the switch of a thing's page – *Watchlist*, *Seen*, *Favourite*:
the symbol with its name below, `aria-pressed` for the state. A tap flips it at once and calls `onToggle(on, e)`; saving works as in
`iconButton({ onToggle })`: `false` or a rejected promise puts the old state back, a running save makes it `aria-busy` and it ignores further taps.

```js
toolbarRow(
  toggleButton({ icon: 'bookmark', label: t('film.watchlist'), pressed: film.watchlist, onToggle: (on) => api.watchlist(film.id, on) }),
  toggleButton({ icon: 'check', label: t('film.seen'), pressed: show.seen === 'some' ? 'mixed' : show.seen === 'all', onToggle: (on) => api.seen(show.id, on) }),
  toggleButton({ icon: 'heart', iconPressed: 'heart-filled', label: t('film.favourite'), pressed: film.fav, onToggle: (on) => api.fav(film.id, on) }));
```

- **On is the accent** (the symbol in the accent on its light tint, as a chosen pill), or the switch's own `tone` (0.39): `tone: 'love'` for a heart (pink),
  `'ok'` for seen or done (green), `'rating'` for a star (yellow), a status or a category colour – `ACTION_TONES` lists them. A tone tells switches of
  one thing apart at a glance; take it from what the switch means, the same on every view. `iconPressed` shows the on state in the symbol as well
  (`heart` → `heart-filled`), so it never rests on colour alone. The switch `toggle()` (a setting) stays the accent.
- **`pressed: 'mixed'`** is “partly” (a group half done): the symbol (`iconMixed`, default `icon`) in its tone without the tint; a tap turns it on.
- The name says what the switch is, not what a tap does, and it stays the same in both states. `el.setPressed(v)` sets the state without `onToggle` (the same
  film's other switches after a save). A switch without a name is `iconButton({ onToggle })`; a setting that takes effect at once with its text beside it is `toggle()`.

## Filters

`filterBar({ filters })` is a search field plus a filter sheet; the type of each filter decides its control and the text of its chip.

| `type` | Control | State value | Chip |
|---|---|---|---|
| `options` (default) | pills, several at once (`single: true`: one); above `pills` values (default 8) the first ones and *Show all n* (0.20); `combo: true`: a combobox with search instead | `string[]` | `Status: Error` |
| `bool` | a checkbox (0.20), its text `check` (default `labels.yes` or *Yes*): ticked = only rows with *yes*, unticked = all; `tri: true`: the segment *All · Yes · No* | `true` / `false` | `Failed: Yes` |
| `range` | with `min` and `max` (or `steps`) a slider with two thumbs (0.20; the rows follow while dragging), otherwise from/to number fields; `unit`, `step`, `format` | `{ min?, max? }` | `Duration ≥ 10 min`, `10–20 min` |
| `time` | presets (default `1h 24h 7d`; `6h` and `30d` are available through `presets`) plus an own period (`custom: false` removes it) | `{ preset }` or `{ from?, to? }` (days) | `Last run: last 24 hours` |

```js
const fb = filterBar({
  placeholder: t('jobs.search'), value: state, onChange: (s) => { state = s; render(); },
  filters: [
    { key: 'status', label: t('col.status'), options: STATUS_OPTIONS },      // options: [{ value, label, count? }], single?: true
    { key: 'failing', label: t('jobs.failing'), type: 'bool' },
    { key: 'duration', label: t('col.duration'), type: 'range', unit: 'min' },
    { key: 'last', label: t('col.lastRun'), type: 'time', presets: ['1h', '24h', '7d'] },
  ],
});
rows.filter((row) => matchFilters(row, state.f, (row, key) => ({ failing: row.fails > 0, duration: row.sec / 60, last: row.lastAt })[key] ?? row[key]));
```

- **Checkboxes inside a group** (0.21): a yes/no filter needs only its box and its text, not a heading of its own. `{ type: 'bool', into: 'tracker', check: '…' }` draws the
  checkbox inside the group of the filter with that key (its “Clear” clears both). An `options` filter can carry `checks: [{ label, values }]`: a checkbox
  that stands for exactly those values of the group – ticking chooses them (the chips show them), choosing anything else unticks it, so box and chips never
  disagree (“Only active” = *Seeding* + *Downloading*). The box has no state of its own: no key in `f`, no chip of its own. Pure part: `presetOn` in `js/filters-data.js`.
- The state is `{ q, f }`: the search text and a map from filter key to value. `matchFilters(row, f, get?, { now?, timeZone? })` applies every type (the type
  follows from the value); `get(row, key)` reads a value that is not simply `row[key]`. A row without a number or a time does not match a range or time
  filter. `matchQuery(text, query)` does the search words.
- A table with its own head uses `tableHead({ table, filters, … })` instead of `filterBar` (one line with count, sort, search and filter; the same sheet,
  see [components](components.md#table-head)).
- On a wide screen the same filters can stand in the head as buttons (`tableHead({ filtersShown: 'auto' })`, 0.28): a yes/no filter is a toggle, every other type opens
  its control from the sheet in a popover under its button; where the line has no room it is the filter icon with the sheet ([components](components.md#table-head)).
- `filterBar({ count })` is a function `(state) => string` for a result counter next to the bar. The element has `state`, `set(partial)` and `refresh()`.
- The filter sheet has one calm group per filter with its own *Clear*. Its controls are built once and only synchronised afterwards, so the focus stays
  where the user is. When a view is redrawn for new data the filter bar is built again from the board's state (`filterBar({ value: state })`): the shell
  gives focus and caret back to the field the user was typing in.
- Long results: `table({ pageSize })` draws the first 50 rows (`0` = all) and loads the next ones while scrolling (*Show more* as the fallback). Drawing rows, not filtering, is what costs time.

## Forms

```js
const f = form({
  fields: [
    { name: 'host', type: 'combobox', label: t('dep.host'), required: true, options },
    { name: 'version', label: t('dep.version'), required: true, rules: { pattern: /^\d+\.\d+\.\d+$/ } },
    { name: 'dry', type: 'checkbox', label: t('dep.dry'), value: true },
  ],
  submitLabel: t('dep.start'),
  onSubmit: async (v) => {
    if (!(await confirm({ title: t('dep.confirm', v), danger: !v.dry, typeToConfirm: v.dry ? undefined : v.host }))) return;
    const run = await api.deploy(v);                      // return { errors: { version: '…' } } or { error: '…' } to report a failure
    box.replaceChildren(actionRun({ source: `/api/runs/${run.id}`, title: …, onCancel: () => api.cancel(run.id) }));
    toast(t('dep.started'), { tone: 'ok' });
  },
});
```

`form({ fields, value, submitLabel, runningLabel, cancelLabel, danger, onSubmit, onSuccess, onCancel, actions, className })`

- A field is `{ name, type?, label?, help?, required?, rules?, value?, … }`. `type` is one of `text url email password tel search textarea number select combobox
  checkbox toggle date datetime dateRange rating` (default `text`); further keys go to the input of that type (`options`, `unit`, `min`, `placeholder`, …). `control`
  takes a ready-made input instead.
- The form validates all fields first (errors on the fields, focus on the first one, “Please fix the marked fields.”). Then the submit button shows
  *Running …*, the fields are locked, and a second submit (click, Enter, double tap) is ignored until `onSubmit` has finished.
- `onSubmit(values)` may return `{ errors, error }` or throw: `errors` appear on the fields, `error` in the form; the values stay. Anything else goes to
  `onSuccess(result)`. `danger` makes the submit button red; `onCancel` adds a cancel button.
- In a sheet pass the buttons as footer: `openSheet({ body: f, footer: f.buttons() })` (`actions: false` leaves them out of the form; they are linked to the form, Enter
  submits). The element has `values()`, `setErrors(map)`, `setError(text)`, `submit()`, `busy` and `fields`.

## Confirm

`confirm({ title, text, danger, typeToConfirm, confirmLabel, cancelLabel })` → `Promise<boolean>`: a centred modal dialog above everything, open sheets
included. `danger` puts the focus on *Cancel*. `typeToConfirm` keeps the confirm button disabled until the text (the host name, say) is typed exactly; case
matters, surrounding spaces do not. Esc, Back, *Cancel* and a tap beside the dialog answer `false`; with `typeToConfirm` a tap beside it does nothing,
so a half-typed name is not lost. Enter in the field confirms once the text matches, but not while an input method is composing a character (the
same holds for Enter in the combobox search).

## Running an action

`actionRun({ source, title, intervalMs = 2000, maxLog = 300, onCancel, onDone })` shows a run: status badge, elapsed time, progress (a bar with a percentage
when `progress` is known, else indeterminate), a live `log()` that sticks to the bottom unless the user scrolls up, and an optional *Cancel run* button
(shown while the run is pending or running, when `onCancel` is given).

`source` is a function `(signal) => run` or a same-origin URL that answers with:

```json
{ "status": "pending | running | ok | bad | cancelled", "startedAt": 1788000000000, "endedAt": null, "progress": 0.4,
  "log": [{ "t": 1788000001000, "level": "info", "text": "step 1" }], "message": "…" }
```

All fields except `status` are optional; times are epoch milliseconds, `progress` 0–1. An unknown status counts as `running` (polling continues). It polls
every `intervalMs` until the status is final (`ok`, `bad`, `cancelled`) or the element leaves the page (no WebSocket needed). A failing poll shows a note
and retries; after 8 failed polls in a row it stops and offers *Try again*. The element has `stop()`, `refresh()` and `run`.

## Rules for boards

- **One primary action per area** (0.39): a card, a section, a form, a sheet, the detail or the view outside these holds at most one `button({ variant: 'primary' })` –
  the one thing to do there, in the accent. Every other action is `default` (outline) or `ghost`; a dangerous one `danger`. Switches are
  `toggleButton` in their tone, not buttons. verify rule `primary-once`.
- **Every action gives feedback** (`toast` or `actionRun`), **every dangerous action asks first** (`confirm({ danger: true })`, with `typeToConfirm` when a name
  or data is at stake).
- Fields only through `field()`; several fields that are sent together only through `form()`.
- The sample board's *Deploy* view shows the whole path with a fixture (`example/deploy-steps.json`; nothing is deployed). The gallery views `inputs`,
  `forms` and `actions` show all states.
