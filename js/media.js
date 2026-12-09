// @ts-check
// tarn · media: things with a picture (a book, a film, a device, a person). mediaCard() is one thing upright – the picture in a fixed aspect
// ratio, the title and a few lines below it; mediaGrid() lays cards out as a grid that grows while the reader scrolls (growList's engine);
// mediaRail() is a titled row of cards that scrolls sideways (snap and two round arrow buttons over its edges with a mouse; on touch no snap, a flick coasts on); hero() is
// the head of a thing's page (its wide picture with the title on it, 0.42). The bookkeeping lives in media-data.js.
import './locales/shell.js';   // shell texts
import { h, cls, tokenMs } from './dom.js';
import { t } from './i18n.js';
import { goMark, goOf, iconButton } from './primitives.js';
import { section, empty } from './components.js';
import { growInto } from './growlist.js';
import { MEDIA_STEP, mediaRatio, mediaImage, gridColumns, gridMove, railTarget, railEnds } from './media-data.js';

export { MEDIA_RATIOS } from './media-data.js';

/** @typedef {import('./dom.js').Child} Child */
/** @typedef {import('./primitives.js').Go} Go */
/** @typedef {import('./media-data.js').MediaRatio} MediaRatio */
/**
 * @typedef {{ image?: string | { src?: string | null, alt?: string | null } | null, ratio?: MediaRatio, round?: boolean, title?: Child,
 *   lines?: Array<Child | null | undefined | false>, badge?: Child, corner?: Child, action?: Child, onClick?: (e: MouseEvent) => void, go?: Go,
 *   key?: string | number, selected?: boolean, label?: string, titleLines?: 1 | 2 | 3, className?: string }} MediaCardOptions
 * image: a URL or { src, alt } (alt: what the picture shows, data; default '' because the title says it); none or a broken one leaves the calm
 * surface with the title on it. ratio: '2:3' (cover, default), '16:9' (still, episode), '1:1' (portrait, logo); round: a 1:1 picture as a circle.
 * lines: the rows under the title (a year, a reason), one line each. badge: one mark on the picture, top left (a state: badge(text, { tone }));
 * corner: one small value on the picture, bottom left (a rating, a count). action: one control on the picture, top right (a toggle:
 * iconButton(…, { onToggle })) – it does not open the card. onClick: the whole card is the button; go: 'view' – it leads into another view.
 */
/**
 * @template T
 * @typedef {{ min?: number, key?: (item: T) => unknown, id?: string, load?: (offset: number) => Promise<T[] | { items: T[], more?: boolean }>,
 *   more?: boolean, step?: number, empty?: string, label?: string, className?: string }} MediaGridOptions
 * min: the smallest card width in px on a wide screen (default 150, 260 for 16:9 cards; a phone takes 64 % of it, so a cover grid has three
 * columns at 390 px); the columns share the rest. key, id, load, more, empty: as growList() – id keeps the drawn cards across redraws (the
 * scroll position stays). step: cards drawn at first and per step (default MEDIA_STEP, 60). label: the grid's name for screen readers.
 */
/**
 * @template T
 * @typedef {{ title?: Child, count?: number | string | null, info?: Child, onTitle?: (e: MouseEvent) => void, go?: Go, label?: string,
 *   width?: number, bleed?: boolean, empty?: string, className?: string }} MediaRailOptions
 * title, count, info: the heading as in section(). onTitle: the title is a button (all of the row's things, e.g. a catalog); go: 'view' when it
 * leads into another view. label: the row's name for screen readers and its arrow buttons (default: the title when it is text). width: the card
 * width in px on a wide screen (default 150, 260 for 16:9; a phone takes 64 %). bleed: at page level on a phone the row reaches the screen edges.
 */

/** The text of a title for the placeholder surface (a node is not drawn twice). @param {Child} title @returns {string} */
const plain = (title) => (typeof title === 'string' || typeof title === 'number' ? String(title) : title instanceof Node ? title.textContent || '' : '');

