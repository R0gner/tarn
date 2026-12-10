// tarn · gallery: every building block in all its states, grouped by level (tokens, primitives, components, shell); the navigation
// groups say which part a view shows: "Core · …" (works without the shell) or "Shell · …" (boards only), see docs/getting-started.md "Core and shell".
// Doubles as a self-test of the app shell. The gallery text is English; kit texts follow the language (en, de).
import {
  h, icon, ICON_NAMES, createApp, dataSource, statusDot, badge, button, iconButton, toggleButton, card, section, statTile, keyFigures, progress, usageBar, lineChart,
  metricRow, mediaRow, list, growList, table, filterBar, tableHead, matchFilters, kv, facts, banner, empty, error, loading, tiles, toolbarRow, tag, tags, CATEGORY_COLORS, categoryColor, categoryColorFor, categoryPalette, mark, ACTION_TONES,
  mediaGrid, menu, confirm, segmented, toggle, tooltip, breakable,
  cols, stack, sparkline, GO_ICONS, goMark, openSheet, backLayer, imageStrip, openImageViewer, normalizeImages, markdown, INFO_MAX, infoButton, fmtBytes, fmtDuration, fmtAgo, fmtNum, fmtPct, fmtWhen, matchQuery, sortRows, STATUS_TEXT, toast, getLocale,
} from '../js/tarn.js';
import { viewControls, viewFeedback, viewShell, viewCharts, viewThemes, viewTabsInView, NOTIF_EVENTS } from './gallery2.js';
import { VERSION } from '../js/version.js';
import { viewInputs } from './gallery-inputs.js';
import { viewForms, viewActions } from './gallery-forms.js';
import { viewChat } from './gallery-chat.js';
import { viewMedia, mediaDetail, bookCard, SHELF, viewDevice, deviceOf } from './gallery-media.js';
import { REPORT, SECURITY_CASES } from './markdown-sample.js';
import { mockPush } from './mock-push.js';
import { viewDataSources, dataSourcesSource, dataSourcesReady } from './gallery-data.js';
import { gallerySearch } from './gallery-search.js';
import { viewColours } from './gallery-colours.js';

/* ---- helpers ---- */
const code = (txt) => h('pre', { class: 'g-code' }, txt.trim());
const demo = (title, usage, ...stage) => card({ title }, h('div', { class: 'g-demo' }, stage, usage && code(usage)));
const state = (label, el) => h('div', { class: 'g-state' }, el, h('span', { class: 'g-state-l' }, label));
const stage = (...k) => h('div', { class: 'g-stage' }, k);
const noop = () => {};
/** The longest info text the guide allows: plain sentences cut at INFO_MAX characters. */
const INFO_TEXT_MAX = (() => {
  const base = 'Jobs that failed at least once in their last 30 runs and are OK now. The figure is the number of failed runs. A job leaves the list after 30 runs without a failure. Tap a row to see the runs and the reports. The list is sorted by the number of failures, most first, and holds at most ten jobs.';
  return base.slice(0, INFO_MAX - 1).replace(/\s+\S*$/, '') + '.';
})();

const src = dataSource({ url: './fixture.json', interval: 60_000, staleAfter: 900 });
const THINGS = [
  { id: 'nas', label: 'NAS for the storeroom', text: 'Two disks and a quiet tower.', budget: '600 €', n: 3 },
  { id: 'switch', label: 'Buy a switch', text: '8 ports, fanless.', budget: '80 €', n: 0 },
];
const jobsOf = (ctx) => ctx.data?.jobs || [];
const now = () => Date.now();
const lastAt = (j) => (j.lastAgoSec == null ? null : now() - j.lastAgoSec * 1000);

/* ================= Tokens: foundations ================= */
function viewBasics() {
  const sw = (name, v) => h('div', { class: 'g-swatch' }, h('div', { class: 'g-swatch-c', style: { '--g-c': `var(${v})` } }), h('span', null, name), h('code', null, v));
  return [
    h('p', { class: 'g-intro' }, 'Quiet, dark-grey desktop look in a dense ops-console style: small type, hairlines instead of shadows, status dots, small radii. Switch between system, light and dark at the top right. All values live in css/tokens.css; boards use only these variables.'),
    section('Status', {}, card({}, h('div', { class: 'g-swatches' },
      ['ok', 'warn', 'bad', 'unknown', 'pending', 'info'].map((k) => sw(`${k} · ${STATUS_TEXT[k]}`, `--tn-${k}`))))),
    section('Status as text and primary button', {}, card({}, h('div', { class: 'g-swatches' },
      [['ok-text', '--tn-ok-text'], ['warn-text', '--tn-warn-text'], ['bad-text', '--tn-bad-text'], ['info-text', '--tn-info-text'], ['primary', '--tn-primary']].map(([n, v]) => sw(n, v))))),
    section('Accents', {}, card({}, h('div', { class: 'g-swatches' },
      ['blue', 'purple', 'pink', 'orange', 'green', 'graphite'].map((k) => sw(k, `--tn-${k}`))))),
    section('Category colours', { count: CATEGORY_COLORS.length }, card({}, h('div', { class: 'g-swatches' },
      CATEGORY_COLORS.map((k, i) => h('div', { class: 'g-swatch' }, h('div', { class: 'g-swatch-c', style: { '--g-c': `var(--tn-${k})` } }),
        h('span', null, `${i} · `, tag(k, { color: categoryColor(i) })), h('code', null, `--tn-${k}`)))))),
    section('Surfaces and text', {}, card({}, h('div', { class: 'g-swatches' },
      [['Background', '--tn-bg'], ['Card', '--tn-card'], ['Zebra', '--tn-card-2'], ['Popover', '--tn-popover'], ['Hairline', '--tn-border'], ['Text', '--tn-text'], ['Text 2', '--tn-text-2'], ['Text 3', '--tn-text-3']].map(([n, v]) => sw(n, v))))),
    section('Typography', {}, card({}, h('div', { class: 'g-type' },
      h('div', null, h('small', null, 'stat 20/600'), h('span', { class: 'tn-stat-value tn-num' }, fmtNum(12345.6, 1))),
      h('div', null, h('small', null, 'lg 15/600'), h('span', { class: 'tn-sheet-title' }, 'Title in the detail')),
      h('div', null, h('small', null, 'body 13/400'), h('span', null, 'Running text and rows, formatted for the language: ', fmtBytes(48318382080), ' · ', fmtDuration(2950))),
      h('div', null, h('small', null, 'title 13/600'), h('strong', null, 'Card title')),
      h('div', null, h('small', null, 'label 12/500'), h('span', { class: 'tn-stat-label' }, 'Label, subtitle')),
      h('div', null, h('small', null, 'section 11.5/600'), h('span', { class: 'tn-section-title' }, 'Section')),
      h('div', null, h('small', null, 'mono 12/500'), h('span', { class: 'tn-mono' }, 'rsync exit 12 · 02:30:00'))))),
    section('Icons', { count: ICON_NAMES.length }, card({}, h('div', { class: 'g-icons' }, ICON_NAMES.map((n) => h('div', { class: 'g-icon' }, icon(n), n))))),
  ];
}

/* ================= Primitives: buttons and status ================= */
function viewButtons() {
  const variants = ['default', 'primary', 'ghost', 'danger'];
  return [
    demo('button()', `button('Save', { variant: 'primary', icon: 'check', onClick })\nvariant: default | primary | ghost | danger · small · disabled`,
      variants.map((v) => stage(
        state(v, button(v === 'danger' ? 'Delete' : 'Reload', { variant: v, icon: v === 'danger' ? null : 'refresh', onClick: noop })),
        state('hover', button('Hover', { variant: v, className: 'is-hover' })),
        state('pressed', button('Pressed', { variant: v, className: 'is-pressed' })),
        state('disabled', button('Disabled', { variant: v, disabled: true })),
        state('small', button('Small', { variant: v, small: true })),
      ))),
    demo('button() with go', `button('Search archive', { icon: 'download', go: 'view', onClick })\n// one symbol, no arrow: a button names its target in its text (data-go stays for the checks)`,
      stage(
        state('jump into another view', button('Search archive', { icon: 'download', go: 'view', onClick: noop })),
        state('way onto a subpage', button('Open host', { variant: 'ghost', go: 'sub', onClick: noop })),
        state('both given: icon wins', button('Download', { icon: 'download', iconAfter: 'external', onClick: noop })))),
    demo('iconButton()', `iconButton('refresh', { label: 'Reload', onClick })  // label is required\niconButton('sidebar', { label: 'Sidebar', pressed: true })`,
      stage(
        state('normal', iconButton('refresh', { label: 'Reload' })),
        state('hover', iconButton('more', { label: 'More', className: 'is-hover' })),
        state('pressed', iconButton('filter', { label: 'Filter', className: 'is-pressed' })),
        state('aria-pressed', iconButton('sidebar', { label: 'Sidebar', pressed: true })),
        state('disabled', iconButton('x', { label: 'Close', disabled: true })))),
    demo('toggleButton()', `toggleButton({ icon: 'heart', iconPressed: 'heart-filled', label: 'Favourite', pressed, onToggle: (on) => save(on) })   // save rejects → back
toggleButton({ icon: 'check', label: 'Seen', pressed: 'mixed', onToggle })   // partly on (a season half seen): a click turns it on
// the symbol with its name below; the name stays the same in both states, “on” = accent; el.setPressed(v) without onToggle`,
      stage(
        state('off', toggleButton({ icon: 'bookmark', label: 'Watchlist', onToggle: noop })),
        state('on', toggleButton({ icon: 'heart', iconPressed: 'heart-filled', label: 'Favourite', pressed: true, onToggle: noop })),
        state('mixed', toggleButton({ icon: 'check', label: 'Seen', pressed: 'mixed', onToggle: noop })),
        state('hover', toggleButton({ icon: 'bell', label: 'Notify', className: 'is-hover' })),
        state('pressed', toggleButton({ icon: 'bell', label: 'Notify', className: 'is-pressed' })),
        state('disabled', toggleButton({ icon: 'check', label: 'Seen', disabled: true })),
        state('long name, narrow room', h('div', { class: 'g-clip' }, toggleButton({ icon: 'bookmark', label: 'Remember for the long weekend', onToggle: noop })))),
      stage(state('a thing’s switches: saving works, saving fails (back after 0.4 s)', h('div', { class: 'g-togglebtns' }, toolbarRow(
        toggleButton({ icon: 'bookmark', label: 'Watchlist', onToggle: (on) => toast(on ? 'On the watchlist' : 'Off the watchlist', { tone: 'ok' }) }),
        toggleButton({ icon: 'check', label: 'Seen', pressed: 'mixed', onToggle: () => new Promise((_, no) => setTimeout(() => { toast('Saving failed', { tone: 'bad' }); no(new Error('offline')); }, 400)) }),
        toggleButton({ icon: 'heart', iconPressed: 'heart-filled', label: 'Favourite', onToggle: noop })))))),
    demo('statusDot()', `statusDot('bad')                       // dot only, aria-label = status text\nstatusDot('ok', { label: 'running' })   // dot plus text`,
      stage(Object.keys(STATUS_TEXT).map((k) => state(k, statusDot(k, { label: STATUS_TEXT[k] }))))),
    demo('badge()', `badge('3 errors', { tone: 'bad' })\nbadge('94', { count: true })   // counter in the sidebar`,
      stage(
        ['neutral', 'ok', 'warn', 'bad', 'info', 'pending'].map((tone) => state(tone, badge(tone === 'neutral' ? 'Backup' : STATUS_TEXT[tone], { tone }))),
        state('counter', badge('94', { count: true })),
        state('counter bad', badge('3', { count: true, tone: 'bad' })))),
    demo('tag()', `tag('nas-a', { color: categoryColor(i) })      // a category (a source, a host, a project) in its colour – never a status
tag('NB', { color: 'blue', label: 'nas-b' })     // abbreviation: label is the full name for screen readers
tag('48 %', { color: 'blue', progress: 0.48 })    // the chip is its own bar: filled from the left to the share (0.21)
tags(tag('Library', { color: 'teal' }), badge('Hold', { tone: 'warn' }))   // chips of one thing side by side, no separator (0.21)
// stable colours: the board fixes the order (e.g. its sorted ids) → categoryColor(index); CATEGORY_COLORS lists all twelve`,
      stage(
        CATEGORY_COLORS.slice(0, 6).map((c, i) => state(c, tag(['nas-a', 'nas-b', 'media-1', 'app-1', 'app-2', 'edge-1'][i], { color: c }))),
        state('abbreviation', tag('NB', { color: 'blue', label: 'nas-b' })),
        state('neutral (no colour)', tag('unknown')),
        state('progress 48 %', tag('48 %', { color: 'blue', progress: 0.48 })),
        state('progress 100 %', tag('100 %', { color: 'green', progress: 1 })),
        state('tags()', tags(tag('Library', { color: 'teal' }), tag('Archive', { color: 'magenta' }), badge('Due 28.11.', { tone: 'warn' }))),
        state('long name', h('div', { class: 'g-narrow-s' }, tag('a-really-long-hostname-that-does-not-fit.example.org', { color: 'teal' }))))),
  ];
}

