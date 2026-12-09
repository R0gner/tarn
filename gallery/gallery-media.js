// tarn · gallery: media cards, the grid that grows while scrolling and the sideways row (js/media.js), in all their states.
// Example data are books, devices and people: no board's own terms. ?cards=1000 fills the grid with a thousand books (tempo case media-filter-1000).
import {
  h, card, section, badge, iconButton, tags, tag, categoryColor, facts, kv, keyFigures, table, tableHead, matchFilters, matchQuery, sortRows, fmtNum,
  mediaCard, mediaGrid, mediaRail, hero, imageStrip, MEDIA_RATIOS, toolbarRow, button, toast, openImageViewer, stack, list, metricRow,
} from '../js/tarn.js';

const code = (txt) => h('pre', { class: 'g-code' }, txt.trim());
const demo = (title, usage, ...stage) => card({ title }, h('div', { class: 'g-demo' }, stage, usage && code(usage)));
const state = (label, el) => h('div', { class: 'g-state g-mstate' }, el, h('span', { class: 'g-state-l' }, label));
const noop = () => {};
/** a forced state on the card's button (the gallery shows hover and press without a pointer) */
const forced = (el, c) => { el.querySelector('.tn-mcard-btn').classList.add(c); return el; };

/* ---- example data: books (covers 2:3), devices (16:9), authors (1:1) ---- */
const WORDS_A = ['Quiet', 'Northern', 'Paper', 'Salt', 'Glass', 'Hidden', 'Last', 'Winter', 'Copper', 'Open', 'Silent', 'Long'];
const WORDS_B = ['Harbour', 'Garden', 'Atlas', 'Lights', 'Letters', 'River', 'House', 'Machine', 'Season', 'Road', 'Island', 'Archive'];
const GENRES = ['Fiction', 'Travel', 'Science', 'History'];
const GENRE_COLOR = { Fiction: categoryColor(0), Travel: categoryColor(1), Science: categoryColor(2), History: categoryColor(3) };
/** n books, the same for every call with the same n */
function books(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: `book-${i + 1}`,
    title: `The ${WORDS_A[i % WORDS_A.length]} ${WORDS_B[(i * 7 + Math.floor(i / WORDS_A.length)) % WORDS_B.length]}${i >= 144 ? ' ' + fmtNum(Math.floor(i / 144) + 1, 0) : ''}`,
    year: 1951 + ((i * 37) % 75),
    genre: GENRES[(i * 5) % GENRES.length],
    rating: (i * 3) % 7 === 0 ? null : 2 + ((i * 3) % 7) / 2,
    loan: i % 7 === 3,
    pages: 120 + ((i * 53) % 600),
    cover: `./img/book-${(i % 8) + 1}.svg`,
  }));
}
export const SHELF = books(120);
const MANY = new Map();
const shelfOf = (ctx) => {
  const n = Math.min(5000, Number(ctx.params?.cards) || 0);
  if (!n) return SHELF;
  if (!MANY.has(n)) MANY.set(n, books(n));
  return MANY.get(n);
};
const saved = new Set(['book-2', 'book-5']);
const DEVICES = ['Garage camera', 'Hall thermostat', 'Kitchen speaker', 'Storeroom NAS', 'Garden light', 'Office printer']
  .map((name, i) => ({ id: `dev-${i + 1}`, name, room: ['Garage', 'Hall', 'Kitchen', 'Storeroom', 'Garden', 'Office'][i], photo: `./img/photo-${i + 1}.svg`, off: i === 4 }));
/** Twelve photos for the horizontal image strip: more than fit a wide screen, so its arrows page (0.48). */
const STRIP_PHOTOS = Array.from({ length: 12 }, (_, i) => ({ src: DEVICES[i % DEVICES.length].photo, alt: DEVICES[i % DEVICES.length].name }));
export const AUTHORS = ['Ada Brook', 'Ben Okafor', 'Clara Lind', 'Dev Malhotra', 'Eva Novak', 'Finn Moreau', 'Grace Ito', 'Hugo Sander']
  .map((name, i) => ({ id: `a-${i + 1}`, name, books: 3 + ((i * 5) % 11), photo: i === 6 ? null : `./img/photo-${(i % 6) + 1}.svg` }));

