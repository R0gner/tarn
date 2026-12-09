// tarn · gallery: colours (0.39) – the category palette, a board's palette per key, the tones (status, rating, love) and where they show: chips,
// a table with coloured chips, an action group with one primary action, toggles in their tone, marks in a list row.
import {
  h, card, section, tag, tags, badge, mark, toggleButton, iconButton, button, toolbarRow, table, ratingField, toast,
  CATEGORY_COLORS, categoryColor, categoryColorFor, categoryPalette, ACTION_TONES, STATUS_TEXT,
} from '../js/tarn.js';

const code = (txt) => h('pre', { class: 'g-code' }, txt.trim());
const demo = (title, usage, ...stage) => card({ title }, h('div', { class: 'g-demo' }, stage, usage && code(usage)));
const state = (label, el) => h('div', { class: 'g-state' }, el, h('span', { class: 'g-state-l' }, label));
const stage = (...k) => h('div', { class: 'g-stage' }, k);
const noop = () => {};

// invented categories: the sources of a file list, the board fixes their order; one more source appears later and takes its hash
const SOURCES = ['alpha.example', 'beta.example', 'gamma.example', 'delta.example'];
const colorOf = categoryPalette({ order: SOURCES, fixed: { 'archive.example': 'brown' } });
// a shelf of books for the dense row: the year after the title, the rating on its line, two measurements, chips in their colours, a check
const FORMATS = { Hardcover: 'teal', Paperback: 'cyan', Audio: 'magenta' };
const BOOKS = [
  { id: 'b-1', title: 'The Quiet Harbour', year: 1987, rating: 4.5, pages: 412, size: '2.1 MB', shelf: 'alpha.example', format: 'Hardcover', loan: false, read: true },
  { id: 'b-2', title: 'Northern Letters from a Lighthouse Keeper, Collected and Annotated', year: 2003, rating: null, pages: 968, size: '6.4 MB', shelf: 'beta.example', format: 'Paperback', loan: true, read: false },
  { id: 'b-3', title: 'Salt Atlas', year: 1962, rating: 3, pages: 188, size: '640 KB', shelf: 'gamma.example', format: 'Audio', loan: false, read: true },
  { id: 'b-4', title: 'Copper Season', year: 2019, rating: 5, pages: 301, size: '1.4 MB', shelf: 'archive.example', format: 'Hardcover', loan: false, read: false },
];
const ratingCell = (b) => (b.rating == null ? null : tags(mark('star-filled', { tone: 'rating', label: `Rating ${b.rating}` }), h('span', { class: 'tn-num', 'aria-hidden': 'true' }, String(b.rating))));
const ROWS = [
  { id: 'r-1', name: 'survey-2026-north.tar', source: 'beta.example', kind: 'Archive', size: '61.9 GB', done: true },
  { id: 'r-2', name: 'site-photos-october', source: 'alpha.example', kind: 'Images', size: '14.2 GB', done: false },
  { id: 'r-3', name: 'quarterly-report-q3.pdf', source: 'gamma.example', kind: 'Document', size: '7.5 MB', done: true },
  { id: 'r-4', name: 'sensor-log-1994.csv', source: 'archive.example', kind: 'Table', size: '1.1 GB', done: false },
  { id: 'r-5', name: 'backup-nas-b-weekly', source: 'omega.example', kind: 'Archive', size: '18.4 GB', done: true },
];

/** The twelve hues in both schemes side by side: a swatch and a chip each. */
function palette() {
  const sw = (k, i) => h('div', { class: 'g-swatch' }, h('div', { class: 'g-swatch-c', style: { '--g-c': `var(--tn-${k})` } }),
    h('span', null, `${i} · `, tag(k, { color: categoryColor(i) })), h('code', null, `--tn-${k}`));
  return h('div', { class: 'g-grid2' },
    h('div', { class: 'g-scheme g-scheme-dark' }, h('div', { class: 'tn-section-title' }, 'Dark'), h('div', { class: 'g-swatches' }, CATEGORY_COLORS.map(sw))),
    h('div', { class: 'g-scheme g-scheme-light' }, h('div', { class: 'tn-section-title' }, 'Light'), h('div', { class: 'g-swatches' }, CATEGORY_COLORS.map(sw))));
}