/* ================= Components: cards and tiles ================= */
function viewCards(ctx) {
  const jobs = jobsOf(ctx);
  const bad = jobs.filter((j) => j.status === 'bad').length, warn = jobs.filter((j) => j.status === 'warn').length;
  const box = (txt) => card({}, h('span', { class: 'tn-muted' }, txt));
  return [
    demo('section({ fold })', `section('More candidates', { count: 12, fold: { id: 'more', open: false } }, card({ flush: true }, list(…)))
// the title row folds the content; the state survives redraws (id), not a reload`,
      section('Folded', { count: 2, fold: 'g-fold-closed' }, box('Hidden until the title is tapped.')),
      section('Open', { count: 1, fold: { id: 'g-fold-open', open: true } }, box('Shown, folds on a tap on the title.')),
      // a card, then a folding section inside a section (gap 8 px): the nested heading still has the 16 px section gap above it
      section('Group', {}, card({}, box('Card above the nested section.')), section('Nested, folded', { count: 1, fold: { id: 'g-fold-nested', open: true } }, box('The heading above sits 16 px under the card.')))),
    demo('statTile()', `statTile({ label: 'Jobs', value: 12, sub: '1 error', status: 'bad', onClick: () => app.go('table') })\nstatTile({ label: 'Free', value: '388 GB', sub: 'of 1 TB', chart: usageBar({ head: false, legend: true, segments }) })\nstatTile({ compact: true, label: 'Total', value: '1 TB', onClick: () => toast('Storage checked'), chart: usageBar({ head: false, legend: true, segments, rest: { label: 'Free', tone: 'warn' } }) })\ntiles(tile, tile, …)   // grid, two columns on phones`,
      tiles(
        statTile({ label: 'Jobs', value: jobs.length, sub: `${bad} ${bad === 1 ? 'error' : 'errors'} · ${warn} ${warn === 1 ? 'warning' : 'warnings'}`, status: bad ? 'bad' : 'ok', onClick: () => ctx.app.go('table') }),
        statTile({ label: 'Storage used', value: fmtNum(7.3, 1), unit: 'TB', sub: `of 12 TB · ${fmtPct(0.61, 0)}`, status: 'ok' }),
        statTile({ label: 'Free', value: '388 GB', sub: 'of 1 TB', chart: usageBar({ used: 612e9, total: 1e12, label: 'Free', head: false, legend: true, segments: [{ label: 'Photos', value: 320e9 }, { label: 'Documents', value: 90e9 }, { label: 'Media', value: 202e9 }] }) }),
        statTile({ compact: true, label: 'Total', value: '1 TB', onClick: () => toast('Storage checked'), chart: usageBar({ used: 612e9, total: 1e12, label: 'Disk', head: false, legend: true, segments: [{ label: 'Photos', value: 320e9 }, { label: 'Documents', value: 90e9 }, { label: 'Media', value: 202e9 }], rest: { label: 'Free', tone: 'warn' } }) }),
        statTile({ label: 'Media scan', value: fmtDuration(2950), sub: 'above threshold', status: 'warn', onClick: () => ctx.app.go('table', { open: 'media-scan' }) }),
        statTile({ label: 'Next run', value: '09:00', sub: 'Update check', status: 'pending' }),
        statTile({ label: 'A very long label of a tile that gets truncated', value: fmtNum(123456789.12), sub: 'equally long subtitle with overflow', status: 'unknown' }),
        statTile({ label: 'Hover', value: 42, sub: 'state forced', onClick: noop, className: 'is-hover' }),
      ),
      loading({ tiles: 3 })),
    demo('card({ onClick })', `card({ flush: true, onClick: () => app.open(id), label: name, key: id }, metricRow({ title, value, status }), body)
// a tile of a thing (0.34): the whole card is the button – tap anywhere, Enter or Space, the focus ring around the card, the chevron top right;
// controls inside keep their own tap (the card's menu); the shell marks the card whose detail is open (key)`,
      cols({ min: 260 },
        card({ flush: true, className: 'g-card-click', onClick: () => ctx.app.open('offsite-sync'), label: 'Offsite archive sync', key: 'offsite-sync' },
          metricRow({ title: tag('Offsite archive sync', { color: 'blue' }), label: 'Offsite archive sync', sub: 'nas-b · weekly', value: '3 h', valueSub: 'of 2 h', status: 'bad' }),
          h('div', { class: 'g-card-click-body' }, progress({ value: 0.66, tone: 'bad' }), sparkline({ values: [3, 4, 3, 5, 4, 6, 5, 7], color: 'blue', label: 'Duration, last 8 runs' }),
            tags(badge('2 failures', { tone: 'bad' }), badge('Slower than usual', { tone: 'warn' })))),
        card({ title: 'Media scan', sub: 'every 2 h · a title names the card', className: 'g-card-click-menu', onClick: () => ctx.app.open('media-scan'), key: 'media-scan',
          actions: menu(iconButton('more', { label: 'Media scan actions' }), [{ label: 'Run now', onClick: () => toast('Media scan started') }]) },
          kv([['Last run', '45 min ago'], ['Duration', fmtDuration(2950)]])),
        card({ flush: true, onClick: noop, label: 'Selected card', selected: true },
          metricRow({ title: 'Selected (detail open)', sub: 'beside an inspector', value: '1', status: 'ok' })))),
    demo('keyFigures()', `keyFigures({ lead: { value: '14 h 50 min left', sub: 'done tomorrow 12:18, at Ø 412 KB/s over the last hour' },
  items: [{ label: '↓ Rate', value: '386 KB/s' }, { label: '↑ Rate', value: '17 KB/s', tone: 'ok', sub: '2.15 GB in total' }, { label: 'Ratio', value: '0.02' }] })
// the top of a detail: the one answer in large type, up to four figures side by side (no boxes, no tap); an item without a value is left out
// a number shown here does not appear again in the facts below`,
      h('div', { class: 'g-stage-col' },
        state('lead and three figures', h('div', { class: 'g-narrow' }, keyFigures({ label: 'Download', lead: { value: `${fmtDuration(53400)} left`, sub: 'done tomorrow 12:18, at Ø 412 KB/s over the last hour' },
          items: [{ label: '↓ Rate', value: '386 KB/s' }, { label: '↑ Rate', value: '17.1 KB/s', tone: 'ok', sub: '2.15 GB in total' }, { label: 'Ratio', value: fmtNum(0.02, 2, 2) }] }))),
        state('figures only, a warning, a value that wraps', h('div', { class: 'g-narrow' }, keyFigures({ label: 'Seeding',
          items: [{ label: '↑ Rate', value: '77 KB/s', tone: 'ok', sub: '2.94 GB in 24 h' }, { label: 'Ratio', value: fmtNum(0.59, 2, 2), sub: '4.45 of 7.49 GB' }, { label: 'Hold', value: '1 day 23 h left', tone: 'warn', sub: 'until 28.11. 21:36' }] }))),
        state('lead with a tone, an empty item left out', h('div', { class: 'g-narrow-s' }, keyFigures({ label: 'Download', lead: { value: 'Not loading', tone: 'warn', sub: 'nothing in the last hour, 53.4 GB to go' },
          items: [{ label: '↓ Rate', value: '–' }, { label: 'Hold', value: null }, { label: 'Ratio', value: fmtNum(1.2, 2, 2), tone: 'ok' }] }))),
        state('four figures', keyFigures({ label: 'Backup', items: [{ label: 'Last run', value: '04:15' }, { label: 'Duration', value: fmtDuration(2950) }, { label: 'Size', value: fmtBytes(7.3e11) }, { label: 'Errors', value: '0', tone: 'ok' }] })))),
    demo('card() and section()', `section('Problems', { count: 2, actions: button(…) },\n  card({ title: 'Backups', sub: 'nas-a, nas-b', actions: iconButton(…), flush: true }, content))`,
      h('div', { class: 'g-grid2' },
        section('Problems', { count: 2, actions: button('All', { variant: 'ghost', small: true, iconAfter: 'chevron-right' }) },
          card({ flush: true }, list(jobs.filter((j) => ['bad', 'warn'].includes(j.status)), (j) => jobRow(j, ctx)))),
        card({ title: 'Card title', sub: 'Subtitle with context', actions: [iconButton('refresh', { label: 'Reload' }), iconButton('more', { label: 'More' })] },
          h('p', { class: 'tn-muted' }, 'The card is the only container with a hairline. No shadow, radius 6 px.')))),
    demo('An explanation behind the "i": card({ info }), section(…, { info })', `card({ title: 'Schedule today', info: t('board.info.schedule') }, timeline(…))   // closed by default; a few plain sentences, at most INFO_MAX (${INFO_MAX}) characters
section('Recently failed', { count: 3, info: t('board.info.failed') }, card(…))           // only for a display that needs a key; never a disclaimer`,
      h('div', { class: 'g-grid2' },
        state('short text', card({ title: 'Schedule today', info: 'Bars are runs today. A red edge marks an overlap with a heavy run.' }, h('p', { class: 'tn-muted' }, 'Content of the card.'))),
        state(`longest allowed text (${INFO_MAX.toFixed(0)} characters)`, section('Recently failed', { count: 2, info: INFO_TEXT_MAX },
          card({ flush: true }, list(jobs.slice(0, 2), (j) => jobRow(j, ctx))))),
        state('infoButton() on its own', toolbarRow(h('span', null, 'Retention'), infoButton('Days a backup is kept before it is pruned.'))),
        state('inside a sheet', stage(button('Open sheet with an explanation', { onClick: () => openSheet({ title: 'Run history', body: [card({ title: 'Last 30 runs', info: 'Each square is one run, oldest on the left. Red failed, grey did not run.' }, h('p', { class: 'tn-muted' }, 'Content of the card.'))] }) }))))),
    demo('section({ onTitle, go })', `section('Cast', { count: 6, onTitle: () => app.go('cast'), go: 'sub', actions: iconButton(…) }, …)
// the title is a button to all of the section's things: go 'sub' shows the arrow, go 'view' the link symbol; count and actions stay beside it
// with fold the title row already folds; onTitle is ignored`,
      h('div', { class: 'g-stage-col' },
        state('go sub: the page of this thing', section('Cast', { count: 6, onTitle: noop, go: 'sub', actions: iconButton('more', { label: 'Cast actions' }) },
          card({}, h('p', { class: 'tn-muted' }, 'The people behind this title.')))),
        state('go view: all of them in another view', section('Photos', { count: 12, onTitle: noop, go: 'view', actions: button('All', { variant: 'ghost', small: true }) },
          card({}, h('p', { class: 'tn-muted' }, 'The photos of this listing.')))),
        state('with fold: the title folds, onTitle is ignored', section('Runs', { count: 3, fold: 'g-section-ontitle-fold', onTitle: noop, go: 'view' },
          card({}, h('p', { class: 'tn-muted' }, 'Hidden until the title is tapped.')))))),
    demo('tiles() with any number of tiles', `tiles(a, b, c, d, e)               // wide: 5 in a row · medium: 3 + 2 · phone: 2 + 2 + 1 – every row ends at the same edge
tiles({ className: 'my-tiles' }, …)   // an own class next to tn-tiles`,
      h('div', { class: 'g-stack' }, [3, 5, 7].map((n) => state(`${n} tiles`, tiles({ className: 'g-tiles-demo' }, ...Array.from({ length: n }, (_, i) => statTile({ label: `Tile ${i + 1}`, value: String(10 * (i + 1)), sub: i % 3 === 0 ? 'with a sub line' : null, status: i === 1 ? 'warn' : 'ok' }))))))),
    demo('Quiet footer line: card({ footer }), section(…, { footer })', `card({ flush: true, footer: '+13 frequent runs hidden' }, list(rows, render))      // under the content, inside the card
card({ footer: [t('jobs.hidden', { n: 13 }), ' ', button('Show', { variant: 'ghost', small: true })] }, …)   // a link or button inside is fine
section('Problems', { count: 2, footer: 'Only problems of the last 24 hours' }, card(…))            // under a section without a card`,
      h('div', { class: 'g-grid2' },
        state('flush list card', card({ flush: true, footer: '+13 frequent runs hidden' }, list(jobs.slice(0, 2), (j) => jobRow(j, ctx)))),
        state('long text wraps', card({ flush: true, footer: '+13 frequent runs hidden: they succeeded every time in the last 24 hours and are summarised in the overview instead' }, list(jobs.slice(0, 1), (j) => jobRow(j, ctx)))),
        state('with a button', card({ footer: ['3 of 16 hosts are not shown. ', button('Show all', { variant: 'ghost', small: true })] }, h('p', { class: 'tn-muted' }, 'Content of the card.'))),
        state('section footer', section('Problems', { count: 1, footer: 'Only problems of the last 24 hours' }, card({ flush: true }, list(jobs.slice(0, 1), (j) => jobRow(j, ctx))))))),
    demo('cols() and stack()', `cols(a, b)                    // columns, side by side from 340 px content width, else stacked\ncols({ min: 280 }, a, b, c)   // smaller minimum width per column\nstack(a, b)                   // vertical stack with the standard gap`,
      cols(stack(box('stack: first'), box('stack: second')), box('cols: second column'), cols({ min: 160 }, box('small 1'), box('small 2')))),
  ];
}