/* The thing's own page (a subpage, 0.32) with hero({ head: true }): the picture starts the content, the toolbar's title waits until it is scrolled
   away. The second thing has no picture: the toolbar keeps its title (the fallback). */
const DEVICE_PAGE = new Map([
  ...DEVICES,
  { id: 'no-picture', name: 'Hall thermostat', room: 'Hall', photo: null },
].map((d) => [d.id, d]));
export const deviceOf = (ctx) => DEVICE_PAGE.get(ctx.params?.id) || DEVICES[3];
export function viewDevice(ctx) {
  const d = deviceOf(ctx);
  const photos = DEVICES.filter((x) => x.photo).map((x) => ({ src: x.photo, alt: x.name }));
  const index = Math.max(0, DEVICES.findIndex((x) => x.id === d.id));
  const events = Array.from({ length: 14 }, (_, i) => ({
    id: `${d.id}-${i}`,
    what: ['Backup finished', 'Disk check passed', 'Firmware updated', 'Login from the LAN'][i % 4],
    when: `${i + 1} h ago`,
    by: ['system', 'admin', 'scheduler'][i % 3],
  }));
  return [
    hero({ head: true, bleed: true, image: d.photo, kicker: d.room, title: d.name, sub: 'Firmware 4.2',
      imageLabel: d.photo ? 'Show photos' : null, onImage: d.photo ? () => openImageViewer(photos, { index, label: d.name }) : undefined },
    tags(tag(d.room, { key: d.room }), d.photo ? badge('Online', { tone: 'ok' }) : badge('No picture', { tone: 'unknown' })),
    h('p', null, d.photo ? 'Backed up 2 hours ago' : 'Without a picture the toolbar keeps its title')),
    keyFigures({ label: 'Storage', lead: { value: '9.8 TB used', sub: 'of 16 TB in four bays' },
      items: [{ label: 'Free', value: '6.2 TB' }, { label: 'Uptime', value: '42 days' }] }),
    facts('Device', kv([['Room', d.room], ['Model', 'RS-4'], ['Firmware', '4.2'], ['Serial', 'RS4-23-0148'], ['Address', '10.0.4.18'], ['Since', '28.10.2026']])),
    section('Recent events', { count: events.length }, card({ flush: true }, list(events, (e) => metricRow({ title: e.what, sub: e.when, value: e.by, key: e.id })))),
    facts('Technical', kv([['Bays', '4 of 4'], ['Disks', '4 × 4 TB'], ['File system', 'btrfs'], ['Link', '1 Gbit/s'], ['Wake-on-LAN', 'on'], ['Time zone', 'Europe/Berlin']], { mono: true })),
    section('Log', {}, card({ flush: true }, list(events.slice(0, 6), (e) => metricRow({ title: e.what, sub: e.when, value: e.by, key: `log-${e.id}` })))),
  ];
}

const rating = (b) => (b.rating == null ? null : `${fmtNum(b.rating, 1)} / 5`);
/** the card of a book: badge = state on the picture, corner = rating, action = bookmark toggle */
export function bookCard(ctx, b, o = {}) {
  return mediaCard({
    image: o.src ?? b.cover, title: b.title, lines: [String(b.year)], key: b.id, onClick: () => ctx.app.open(b.id),
    badge: b.loan ? badge('On loan', { tone: 'warn' }) : null, corner: rating(b),
    action: o.action === false ? null : iconButton('bookmark', { label: `Bookmark ${b.title}`, pressed: saved.has(b.id),
      onToggle: (p) => { if (p) saved.add(b.id); else saved.delete(b.id); } }),
  });
}
export function mediaDetail(id, ctx) {
  const b = [...SHELF, ...(MANY.get(Number(ctx.params?.cards)) || [])].find((x) => x.id === id);
  if (!b) return null;
  return {
    title: b.title, sub: tags(tag(b.genre, { color: GENRE_COLOR[b.genre] }), b.loan ? badge('On loan', { tone: 'warn' }) : null),
    body: [
      keyFigures({ items: [{ label: 'Rating', value: rating(b) }, { label: 'Pages', value: fmtNum(b.pages, 0) }, { label: 'Year', value: String(b.year) }] }),
      facts('Book', kv([['Genre', b.genre], ['Bookmark', saved.has(b.id) ? 'yes' : 'no'], ['Cover', b.cover, 'tn-mono']])),
    ],
  };
}