/**
 * One thing upright: the picture in a fixed aspect ratio (it never jumps while it loads), the title below (up to `titleLines` lines, default 2,
 * then "…"), then the board's lines. On the picture at most a badge (top left), a corner value (bottom left) and one action (top right). The
 * whole card is the button; no chevron (a picture says that it opens), the link symbol after the title with go: 'view'.
 * mediaCard({ image, ratio, title, lines: [year], badge: badge('Loading', { tone: 'info' }), corner, action, onClick, key })
 * @param {MediaCardOptions} [o]
 * @returns {HTMLElement}
 */
export function mediaCard({ image, ratio, round, title, lines = [], badge, corner, action, onClick, go, key, selected, label, titleLines = 2, className } = {}) {
  const r = mediaRatio(ratio);
  const pic = mediaImage(image);
  const media = h('span', { class: 'tn-mcard-media' });
  /* the calm surface with the title, only for a card without a picture (or once its picture failed): not drawn for every card */
  const empty = () => { media.classList.add('is-empty'); media.prepend(h('span', { class: 'tn-mcard-ph tn-clamp tn-clamp-4', 'aria-hidden': 'true' }, plain(title))); };
  if (pic) {
    const img = h('img', { class: 'tn-mcard-img', src: pic.src, alt: pic.alt, loading: 'lazy', decoding: 'async', draggable: 'false' });
    img.addEventListener('error', () => { img.hidden = true; empty(); }, { once: true });
    media.append(img);
  } else empty();
  if (badge != null && badge !== false) media.append(h('span', { class: 'tn-mcard-badge' }, badge));
  if (corner != null && corner !== false && corner !== '') media.append(h('span', { class: 'tn-mcard-corner' }, corner));
  const tag = onClick ? 'button' : 'div';
  const body = h(tag, {
    class: cls('tn-mcard-body', onClick && 'tn-mcard-btn', selected && 'is-selected'), type: onClick ? 'button' : null, onclick: onClick || null,
    'data-key': key ?? null, 'aria-label': label || null, 'aria-current': selected ? 'true' : null,
    'data-go': onClick ? goOf(go) : null,
  },
  media,
  h('span', { class: 'tn-mcard-cap' },
    h('span', { class: cls('tn-mcard-title', titleLines === 1 ? 'tn-ellipsis' : 'tn-clamp', titleLines === 3 && 'tn-clamp-3') }, title),
    lines.filter((l) => l != null && l !== false && l !== '').map((l) => h('span', { class: 'tn-mcard-line tn-ellipsis' }, l))),
  onClick && go === 'view' ? goMark('view') : null);
  return h('div', { class: cls('tn-mcard', round && r === '1:1' && 'tn-mcard-round', className), 'data-ratio': r },
    body, action ? h('span', { class: 'tn-mcard-action' }, action) : null);
}

/**
 * @typedef {{ image?: string | { src?: string | null, alt?: string | null } | null, title: Child, kicker?: Child, sub?: Child,
 *   onImage?: (e: MouseEvent) => void, imageLabel?: string, bleed?: boolean, head?: boolean, go?: 'sub', className?: string }} HeroOptions
 * image: the thing's wide picture (a backdrop, a photo of a place) as a URL or { src, alt }; none or a broken one leaves the calm surface.
 * title: the thing's name (the page's heading, h2), kicker: one short line above it (the parent thing: a series above its season), sub: one
 * line below it (an original title, a place). onImage: a tap on the picture – and only on the picture, never on its text – opens it (the board's
 * image viewer); imageLabel names that button (required with onImage, e.g. “Show images”). bleed: at page level on a phone the picture reaches
 * the screen edges (as card({ bleed })). head: the hero is the head of its page (the first block of the view's content): on a phone the picture
 * starts at the screen's top edge under the transparent toolbar, wider the toolbar hides its title while the picture is in view; without a picture
 * (or a broken one) nothing changes and the toolbar keeps its title (docs/shell.md “A hero as the page head”). go: 'sub' with onImage makes the
 * picture lead to the thing's page (a teaser on an overview) instead of opening its images; it then shows the pointer, not the zoom cursor.
 */