/* ================= Components: rows, lists, facts ================= */
function jobRow(j, ctx, extra = {}) {
  return metricRow({
    key: j.id, title: j.name, sub: `${j.host} · ${j.schedule}`, status: j.status,
    value: j.lastAgoSec == null ? '–' : fmtAgo(j.lastAgoSec), valueSub: j.durationSec != null ? fmtDuration(j.durationSec) : null,
    onClick: () => ctx.app.open(j.id), ...extra,
  });
}
function viewRows(ctx) {
  const jobs = jobsOf(ctx);
  return [
    demo('metricRow() in list()', `list(items, (j) => metricRow({ title, sub, value, valueSub, status, key: j.id,\n  onClick: () => app.open(j.id) }), { zebra: true })   // whole row tappable, chevron on the right`,
      card({ flush: true }, list(jobs.slice(0, 6), (j) => jobRow(j, ctx), { zebra: true }))),
    demo('States', null, card({ flush: true }, h('div', { class: 'tn-list' },
      metricRow({ title: 'Normal', sub: 'Subtitle', value: '12', status: 'ok', onClick: noop }),
      metricRow({ title: 'Hover (forced)', sub: 'Overlay', value: '3', status: 'warn', onClick: noop, className: 'is-hover' }),
      metricRow({ title: 'Pressed (forced)', sub: 'stronger overlay', value: '4', status: 'ok', onClick: noop, className: 'is-pressed' }),
      metricRow({ title: 'Selected (detail open)', sub: 'Desktop: inspector', value: '1', status: 'bad', onClick: noop, selected: true }),
      metricRow({ title: 'No action, no chevron', sub: 'display only', value: fmtBytes(1536), status: 'unknown' }),
      metricRow({ title: 'A very long title that has to be truncated in a narrow column instead of wrapping', sub: 'a-very-long-hostname.example.internal · cron 15 3 * * 1-5', value: fmtNum(123456789, 0), valueSub: fmtDuration(200000), status: 'pending', onClick: noop }),
      metricRow({ title: 'rsync-offsite', sub: 'Monospace title', mono: true, value: '0 B', status: 'off', onClick: noop })))),
    demo('metricRow({ wrapTitle })', `metricRow({ title: longName, sub, value, wrapTitle: true })   // the title takes up to two lines, then "…" (full text as hint)\n// a name without spaces (archive, file) breaks after . _ / (breakable(), 0.34), never runs out of the row`,
      card({ flush: true }, h('div', { class: 'tn-list' },
        metricRow({ title: 'Offsite archive sync of the photo library to the second NAS in the garage, weekly full run', sub: 'nas-b · weekly', value: '3 h', status: 'ok', onClick: noop, wrapTitle: true }),
        metricRow({ title: 'Short title', sub: 'one line stays one line', value: '12', status: 'ok', onClick: noop, wrapTitle: true }),
        metricRow({ title: 'Backup.Archive.2024.06.01.Weekly.Full.Volume07.Encrypted.Verified.Compressed.Server01.tar.zst', sub: 'a name without spaces breaks after its dots', value: '58.4 GB', status: 'ok', onClick: noop, wrapTitle: true })))),
    demo('breakable()', `facts(fileName, kv(…))   // facts, metricRow({ wrapTitle }) and mediaRow titles break long names themselves
kv([['Folder', breakable(path)]])   // a name anywhere else that wraps: break opportunities after . _ / (copy and hint unchanged)`,
      card({}, facts('Backup.Archive.2024.06.01.Weekly.Full.Volume07.Encrypted.Verified.Compressed.Server01.tar.zst',
        kv([['Folder', breakable('/srv/data/projects/2024/materials_and_exports/behind_the_scenes')], ['Size', '58.4 GB']])))),
    demo('mediaRow()', `mediaRow({ media: img, title, lines: [valueLine, [badge(…), text]], onClick, key })   // picture left, the title over the full width
// (up to 3 lines, titleLines), the board's lines below; the whole row is the button – no chevron, no status dot (say the state with a badge)`,
      card({ flush: true }, h('div', { class: 'tn-list' },
        mediaRow({ key: 'm1', media: h('img', { src: './img/photo-1.svg', alt: '' }), onClick: noop,
          title: 'Offsite archive appliance, 4 bays, 2 × 8 TB already inside, barely used, with the original box and both keys for the front door',
          lines: [[h('strong', null, '€420'), ' · + €1.99 shipping · €26/TB'], [badge('Good', { tone: 'ok' }), badge('Price cut', { tone: 'info' }), 'posted 2 days ago']] }),
        mediaRow({ key: 'm2', media: h('img', { src: './img/photo-2.svg', alt: '' }), onClick: noop, selected: true,
          title: 'Short title', lines: [[h('strong', null, '€60'), ' · pickup · 45 km'], [badge('Reserved', { tone: 'warn' })]] }),
        mediaRow({ key: 'm3', media: icon('camera'), go: 'view', onClick: noop, title: 'Without a picture: a calm placeholder', lines: ['go: \'view\': opens another view'] })))),
    demo('go: chevron, link symbol or arrow', `metricRow({ …, onClick: () => app.open(id) })                 // chevron: the detail opens here, in this view
metricRow({ …, go: 'view', onClick: () => app.go('hosts') })    // link symbol: the tap leads into another view (statTile, mediaRow, table, button too)
metricRow({ …, go: 'sub', onClick: () => app.go('host', { params: { id } }) })   // arrow: a subpage one level deeper, Back returns here
GO_ICONS = { detail: 'chevron-right', view: 'arrow-up-right', sub: 'arrow-right' }; goMark(go) draws the symbol at the end of a row of your own,
goOf(go) is the Go a row of your own stands for ('view' and 'sub' as given, anything else 'detail')`,
      h('div', { class: 'g-grid2' },
        state('stays in the view (chevron)', card({ flush: true }, list([0], () => metricRow({ title: 'backup-nas', sub: 'opens its detail here', value: '2 h', status: 'ok', onClick: noop })))),
        state('jumps into another view', card({ flush: true }, list([0], () => metricRow({ title: 'Updates', sub: 'in Update manager', value: '3', status: 'info', go: 'view', onClick: noop })))),
        state('opens a subpage', card({ flush: true }, list([0], () => metricRow({ title: 'nas-b', sub: 'its own page', value: '71 %', status: 'warn', go: 'sub', onClick: noop })))),
        state('tile for a view', tiles(statTile({ label: 'Hosts', value: '12', sub: '1 offline', status: 'warn', go: 'view', onClick: noop }),
          statTile({ label: 'Jobs', value: '24', sub: 'opens a detail', onClick: noop }))),
        state('the jump in a detail', toolbarRow(button('Open in Update manager', { variant: 'ghost', go: 'view', onClick: noop }),
          button('All runs', { variant: 'ghost', go: 'sub', onClick: noop }))),
        state('GO_ICONS', stack(h('div', null, goMark('detail'), ` ${GO_ICONS.detail}`), h('div', null, goMark('view'), ` ${GO_ICONS.view}`), h('div', null, goMark('sub'), ` ${GO_ICONS.sub}`))))),
    demo('metricRow({ wrapSub })', `metricRow({ title: 'Offsite archive sync', sub: reason, status: 'bad', wrapSub: true })   // the sub line wraps instead of ending in "…"`,
      h('div', { class: 'g-grid2' },
        state('default: one line, "…"', card({ flush: true }, list([0], () => metricRow({ title: 'Offsite archive sync', sub: 'Exit 23 after 41 min: 3 files could not be transferred (permission denied on /srv/archive/2026/11)', status: 'bad', value: '2 h' })))),
        state('wrapSub: readable in full', card({ flush: true }, list([0], () => metricRow({ title: 'Offsite archive sync', sub: 'Exit 23 after 41 min: 3 files could not be transferred (permission denied on /srv/archive/2026/11)', status: 'bad', value: '2 h', wrapSub: true })))))),
    demo('growList()', `growList(rows, render, { load: (offset) => fetchPage(offset), more: total > rows.length, key: (r) => r.id, id: 'hits' })
// a list is never cut: it draws 50 rows per step while the reader scrolls and loads the rest by itself – no "Show more", no "26 more" line`,
      h('div', { class: 'g-grid2' },
        state('all rows known: drawn while scrolling', card({ flush: true }, growList(Array.from({ length: 66 }, (_, i) => i + 1),
          (i) => metricRow({ title: `Candidate ${i}`, sub: 'kept in full', value: fmtNum(i * 7, 0) }), { id: 'g-grow-all' }))),
        state('first page, the board loads the rest', card({ flush: true }, growList([1, 2, 3], (i) => metricRow({ title: `Hit ${i}`, value: fmtNum(i, 0) }),
          { more: true, id: 'g-grow-load', load: (offset) => Promise.resolve({ items: offset < 12 ? [offset + 1, offset + 2, offset + 3] : [], more: offset + 3 < 12 }) }))),
        state('empty', card({ flush: true }, growList([], noop, { empty: 'No hits' }))))),
    demo('list() empty', `list([], render, { empty: 'No problems' })`, card({ flush: true }, list([], noop, { empty: 'No problems' }))),
    demo('kv() and facts()', `facts('Run', kv([['Host', 'nas-a'], ['Duration', '21 min'], ['Error', text, 'tn-t-bad']]))  // empty values are dropped`,
      h('div', { class: 'g-narrow' }, facts('Run', kv([['Host', 'nas-b'], ['Schedule', 'daily 04:15'], ['Last run', fmtWhen(now() - 11100e3)], ['Duration', fmtDuration(31)], ['Empty', null], ['Error', 'rsync: connection unexpectedly closed', 'tn-t-bad']])))),
    demo('Long words', `// No building block breaks a word letter by letter: names/titles use an ellipsis plus hint, running text wraps at word boundaries.
// verify (rule wordbreak) checks letter-only words of 10+ characters; paths, IDs and URLs may break anywhere.`,
      h('div', { class: 'g-narrow-s' }, stack(
        banner('The collector reports: Medienbibliothek does not respond.', { tone: 'warn' }),
        card({ flush: true }, list([{ title: 'Occupational safety regulation', sub: 'Donaudampfschifffahrtsgesellschaft', value: 'Betriebssicherheitsverordnung', status: 'warn' }], (r) => metricRow({ ...r, onClick: noop }))),
        tiles(statTile({ label: 'Datenschutzbeauftragtenbestellung', value: '3' }), statTile({ label: 'Short', value: '4' })),
        facts('Values', kv([['Administration', 'Medienbibliotheksverwaltung'], ['Path', '/srv/stack/compose/services/media-library/config/filters/exclude.list']])),
        empty({ title: 'No entries', text: 'There were no Geschwindigkeitsbegrenzungsüberschreitungen in the period.', compact: true })))),
  ];
}