/* ---- the grid under the wide table head (0.28: search field, filters in the line, layout switch grid/table): one head, two layouts of the same
   books; the table sorts itself, the grid follows its sort; the grid keeps its drawn cards by id across redraws ---- */
let shelfState = { q: '', f: {} };
let shelfView = 'grid';
const SHELF_COLUMNS = [
  { key: 'title', label: 'Title', mobile: 'title' },
  { key: 'year', label: 'Year', align: 'right', mobile: 'metric', firstDir: 'desc' },
  { key: 'rating', label: 'Rating', align: 'right', mobile: 'metric', render: (b) => rating(b) ?? '–' },
  { key: 'pages', label: 'Pages', align: 'right', mobile: 'metric', render: (b) => fmtNum(b.pages, 0) },
  { key: 'genre', label: 'Genre', mobile: 'tags', sortList: false, render: (b) => tag(b.genre, { color: GENRE_COLOR[b.genre] }) },
  { key: 'loan', label: 'Loan', mobile: 'tags', sortable: false, render: (b) => (b.loan ? badge('On loan', { tone: 'warn' }) : null) },
];
function shelfDemo(ctx) {
  const all = shelfOf(ctx);
  const get = (b, k) => (k === 'loan' ? b.loan : b[k]);
  const match = () => all.filter((b) => matchQuery(b.title, shelfState.q) && matchFilters(b, shelfState.f, get));
  let rows = match();
  const tbl = table({ columns: SHELF_COLUMNS, rows, rowKey: (b) => b.id, onRow: (b) => ctx.app.open(b.id), sort: { key: 'title', dir: 'asc' }, sortBar: false, empty: 'No book matches', caption: 'Books' });
  // the grid in the table's order: sorted once per sort choice, a filter keeps that order (sorting a thousand titles on every tap is the slow part)
  let sortedFor = '', sorted = all;
  const inOrder = () => {
    const st = tbl.getSort() || { key: 'title', dir: 'asc' }, k = `${st.key}-${st.dir}`;
    if (k !== sortedFor) { sorted = sortRows(all, (b) => b[st.key], st.dir); sortedFor = k; }
    const keep = new Set(rows);
    return { list: sorted.filter((b) => keep.has(b)), k };
  };
  const grid = () => { const { list, k } = inOrder(); return mediaGrid(list, (b) => bookCard(ctx, b), { id: `g-shelf-${all.length}-${k}`, key: (b) => b.id, label: 'Books', empty: 'No book matches' }); };
  const body = h('div', { class: 'g-mgrid-box' }, shelfView === 'grid' ? grid() : tbl);
  const draw = () => { if (shelfView === 'grid') body.replaceChildren(grid()); };
  let stale = false;
  tbl.addEventListener('tn-table-sort', draw);
  const head = tableHead({
    table: tbl, search: 'field', filtersShown: 'auto', placeholder: 'Search books', label: 'Books: search, filter, sort, layout', value: shelfState,
    filters: [
      { key: 'genre', label: 'Genre', options: GENRES.map((g) => ({ value: g, label: g })) },
      { key: 'loan', label: 'On loan', type: 'bool', check: 'Only on loan' },
    ],
    layout: { value: shelfView, options: [{ value: 'grid', icon: 'grid', label: 'Covers' }, { value: 'table', icon: 'list', label: 'Table' }],
      onChange: (v) => { shelfView = v; if (v === 'table' && stale) { tbl.update({ rows, resort: true }); stale = false; } body.replaceChildren(v === 'grid' ? grid() : tbl); } },
    count: () => (rows.length === all.length ? `${fmtNum(all.length, 0)} books` : `${fmtNum(rows.length, 0)} of ${fmtNum(all.length, 0)} books`),
    // the table off the page is brought up to date when it is shown (re-sorting a thousand hidden rows on every tap costs the grid its frame)
    onChange: (st) => { shelfState = { q: st.q, f: structuredClone(st.f) }; rows = match(); if (shelfView === 'table') tbl.update({ rows, resort: true }); else stale = true; draw(); head.refresh(); },
  });
  return card({ flush: true, className: 'g-shelf' }, head, body);
}