const OWN_TONES = ACTION_TONES.slice(0, 8).join(' ');   // accent, the statuses, rating, love – then the twelve category colours
const TONE_ICON = { ok: 'check', warn: 'alert', bad: 'x', info: 'info', pending: 'clock' };

export function viewColours() {
  return [
    section('Category palette', { count: CATEGORY_COLORS.length }, card({}, palette())),
    demo('A colour per key', `const colorOf = categoryPalette({ order: sourceIds, fixed: { 'archive.example': 'brown' } })   // one source for every view
tag(name, { color: colorOf(id) })     // rows, chips, table cells; the chart series of the same category: color: colorOf(id)
tag(name, { key: id })                // no palette: the key's stable hash (categoryColorFor(id)), the same on every view
badge('12', { color: colorOf(id) })   // a category's counter; a status stays badge({ tone })
// order: fixed → position in order → hash. A hash can give two keys the same colour: a board that knows its categories lists them`,
      stage(
        SOURCES.map((s) => state(`order · ${colorOf(s)}`, tag(s, { color: colorOf(s) }))),
        state(`fixed · ${colorOf('archive.example')}`, tag('archive.example', { color: colorOf('archive.example') })),
        state(`hash · ${categoryColorFor('omega.example')}`, tag('omega.example', { key: 'omega.example' })),
        state('badge({ color })', badge('12', { color: colorOf('beta.example'), count: true })),
        state('no key: neutral', tag('unsorted')))),
    demo('Tones', `badge(STATUS_TEXT.ok, { tone: 'ok' })          // a status: ok warn bad info pending
mark('check', { tone: 'ok', label: t('…') })     // a state as a symbol in its colour (the done check of a row)
mark('star-filled', { tone: 'rating', label })   // rating (stars, yellow) and love (heart, pink): --tn-rating, --tn-love (-text, -bg)`,
      stage(Object.entries(TONE_ICON).map(([k, ic]) => state(k, tags(badge(STATUS_TEXT[k], { tone: k }), mark(ic, { tone: k, label: STATUS_TEXT[k] }))))),
      stage(
        state('rating', tags(mark('star-filled', { tone: 'rating', label: 'Rating' }), h('span', { class: 'tn-num' }, '4.5'))),
        state('love', mark('heart-filled', { tone: 'love', label: 'Liked' })),
        state('ratingField: stars in --tn-rating', ratingField({ value: 3.5, readOnly: true, label: 'Rating' })))),
    demo('Toggles in their tone', `toggleButton({ icon: 'check', label: 'Seen', tone: 'ok', pressed, onToggle })
toggleButton({ icon: 'heart', iconPressed: 'heart-filled', label: 'Favourite', tone: 'love', pressed, onToggle })
iconButton('check', { label: t('…'), pressed, tone: 'ok', onToggle })   // a row's check: green while on
// without tone “on” is the accent. Tones: ${OWN_TONES} and the twelve category colours`,
      stage(
        state('ok', toggleButton({ icon: 'check', label: 'Seen', tone: 'ok', pressed: true, onToggle: noop })),
        state('love', toggleButton({ icon: 'heart', iconPressed: 'heart-filled', label: 'Favourite', tone: 'love', pressed: true, onToggle: noop })),
        state('rating', toggleButton({ icon: 'star', iconPressed: 'star-filled', label: 'Rated', tone: 'rating', pressed: true, onToggle: noop })),
        state('accent (default)', toggleButton({ icon: 'bookmark', label: 'Watchlist', pressed: true, onToggle: noop })),
        state('off', toggleButton({ icon: 'heart', iconPressed: 'heart-filled', label: 'Favourite', tone: 'love', onToggle: noop })),
        state('mixed · ok', toggleButton({ icon: 'check', label: 'Seen', tone: 'ok', pressed: 'mixed', onToggle: noop })),
        state('iconButton · ok', iconButton('check', { label: 'Seen', pressed: true, tone: 'ok', onToggle: noop })))),
    demo('One primary action per area', `toolbarRow(
  button('Download', { variant: 'primary', icon: 'download', onClick }),   // the one thing to do here: the accent
  button('Preview', { icon: 'external', onClick }),                        // the others: default (outline) …
  button('Not now', { variant: 'ghost', onClick }))                        // … or ghost
// a card, a section, a form, a sheet or the detail holds at most one primary button (verify rule primary-once)`,
      stage(toolbarRow(
        button('Download', { variant: 'primary', icon: 'download', onClick: () => toast('Download started', { tone: 'ok' }) }),
        button('Preview', { icon: 'external', onClick: noop }),
        button('Not now', { variant: 'ghost', onClick: noop }))),
      stage(h('div', { class: 'g-togglebtns' }, toolbarRow(
        toggleButton({ icon: 'check', label: 'Seen', tone: 'ok', onToggle: noop }),
        toggleButton({ icon: 'heart', iconPressed: 'heart-filled', label: 'Favourite', tone: 'love', pressed: true, onToggle: noop }),
        toggleButton({ icon: 'bookmark', label: 'Watchlist', onToggle: noop }))))),
    section('A list with coloured chips and a check', {}, card({ flush: true }, table({
      columns: [
        { key: 'done', label: 'Done', sortable: false, mobile: 'action', render: (r) => (r.done ? mark('check', { tone: 'ok', label: 'Done' }) : null) },
        { key: 'name', label: 'Name', mobile: 'title' },
        { key: 'source', label: 'Source', mobile: 'tags', render: (r) => tag(r.source, { color: colorOf(r.source) }) },
        { key: 'kind', label: 'Kind', mobile: 'tags', render: (r) => tag(r.kind, { key: r.kind }) },
        { key: 'size', label: 'Size', align: 'right', mobile: 'value' },
      ],
      rows: ROWS, rowKey: (r) => r.id, caption: 'Downloads', onRow: (r) => toast(r.name),
    }))),
    code(`table({ columns: [
  { key: 'done', label: 'Done', mobile: 'action', render: (r) => r.done ? mark('check', { tone: 'ok', label: t('…') }) : null },
  { key: 'source', label: 'Source', mobile: 'tags', render: (r) => tag(r.source, { color: colorOf(r.source) }) },
  { key: 'kind', label: 'Kind', mobile: 'tags', render: (r) => tag(r.kind, { key: r.kind }) },
], rows })`),
    section('A dense row: a suffix, a value, measurements, chips', {}, card({ flush: true }, table({
      columns: [
        { key: 'title', label: 'Title', mobile: 'title' },
        { key: 'year', label: 'Year', align: 'right', mobile: 'suffix' },
        { key: 'rating', label: 'Rating', align: 'right', mobile: 'value', render: ratingCell },
        { key: 'pages', label: 'Pages', align: 'right', mobile: 'metric' },
        { key: 'size', label: 'Size', align: 'right', mobile: 'metric', get: (b) => b.size },
        { key: 'shelf', label: 'Source', mobile: 'tags', wide: false, render: (b) => tag(b.shelf, { color: colorOf(b.shelf) }) },
        { key: 'format', label: 'Format', mobile: 'tags', render: (b) => tag(b.format, { color: FORMATS[b.format] }) },
        { key: 'loan', label: 'Loan', mobile: 'tags', sortable: false, render: (b) => (b.loan ? badge('On loan', { tone: 'warn' }) : null) },
        { key: 'read', label: 'Read', sortable: false, mobile: 'action', render: (b) => (b.read ? mark('check', { tone: 'ok', label: 'Read' }) : null) },
      ],
      rows: BOOKS, rowKey: (b) => b.id, caption: 'Books', onRow: (b) => toast(b.title),
    }))),
    code(`table({ columns: [
  { key: 'title', label: 'Title', mobile: 'title' },
  { key: 'year', label: 'Year', mobile: 'suffix' },        // phone: quiet, right after the title on its line; a wide table: its own column
  { key: 'rating', label: 'Rating', mobile: 'value', render: (b) => tags(mark('star-filled', { tone: 'rating', label }), b.rating) },   // on the title's line
  { key: 'pages', label: 'Pages', mobile: 'metric' },      // the measurement line
  { key: 'format', label: 'Format', mobile: 'tags', render: (b) => tag(b.format, { color: colorOf(b.format) }) },   // the chips line
  { key: 'source', label: 'Source', mobile: 'tags', wide: false, render: … },   // a chip only the phone row shows: no column in a wide table
  { key: 'read', label: 'Read', mobile: 'action', render: (b) => b.read ? mark('check', { tone: 'ok', label: t('…') }) : null },
], rows })`),
  ];
}