/* ================= Components: table, filter, detail ================= */
const tableState = { q: '', f: {}, sort: { key: 'status', dir: 'asc' } };
const RANK = { bad: 0, warn: 1, pending: 2, unknown: 3, ok: 4, off: 5 };
function jobColumns() {
  return [
    { key: 'name', label: 'Name', mobile: 'title' },
    { key: 'host', label: 'Host', mono: true },
    { key: 'kind', label: 'Type' },
    { key: 'schedule', label: 'Schedule', sortable: false, wrap: true },
    { key: 'status', label: 'Status', get: (j) => RANK[j.status], render: (j) => STATUS_TEXT[j.status], mobile: 'hide' },
    { key: 'last', label: 'Last run', align: 'right', get: (j) => (j.lastAgoSec == null ? null : -j.lastAgoSec), render: (j) => (j.lastAgoSec == null ? '–' : fmtAgo(j.lastAgoSec)), mobile: 'value' },
    { key: 'bytes', label: 'Size', align: 'right', get: (j) => j.bytes, render: (j) => fmtBytes(j.bytes) },
  ];
}
// host services (invented): a thing with a state, measurements and a watch toggle – the list mode with mobile: 'metric' and 'action'
const D = 86400;
// watch toggle: saving the stopped service fails (invented) – the toggle goes back by itself because the promise rejects
const watchSave = (r, on) => (r.status === 'off'
  ? new Promise((_, no) => setTimeout(no, 600)).catch((err) => { toast(`Could not save the watch for ${r.name}`, { tone: 'bad' }); throw err; })
  : (r.watched = on, toast(on ? `Watching ${r.name}` : `Not watching ${r.name}`), undefined));
const SERVICES = [
  { id: 'svc-1', name: 'tv-layout-heal-watch', status: 'ok', cpu: 0.214, mem: 7.12 * 2 ** 30, procs: 43, up: 3 * D, restarts: 0, watched: true },
  { id: 'svc-2', name: 'homelab-board-updater', status: 'bad', state: 'failed', cpu: null, mem: 312 * 2 ** 20, procs: 1, up: 95, restarts: 14, watched: true },
  { id: 'svc-3', name: 'victoria-metrics', status: 'ok', cpu: 0.038, mem: 1.4 * 2 ** 30, procs: 12, up: 41 * D, restarts: 0, watched: false },
  { id: 'svc-4', name: 'backup-offsite-rclone-nightly', status: 'off', state: 'stopped', cpu: null, mem: null, procs: null, up: null, restarts: 2, watched: false },
  { id: 'svc-5', name: 'caddy', status: 'ok', cpu: 0.006, mem: 48 * 2 ** 20, procs: 1287, up: 6 * 3600, restarts: 1, watched: false },
];
export function serviceColumns(onWatch) {
  return [
    { key: 'name', label: 'Service', mono: true },
    { key: 'state', label: 'State', get: (r) => r.state ?? null, render: (r) => (r.state ? badge(r.state === 'failed' ? 'failed' : 'stopped', { tone: r.status }) : null) },
    { key: 'cpu', label: 'CPU', align: 'right', mobile: 'metric', render: (r) => (r.cpu == null ? '–' : fmtPct(r.cpu, 1)) },
    { key: 'mem', label: 'Memory', short: 'RAM', align: 'right', mobile: 'metric', render: (r) => (r.mem == null ? '–' : fmtBytes(r.mem)) },
    { key: 'restarts', label: 'Restarts', short: 'Restarts', align: 'right', mobile: 'metric', render: (r) => fmtNum(r.restarts) },
    { key: 'watched', label: 'Watch', sortable: false, mobile: 'action', get: (r) => (r.watched ? 1 : 0),
      render: (r) => iconButton('eye-off', { label: `Watch ${r.name}`, iconPressed: 'eye', pressed: r.watched, onToggle: (on) => onWatch(r, on) }) },
  ];
}

// transfers (invented): a page-level list with a category tag per row and a measurement only loading rows have (optional)
const SITES = ['alpha.example', 'beta.example', 'gamma.example'];
const siteColor = categoryPalette({ order: SITES });   // one source for the sites' colours on every page of the gallery (0.39)
const TRANSFERS = [
  { id: 'tr-1', name: 'Mountain.Documentary.2026.2160p.WEB-DL.mkv', site: 'beta.example', state: 'Sending', status: 'ok', rate: 1.9e6, sent: 33.5e9, progress: 1 },
  { id: 'tr-2', name: 'City.Lights.Restored.1080p.BluRay.x264.mkv', site: 'alpha.example', state: 'Loading', status: 'info', rate: 23e3, sent: 1.6e9, progress: 0.48 },
  { id: 'tr-3', name: 'Ocean.Series.S01.1080p.WEB.mkv', site: 'gamma.example', state: 'Idle', status: 'ok', rate: 0, sent: 8.3e9, progress: 1, hold: 'until 28.11.' },
  { id: 'tr-4', name: 'Archive.Concert.1994.FLAC', site: 'alpha.example', state: 'Stopped', status: 'off', rate: 0, sent: 0, progress: 1 },
];
// episodes (invented): a list with a toggle and titles that take two lines on a phone – the toggle stands in the middle of the row (0.39), green while seen
const EPISODES = [
  { id: 'ep-1', title: 'The long night before the harvest festival on the northern shore', date: '2 Oct 2026', runtime: '52 min', seen: true },
  { id: 'ep-2', title: 'Pilot', date: '9 Oct 2026', runtime: '48 min', seen: true },
  { id: 'ep-3', title: 'What the river remembers about the old mill and its keeper', date: '16 Oct 2026', runtime: '55 min', seen: false },
  { id: 'ep-4', title: 'Low tide', date: '23 Oct 2026', runtime: '', seen: false },
];
function episodeColumns() {
  return [
    { key: 'seen', label: 'Seen', sortable: false, mobile: 'action',
      render: (r) => iconButton('check', { label: `Seen: ${r.title}`, pressed: r.seen, tone: 'ok', onToggle: (on) => { r.seen = on; toast(on ? 'Marked as seen' : 'Marked as not seen'); } }) },
    { key: 'title', label: 'Episode', mobile: 'title', sortable: false },
    { key: 'date', label: 'Aired', mobile: 'sub', sortable: false },
    { key: 'runtime', label: 'Runtime', align: 'right', mobile: 'sub', sortable: false },
  ];
}

function transferColumns() {
  return [
    { key: 'state', label: 'State', get: (r) => r.state, render: (r) => statusDot(r.status, { label: r.state }), mobile: 'hide' },
    { key: 'name', label: 'Name', mobile: 'title' },
    { key: 'site', label: 'Source', render: (r) => tag(r.site, { color: siteColor(r.site) }), mobile: 'sub' },
    { key: 'rate', label: 'Rate', align: 'right', mobile: 'metric', render: (r) => (r.rate ? `${fmtBytes(r.rate)}/s` : '–') },
    { key: 'sent', label: 'Sent', align: 'right', mobile: 'metric', render: (r) => fmtBytes(r.sent) },
    { key: 'progress', label: 'Progress', align: 'right', mobile: 'metric', optional: true, render: (r) => (r.progress < 1 ? fmtPct(r.progress, 0) : null) },
    { key: 'hold', label: 'Hold', mobile: 'sub', listLabel: true, sortable: false, render: (r) => r.hold ?? null },   // labelled, in the line
  ];
}

// the same services with five measurements and the labels of a German board (the first real user): the grid wraps to a second, aligned line
const LABELS5 = {
  en: { procs: 'Processes', up: 'Running since', restarts: 'Restarts' },
  de: { procs: 'Prozesse', up: 'Läuft seit', restarts: 'Neustarts' },
};
function serviceColumns5(onWatch) {
  const l = LABELS5[getLocale()] ?? LABELS5.en;
  const [name, state, cpu, mem, , watch] = serviceColumns(onWatch);
  return [name, state, cpu, mem,
    { key: 'procs', label: l.procs, align: 'right', mobile: 'metric', render: (r) => (r.procs == null ? '–' : fmtNum(r.procs)) },
    { key: 'up', label: l.up, align: 'right', mobile: 'metric', render: (r) => (r.up == null ? '–' : fmtDuration(r.up)) },
    { key: 'restarts', label: l.restarts, align: 'right', mobile: 'metric', render: (r) => fmtNum(r.restarts) },
    watch];
}