/**
 * The head of a thing's page (0.42): its picture across the full width without a card frame, the title on the picture's lower edge (on the
 * media veil, always light text), the rest – chips, a reason, the page's actions – below the picture on a phone and on the picture's veil
 * where the hero is at least 600 px wide. A tap on the picture alone opens it (onImage); title, text, chips and buttons keep their own
 * meaning. hero({ image, title, sub, onImage, imageLabel, bleed: true }, tags(…), toolbarRow(…))
 * head: true makes the hero the head of its page (the shell marks the app while it starts the content with a visible picture).
 * go: 'sub' with onImage turns the picture into a teaser: a tap leads to the thing's page (the pointer replaces the zoom cursor), the images
 * of the thing open elsewhere. A button with the same target in kids names that page.
 * @param {HeroOptions} o
 * @param {...Child} kids what follows the title: chips (tags()), one line of text, the actions (toolbarRow())
 * @returns {HTMLElement}
 */
export function hero({ image, title, kicker, sub, onImage, imageLabel, bleed, head, go, className }, ...kids) {
  const pic = mediaImage(image);
  const media = h(onImage ? 'button' : 'div', {
    class: cls('tn-hero-media', onImage && 'tn-hero-btn'), type: onImage ? 'button' : null, onclick: onImage || null,
    'aria-label': onImage ? (imageLabel || plain(title) || null) : null, 'aria-hidden': onImage ? null : 'true',
    'data-go': onImage && go === 'sub' ? 'sub' : null,
  });
  /** @type {HTMLElement | null} */
  let root = null;
  if (pic) {
    const img = h('img', { class: 'tn-hero-img', src: pic.src, alt: onImage ? '' : pic.alt, decoding: 'async', draggable: 'false' });
    /* a broken picture leaves the calm surface (as the card does) and tells the shell: a hero as the page head falls back to the normal toolbar */
    img.addEventListener('error', () => {
      img.hidden = true; media.classList.add('is-empty'); root?.classList.add('is-empty');
      root?.dispatchEvent(new CustomEvent('tn-hero', { bubbles: true }));
    }, { once: true });
    media.append(img);
  }
  const body = kids.flat(Infinity).filter((k) => k != null && k !== false && k !== '');
  root = h('section', { class: cls('tn-hero', bleed && 'tn-hero-bleed', head && 'tn-hero-page', !pic && 'is-empty', className) },
    h('div', { class: 'tn-hero-in' },
      media,
      h('div', { class: 'tn-hero-text' },
        h('div', { class: 'tn-hero-head' },
          kicker != null && kicker !== '' ? h('span', { class: 'tn-hero-kicker' }, kicker) : null,
          h('h2', { class: 'tn-hero-title' }, title),
          sub != null && sub !== '' ? h('span', { class: 'tn-hero-sub' }, sub) : null),
        body.length ? h('div', { class: 'tn-hero-body' }, body) : null)));
  return root;
}

/** How far ahead of the visible part of a rail its pictures load: half its width on each side (IntersectionObserver rootMargin). */
const RAIL_AHEAD = '0px 50% 0px 50%';
/**
 * Pictures of a rail load when they come near the visible part of the rail, not only near the viewport: the browser's own lazy loading looks
 * about two screens ahead and would fetch a whole row of posters at once. The source waits in data-src until the card is within RAIL_AHEAD of
 * the rail's box; the browser's lazy loading still holds it back while the rail itself is far below the viewport.
 * @param {HTMLElement} track
 */
function lazyAlong(track) {
  if (typeof IntersectionObserver !== 'function') return;
  const imgs = /** @type {HTMLImageElement[]} */ ([...track.querySelectorAll(':scope > .tn-mcard .tn-mcard-img')]);
  if (!imgs.length) return;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const img = /** @type {HTMLImageElement} */ (e.target);
      if (img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; }
      io.unobserve(img);
    }
  }, { root: track, rootMargin: RAIL_AHEAD });
  for (const img of imgs) {
    const src = img.getAttribute('src');
    if (!src) continue;
    img.dataset.src = src;
    img.removeAttribute('src');
    io.observe(img);
  }
}