export function viewMedia(ctx) {
  const shelf = shelfOf(ctx);
  const rail = SHELF.slice(0, 16);
  return [
    // a row at page level: on a phone it reaches the screen edges (bleed); the pictures load when they come near the visible area
    mediaRail(rail, (b) => bookCard(ctx, b, { src: `${b.cover}?n=${b.id}` }), { title: 'New on the shelf', count: rail.length, onTitle: noop, go: 'view', bleed: true, className: 'g-rail-new' }),
    demo('mediaCard()', `mediaCard({ image: cover, title, lines: [year], key: id, onClick: () => app.open(id),
  badge: badge('On loan', { tone: 'warn' }),             // one mark on the picture, top left: a state
  corner: '4.5 / 5',                                      // one small value, bottom left
  action: iconButton('bookmark', { label: \`Bookmark \${title}\`, onToggle }) })   // one control, top right: it does not open the card
// ratio: '2:3' (default) | '16:9' | '1:1', round: true (1:1 as a circle); titleLines: 1 | 2 (default) | 3; go: 'view' = the link symbol`,
      h('div', { class: 'g-mstage' },
        state('normal', bookCard(ctx, SHELF[0], { action: false })),
        state('badge, corner, action', bookCard(ctx, SHELF[3])),
        state('action on (aria-pressed)', bookCard(ctx, SHELF[1])),
        state('selected (detail open)', mediaCard({ image: SHELF[4].cover, title: SHELF[4].title, lines: [String(SHELF[4].year)], onClick: noop, selected: true })),
        state('hover (forced)', forced(mediaCard({ image: SHELF[5].cover, title: 'Hover', lines: ['an overlay'], onClick: noop }), 'is-hover')),
        state('pressed (forced)', forced(mediaCard({ image: SHELF[6].cover, title: 'Pressed', lines: ['a stronger overlay'], onClick: noop }), 'is-pressed')),
        state('no picture', mediaCard({ title: 'A Book Without a Cover', lines: ['1987'], onClick: noop })),
        state('broken picture', mediaCard({ image: './manifest.webmanifest', title: 'The Cover That Did Not Load', lines: ['2003'], onClick: noop })),
        state('long title (2 lines, then …)', mediaCard({ image: SHELF[7].cover, title: 'The Complete and Unabridged Collected Letters of a Lighthouse Keeper', lines: ['1962', 'Collected letters'], onClick: noop })),
        state('go: \'view\'', mediaCard({ image: SHELF[8].cover, title: 'In the catalog', lines: ['opens another view'], go: 'view', onClick: noop })),
        state('display only', mediaCard({ image: SHELF[9].cover, title: 'Not clickable', lines: ['no onClick'] })))),
    demo('Ratios', `mediaCard({ ratio: '16:9', image: photo, title, lines })   // a still, an episode, a device
mediaCard({ ratio: '1:1', round: true, image: portrait, title: name })        // a person; MEDIA_RATIOS lists the three`,
      h('div', { class: 'g-mstage g-mstage-wide' },
        MEDIA_RATIOS.map((r) => state(`ratio '${r}'`, mediaCard({ ratio: r, image: r === '2:3' ? SHELF[10].cover : DEVICES[1].photo, title: `Ratio ${r}`, lines: [r === '2:3' ? 'cover' : r === '16:9' ? 'still' : 'logo'], onClick: noop }))),
        state('1:1 round', mediaCard({ ratio: '1:1', round: true, image: AUTHORS[0].photo, title: AUTHORS[0].name, lines: ['8 books'], onClick: noop })),
        state('1:1 round, no picture', mediaCard({ ratio: '1:1', round: true, title: AUTHORS[6].name, lines: ['11 books'], onClick: noop })))),
    demo('mediaGrid() under the table head', `const head = tableHead({ table: tbl, search: 'field', filtersShown: 'auto', filters, count, onChange: () => draw(),
  layout: { value: 'grid', options: [{ value: 'grid', icon: 'grid', label: 'Covers' }, { value: 'table', icon: 'list', label: 'Table' }], onChange: (v) => show(v) } });
card({ flush: true, bleed: true }, head, mediaGrid(rows, (b) => mediaCard({ … }), { id: 'books', key: (b) => b.id, label: 'Books' }))   // or the table
// columns of at least 150 px (16:9: 260; a phone 64 %: three covers at 390 px), min: 180 sets your own; arrow keys move between the cards
// never cut: 24 cards at first and per step while scrolling, load(offset) + more ask the board for the rest; id keeps them on a redraw`,
      shelfDemo(ctx)),
    demo('mediaGrid() states', null, h('div', { class: 'g-grid2' },
      section('16:9 cards', { count: DEVICES.length }, card({ flush: true }, mediaGrid(DEVICES, (d) => mediaCard({ ratio: '16:9', image: d.photo, title: d.name, lines: [d.room],
        badge: d.off ? badge('Offline', { tone: 'bad' }) : null, key: d.id, onClick: noop }), { label: 'Devices' }))),
      section('First page, the board loads the rest', {}, card({ flush: true }, mediaGrid(SHELF.slice(0, 4), (b) => bookCard(ctx, b, { action: false }),
        { id: 'g-mgrid-load', key: (b) => b.id, label: 'Loaded books', more: true, load: (offset) => Promise.resolve({ items: SHELF.slice(offset, offset + 4), more: offset + 4 < 12 }) }))),
      section('Empty', {}, card({ flush: true }, mediaGrid([], noop, { empty: 'No books on this shelf' }))))),
    demo('mediaRail()', `mediaRail(items, (x) => mediaCard({ … }), { title: 'Devices', count: items.length, onTitle: () => app.go('devices'), go: 'view' })
// one line that scrolls sideways; with a mouse it snaps to a card and two round arrows over its edges page through it (with a mouse they fade in
// while the row is hovered, on a touch screen they stay; gone when everything fits), on touch a flick coasts on like the page does vertically
// bleed: true at page level reaches the phone's screen edges; width: 180 sets the card width (default 150, 16:9: 260; a phone 64 %)`,
      mediaRail(DEVICES, (d) => mediaCard({ ratio: '16:9', image: d.photo, title: d.name, lines: [d.room], key: d.id, onClick: noop }),
        { title: 'Devices', count: DEVICES.length, onTitle: noop, className: 'g-rail-dev' }),
      mediaRail(AUTHORS, (a) => mediaCard({ ratio: '1:1', round: true, image: a.photo, title: a.name, lines: [`${a.books} books`], key: a.id, onClick: noop, titleLines: 1 }),
        { title: 'Authors', count: AUTHORS.length, label: 'Authors', width: 120 }),
      mediaRail(SHELF.slice(0, 3), (b) => bookCard(ctx, b, { action: false }), { title: 'Fits without scrolling' }),
      mediaRail([], noop, { title: 'Empty row', empty: 'Nothing here yet' })),
    demo('imageStrip()', `imageStrip(images, { label: 'Devices' })   // a row of thumbnails with the same two round arrows over its left and right edge
// a tap opens the viewer; on a phone without a fine pointer the finger scrolls the row (a flick coasts on) and the arrows are gone
imageStrip(images, { column: true })   // the image page: no arrows, the images large one under the other`,
      state('twelve photos: the arrows page through the row, a tap opens the viewer',
        imageStrip(STRIP_PHOTOS, { className: 'g-strip-long', label: 'Devices' }))),
    // the head of a thing's page at page level (in the page's stack, as a board puts it): on a phone the picture reaches the screen edges (bleed)
    stack(hero({ image: DEVICES[3].photo, kicker: 'Basement', title: DEVICES[3].name, sub: 'Four bays, 16 TB', imageLabel: 'Show photos', bleed: true,
      onImage: () => openImageViewer(DEVICES.map((d) => ({ src: d.photo, alt: d.name })), { index: 3, label: DEVICES[3].name }) },
    tags(tag('Storage', { key: 'storage' }), tag('Rack 2', { key: 'rack' }), badge('Online', { tone: 'ok' })),
    h('p', null, 'Backed up 2 hours ago'),
    toolbarRow(button('Back up now', { variant: 'primary', onClick: () => toast('Backup started') }), button('Web interface', { icon: 'external', onClick: noop })))),
    demo('hero()', `hero({ image: photo, kicker: 'Basement', title: 'Storeroom NAS', sub: 'Four bays, 16 TB', bleed: true,
  onImage: () => openImageViewer(photos, { label: 'Storeroom NAS' }), imageLabel: 'Show photos' },
  tags(tag('Storage', { key: 'storage' }), badge('Online', { tone: 'ok' })),     // chips under the title
  h('p', null, 'Backed up 2 hours ago'),                                          // one line of text
  toolbarRow(button('Back up now', { variant: 'primary' }), button('Web interface', { icon: 'external' })))
// the head of a thing's page: its picture across the full width (no card frame; bleed: true edge to edge on a phone), the title on the picture;
// below 600 px the rest goes under the picture, wider it lies on the picture's veil. Only a tap on the picture calls onImage.
hero({ head: true, bleed: true, image: photo, title: 'Storeroom NAS', … }, tags(…))   // the page's head: the picture starts under the toolbar
hero({ image: photo, kicker: 'Recommended', title: 'Kitchen speaker', go: 'sub', onImage: () => app.go('device', { params: { id: 'dev-3' } }) },
  h('p', null, 'Because you use the storeroom NAS'), toolbarRow(button('Device page', { go: 'sub' })))   // the picture leads to the thing's page`,
      h('div', { class: 'g-grid2' },
        state('title only, no picture', hero({ title: 'Hall thermostat' })),
        state('long title, broken picture', hero({ image: './manifest.webmanifest', kicker: 'Garden', title: 'The outdoor lighting controller beside the north gate of the garden', onImage: noop, imageLabel: 'Show photos' },
          tags(badge('Offline', { tone: 'bad' })))),
        state("teaser: the picture leads to the page (go: 'sub')", hero({ image: DEVICES[2].photo, kicker: 'Recommended', title: DEVICES[2].name, go: 'sub', imageLabel: 'Open device page', onImage: () => ctx.app.go('device', { params: { id: DEVICES[2].id } }) },
          h('p', null, 'Because you use the storeroom NAS'),
          toolbarRow(button('Device page', { variant: 'primary', go: 'sub', onClick: () => ctx.app.go('device', { params: { id: DEVICES[2].id } }) }))))),
      toolbarRow(
        button('Device page with a picture', { go: 'sub', className: 'g-hero-page-link', onClick: () => ctx.app.go('device', { params: { id: DEVICES[3].id } }) }),
        button('Device page without a picture', { go: 'sub', className: 'g-hero-page-link-empty', onClick: () => ctx.app.go('device', { params: { id: 'no-picture' } }) }))),
  ];
}