function viewTable(ctx) {
  if (!ctx.data) return ctx.src?.error ? error({ text: ctx.src.error, onRetry: () => src.reload() }) : loading({ rows: 6 });
  // ?rows=1000 repeats the jobs (tempo case: apply a filter to many rows)
  const many = Math.min(5000, Number(ctx.params?.rows) || 0);
  const base = jobsOf(ctx);
  const jobs = many ? Array.from({ length: many }, (_, i) => ({ ...base[i % base.length], id: `${base[i % base.length].id}-${i}`, name: `${base[i % base.length].name} ${i + 1}` })) : base;
  const rowValue = (j, k) => ({ failing: j.fails7 > 0, duration: j.durationSec == null ? null : j.durationSec / 60, last: lastAt(j) })[k] ?? j[k];
  const filtered = () => jobs.filter((j) => matchQuery(`${j.name} ${j.host} ${j.kind}`, tableState.q) && matchFilters(j, tableState.f, rowValue));
  const count = (k, v) => jobs.filter((j) => j[k] === v).length;
  const tbl = table({
    columns: jobColumns(), rows: filtered(), status: (j) => j.status, rowKey: (j) => j.id, onRow: (j) => ctx.app.open(j.id),
    sort: tableState.sort, onSort: (s) => { tableState.sort = s; }, selected: ctx.open, empty: 'No matches', caption: 'Jobs',
  });
  const fb = filterBar({
    placeholder: 'Search jobs …', value: tableState,
    filters: [
      { key: 'status', label: 'Status', options: ['bad', 'warn', 'pending', 'unknown', 'ok', 'off'].map((k) => ({ value: k, label: STATUS_TEXT[k], count: count('status', k) })) },
      { key: 'kind', label: 'Type', options: [...new Set(jobs.map((j) => j.kind))].map((k) => ({ value: k, label: k, count: count('kind', k) })) },
      { key: 'host', label: 'Host', pills: 6, combo: true, options: [...new Set(jobs.map((j) => j.host))].sort().map((k) => ({ value: k, label: k, count: count('host', k) })) },
      { key: 'failing', label: 'Failed in 7 days', type: 'bool' },
      { key: 'duration', label: 'Duration', type: 'range', unit: 'min', min: 0 },
      { key: 'last', label: 'Last run', type: 'time', presets: ['1h', '24h', '7d'] },
    ],
    count: () => `${filtered().length} of ${jobs.length}`,
    onChange: (s) => { tableState.q = s.q; tableState.f = s.f; tbl.update({ rows: filtered() }); fb.refresh(); },
  });
  return [
    h('p', { class: 'g-intro' }, 'table() with filterBar(): sortable columns, sticky header, tap a row for the detail (desktop in the inspector on the right, tablet as a panel from the right, phone as a bottom sheet; Back closes). Below 600 px container width (or when the columns do not fit) the table becomes a two-line list – shown bottom right in a narrow container.'),
    fb,
    card({ flush: true }, tbl),
    code(`table({ columns: [{ key, label, get?, render?, align: 'right', mono?, mobile: 'title'|'value'|'sub'|'hide' }],
  rows, status: (r) => r.status, rowKey: (r) => r.id, onRow: (r) => app.open(r.id), sort: { key, dir } })
filterBar({ placeholder, onChange, count: (state) => '5 of 12', filters: [
  { key: 'status', label: 'Status', options: [{ value, label, count }] },            // type 'options' (default): pills, from 9 values the first 8 + “Show all” (combo: true: a combobox)
  { key: 'failing', label: 'Failed', type: 'bool' },                                 // a checkbox “Yes” (check: 'Only failing'; tri: true = All · Yes · No)
  { key: 'duration', label: 'Duration', type: 'range', unit: 'min' },               // from/to → chip 'Duration ≥ 10 min'; with min and max (or steps) a slider
  { key: 'last', label: 'Last run', type: 'time', presets: ['1h', '24h', '7d'] },   // presets + own period
] })
rows.filter((row) => matchFilters(row, state.f, (row, key) => row[key], { now }))   // every type
// Detail: view.detail(id, ctx) → { title, sub, body } – the shell decides inspector/panel/sheet`),
    section('Things with measurements', { className: 'g-services' }, card({ flush: true }, table({
      columns: serviceColumns(watchSave), rows: SERVICES, status: (r) => r.status, rowKey: (r) => r.id,
      onRow: (r) => toast(r.name), sort: { key: 'cpu', dir: 'desc' }, caption: 'Host services',
    }))),
    section('Five measurements, long labels', { className: 'g-services5' }, card({ flush: true }, table({
      columns: serviceColumns5(watchSave), rows: SERVICES, status: (r) => r.status, rowKey: (r) => r.id,
      onRow: (r) => toast(r.name), sort: { key: 'cpu', dir: 'desc' }, caption: 'Host services, five measurements',
    }))),
    code(`// a thing with measurements: title over the full width, the measurements labelled in a fixed order, a toggle that does not open the row, the chevron right of it
table({ columns: [
  { key: 'name', label: 'Service' },
  { key: 'state', label: 'State', get: (r) => r.failed ? 'failed' : null },         // state text only when it is not the normal one
  { key: 'cpu', label: 'CPU', align: 'right', mobile: 'metric', render: (r) => fmtPct(r.cpu, 1) },
  { key: 'mem', label: 'Memory', short: 'RAM', align: 'right', mobile: 'metric', render: (r) => fmtBytes(r.mem) },
  { key: 'watched', label: 'Watch', sortable: false, mobile: 'action',
    render: (r) => iconButton('eye-off', { label: t('…'), iconPressed: 'eye', pressed: r.watched, onToggle: (on) => save(r, on) }) },  // save rejects → back
], rows, status: (r) => r.status, onRow: (r) => app.open(r.id) })`),
    section('Page-level list: card({ bleed: true }), optional measurement', { className: 'g-bleed' }, card({ flush: true, bleed: true }, table({
      columns: transferColumns(), rows: TRANSFERS, rowKey: (r) => r.id, onRow: (r) => toast(r.name), sort: { key: 'rate', dir: 'desc' }, caption: 'Transfers',
      status: (r) => ({ tone: r.status, label: r.state }), statusWide: false,
    }))),
    section('A list with a toggle: two-line titles', { className: 'g-episodes' }, card({ flush: true }, table({
      columns: episodeColumns(), rows: EPISODES, rowKey: (r) => r.id, caption: 'Episodes',
    }))),
    code(`// the view's main list on a phone: edge to edge (no page padding, border and row padding side by side), the rows keep the page edge
card({ flush: true, bleed: true }, table({ columns, rows, onRow }))
// the row's state with the board's own name (0.37): the dot before the title on the phone says “Sending”, not the kit's “OK”; the wide table has its own column
table({ columns, rows, status: (r) => ({ tone: r.status, label: r.state }), statusWide: false })
// a toggle in a list row stands in the middle of the row like the chevron (0.39; in a row with measurements at the title's first line); tone: 'ok' = green while on
{ key: 'seen', label: 'Seen', sortable: false, mobile: 'action', render: (r) => iconButton('check', { label: t('…'), pressed: r.seen, tone: 'ok', onToggle }) }
// a measurement only some rows have (progress while loading): optional: true leaves its place empty instead of “–”
{ key: 'progress', label: 'Progress', align: 'right', mobile: 'metric', optional: true, render: (r) => (r.progress < 1 ? fmtPct(r.progress, 0) : null) }
// the category in its colour in the sub line: one palette for every view (0.39)
const colorOf = categoryPalette({ order: SITES })
{ key: 'site', label: 'Source', render: (r) => tag(r.site, { color: colorOf(r.site) }) }`),
    h('div', { class: 'g-grid2' },
      section('Empty', {}, card({ flush: true }, table({ columns: jobColumns(), rows: [], empty: 'No jobs in this selection' }))),
      section('Narrow container (list mode)', {}, h('div', { class: 'g-narrow' }, card({ flush: true }, table({ columns: jobColumns(), rows: jobs.slice(0, 4), status: (j) => j.status, onRow: (j) => ctx.app.open(j.id), rowKey: (j) => j.id }))))),
    section('Table head: tableHead()', { className: 'g-thead' }, theadDemo(ctx, base)),
    code(`// the head of a table in one line: rows and what they add up to, sort (list mode), search icon, filter icon; sticky while the list scrolls
const tbl = table({ columns, rows, rowKey, onRow, sort: { key: 'last', dir: 'desc' }, sortBar: false, order: 'keep' })   // 'keep': live updates do not reorder
const head = tableHead({ table: tbl, placeholder: 'Search jobs', filters: [
  { key: 'status', label: 'Status', options },                                       // pills, more than 8: the first ones + “Show all n”
  { key: 'failing', label: 'Failures', type: 'bool', check: 'Only failing' },       // a checkbox
  { key: 'duration', label: 'Duration', type: 'range', unit: 'min', steps: [0, 1, 2, 5, 10, 30, 60, 120] },   // two thumbs
], count: (s) => '12 of 20 jobs', info: () => '3 failing · 1 running',
  onChange: (s) => { tbl.update({ rows: filter(s), resort: true }); head.refresh(); } })
card({ flush: true, bleed: true }, head, tbl)   // the head sits in the card, straight above its table`),
    section('A list with a sort: tableHead({ sort })', { className: 'g-lsort' }, listSortDemo(ctx, base)),
    section('A crowded head in a narrow card: the count keeps its width', { className: 'g-thead-narrow' }, h('div', { class: 'g-narrow-em' }, narrowHeadDemo(ctx, base))),
    code(`// a list that is not a table (metricRow, mediaRow, groups below one head): the same sort button and sheet, the board sorts (0.23)
const head = tableHead({ search: false, count: () => '12 jobs', sort: {
  options: [{ key: 'name', label: 'Name' }, { key: 'last', label: 'Last run', firstDir: 'desc' }, { key: 'duration', label: 'Duration', align: 'right' }],
  value: { key: 'name', dir: 'asc' },
  onChange: (s) => draw(sortRows(jobs, GET[s.key], s.dir)) } })   // a tap sorts (first direction), a tap on the current one turns it
card({ flush: true }, head, rows)`),
    section('Wide head: visible filters, layout switch', { className: 'g-whead' }, wideHeadDemo(ctx, base)),
    code(`// where the line has room (measured): search field left, the filters as buttons in the line, sort, layout and count right;
// where it has none: the phone line (search icon, filter icon with the sheet). Choosing a filter never flips it, only a width change.
const head = tableHead({ table: tbl, search: 'field', filtersShown: 'auto', placeholder: 'Search jobs', filters: [
  { key: 'status', label: 'Status', options },                          // a list with ticks in a popover, several at once
  { key: 'host', label: 'Host', options: hosts },                       // more than 8 values: a search above the list
  { key: 'failing', label: 'Failing', type: 'bool' },                   // a toggle in the line
  { key: 'duration', label: 'Duration', type: 'range', unit: 'min', steps },   // the slider in a popover
  { key: 'last', label: 'Last run', type: 'time' },                     // the presets in a popover
], layout: { value: 'table', options: [{ value: 'grid', icon: 'grid', label: 'Grid' }, { value: 'table', icon: 'list', label: 'Table' }],
  onChange: (v) => body.replaceChildren(v === 'grid' ? grid() : tbl) },
  count: (s) => '12 of 20 jobs', onChange: (s) => { … } })
card({ flush: true, bleed: true }, head, body)`),
    section('Chips line: mobile: \'tags\', filter checks', { className: 'g-chips' }, chipsDemo()),
    code(`// chips below the measurements (phone list): every column with mobile: 'tags' and a value, side by side, no separator, wrapping
table({ status: (r) => r.status, columns: [
  { key: 'name', label: 'Name', mobile: 'title' },
  { key: 'up', label: '↑ Rate', align: 'right', mobile: 'metric', render: (r) => rate(r.up) },
  { key: 'ratio', label: 'Ratio', align: 'right', mobile: 'metric' },
  { key: 'swarm', label: 'Seeders / leechers', short: '', align: 'right', mobile: 'metric', sortList: false },   // short: '' = no label, the value says it: “S 12 / L 3”
  { key: 'area', label: 'Area', mobile: 'tags', sortList: false, render: (r) => tag(r.area, { color: AREA_COLOR[r.area] }) },
  { key: 'hold', label: 'Hold', mobile: 'tags', sortList: false, render: (r) => r.hold && badge('Hold ' + r.hold, { tone: 'warn' }) },
  { key: 'progress', label: 'Progress', mobile: 'tags', render: (r) => r.progress < 1 && tag(fmtPct(r.progress, 0), { color: 'blue', progress: r.progress }) },
] })
// the sort sheet leaves out what the phone filters instead (sortList: false); a hidden column is a sort key only (sort sheet, no cell)
// the filter sheet: a checkbox for a set of one group's values, and a checkbox inside another group
filters: [
  { key: 'state', label: 'State', options, checks: [{ label: 'Only active', values: ['Sending', 'Loading'] }] },   // ticked exactly while those two are chosen
  { key: 'source', label: 'Source', options },
  { key: 'hold', type: 'bool', into: 'source', check: 'Only with a hold' },                                      // no heading of its own
]`),
  ];
}