/** The clickable card bodies directly in a grid or rail, in order. @param {Element} box */
const bodies = (box) => /** @type {HTMLElement[]} */ ([...box.querySelectorAll(':scope > .tn-mcard > .tn-mcard-btn')]);
/** Focus a card body and bring it into view (the nearest edge, no jump). @param {HTMLElement} el */
const focusCard = (el) => { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };

/**
 * A grid of cards that is never cut: it draws `step` cards at first and the next ones while the reader scrolls, and asks the board for more by
 * itself (`load`, `more`) – growList() for pictures. Columns of at least `min` px share the width; the arrow keys move between the cards (Up and
 * Down by a row), Home and End to the first and last drawn card. Put it under the same head as a table: card({ flush: true, bleed: true },
 * tableHead({ sort, filters, count }), mediaGrid(items, (x) => mediaCard({ … }), { id: 'books' })).
 * @template T
 * @param {T[]} items cards known now (all, or the first page when `load` delivers the rest)
 * @param {(item: T, index: number) => HTMLElement} card usually mediaCard()
 * @param {MediaGridOptions<T>} [o]
 * @returns {HTMLElement}
 */
export function mediaGrid(items, card, o = {}) {
  const { min, label, className, step = MEDIA_STEP } = o;
  const box = () => {
    const el = h('div', { class: cls('tn-mgrid', className), role: 'list', 'aria-label': label || null, style: min ? { '--tn-mgrid-min': `${min}px` } : null });
    el.addEventListener('keydown', (e) => {
      const list = bodies(el), i = list.indexOf(/** @type {HTMLElement} */ (document.activeElement));
      if (i < 0) return;
      const tops = list.slice(0, 24).map((b) => b.getBoundingClientRect().top);
      const to = gridMove(i, e.key, gridColumns(tops), list.length);
      if (to == null) return;
      e.preventDefault();
      focusCard(list[to]);
    });
    return el;
  };
  /* the grid takes its default column width from the ratio of its first card (a 16:9 grid has wider columns) */
  /** @type {HTMLElement | null} */ let grid = null;
  const draw = (/** @type {T} */ it, /** @type {number} */ i) => {
    const el = card(it, i);
    if (grid && !grid.dataset.ratio && el.dataset.ratio) grid.dataset.ratio = el.dataset.ratio;
    return el;
  };
  return growInto(() => (grid = box()), items, draw, { ...o, step });
}

/**
 * A titled row of cards that scrolls sideways: with a mouse it snaps to a card (on touch a flick coasts on), two round arrow buttons over its left
 * and right edge page through it (vertically on the first card's picture; faded in while the row is hovered or focused, always on a touch screen,
 * hidden when everything fits, disabled and invisible at an end), Left/Right/Home/End move the focus. It never scrolls vertically, and a vertical
 * swipe on it scrolls the page. The pictures load when they come near the visible area. All its cards are drawn (a row is a short list).
 * mediaRail(items, (x) => mediaCard({ … }), { title: 'New', count: items.length, onTitle: () => app.go('catalog'), go: 'view' })
 * @template T
 * @param {T[]} items
 * @param {(item: T, index: number) => HTMLElement} card usually mediaCard()
 * @param {MediaRailOptions<T>} [o]
 * @returns {HTMLElement}
 */
export function mediaRail(items, card, o = {}) {
  const { title, count, info, onTitle, go, width, bleed, className } = o;
  const name = o.label || plain(title) || t('media.rail');
  const list = items || [];
  if (!list.length) {
    return section(title, { count, info, onTitle, go, className: cls('tn-mrail', className) }, empty({ title: o.empty ?? t('common.noEntries'), compact: true }));
  }
  const track = h('div', { class: 'tn-mrail-track', role: 'list', 'aria-label': name, style: width ? { '--tn-mrail-w': `${width}px` } : null },
    list.map((it, i) => { const el = card(it, i); el.setAttribute('role', 'listitem'); return el; }));
  const first = /** @type {HTMLElement | undefined} */ (track.firstElementChild);
  if (first?.dataset.ratio) track.dataset.ratio = first.dataset.ratio;   // the default card width follows the ratio of the cards
  /** @param {1 | -1} dir */
  const page = (dir) => {
    const pad = parseFloat(getComputedStyle(track).scrollPaddingLeft) || 0;
    const starts = /** @type {HTMLElement[]} */ ([...track.children]).map((c) => c.offsetLeft);
    const left = railTarget({ left: track.scrollLeft, width: track.clientWidth, max: track.scrollWidth - track.clientWidth, pad, starts }, dir);
    track.scrollTo({ left, behavior: tokenMs('--tn-t-open') > 0 ? 'smooth' : 'instant' });
  };
  const prev = iconButton('chevron-left', { label: t('media.prev', { name }), onClick: () => page(-1), className: 'tn-rail-arrow tn-rail-prev' });
  const next = iconButton('chevron-right', { label: t('media.next', { name }), onClick: () => page(1), className: 'tn-rail-arrow tn-rail-next' });
  const body = h('div', { class: 'tn-mrail-body' }, prev, next, track);
  /* the arrows fade in while a mouse or pen is over the row (a touch screen always shows them); a class of our own instead of :hover, so a tap on
     touch never lights the row and a browser that reports no hover capability still reveals them on a pointer */
  body.addEventListener('pointerenter', (e) => { if (/** @type {PointerEvent} */ (e).pointerType !== 'touch') body.classList.add('is-hover'); });
  body.addEventListener('pointerleave', () => body.classList.remove('is-hover'));
  /* the arrows stand on the middle of the first card's picture: measured against the row's box, as a px variable it may not know (50 % fallback) */
  const place = () => {
    const pic = track.querySelector('.tn-mcard-media');
    const m = pic && pic.getBoundingClientRect(), b = body.getBoundingClientRect();
    if (!m || m.height < 2 || b.height < 2) return;
    const y = `${Math.round((m.top + m.height / 2 - b.top) * 10) / 10}px`;
    if (body.style.getPropertyValue('--tn-rail-arrow-y') !== y) body.style.setProperty('--tn-rail-arrow-y', y);
  };
  const sync = () => {
    const e = railEnds(track.scrollLeft, track.clientWidth, track.scrollWidth);
    const lost = (e.start && document.activeElement === prev) || (e.end && document.activeElement === next);
    prev.disabled = e.start; next.disabled = e.end;   // disabled and invisible (css/components.css) at an end
    if (lost && !(e.start && e.end)) (e.start ? next : prev).focus({ preventScroll: true });   // the focus stays on the arrow that still works
    place();
  };
  lazyAlong(track);
  /* the row keeps its place when the page it stands on is taken out and put back (0.37, FUN-239): a subpage replaces the view's node, Back shows the
     same node again – a detached scroller starts again at 0. The place is remembered while the row is shown and set again when its box returns. */
  let kept = 0;
  track.addEventListener('scroll', () => { if (track.isConnected && track.clientWidth > 0) kept = track.scrollLeft; sync(); }, { passive: true });
  const back = () => { if (kept > 0 && track.isConnected && track.clientWidth > 0 && Math.abs(track.scrollLeft - kept) > 1) track.scrollLeft = kept; sync(); };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(back).observe(track);
  sync();
  track.addEventListener('keydown', (e) => {
    const cards = bodies(track), i = cards.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (i < 0) return;
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? cards.length - 1 : null;
    if (to == null || to < 0 || to >= cards.length) return;
    e.preventDefault();
    focusCard(cards[to]);
  });
  return section(title, { count, info, onTitle, go, className: cls('tn-mrail', bleed && 'tn-mrail-bleed', className) }, body);
}