/* the chips line (0.21): measurements, then chips side by side below them – the area in its colour, the source, a hold as a warning chip, the progress as a filled chip */
const AREAS = { library: ['Library', 'teal'], archive: ['Archive', 'magenta'] };
const FILES = [
  { id: 'f-1', size: 61.9e9, name: 'Mountain.Documentary.2026.2160p.WEB-DL.mkv', area: 'library', site: 'beta.example', status: 'ok', state: 'Sending', up: 1.9e6, ratio: 0.53, seeds: 12, leech: 3, progress: 1, cross: true },
  { id: 'f-2', size: 14.2e9, name: 'City.Lights.Restored.1080p.BluRay.x264.mkv', area: 'archive', site: 'alpha.example', status: 'info', state: 'Loading', up: 23e3, down: 4.2e6, ratio: 0.01, seeds: 4, leech: 9, progress: 0.48 },
  { id: 'f-3', size: 7.49e9, name: 'Ocean.Series.S01.1080p.WEB.mkv', area: 'archive', site: 'gamma.example', status: 'ok', state: 'Idle', up: 0, ratio: 1.22, seeds: 31, leech: 0, progress: 1, hold: 'until 28.11.' },
  { id: 'f-4', size: 1.1e9, name: 'Archive.Concert.1994.FLAC', area: 'library', site: 'alpha.example', status: 'off', state: 'Stopped', up: 0, ratio: 0, seeds: 0, leech: 0, progress: 1 },
  { id: 'f-5', size: 18.4e9, name: 'Night.Train.2025.1080p.WEB-DL.x264.mkv', area: 'library', site: 'beta.example', status: 'ok', state: 'Sending', up: 410e3, ratio: 2.4, seeds: 112, leech: 13, progress: 1, hold: 'until 30.11.', cross: true },
];
function fileColumns() {
  const rate = (v) => (v > 0 ? `${fmtBytes(v)}/s` : '–');
  return [
    { key: 'state', label: 'State', get: (r) => r.state, render: (r) => h('span', { class: `tn-t-${r.status}` }, r.state), mobile: 'hide', sortList: false },
    { key: 'name', label: 'Name', mobile: 'title' },
    { key: 'area', label: 'Area', sortList: false, render: (r) => tag(AREAS[r.area][0], { color: AREAS[r.area][1] }), mobile: 'tags' },
    { key: 'site', label: 'Source', sortList: false, render: (r) => tag(r.site, { color: siteColor(r.site) }), mobile: 'tags' },
    { key: 'hold', label: 'Hold', sortList: false, get: (r) => r.hold ?? '', render: (r) => (r.hold ? badge(`Hold ${r.hold}`, { tone: 'warn' }) : null), mobile: 'tags' },
    { key: 'cross', label: 'Cross-seed', sortList: false, get: (r) => (r.cross ? 1 : 0), render: (r) => (r.cross ? tag('Cross-seed', { color: 'cyan' }) : null), mobile: 'tags' },
    { key: 'progress', label: 'Progress', get: (r) => r.progress, render: (r) => (r.progress < 1 ? tag(fmtPct(r.progress, 0), { color: 'blue', progress: r.progress }) : null), mobile: 'tags' },
    { key: 'up', label: '↑ Rate', align: 'right', mobile: 'metric', get: (r) => r.up, render: (r) => (r.up > 0 ? h('span', { class: 'tn-t-ok' }, rate(r.up)) : '–') },
    { key: 'ratio', label: 'Ratio', align: 'right', mobile: 'metric', get: (r) => r.ratio, render: (r) => fmtNum(r.ratio, 2, 2) },
    { key: 'seeds', label: 'Seeders / leechers', short: '', align: 'right', mobile: 'metric', sortList: false, render: (r) => `S ${r.seeds} / L ${r.leech}` },
    { key: 'leech', label: 'Leechers', align: 'right', hidden: true, get: (r) => r.leech },
    { key: 'size', label: 'Size', align: 'right', hidden: true, whenSorted: true, get: (r) => r.size, render: (r) => fmtBytes(r.size) },   // 0.22: shown in the row while sorted by it
  ];
}
function chipsDemo() {
  const st = { q: '', f: {} };
  const rows = () => FILES.filter((r) => matchQuery(r.name, st.q) && matchFilters(r, st.f, (r2, k) => (k === 'hold' ? !!r2.hold : r2[k])));
  const tbl = table({
    columns: fileColumns(), rows: rows(), status: (r) => r.status, rowKey: (r) => r.id, onRow: (r) => toast(r.name),
    sort: { key: 'up', dir: 'desc' }, sortBar: false, caption: 'Files with chips',
  });
  const head = tableHead({
    table: tbl, placeholder: 'Search files',
    filters: [
      { key: 'state', label: 'State', options: ['Sending', 'Loading', 'Idle', 'Stopped'].map((v) => ({ value: v, label: v })), checks: [{ label: 'Only active', values: ['Sending', 'Loading'] }] },
      { key: 'site', label: 'Source', options: SITES.map((v) => ({ value: v, label: v })) },
      { key: 'hold', label: 'Hold', type: 'bool', into: 'site', check: 'Only with a hold' },
    ],
    count: () => `${rows().length} files`,
    onChange: (s) => { st.q = s.q; st.f = s.f; tbl.update({ rows: rows(), resort: true }); head.refresh(); },
  });
  /* whenSorted (0.22): sorted by a value the row does not show – it appears at the end of the chips line */
  const bySize = table({ columns: fileColumns(), rows: FILES.slice(0, 3), status: (r) => r.status, rowKey: (r) => r.id, sort: { key: 'size', dir: 'desc' }, sortBar: false, caption: 'Files sorted by size' });
  return h("div", {}, card({ flush: true, bleed: true }, head, tbl),
    section('Sorted by size (whenSorted)', {}, card({ flush: true }, bySize)));
}

/* tableHead({ search: 'field', filtersShown: 'auto', layout }) (0.28): the wide head – search field left, the filters as buttons in the line,
   sort, layout and count right – where the line has room; the same head in a narrow box falls back to the phone line (filter icon, sheet).
   Three states: all filter types with a layout switch, two filters with choices made, the same head in a narrow box. */
const WIDE_HOSTS = ['nas-a', 'nas-b', 'web-01', 'web-02', 'db-01', 'db-02', 'edge-1', 'edge-2', 'build', 'backup'];
function wideHeadDemo(ctx, jobs) {
  const rowValue = (j, k) => ({ failing: j.fails7 > 0, duration: j.durationSec == null ? null : j.durationSec / 60, last: lastAt(j) })[k] ?? j[k];
  const count = (k, v) => jobs.filter((j) => j[k] === v).length;
  const hosts = [...new Set([...jobs.map((j) => j.host), ...WIDE_HOSTS])].sort().map((k) => ({ value: k, label: k, count: count('host', k) }));
  const statusOpts = ['bad', 'warn', 'pending', 'unknown', 'ok', 'off'].map((k) => ({ value: k, label: STATUS_TEXT[k], count: count('status', k) }));
  const all = [
    { key: 'status', label: 'Status', options: statusOpts },
    { key: 'host', label: 'Host', options: hosts },
    { key: 'failing', label: 'Failing', type: 'bool' },
    { key: 'duration', label: 'Duration', type: 'range', unit: 'min', steps: [0, 1, 2, 5, 10, 15, 30, 60, 120] },
    { key: 'last', label: 'Last run', type: 'time', presets: ['1h', '24h', '7d'] },
  ];
  /* one head over a table and a grid of the same rows */
  function demo({ filters, value = { q: '', f: {} }, layout = true, label }) {
    const st = structuredClone(value);
    let view = 'table';
    const rows = () => jobs.filter((j) => matchQuery(`${j.name} ${j.host} ${j.kind}`, st.q) && matchFilters(j, st.f, rowValue));
    const tbl = table({
      columns: jobColumns(), rows: rows(), status: (j) => j.status, rowKey: (j) => j.id, onRow: (j) => ctx.app.open(j.id),
      sort: { key: 'name', dir: 'asc' }, sortBar: false, empty: 'No matches', caption: label,
    });
    const grid = () => {
      const s = tbl.getSort();
      const get = (j) => rowValue(j, s?.key ?? 'name');
      const r = s ? sortRows(rows(), get, s.dir) : rows();
      return r.length ? tiles(...r.map((j) => statTile({ label: j.name, value: j.durationSec != null ? fmtDuration(j.durationSec) : '–', sub: j.host, status: j.status, onClick: () => ctx.app.open(j.id) })))
        : empty({ title: 'No matches', compact: true });
    };
    const body = h('div', { class: 'g-whead-body' }, tbl);
    const draw = () => { if (view === 'grid') body.replaceChildren(grid()); };
    tbl.addEventListener('tn-table-sort', draw);
    const head = tableHead({
      table: tbl, search: 'field', filtersShown: 'auto', placeholder: 'Search jobs', label, filters, value,
      layout: layout ? { value: view, options: [{ value: 'grid', icon: 'grid', label: 'Grid' }, { value: 'table', icon: 'list', label: 'Table' }],
        onChange: (v) => { view = v; body.replaceChildren(v === 'grid' ? grid() : tbl); } } : undefined,
      count: () => { const n = rows().length; return n === jobs.length ? `${n} jobs` : `${n} of ${jobs.length} jobs`; },
      onChange: (s) => { st.q = s.q; st.f = s.f; tbl.update({ rows: rows(), resort: true }); draw(); head.refresh(); },
    });
    return card({ flush: true }, head, body);
  }
  return h('div', { class: 'g-whead-demos' },
    demo({ filters: all, label: 'Jobs: wide head' }),
    section('Choices made (one value, several values)', { className: 'g-whead-active' },
      demo({ filters: all.slice(0, 2), layout: false, value: { q: '', f: { status: ['ok', 'warn'], host: ['nas-a'] } }, label: 'Jobs: chosen filters' })),
    section('Narrow box: the phone line', { className: 'g-whead-narrow' },
      h('div', { class: 'g-narrow' }, demo({ filters: all, label: 'Jobs: narrow head' }))));
}

/* tableHead({ sort }) (0.23): a list without a table – sort button and sheet like a table's, the list sorts itself */
function listSortDemo(ctx, jobs) {
  const get = { name: (j) => j.name, last: (j) => lastAt(j), duration: (j) => j.durationSec };
  let sort = { key: 'name', dir: 'asc' };
  const box = h('div', { class: 'g-lsort-rows' });
  const draw = () => box.replaceChildren(list(sortRows(jobs.slice(0, 6), get[sort.key], sort.dir), (j) => metricRow({
    title: j.name, sub: j.host, status: j.status, value: j.durationSec != null ? fmtDuration(j.durationSec) : '–', onClick: () => ctx.app.open(j.id) })));
  const head = tableHead({
    search: false, label: 'Jobs: sort', count: () => '6 jobs',
    sort: { options: [{ key: 'name', label: 'Name' }, { key: 'last', label: 'Last run', firstDir: 'desc' }, { key: 'duration', label: 'Duration', align: 'right' }],
      value: sort, onChange: (s) => { sort = s; draw(); } },
  });
  draw();
  return card({ flush: true }, head, box);
}

/* a crowded head line (0.37): a short count beside a long sort name, the layout switch, search and filter in a narrow card – the count is
   what the line says and keeps its width, the sort name shortens with “…” (before: the count “52” was drawn as “5”, without “…”) */
function narrowHeadDemo(ctx, jobs) {
  let sort = { key: 'added', dir: 'desc' }, layout = 'list';
  const get = { added: (j) => lastAt(j), name: (j) => j.name };
  const box = h('div', { class: 'g-lsort-rows' });
  const draw = () => box.replaceChildren(list(sortRows(jobs.slice(0, 3), get[sort.key], sort.dir), (j) => metricRow({ title: j.name, sub: j.host, status: j.status, onClick: () => ctx.app.open(j.id) })));
  const head = tableHead({
    label: 'Jobs: search, filter, sort, layout', placeholder: 'Search jobs', count: () => '52',
    filters: [{ key: 'status', label: 'Status', options: [{ value: 'ok', label: 'OK' }, { value: 'bad', label: 'Failed' }] }],
    sort: { options: [{ key: 'added', label: 'Date added to the schedule', firstDir: 'desc' }, { key: 'name', label: 'Name' }], value: sort, onChange: (s) => { sort = s; draw(); } },
    layout: { value: layout, options: [{ value: 'grid', icon: 'grid', label: 'Grid' }, { value: 'list', icon: 'list', label: 'List' }], onChange: (v) => { layout = v; } },
  });
  draw();
  return card({ flush: true }, head, box);
}

/* tableHead() on the jobs: a list on the phone, a table on wider screens (the column headers sort there and stick under the head) */
function theadDemo(ctx, jobs) {
  const st = { q: '', f: {} };
  const rowValue = (j, k) => ({ failing: j.fails7 > 0, duration: j.durationSec == null ? null : j.durationSec / 60 })[k] ?? j[k];
  const rows = () => jobs.filter((j) => matchQuery(`${j.name} ${j.host} ${j.kind}`, st.q) && matchFilters(j, st.f, rowValue));
  const count = (k, v) => jobs.filter((j) => j[k] === v).length;
  const tbl = table({
    columns: jobColumns(), rows: rows(), status: (j) => j.status, rowKey: (j) => j.id, onRow: (j) => ctx.app.open(j.id),
    sort: { key: 'last', dir: 'desc' }, sortBar: false, order: 'keep', empty: 'No matches', caption: 'Jobs with a table head',
  });
  const head = tableHead({
    table: tbl, placeholder: 'Search jobs',
    filters: [
      { key: 'status', label: 'Status', options: ['bad', 'warn', 'pending', 'unknown', 'ok', 'off'].map((k) => ({ value: k, label: STATUS_TEXT[k], count: count('status', k) })) },
      { key: 'host', label: 'Host', pills: 5, options: [...new Set(jobs.map((j) => j.host))].sort().map((k) => ({ value: k, label: k, count: count('host', k) })) },
      { key: 'failing', label: 'Failures', type: 'bool', check: 'Only jobs that failed in 7 days' },
      { key: 'duration', label: 'Duration', type: 'range', unit: 'min', steps: [0, 1, 2, 5, 10, 15, 30, 60, 120] },
    ],
    count: () => { const n = rows().length; return n === jobs.length ? `${n} jobs` : `${n} of ${jobs.length} jobs`; },
    info: () => { const r = rows(); return `${r.filter((j) => j.status === 'bad').length} failing · ${fmtBytes(r.reduce((a, j) => a + (j.bytes || 0), 0))}`; },
    onChange: (s) => { st.q = s.q; st.f = s.f; tbl.update({ rows: rows(), resort: true }); head.refresh(); },
  });
  return card({ flush: true }, head, tbl);
}
function jobDetail(id, ctx) {
  const j = jobsOf(ctx).find((x) => x.id === id);
  if (!j) return null;
  return {
    title: j.name, sub: `${j.host} · ${j.kind}`,
    body: [
      j.status === 'bad' && banner(j.error || 'Last run failed', { tone: 'bad' }),
      j.hint && banner(j.hint, { tone: j.status === 'unknown' ? 'info' : 'warn' }),
      facts('Status', kv([['State', statusDot(j.status, { label: STATUS_TEXT[j.status] })], ['Schedule', j.schedule], ['Last run', lastAt(j) && `${fmtWhen(lastAt(j))} (${fmtAgo(j.lastAgoSec)})`], ['Duration', j.durationSec != null && fmtDuration(j.durationSec)]])),
      facts('Result', kv([['Size', j.bytes != null && fmtBytes(j.bytes)], ['Runs, 7 days', fmtNum(j.runs7, 0)], ['Errors, 7 days', j.fails7 ? fmtNum(j.fails7, 0) : '0', j.fails7 ? 'tn-t-bad' : null], ['Success rate', j.runs7 ? fmtPct((j.runs7 - j.fails7) / j.runs7) : null]])),
      facts('Technical', kv([['ID', j.id], ['Host', j.host]], { mono: true })),
      toolbarRow(button('Run now', { icon: 'refresh', onClick: () => {} }), button('Open log', { variant: 'ghost', iconAfter: 'external' })),
    ],
  };
}

/* ================= Shell: density per view (0.31) ================= */
const densState = { q: '', f: { status: ['bad', 'warn'] } };   // a filter chosen, so the head shows its chips
let densSeg = 'week';
function viewDensityPerView(ctx) {
  if (!ctx.data) return ctx.src?.error ? error({ text: ctx.src.error, onRetry: () => src.reload() }) : loading({ rows: 6 });
  const jobs = jobsOf(ctx);
  const rowValue = (j, k) => ({ failing: j.fails7 > 0 })[k] ?? j[k];
  const rows = () => jobs.filter((j) => matchQuery(`${j.name} ${j.host}`, densState.q) && matchFilters(j, densState.f, rowValue));
  const count = (k, v) => jobs.filter((j) => j[k] === v).length;
  const tbl = table({
    columns: jobColumns(), rows: rows(), status: (j) => j.status, rowKey: (j) => j.id, onRow: (j) => ctx.app.open(j.id), selected: ctx.open,
    sort: { key: 'name', dir: 'asc' }, sortBar: false, empty: 'No matches', caption: 'Jobs in a comfortable view',
  });
  const head = tableHead({
    table: tbl, placeholder: 'Search jobs', value: densState, search: 'field', filtersShown: 'auto',
    filters: [
      { key: 'status', label: 'Status', options: ['bad', 'warn', 'pending', 'unknown', 'ok', 'off'].map((k) => ({ value: k, label: STATUS_TEXT[k], count: count('status', k) })) },
      { key: 'failing', label: 'Failures', type: 'bool', check: 'Only jobs that failed in 7 days' },
    ],
    count: () => `${rows().length} of ${jobs.length} jobs`,
    onChange: (s) => { densState.q = s.q; densState.f = s.f; tbl.update({ rows: rows(), resort: true }); head.refresh(); },
  });
  const failed = jobs.filter((j) => j.status === 'bad').length;
  return [
    h('p', { class: 'g-intro' }, "A view with density: 'comfortable' in the compact gallery: its content, its detail and everything that opens from it take the comfortable values (type, rows, 48 px targets); sidebar and toolbar stay compact. The settings choice (the whole page comfortable) always wins."),
    tiles(statTile({ label: 'Jobs', value: fmtNum(jobs.length, 0) }), statTile({ label: 'Failing', value: fmtNum(failed, 0), status: failed ? 'bad' : 'ok' }), statTile({ label: 'Shelf', value: fmtNum(SHELF.length, 0) })),
    card({ flush: true, bleed: true, className: 'g-dens-jobs' }, head, tbl),
    section('Things with measurements', { className: 'g-dens-services' }, card({ flush: true }, table({
      columns: serviceColumns(watchSave), rows: SERVICES, status: (r) => r.status, rowKey: (r) => r.id,
      onRow: (r) => toast(r.name), sort: { key: 'cpu', dir: 'desc' }, caption: 'Host services, comfortable',
    }))),
    section('Shelf', { className: 'g-dens-shelf' }, mediaGrid(SHELF.slice(0, 6), (b) => bookCard(ctx, b), { id: 'g-dens-shelf', key: (b) => b.id })),
    demo('What opens from the view', `{ id: 'shelf', label: 'Shelf', density: 'comfortable', render, detail }   // createApp({ views })
// menu, toast, tooltip, data card, info, confirm, sheets and the detail opened from this view are comfortable too; the settings sheet stays the page's`,
      stage(
        menu(iconButton('more', { label: 'Actions' }), [{ label: 'Run now', icon: 'refresh', onClick: () => toast('Started', { tone: 'ok' }) }, { label: 'Errors only', checked: true, onClick: noop }, '-', { label: 'Remove', danger: true, onClick: noop }]),
        button('Show toast', { onClick: () => toast('Saved', { tone: 'ok' }) }),
        button('Ask first', { variant: 'danger', onClick: () => confirm({ title: 'Remove the job?', text: 'Its history goes too.', danger: true }) }),
        tooltip(iconButton('info', { label: 'Hint' }), 'A hint in the view’s density'),
        segmented({ label: 'Period', value: densSeg, onChange: (v) => { densSeg = v; }, options: [{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }] }),
        toggle({ label: 'Alerts', checked: true }))),
  ];
}

/* ================= Components: markdown ================= */
function viewMarkdown() {
  return [
    h('p', { class: 'g-intro' }, 'markdown(text, opts) for agent reports, e.g. in the detail. Own parser, no library; the text becomes DOM nodes, raw HTML appears as text. Links only http(s), mailto and relative (external ones with rel="noopener noreferrer"), images off by default.'),
    demo('markdown()', `markdown(report)                        // full variant\nmarkdown(report, { compact: true })     // denser, for sheets and the inspector\nmarkdown(text, { images: true })        // images only for relative paths`,
      card({}, markdown(REPORT))),
    demo('compact (detail width)', `facts('Run report', markdown(job.report, { compact: true }))`,
      h('div', { class: 'g-narrow' }, card({}, markdown(REPORT, { compact: true })))),
    demo('Security', `markdown('<script>alert(1)</script>')   // text, never HTML\nmarkdown('[x](javascript:alert(1))')   // link becomes text`,
      h('div', { class: 'g-grid2' }, SECURITY_CASES.map(([label, txt]) => state(label, card({}, markdown(txt)))))),
  ];
}

/* ================= Components: states, sheets, images ================= */
const PHOTOS = [
  { src: './img/photo-1.svg', alt: 'Front view' }, { src: './img/photo-2.svg', alt: 'Side view' }, { src: './img/photo-3.svg', alt: 'Panorama' },
  './img/photo-4.svg', './img/photo-5.svg', { src: './img/photo-6.svg', alt: 'Label with a long description that a screen reader reads in full' },
];
const COLUMN_PHOTOS = [
  { src: './img/book-1.svg', width: 400, height: 600, alt: 'Poster' },
  { src: 'data:image/png;base64,AA==', alt: 'Missing photo' },
  { src: './img/scene-1.svg', width: 1600, height: 900, alt: 'Wide scene' },
  { src: './img/photo-1.svg', width: 1200, height: 900, alt: 'Living room' },
];
function viewStates() {
  return [
    h('div', { class: 'g-grid2' },
      demo('empty()', `empty({ title: 'No problems', text: 'All jobs ran without errors recently.', icon: 'check' })`,
        card({}, empty({ title: 'No problems', text: 'All jobs ran without errors recently.', icon: 'check' }))),
      demo('error()', `error({ title: 'Loading failed', text: e.message, onRetry: () => src.reload() })`,
        card({}, error({ text: 'HTTP 502 · /api/snapshot', onRetry: noop }))),
      demo('loading()', `loading({ rows: 4 })   // skeleton, pulses via opacity only\nloading({ tiles: 4 })`,
        card({ flush: true }, loading({ rows: 4 }))),
      demo('banner()', `banner('Data is stale: updated 2 h ago', { tone: 'bad' })   // the shell shows data-age banners itself`,
        h('div', { class: 'g-stage-col' },
          banner('Data is stale: updated 2 h ago. The collector is probably not running.', { tone: 'bad' }),
          banner('Update failed, showing the last data.', { tone: 'warn' }),
          banner('New data format, display may be incomplete.', { tone: 'info' }),
          banner('A very long notice with an-unbreakable-path/opt/stack/compose/services/something/backup.yml that has to wrap.', { tone: 'warn' })))),
    demo('imageStrip() and openImageViewer()', `imageStrip(item.images.map((p) => ({ src: '/api/img/' + p, alt, width, height })))   // [] or null draws nothing (returns null)
imageStrip(item.images, { column: true })   // the image page: large one under the other, own aspect ratio, Up/Down, tap opens the viewer there
openImageViewer(images, { index: 2, onClose: (reason, index) => … })   // carousel swipe, arrow keys; pinch, double tap 1×/2×/3.5×; x, Esc, tap beside, swipe down, Back close`,
      h('div', { class: 'g-stage-col' },
        state('several images: scrolls sideways (a flick coasts on), tap opens the viewer', imageStrip(PHOTOS)),
        state('as a column: mixed formats (poster, photo, wide scene) at the full width, a broken one keeps its place', imageStrip(COLUMN_PHOTOS, { column: true, className: 'g-imgcol' })),
        state('one image', imageStrip(PHOTOS.slice(0, 1))),
        state('a thumbnail that does not load', imageStrip([PHOTOS[1], 'data:image/png;base64,AA=='])),
        state(`empty list: nothing (${normalizeImages([]).length} images)`, imageStrip([])),
        state('viewer opened directly', stage(button('Open image 3 of 6', { onClick: () => openImageViewer(PHOTOS, { index: 2 }) }))))),
    demo('A detail with chips and key figures: openSheet({ sub: tags(…) }), keyFigures()', `openSheet({ title: file.name, sub: tags(statusDot('info', { label: 'Loading' }), tag('Library', { color: 'teal' }), …),   // the chips of its list row
  body: [keyFigures({ lead, items }), progress({ value, label, showValue: true }), lineChart({ …, series: [loaded, { …, dashed: true }] }), facts(…)] })`,
      stage(button('Open a detail', { onClick: () => openSheet({ title: 'City.Lights.Restored.1080p.BluRay.x264.mkv',
        sub: tags(statusDot('info', { label: 'Loading' }), tag('Archive', { color: 'magenta' }), tag('alpha.example', { color: categoryColor(0) })),
        body: detailDemo() }) }))),
    demo('openSheet() directly', `openSheet({ title, sub, body, footer: [button(…)], onClose })   // for non-detail dialogs (e.g. filter)`,
      stage(button('Open sheet', { onClick: () => { const sh = openSheet({ title: 'Example sheet', sub: 'Phone: swipe down closes; wider: panel from the right', body: [kv([['Width', '< 700 px bottom sheet'], ['otherwise', 'panel from the right']]), loading({ rows: 8 })], footer: [button('Close', { variant: 'primary', onClick: () => sh.close() })] }); } }),
        // 0.34: three long buttons in the foot – on a phone they wrap onto two rows that fill the width
        button('Sheet with three long buttons', { onClick: () => { const sh = openSheet({ title: 'Cancel the job?', body: [kv([['Job', 'Rebuild index'], ['Files', '3, one still in use']])], footer: [button('Keep the job running', { onClick: () => sh.close() }), button('Cancel, keep the files', { onClick: () => sh.close() }), button('Cancel and remove everything', { variant: 'danger', onClick: () => sh.close() })] }); } }))),
    demo('A board\'s own layer: backLayer(close)', `const release = backLayer(() => hide());   // Back (browser, phone) closes it first\nclose button: release(); hide();          // closed another way: give the level back`, ownLayerDemo()),
    demo('A detail on another detail: Back in its head', `ctx.app.open(id)                       // from inside the open detail: the new one stacks on it, its head shows Back (0.40)
sheet.update({ title, body, onBack })   // the same arrow on a sheet of your own; onBack: null hides it`,
      stage(button('Open a run report', { onClick: stackedSheetDemo }))),
  ];
}

/* 0.40: a detail opened from inside a detail (a job named in a run report) lies on top of it; the arrow in its head returns one level */
function stackedSheetDemo() {
  const report = () => ({ title: 'Run 09.12., 04:00', sub: null, onBack: null,
    body: [kv([['Duration', '4 min'], ['Actions', '2']]), card({ flush: true }, list([{ id: 308, what: 'Drop' }, { id: 309, what: 'Grab' }], (j) => metricRow({ key: String(j.id), title: `Job #${j.id}`, sub: j.what, onClick: () => sh.update(job(j)) })))] });
  const job = (j) => ({ title: `Job #${j.id}`, sub: j.what, onBack: () => sh.update(report()), body: [kv([['State', 'done'], ['Started', '04:02']])] });
  const sh = openSheet(report());
}

/* 0.38.1: a layer the board draws itself (e.g. a map's three-step sheet) takes one Back level like a sheet: Back closes it first */
function ownLayerDemo() {
  let release = null;
  const panel = banner('An own layer is open. Back closes it.', { tone: 'info' });
  panel.hidden = true;
  const hide = () => { panel.hidden = true; };
  const open = () => { if (!panel.hidden) return; panel.hidden = false; release = backLayer(() => { release = null; hide(); }); };
  const close = () => { if (release) release(); release = null; hide(); };
  return stage(toolbarRow(button('Open own layer', { onClick: open }), button('Close it', { onClick: close })), panel);
}

/* a download's detail (0.22): key figures on top, the progress, the history with the forecast from now to the end, then the facts */
function detailDemo() {
  const t0 = Date.UTC(2026, 10, 25, 20, 0), hour = 3600e3, size = 140e9;
  const x = Array.from({ length: 25 }, (_, i) => t0 + i * hour), loaded = x.map((_, i) => Math.round(size * 0.62 * Math.pow(i / 24, 0.8)));
  const end = t0 + 60 * hour;
  return [
    keyFigures({ label: 'Download', lead: { value: `${fmtDuration(36 * 3600)} left`, sub: 'done on 28.11. at 08:00, at Ø 412 KB/s over the last hour' },
      items: [{ label: '↓ Rate', value: '386 KB/s' }, { label: '↑ Rate', value: '17.1 KB/s', tone: 'ok', sub: '2.15 GB in total' }, { label: 'Ratio', value: fmtNum(0.02, 2, 2) }] }),
    progress({ value: 0.62, label: `${fmtBytes(size * 0.62)} of ${fmtBytes(size)}`, showValue: true }),
    lineChart({ x: [...x, end], series: [{ label: 'Loaded', values: [...loaded, null], color: 'blue', area: true }, { label: 'Forecast', values: [...x.map((_, i) => (i === 24 ? loaded[24] : null)), size], color: 'blue', dashed: true }],
      height: 160, zeroBased: true, yFormat: (v) => fmtBytes(v), label: 'Download with forecast', refs: [{ y: size, label: 'Size' }, { x: x[24], label: 'now' }] }),
    facts('Swarm', kv([['Seeders', '1 in the swarm, 1 connected'], ['Leechers', '3 in the swarm, 2 connected']])),
    facts('Technical', kv([['State', 'downloading'], ['Hash', '5177ae913ff3988afa5ffc903718b981a0014c4c']], { mono: true })),
  ];
}

/* ================= App ================= */
const VIEWS = [
  { id: 'foundations', group: 'Core · Tokens', label: 'Foundations', icon: 'grid', render: viewBasics },
  { id: 'themes', label: 'Light and dark', icon: 'contrast', render: viewThemes },
  { id: 'colours', label: 'Colours', icon: 'swatch-book', render: viewColours },
  { id: 'buttons', group: 'Core · Primitives', label: 'Buttons and status', icon: 'check', render: viewButtons },
  { id: 'controls', label: 'Controls', icon: 'more', render: viewControls },
  { id: 'inputs', label: 'Inputs', icon: 'edit', render: viewInputs },
  { id: 'forms', label: 'Forms', icon: 'rocket', render: viewForms },
  { id: 'cards', group: 'Shell · Components', label: 'Cards and tiles', icon: 'box', render: viewCards, detail: jobDetail },
  { id: 'rows', label: 'Rows and facts', icon: 'list', render: viewRows, detail: jobDetail },
  // the toolbar's search searches the shelf here (a mode of the global search, 0.35)
  { id: 'media', label: 'Cards with pictures', icon: 'grid', render: viewMedia, detail: mediaDetail, search: 'shelf' },
  // a thing's own page (a subpage) whose hero is the page head; the same page without a picture shows the toolbar's fallback
  { id: 'device', sub: true, parent: 'media', label: 'Device page', icon: 'server', render: viewDevice, title: (ctx) => deviceOf(ctx).name },
  { id: 'table', label: 'Table and filter', icon: 'server', render: viewTable, detail: jobDetail, count: tableCount },
  { id: 'actions', label: 'Confirm and actions', icon: 'check', render: viewActions },
  { id: 'feedback', label: 'Menus and feedback', icon: 'info', render: viewFeedback },
  { id: 'charts', label: 'Charts', icon: 'chart', render: viewCharts },
  { id: 'markdown', label: 'Markdown', icon: 'list', render: viewMarkdown },
  // no global search here: the view's own field takes the keys (0.35)
  { id: 'chat', label: 'Chat', icon: 'send', render: () => viewChat(now()), search: false },
  { id: 'states', label: 'States and sheets', icon: 'alert', render: viewStates },
  // count from the view's own source (0.34): the nodes reporting, kept current while another view is shown (countEvery), no second source, no setCount
  { id: 'datasources', label: 'Data sources', icon: 'database', render: viewDataSources, source: dataSourcesSource,
    count: (ctx) => ctx.data?.metrics?.cpu?.series.length ?? null, countEvery: 5 * 60_000 },
  { id: 'shell', group: 'Shell · App frame', label: 'Shell and boards', icon: 'sidebar', render: viewShell },
  // a tab bar as a direct part of the view (fixed under the toolbar) with a bleed list in its pane (0.24; the 0.18.0 sideways bleed)
  { id: 'viewtabs', label: 'Tabs in a view', icon: 'list', render: viewTabsInView },
  // density per view (0.31): this view is comfortable inside the compact gallery – content, detail and the overlays opened from it; the frame stays
  { id: 'density', label: 'Density per view', icon: 'library', density: 'comfortable', render: viewDensityPerView, detail: (id, ctx) => jobDetail(id, ctx) ?? mediaDetail(id, ctx) },
  // one navigation entry per thing (views[].entries), title from the data and ⓘ next to it (0.11.0)
  { id: 'things', label: 'Entries per thing', icon: 'list', render: viewThings, entries: thingEntries, title: thingTitle, info: thingInfo, infoIcon: 'file-text' },
];
const app = createApp({
  title: 'Tarn Gallery',
  densitySwitch: true,
  notifications: { api: './mock-push', env: mockPush('off', { delay: 80 }).env, events: NOTIF_EVENTS },   // mocked browser APIs and a mock backend: the sidebar entry works without a server
  rail: true,   // 0.29: folded on a desktop, the sidebar stays as a rail of icons
  about: () => ({ text: 'Every building block of the kit in all its states, in the order of its levels.', version: `Gallery ${VERSION}`,
    links: [{ label: 'Shell and boards', href: '#/shell' }, { label: 'Source code', href: 'https://github.com/R0gner/tarn' }] }),
  icon: './favicon.svg',
  locales: ['en', 'de'],
  source: src,
  paths: [{ path: 'media/device/:id', view: 'device' }],
  views: VIEWS,
  search: gallerySearch(VIEWS, () => app),   // 0.35: the search over everything in the toolbar (gallery/gallery-search.js)
  navGroups: { 'Shell · App frame': { collapsible: true } },
});
/* The sidebar counter comes from the data, not from whether the view was already drawn (that would depend on the order). */
function tableCount(ctx) {
  const jobs = jobsOf(ctx);
  if (!jobs.length) return null;
  const bad = jobs.filter((j) => j.status === 'bad').length;
  return { n: bad || jobs.length, tone: bad ? 'bad' : null };
}
src.start();
dataSourcesReady.then(() => app.refresh());
window.tnApp = app; // for scripts/console

/* ---- views[].entries, title, info (0.11.0): one navigation entry per thing ---- */
function thingOf(ctx) { return THINGS.find((x) => x.id === ctx.params.t) || THINGS[0]; }
function thingEntries(ctx) {
  return THINGS.map((x) => ({ key: x.id, label: x.label, params: { t: x.id }, icon: 'list', count: x.n || null, active: ctx.app.view === 'things' && thingOf(ctx).id === x.id }));
}
function thingTitle(ctx) { return thingOf(ctx).label; }
function thingInfo(ctx) {
  const x = thingOf(ctx);
  return () => openSheet({ title: x.label, sub: 'Details', body: kv([['Text', x.text], ['Budget', x.budget], ['Entries', String(x.n)]]) });
}
function viewThings(ctx) {
  const x = thingOf(ctx);
  return [
    h('p', { class: 'g-intro' }, 'views[].entries(ctx) makes one navigation entry per thing (here: per order); title(ctx) puts its name into the toolbar, info(ctx) the ⓘ that opens its details. The group heading above folds (navGroups[id].collapsible).'),
    demo('entries, title, info', `createApp({ navGroups: { orders: { label: 'Orders', collapsible: true } }, views: [
  { id: 'order', group: 'orders', label: 'Order', render, entries: (ctx) => orders.map((o) => ({ key: o.id, label: o.title, params: { m: o.id } })),
    title: (ctx) => orderOf(ctx).title, info: (ctx) => () => openSheet({ title: orderOf(ctx).title, body: details(orderOf(ctx)) }),
    infoIcon: 'file-text' },   // a document: the order's details (the ⓘ stays for explanations)
  { id: 'new', group: 'orders', label: 'New order', icon: 'square-plus', render: viewNew },
] })`, card({ title: x.label }, kv([['Text', x.text], ['Budget', x.budget]]))),
  ];
}
