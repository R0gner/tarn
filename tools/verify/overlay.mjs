// tarn · verify check "overlay": menus, toasts, tooltips, sheets and panels are on top.
// For each scenario an overlay is opened with real input (tap or click, hover, long press), then checked:
//   overlay-missing  overlay does not appear
//   overlay-top      elementFromPoint at the centre does not hit the overlay (it lies underneath)
//   overlay-inert    overlay is inert (ancestor [inert] or outside an open modal dialog)
//   overlay-focus    focus does not move into the overlay (menus, modal sheets; the inspector is not modal,
//                    there the focus deliberately stays in the list)
//   overlay-behaviour  behaviour cases (assert): a menu does not close on a height change (address bar) but on a
//                    width change; Esc closes the menu inside a sheet first; a tooltip stays on touch after
//                    release and closes by tapping elsewhere; data card appears (mouse/touch); hint only
//                    on truncated text
//   overlay-anchor   an anchored dropdown (menu, info, filter popover, combobox, board switcher, source pop-up, global search) lies in the
//                    layout area of its trigger and hangs on it (0.48): at the trigger's left edge when that side has room, else at its right edge,
//                    else pushed into the area; never over the sidebar. Wider than its area, it stays in the viewport
//   overlay-shift    a scenario marked `steady` (its control does not change what the view contains: a menu, a range choice) moved or
//                    resized a block of the view: the boxes of the view's blocks are recorded every frame and on every DOM change from
//                    before the first click until the assert is done
//   overlay-scroll   a scenario marked `locks` (its overlay takes input: menu, filter popover, combobox list, board switcher, info popover,
//                    the toolbar's source list and the global search pop-up, 0.48)
//                    scrolled the page behind it (0.46): a wheel outside on a desktop size, a swipe outside on a phone where the overlay is a
//                    bottom sheet (a dropdown or popover closes on the first touch outside), and the overlay left its anchor
import fs from 'node:fs';
import path from 'node:path';
import { emulate, evaluate, sleep } from '../lib/cdp.mjs';
import { load, settle, injectCss } from './geometry.mjs';
import { PAGES, parseSize } from './targets.mjs';

export const OVERLAY_SIZES = ['phone', 'tablet-s', 'desktop'];
export const kitModule = (url) => `import(new URL(${JSON.stringify(url)}, location.href).href)`;
const MOD = kitModule('../js/tarn.js');
/* The browser's own Back (Alt+Left goes through the browser like the Android back button): unlike history.back() it skips the entries Chrome's
   history-manipulation intervention marks (added without a user activation), so the deep-link and view scenarios see what a user sees. */
export const browserBack = async (io) => {
  for (const type of ['rawKeyDown', 'keyUp']) await io.page.send('Input.dispatchKeyEvent', { type, modifiers: 1, key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37, nativeVirtualKeyCode: 37 });
  await sleep(150);
};

/* A finger on a touch screen whose events carry the times they would have had on a calm host. The kit reads a gesture's speed from the events'
   own `timeStamp` (a flick, a double tap), so events stamped with the moment this process happens to send them make a gesture slow just because
   the host is loaded. Chrome takes the CDP `timestamp` as the event's `timeStamp`: `down` and `move` carry the planned times (the real pause
   still runs between the sends, so the page sees them arrive in order), `up` the planned end – except `held`: a finger that rested until it was
   lifted is slow, and only the real time says so. */
export function finger(page, { id = 0, now = () => Date.now() / 1000 } = {}) {
  const send = (type, x, y, at) => page.send('Input.dispatchTouchEvent', {
    type, timestamp: at, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(x), y: Math.round(y), id }],
  });
  let t0 = 0, planned = 0;   // when the touch went down (s), and how many ms the gesture has moved since
  return {
    async down(x, y) { t0 = now(); planned = 0; await send('touchStart', x, y, t0); },
    async move(x, y, afterMs = 0) { if (afterMs) await sleep(afterMs); planned += afterMs; await send('touchMove', x, y, t0 + planned / 1000); },
    async up(x, y, { held = false, afterMs = 0 } = {}) {
      if (afterMs) await sleep(afterMs);
      planned += afterMs;
      await send('touchEnd', x, y, held ? now() : t0 + planned / 1000);
    },
  };
}

/* ratingField: the point a fraction f along the stars of the field `sel` (scrolled into view), in input coordinates, and the stars' width (0.33) */
const RATING_AT = (sel, f) => `(() => { const s = document.querySelector('${sel} .tn-rating-stars'); s.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = s.getBoundingClientRect(), vv = window.visualViewport;
  return { x: (r.left + r.width * ${f} - vv.offsetLeft) * vv.scale, y: (r.top + r.height / 2 - vv.offsetTop) * vv.scale, w: r.width * vv.scale }; })()`;

/* global search: the state of the shown search (the toolbar's pop-up) */
const GS_STATE = `(() => { const i = document.querySelector('.tn-gs-field input'), p = document.querySelector('.tn-gs-pop'); const o = p ? [...p.querySelectorAll('[role=option]')] : [];
  return { focus: document.activeElement === i, expanded: i.getAttribute('aria-expanded') === 'true', pop: !!p, opts: o.length,
    groups: p ? [...p.querySelectorAll('.tn-gs-group')].map((g) => g.getAttribute('aria-label') || '') : [],
    active: o.findIndex((x) => x.classList.contains('is-active')), desc: !!i.getAttribute('aria-activedescendant') && i.getAttribute('aria-activedescendant') === (o.find((x) => x.classList.contains('is-active'))?.id) }; })()`;
/* set the field's text as typing does (an input event) */
const GS_TYPE = (v) => `(() => { const i = document.querySelector('dialog.tn-gs-full[open] input') || document.querySelector('.tn-gs-field input'); i.focus(); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`;

/* 0.40 Back scenarios: the shown detail (inspector or detail sheet), a link inside it, a tap where an element is after scrolling it into its box */
const DETAIL_OPEN = 'dialog.tn-sheet[open], .tn-inspector:not([hidden])';
const DETAIL_SCOPE = ['dialog.tn-sheet[open][data-kind="detail"]', '.tn-inspector:not([hidden])'];
const DETAIL_LINK = (id) => DETAIL_SCOPE.map((s) => `${s} a[href="#/jobs/${id}"]`).join(', ');
const DETAIL_JS = `(() => { const d = [...document.querySelectorAll(${JSON.stringify(DETAIL_SCOPE.join(', '))})].filter((e) => e.checkVisibility()).pop(); if (!d) return null;
  const b = d.querySelector('.tn-sheet-body, .tn-inspector-body'), bk = d.querySelector('.tn-sheet-back');
  return { title: d.querySelector('.tn-sheet-title').textContent, top: Math.round(b.scrollTop), back: !!bk && bk.checkVisibility() }; })()`;
const TAP_IN_BOX = (sel) => `(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => e.checkVisibility()); el.scrollIntoView({ block: 'center', behavior: 'instant' });
  const box = el.closest('.tn-sheet-body, .tn-inspector-body'); const b = el.getBoundingClientRect(), vv = window.visualViewport;
  return { x: (b.left + b.width / 2 - vv.offsetLeft) * vv.scale, y: (b.top + b.height / 2 - vv.offsetTop) * vv.scale, top: box ? Math.round(box.scrollTop) : 0 }; })()`;

/* mediaRail demo rows: the grids above them grow when their end comes near (draw, load) and push the row down. Scroll the row back until its top
   has not moved for two animation frames (it has come to rest) and its centre lies inside the viewport, for at most 5 s. Judged per frame instead of
   four fixed 200 ms tries: under load the row was still being pushed after the last try, ended up off screen, and the top check measured the grid
   above. When the time is up it goes on as before, so a real fault still shows as a finding. Resolves true at rest, false otherwise. */
const RAIL_AT_REST = (sel) => `new Promise((resolve) => {
  const t0 = performance.now(); let prev = null, same = 0;
  const tick = () => {
    const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return resolve(false);
    const b = el.getBoundingClientRect(), mid = b.top + b.height / 2;
    const inView = mid >= 0 && mid <= innerHeight;
    const still = prev != null && Math.abs(b.top - prev) < 1;
    same = still ? same + 1 : 0; prev = b.top;
    if (still && same >= 2 && inView) return resolve(true);
    if (performance.now() - t0 >= 5000) return resolve(false);
    if (!still || !inView) el.scrollIntoView({ block: 'center', behavior: 'instant' });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})`;

/* A scroller's position once it has come to rest, judged per animation frame instead of by the wall clock: a loaded renderer can go longer than
   150 ms without a frame, so a fixed pause reads "unchanged" while the coast is still running. Resolves with the value of `expr` (a scroll
   position) once it is > 0 and has not changed for at least 8 frames and 150 ms; without frames no rest passes. At most after `max` ms it
   resolves with the value as it stands, so a real fault still shows as a finding. */
const SCROLL_AT_REST = (expr, max) => `new Promise((resolve) => {
  const t0 = performance.now(); let prev = null, same = 0, last = 0;
  const tick = () => {
    const x = ${expr}; const now = performance.now();
    const still = prev != null && Math.abs(x - prev) < 1;
    if (still) same += 1; else same = 0;
    if (!still) last = now;
    prev = x;
    if (x > 0 && still && same >= 8 && now - last >= 150) return resolve(x);
    if (now - t0 >= ${max}) return resolve(x);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})`;

/* Scenarios: page, hash, open(io) opens the overlay, overlay = selector of the expected overlay, focus = check focus. */
export const SCENARIOS = [
  { id: 'menu', page: 'gallery', hash: 'feedback', overlay: '.tn-menu', focus: true, locks: true, locksTouch: true, anchored: true,
    open: (io) => io.press('button[aria-label="Actions"]') },
  { id: 'menu-left', page: 'gallery', hash: 'feedback', overlay: '.tn-menu', focus: true, anchored: true,
    // 0.48: a menu on a text button at the left edge of the content – wider than the button, it begins at the button's left edge and stays in the
    // main column instead of running over the sidebar (found by: board)
    open: (io) => io.press('.g-menu-left') },
  { id: 'toast', page: 'gallery', hash: 'feedback', overlay: '.tn-toast:last-child',
    open: (io) => io.press('.tn-btn', 'with action') },
  { id: 'tooltip', page: 'gallery', hash: 'controls', overlay: '.tn-tooltip:not([hidden])',
    open: (io) => io.hint('button[aria-label="Info"]') },
  { id: 'sidebar', page: 'board', hash: 'overview', overlay: '.tn-sidebar', when: (sz) => sz.w < 1000,
    open: (io) => io.press('.tn-sb-toggle') },
  { id: 'drawer-current', page: 'board', hash: 'overview', overlay: '.tn-sidebar', when: (sz) => sz.w < 1000,
    open: (io) => io.press('.tn-sb-toggle'),
    // a tap on the entry of the view already shown closes the drawer too (the hash does not change)
    assert: async (io) => {
      await io.press('.tn-nav-item[aria-current="page"]');
      const shut = await io.until(`document.querySelector('.tn-app').dataset.drawer !== 'open'`, 500);
      return shut ? [] : ['a tap on the current entry leaves the drawer open'];
    } },
  { id: 'timeline-pan', page: 'gallery', hash: 'charts', overlay: '.tn-tl-scroll', focus: false, when: (sz) => sz.mobile,
    open: (io) => io.eval(`(() => { document.querySelector('.tn-tl-scroll').scrollIntoView({ block: 'center', behavior: 'instant' }); return null; })()`),
    // a vertical swipe that starts on the timeline scrolls the page, never the timeline; a horizontal swipe on a wide timeline scrolls it sideways
    assert: async (io) => {
      const left = [];
      const drag = async (x, y, dx, dy) => {
        const tp = (type, px, py) => io.page.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y: py, id: 0 }] });
        await tp('touchStart', x, y); await sleep(30);
        for (let i = 1; i <= 10; i++) { await tp('touchMove', x + (dx * i) / 10, y + (dy * i) / 10); await sleep(16); }
        await tp('touchEnd', x + dx, y + dy); await sleep(250);
      };
      // room below the timeline (the gallery may end right after it): the finger moves up, the page must scroll down. A timeline that can scroll
      // a few px down takes the whole gesture (scroll latching), which is the fault on the phone
      const at = await io.eval(`(() => { const sp = document.createElement('div'); sp.style.height = '1200px'; sp.setAttribute('data-verify-ignore', ''); document.querySelector('.tn-content').append(sp);
        const r = document.querySelector('.tn-tl-scroll').getBoundingClientRect(); return { x: Math.round(r.left + r.width * 0.6), y: Math.round(r.top + r.height / 2), sy: scrollY }; })()`);
      await drag(at.x, at.y, 0, -160);
      const v = await io.eval(`({ sy: scrollY, top: document.querySelector('.tn-tl-scroll').scrollTop })`);
      if (v.top !== 0) left.push(`a vertical swipe scrolls the timeline by ${v.top} px`);
      if (v.sy <= at.sy) left.push(`a vertical swipe on the timeline does not scroll the page (${at.sy} → ${v.sy})`);
      await io.eval(`(() => { document.querySelector('.tn-tl-grid').style.minWidth = '900px'; document.querySelector('.tn-tl-scroll').scrollIntoView({ block: 'center', behavior: 'instant' }); return true; })()`);
      const at2 = await io.eval(`(() => { const r = document.querySelector('.tn-tl-scroll').getBoundingClientRect(); return { x: Math.round(r.left + r.width * 0.8), y: Math.round(r.top + r.height / 2) }; })()`);
      await drag(at2.x, at2.y, -160, 0);
      if (!((await io.eval(`document.querySelector('.tn-tl-scroll').scrollLeft`)) > 0)) left.push('a horizontal swipe does not scroll a wide timeline sideways');
      return left;
    } },
  { id: 'segmented-swipe', page: 'gallery', hash: 'controls', overlay: '.g-swipe .tn-segpane', focus: false, when: (sz) => sz.mobile,
    open: (io) => io.eval(`(() => { document.querySelector('.g-swipe').scrollIntoView({ block: 'start', behavior: 'instant' }); return null; })()`),
    // segmented({ pane, swipe }): a sideways swipe on the content switches to the neighbour, which follows the finger while the marker glides;
    // a swipe in the image strip scrolls the strip and switches nothing; at the first part a rubber band, no wrap; a vertical drag scrolls the
    // page and switches nothing; with reduced motion nothing moves with the finger and the swipe switches on release
    assert: async (io) => {
      const left = [];
      const f = finger(io.page);
      const drag = async (x, y, dx, dy, { hold = false, lab = 'Runs' } = {}) => {
        await f.down(x, y);
        for (let i = 1; i <= 10; i++) await f.move(x + (dx * i) / 10, y + (dy * i) / 10, i === 1 ? 30 : 16);
        if (!hold) { await f.up(x + dx, y + dy, { afterMs: 16 }); await rest(lab); }
      };
      // after a release: the panes have come to rest on the expected part (label), no neighbour is left and nothing is animating; the state
      // is the same on two polls in a row (a script-driven glide changes it every frame). The upper bound only gives a loaded host the main
      // thread for the glide and its end; a faulty swipe still fails, just later (the animation inventory checks how long motion takes)
      const rest = (label, max = 2000) => io.until(`(() => { const s = document.querySelector('.g-swipe'); if (!s) return true;
        const tr = s.querySelector('.tn-segpane-track'), on = s.querySelector('.tn-seg-btn[aria-checked="true"]'), m = s.querySelector('.tn-seg-marker');
        const k = [on && on.textContent.trim(), tr ? tr.style.transform : '', !!s.querySelector('.tn-segpane-next'), m ? m.getBoundingClientRect().left : 0, scrollY].join('|');
        const c = window.__rest || (window.__rest = { k: '', n: 0 }); c.n = c.k === k ? c.n + 1 : 0; c.k = k;
        return c.n >= 2 && c.k.startsWith(${JSON.stringify(label)} + '|') && s.getAnimations({ subtree: true }).length === 0; })()`, max);
      const st = () => io.eval(`(() => { const s = document.querySelector('.g-swipe'); const on = s.querySelector('.tn-seg-btn[aria-checked="true"]');
        const tr = s.querySelector('.tn-segpane-track'), m = s.querySelector('.tn-seg-marker');
        return { on: on && on.textContent.trim(), track: tr.style.transform, next: !!s.querySelector('.tn-segpane-next'), marker: !!m && m.checkVisibility(),
          dx: Math.round(new DOMMatrix(getComputedStyle(tr).transform).m41), strip: !!s.querySelector('.tn-segpane-body > .tn-imgstrip, .tn-segpane-body .tn-imgstrip') }; })()`);
      const point = async (sel, fx = 0.7) => {
        const p = await io.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width * ${fx}), y: Math.round(r.top + Math.min(r.height / 2, 40)) }; })()`);
        if (!p) throw Object.assign(new Error(`segmented-swipe: ${sel} is missing`), { missing: true });
        return p;
      };
      let s = await st();
      if (!/^Runs/.test(s.on || '')) return [`the demo does not start on Runs (${s.on})`];
      // to the left, held: the neighbour is drawn beside the content and follows the finger, the marker glides
      // a held pull of 40 % of the width (a slow drag switches from a quarter)
      const pull = Math.round(0.4 * (await io.eval(`document.querySelector('.g-swipe .tn-segpane').clientWidth`)));
      let p = await point('.g-swipe .tn-segpane-body .tn-list, .g-swipe .tn-segpane-body');
      await drag(p.x, p.y, -pull, 0, { hold: true });
      s = await st();
      if (!s.next) left.push('while the finger pulls, no neighbour is drawn beside the content');
      if (!(s.dx < -pull / 2)) left.push(`the content does not follow the finger (offset ${s.dx} px for a ${pull} px pull)`);
      if (!s.marker) left.push('the marker does not glide while the finger pulls');
      await f.up(p.x - pull, p.y, { held: true }); await rest('Photos');
      s = await st();
      if (!/^Photos/.test(s.on || '')) return [...left, `a swipe to the left on Runs shows ${s.on} instead of Photos`];
      if (s.next || s.track) left.push(`after the swipe the panes do not rest (neighbour ${s.next}, transform “${s.track}”)`);
      if (!s.strip) left.push('Photos does not show its content after the swipe');
      // a swipe that starts in the image strip (it scrolls sideways itself) belongs to the strip
      p = await point('.g-swipe .tn-imgstrip', 0.8);
      await drag(p.x, p.y, -150, 0, { lab: 'Photos' });
      s = await st();
      if (!/^Photos/.test(s.on || '')) left.push(`a swipe in the image strip switched to ${s.on}`);
      if (!((await io.eval(`document.querySelector('.g-swipe .tn-imgstrip').scrollLeft`)) > 0)) left.push('a swipe in the image strip does not scroll the strip');
      // … also at its end, where the strip has nothing left to scroll
      await io.eval(`(() => { const e = document.querySelector('.g-swipe .tn-imgstrip'); e.scrollLeft = e.scrollWidth; return null; })()`); await sleep(60);
      p = await point('.g-swipe .tn-imgstrip', 0.8);
      await drag(p.x, p.y, -150, 0, { lab: 'Photos' });
      s = await st();
      if (!/^Photos/.test(s.on || '')) return [...left, `a swipe in the image strip at its end switched to ${s.on}`];
      // back to the right from below the strip
      p = await point('.g-swipe .tn-segpane-body > .tn-card', 0.3);
      await drag(p.x, p.y, 160, 0, { lab: 'Runs' });
      s = await st();
      if (!/^Runs/.test(s.on || '')) left.push(`a swipe to the right on Photos shows ${s.on} instead of Runs`);
      // the first part: a rubber band (moves a little), no wrap to the last part
      p = await point('.g-swipe .tn-segpane-body', 0.3);
      await drag(p.x, p.y, 200, 0, { hold: true });
      s = await st();
      if (!(s.dx > 0 && s.dx < 60)) left.push(`at the first part the content moves ${s.dx} px for a 200 px pull (rubber band expected)`);
      await f.up(p.x + 200, p.y, { held: true }); await rest('Runs');
      s = await st();
      if (!/^Runs/.test(s.on || '')) left.push(`a swipe to the right on the first part shows ${s.on}`);
      // vertical drag: the page scrolls, nothing switches (room below: the gallery may end soon after the demo)
      await io.eval(`(() => { const sp = document.createElement('div'); sp.style.height = '1200px'; sp.setAttribute('data-verify-ignore', ''); document.querySelector('.tn-content').append(sp); return null; })()`);
      await io.eval(`(() => { document.querySelector('.g-swipe').scrollIntoView({ block: 'start', behavior: 'instant' }); return null; })()`);
      const y0 = await io.eval('scrollY');
      p = await point('.g-swipe .tn-segpane-body', 0.5);
      await drag(p.x, p.y + 40, 40, -160, { lab: 'Runs' });
      s = await st();
      if (!/^Runs/.test(s.on || '')) left.push(`a mostly vertical drag switched to ${s.on}`);
      if (!((await io.eval('scrollY')) > y0)) left.push('a mostly vertical drag on the content does not scroll the page');
      // reduced motion: nothing moves with the finger, the swipe switches on release
      await io.page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      try {
        await io.eval(`(() => { document.querySelector('.g-swipe').scrollIntoView({ block: 'start', behavior: 'instant' }); return null; })()`);
        p = await point('.g-swipe .tn-segpane-body', 0.7);
        await drag(p.x, p.y, -pull, 0, { hold: true });
        s = await st();
        if (s.track || s.next) left.push(`with reduced motion the content moves with the finger (transform “${s.track}”)`);
        await f.up(p.x - pull, p.y, { held: true }); await io.until(`document.querySelector('.g-swipe .tn-seg-btn[aria-checked="true"]')?.textContent.trim().startsWith('Photos')`, 1000);
        s = await st();
        if (!/^Photos/.test(s.on || '')) left.push(`with reduced motion a swipe to the left shows ${s.on} instead of Photos`);
      } finally {
        await io.page.send('Emulation.setEmulatedMedia', { features: [] });
      }
      return left;
    } },
  { id: 'segmented-swipe-empty-room', page: 'gallery', hash: 'controls', overlay: '.g-swipe .tn-segpane', focus: false, when: (sz) => sz.mobile,
    // the swipe demo alone in the view (its siblings hidden), on the short part Notes: empty room below it down to the lower edge of the screen.
    // A sideways swipe that starts there switches (0.15.0, the owner swipes with the thumb at the lower edge); while a long neighbour (the drawn slide
    // 1600 px taller) is held half pulled in, the page does not grow; after the switch nothing of the gesture stays
    open: (io) => io.eval(`(() => {
      for (let e = document.querySelector('.g-swipe'); e && !e.matches('.tn-content'); e = e.parentElement)
        for (const sib of e.parentElement.children) if (sib !== e) sib.style.display = 'none';
      const sh = new CSSStyleSheet(); sh.replaceSync(".g-swipe .tn-segpane-next::after { content: ''; display: block; height: 1600px; }"); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sh];   /* CSP: no <style> */
      document.querySelector('.g-swipe .tn-seg-btn[data-value="notes"]').click(); scrollTo(0, 0); return null; })()`),
    assert: async (io) => {
      const left = [];
      const f = finger(io.page);
      const drag = async (x, y, dx, { hold = false } = {}) => {
        await f.down(x, y);
        for (let i = 1; i <= 10; i++) await f.move(x + (dx * i) / 10, y, i === 1 ? 30 : 16);
        if (!hold) { await f.up(x + dx, y, { afterMs: 16 }); await rest('Photos'); }
      };
      const st = () => io.eval(`(() => { const s = document.querySelector('.g-swipe'); const on = s.querySelector('.tn-seg-btn[aria-checked="true"]');
        const r = s.querySelector('.tn-segpane').getBoundingClientRect();
        return { on: on && on.textContent.trim(), sh: document.scrollingElement.scrollHeight, ih: innerHeight, bottom: Math.round(r.bottom),
          next: !!s.querySelector('.tn-segpane-next'), track: s.querySelector('.tn-segpane-track').style.transform }; })()`);
      // after a release or a click: the demo has come to rest on the expected part (label), no neighbour and no transform are left and nothing
      // animates; the same on two polls in a row (a script-driven glide changes it every frame). The upper bound only gives a loaded host the main
      // thread for the glide and its end; a faulty gesture still fails, just later (the animation inventory checks how long motion takes)
      const rest = (label, max = 2000) => io.until(`(() => { const s = document.querySelector('.g-swipe'); if (!s) return true;
        const tr = s.querySelector('.tn-segpane-track'), on = s.querySelector('.tn-seg-btn[aria-checked="true"]');
        const k = [on && on.textContent.trim(), tr ? tr.style.transform : '', !!s.querySelector('.tn-segpane-next'), scrollY].join('|');
        const c = window.__rest || (window.__rest = { k: '', n: 0 }); c.n = c.k === k ? c.n + 1 : 0; c.k = k;
        return c.n >= 2 && c.k.startsWith(${JSON.stringify(label)} + '|') && !(tr && tr.style.transform) && s.getAnimations({ subtree: true }).length === 0; })()`, max);
      let s = await st();
      if (!/^Notes/.test(s.on || '')) return [`the demo does not show Notes (${s.on})`];
      if (s.sh > s.ih + 1) return [`the view with only the demo is taller than the screen (${s.sh} > ${s.ih}): no empty room to test`];
      const h0 = s.sh, y = s.ih - 40;
      if (y <= s.bottom + 20) return [`no empty room below the short part (content ends at ${s.bottom}, screen ${s.ih})`];
      // held half pulled in from the content: the long neighbour must not make the page taller
      const pull = Math.round(0.4 * (await io.eval(`document.querySelector('.g-swipe .tn-segpane').clientWidth`)));
      await drag(40, s.bottom - 20, pull, { hold: true });
      s = await st();
      if (!s.next) left.push('while the finger pulls on the short part, no neighbour is drawn');
      if (s.sh > h0 + 1) left.push(`the page grows while the long neighbour is pulled in (${h0} → ${s.sh} px)`);
      await f.up(40 + pull, s.bottom - 20, { held: true }); await rest('Photos');
      await io.eval(`(() => { document.querySelector('.g-swipe .tn-seg-btn[data-value="notes"]').click(); scrollTo(0, 0); return null; })()`); await rest('Notes');
      // a sideways swipe that starts in the empty room below the short part, near the lower edge of the screen
      await drag(40, y, 200);
      s = await st();
      if (!/^Photos/.test(s.on || '')) left.push(`a swipe in the empty room below the short part (y ${y}) does not switch (shows ${s.on})`);
      if (s.next || s.track) left.push(`after the swipe from the empty room the panes do not rest (neighbour ${s.next}, transform “${s.track}”)`);
      return left;
    } },
  { id: 'thead-list-sort', page: 'gallery', hash: 'table', overlay: '.g-lsort .tn-thead', focus: false, when: (sz) => sz.mobile,
    // 0.23: tableHead({ sort }) on a list without a table – the sort button opens the sheet, a tap on another option sorts the rows by it
    // (and closes the sheet), a tap on the current option turns the direction
    open: (io) => io.eval(`(() => { document.querySelector('.g-lsort').scrollIntoView({ block: 'start' }); return null; })()`),
    assert: async (io) => {
      const left = [];
      const titles = () => io.eval(`[...document.querySelectorAll('.g-lsort .tn-row-title')].map((e) => e.textContent.trim()).join('|')`);
      const label = () => io.eval(`document.querySelector('.g-lsort .tn-thead-sort').getAttribute('aria-label')`);
      if (await io.count('.g-lsort .tn-thead-sort[hidden]')) { left.push('a list head with sort options shows no sort button'); return left; }
      const r0 = await titles();
      await io.press('.g-lsort .tn-thead-sort'); await sleep(250);
      if (!(await io.count('dialog.tn-sheet[open] .tn-sortopt'))) { left.push('the sort button of a list opens no sheet with the options'); return left; }
      await io.press('dialog.tn-sheet[open] .tn-sortopt', 'Duration'); await sleep(300);
      if (await io.count('dialog.tn-sheet[open]')) left.push('choosing an option does not close the sort sheet');
      const r1 = await titles();
      if (r1 === r0) left.push('choosing “Duration” does not sort the list');
      if (!/Duration/.test((await label()) || '')) left.push(`the sort button does not name the chosen option (${await label()})`);
      await io.press('.g-lsort .tn-thead-sort'); await sleep(250);
      await io.press('dialog.tn-sheet[open] .tn-sortopt.is-on'); await sleep(300);
      const r2 = await titles();
      if (r2 === r1) left.push('a tap on the current option does not turn the direction of the list');
      return left;
    } },
  { id: 'row-toggle-click', page: 'gallery', hash: 'table', overlay: '.g-services .tn-table', focus: false, when: (sz) => sz.w >= 1000,
    // 0.25: a mouse click on a row's toggle that swaps its icon (watch eye, iconButton({ iconPressed })) toggles it and does not open the row; the
    // click lands on the svg, which the toggle replaces before the click reaches the row (found by: board, UI validator 29.11., Host-Dienste)
    open: (io) => io.eval(`(() => { document.querySelector('.g-services').scrollIntoView({ block: 'center' }); document.querySelectorAll('.tn-toast').forEach((t) => t.remove()); return null; })()`),
    assert: async (io) => {
      const left = [];
      const r = await io.eval(`(() => { const tr = [...document.querySelectorAll('.g-services tbody tr')].find((t) => t.textContent.includes('victoria-metrics'));
        const b = tr?.querySelector('td[data-m="action"] button'); const svg = b?.querySelector('svg'); if (!svg) return null;
        const before = b.getAttribute('aria-pressed'); svg.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
        return { before, after: b.getAttribute('aria-pressed') }; })()`);
      if (!r) { left.push('the gallery services table has no row toggle with an icon'); return left; }
      await sleep(250);
      const toasts = await io.eval(`[...document.querySelectorAll('.tn-toast-text')].map((t) => t.textContent.trim())`);
      if (r.after === r.before) left.push(`a click on the row toggle's icon does not toggle it (aria-pressed ${r.before} → ${r.after})`);
      if (toasts.includes('victoria-metrics')) left.push('a click on the row toggle\'s icon also opens the row');
      return left;
    } },
  { id: 'rating-field', page: 'gallery', hash: 'inputs', overlay: '.g-rate', focus: false,
    // ratingField() (0.33): a tap sets the step under it (left half of a star = the half, right half = the whole star); a drag previews under
    // the finger or the pressed mouse and sets on release; on touch a vertical drag scrolls the page and keeps the value; the × and the keys clear and
    // step; a failed save goes back. Every time the value is read back: the stars (aria-valuenow), the number beside them and the board's onChange
    open: (io) => io.eval(RATING_AT('.g-rate', 0.5)),
    assert: async (io) => {
      const left = [];
      const read = (sel = '.g-rate') => io.eval(`(() => { const s = document.querySelector('${sel} .tn-rating-stars');
        return { now: s.getAttribute('aria-valuenow'), text: s.getAttribute('aria-valuetext'), shown: document.querySelector('${sel} .tn-rating-value').textContent,
          out: document.querySelector('.g-rate-out').textContent, busy: document.querySelector('${sel}').getAttribute('aria-busy') }; })()`);
      const at = (f, sel = '.g-rate') => io.eval(RATING_AT(sel, f));
      const tapAt = async (f, sel) => { const p = await at(f, sel); await io.tapAt(p.x, p.y); await sleep(60); };
      const want = (r, v, what) => { if (r.now !== v || r.shown !== v || r.out !== `Value: ${v}`) left.push(`${what} reads ${r.now} / “${r.shown}” / “${r.out}” (${v} expected)`); };
      await tapAt(0.75);
      want(await read(), '4', 'a tap on the right half of the fourth star');
      await tapAt(0.25);
      want(await read(), '1.5', 'a tap on the left half of the second star');
      // a drag from the first star beyond the last: the number follows while the finger (the pressed mouse) is down, the value is set on release
      const p = await at(0.05);
      const pt = (type, x) => (io.mobile
        ? io.page.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: type === 'up' ? [] : [{ x, y: p.y, id: 0 }] })
        : io.page.send('Input.dispatchMouseEvent', { type: { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' }[type], x, y: p.y, button: 'left', buttons: type === 'up' ? 0 : 1, clickCount: 1, pointerType: 'mouse' }));
      if (!io.mobile) await io.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, button: 'none', pointerType: 'mouse' });
      await pt('down', p.x); await sleep(30);
      for (let i = 1; i <= 8; i++) { await pt('move', p.x + (p.w * i) / 8); await sleep(16); }
      const held = await read();
      await pt('up', p.x + p.w); await sleep(60);
      if (held.shown !== '5') left.push(`while dragging to the end the number reads “${held.shown}” (5 expected: it follows the finger)`);
      if (held.now !== '1.5') left.push(`while dragging the value is already ${held.now} (1.5 until the release expected)`);
      want(await read(), '5', 'a drag to the end, released,');
      if (io.mobile) {
        // a vertical drag that starts on the stars scrolls the page and changes nothing
        const y0 = await io.eval('scrollY');
        const c = await at(0.3);
        await io.swipeY(c.x, c.y, -160); await sleep(120);
        const r = await read();
        if (!((await io.eval('scrollY')) > y0)) left.push('a vertical drag that starts on the stars does not scroll the page');
        if (r.now !== '5' || r.shown !== '5') left.push(`a vertical drag over the stars changed the rating to ${r.now} / “${r.shown}”`);
        // the page may still glide on: a tap during the glide only stops it (as on a phone), so wait until it rests
        for (let i = 0, y = -1; i < 20; i++) { const y2 = await io.eval('scrollY'); if (y2 === y) break; y = y2; await sleep(80); }
      }
      await io.press('.g-rate .tn-rating-clear');
      await sleep(60);
      let r = await read();
      if (r.now !== '0' || r.shown !== '' || r.text !== 'Not rated' || r.out !== 'Value: null') left.push(`the × leaves ${r.now} / “${r.shown}” / “${r.text}” / “${r.out}” (not rated expected)`);
      if (!io.mobile) {
        await io.eval(`(() => { document.querySelector('.g-rate .tn-rating-stars').focus(); return null; })()`);
        await io.key('ArrowRight', 39); want(await read(), '0.5', 'ArrowRight without a rating');
        await io.key('End', 35); want(await read(), '5', 'End');
        await io.key('ArrowLeft', 37); want(await read(), '4.5', 'ArrowLeft from 5');
        await io.key('Delete', 46);
        r = await read();
        if (r.now !== '0' || r.out !== 'Value: null') left.push(`Delete leaves ${r.now} / “${r.out}” (not rated expected)`);
      }
      // saving fails: the stars show the new value at once, then go back to the old one
      await tapAt(0.95, '.g-rate-fail');
      const failed = await read('.g-rate-fail');
      if (failed.now !== '5' || failed.busy !== 'true') left.push(`a tap on the last star of the failing field reads ${failed.now}, busy ${failed.busy} (5 and busy at once expected)`);
      if (!(await io.until(`document.querySelector('.g-rate-fail .tn-rating-stars').getAttribute('aria-valuenow') === '3'`, 1500))) left.push('a failed save does not put the rating back to 3');
      return left;
    } },
  { id: 'toggle-button', page: 'gallery', hash: 'buttons', overlay: '.g-togglebtns', focus: false,
    // toggleButton() (0.33): the name is visible below the symbol; a tap flips aria-pressed (and the symbol with iconPressed), "mixed" turns on;
    // while a save runs the toggle is busy and ignores taps; a failed save puts the old state back. Read back after every tap
    open: (io) => io.eval(`(() => { document.querySelector('.g-togglebtns').scrollIntoView({ block: 'center', behavior: 'instant' }); document.querySelectorAll('.tn-toast').forEach((t) => t.remove()); return true; })()`),
    assert: async (io) => {
      const left = [];
      const st = (name) => io.eval(`(() => { const b = [...document.querySelectorAll('.g-togglebtns .tn-togglebtn')].find((x) => x.textContent.trim() === ${JSON.stringify(name)}); if (!b) return null;
        const i = b.querySelector('svg').getBoundingClientRect(), l = b.querySelector('.tn-togglebtn-label').getBoundingClientRect();
        return { pressed: b.getAttribute('aria-pressed'), busy: b.getAttribute('aria-busy'), filled: !!b.querySelector('svg [fill="currentColor"]'), below: l.width > 0 && l.top >= i.bottom - 1 }; })()`);
      const toasts = () => io.eval(`[...document.querySelectorAll('.tn-toast-text')].map((t) => t.textContent.trim())`);
      const press = async (name) => { await io.press('.g-togglebtns .tn-togglebtn', name); await sleep(60); };
      for (const n of ['Watchlist', 'Seen', 'Favourite']) {
        const s = await st(n);
        if (!s) { left.push(`the switch “${n}” is missing`); return left; }
        if (!s.below) left.push(`the name “${n}” is not visible below its symbol`);
      }
      await press('Watchlist');
      if ((await st('Watchlist')).pressed !== 'true') left.push('a tap on Watchlist does not turn it on');
      if (!(await toasts()).includes('On the watchlist')) left.push('a tap on Watchlist does not call onToggle(true)');
      await press('Watchlist');
      if ((await st('Watchlist')).pressed !== 'false') left.push('a second tap on Watchlist does not turn it off');
      await press('Favourite');
      const fav = await st('Favourite');
      if (fav.pressed !== 'true' || !fav.filled) left.push(`a tap on Favourite reads pressed ${fav.pressed}, filled symbol ${fav.filled} (on with the filled heart expected)`);
      // the demo's save fails after 0.4 s of wall-clock time; on a loaded host the second tap and the read after it arrive only after
      // that, so the check would no longer look at a tap while the save runs. Hold the demo's failing timer – the one whose callback
      // mentions “Saving failed” – until the tap during the save has been checked, then let it run.
      await io.eval(`(() => {
        window.__tarnSetTimeout = window.setTimeout;
        window.__tarnHeldSave = null;
        window.setTimeout = function (fn, ms, ...rest) {
          if (typeof fn === 'function' && String(fn).includes('Saving failed')) { window.__tarnHeldSave = fn; return 0; }
          return window.__tarnSetTimeout(fn, ms, ...rest);
        };
        return true; })()`);
      await press('Seen');
      const seen = await st('Seen');
      if (seen.pressed !== 'true' || seen.busy !== 'true') left.push(`a tap on the partly-on Seen reads pressed ${seen.pressed}, busy ${seen.busy} (on and busy while saving expected)`);
      await press('Seen');
      if ((await st('Seen')).pressed !== 'true') left.push('a tap while the save runs is not ignored');
      const heldSave = await io.eval(`(() => {
        window.setTimeout = window.__tarnSetTimeout;
        const fn = window.__tarnHeldSave;
        delete window.__tarnSetTimeout; delete window.__tarnHeldSave;
        if (fn) window.setTimeout(fn, 0);
        return !!fn; })()`);
      if (!heldSave) left.push('the demo\'s failing save of Seen scheduled no timer (the demo changed)');
      if (!(await io.until(`document.querySelector('.g-togglebtns .tn-togglebtn[aria-pressed="mixed"]')?.textContent.trim() === 'Seen'`, 1500))) left.push('a failed save does not put Seen back to partly on');
      return left;
    } },
  { id: 'segpane-bleed', page: 'gallery', hash: 'controls', overlay: '.g-bleed-probe', focus: false, when: (sz) => sz.w < 600,   // bleed is phone only
    // 0.23 (Markt-Scout board, watchlist in a swipe pane): a page-level swipe pane (segmented({ pane, swipe })) with a card({ bleed }) inside.
    // The pane clips sideways for its neighbour; the bleed card must still reach both screen edges, and the pane itself no further than the screen.
    // The demo is moved to the top of the view (siblings hidden), a bleed card built from the kit's classes goes into its pane.
    open: (io) => io.eval(`(() => {
      const set = document.querySelector('.g-swipe'); const content = document.querySelector('.tn-content');
      for (const c of [...content.children]) c.style.display = 'none';
      content.prepend(set);
      const card = document.createElement('section'); card.className = 'tn-card tn-card-flush tn-card-bleed g-bleed-probe';
      const body = document.createElement('div'); body.className = 'tn-card-body';
      const row = document.createElement('div'); row.className = 'tn-row'; row.textContent = 'A page-level list in a swipe pane';
      body.append(row); card.append(body); set.querySelector('.tn-segpane-body').prepend(card); scrollTo(0, 0); return null; })()`),
    assert: async (io) => {
      const left = [];
      const s = await io.eval(`(() => { const c = document.querySelector('.g-bleed-probe').getBoundingClientRect();
        const p = document.querySelector('.g-swipe .tn-segpane').getBoundingClientRect(); const y = c.top + c.height / 2;
        const hit = (x) => !!document.elementFromPoint(x, y)?.closest('.g-bleed-probe');
        return { cl: Math.round(c.left), cr: Math.round(c.right), w: innerWidth, pl: Math.round(p.left), pr: Math.round(p.right),
          atLeft: hit(2), atRight: hit(innerWidth - 3), sw: document.scrollingElement.scrollWidth }; })()`);
      if (s.cl > 0 || s.cr < s.w) left.push(`the bleed card in the swipe pane does not reach the screen edges (${s.cl}…${s.cr} of 0…${s.w})`);
      if (!s.atLeft || !s.atRight) left.push(`the bleed card is cut off by the swipe pane (visible at the left edge: ${s.atLeft}, at the right edge: ${s.atRight})`);
      if (s.pl < 0 || s.pr > s.w) left.push(`the swipe pane reaches beyond the screen (${s.pl}…${s.pr} of 0…${s.w})`);
      if (s.sw > s.w) left.push(`the page scrolls sideways (${s.sw} > ${s.w})`);
      return left;
    } },
  { id: 'segpane-hero-bleed', page: 'gallery', hash: 'controls', overlay: '.g-hero-bleed-probe', focus: false, when: (sz) => sz.w < 600,   // bleed is phone only
    // 0.47.2 (hero): the same for a bleed hero – a page-level swipe pane (segmented({ pane, swipe })) with hero({ bleed: true }) inside.
    // The pane clips sideways for its neighbour; the picture must still reach both screen edges, and the pane itself no further than the screen.
    // The demo is moved to the top of the view (siblings hidden), a bleed hero built from the kit's classes goes into its pane, its picture 120 px high.
    open: (io) => io.eval(`(() => {
      const set = document.querySelector('.g-swipe'); const content = document.querySelector('.tn-content');
      for (const c of [...content.children]) c.style.display = 'none';
      content.prepend(set);
      const hero = document.createElement('section'); hero.className = 'tn-hero tn-hero-bleed g-hero-bleed-probe';
      const inner = document.createElement('div'); inner.className = 'tn-hero-in';
      const media = document.createElement('div'); media.className = 'tn-hero-media'; media.style.height = '120px';
      inner.append(media); hero.append(inner); set.querySelector('.tn-segpane-body').prepend(hero); scrollTo(0, 0); return null; })()`),
    assert: async (io) => {
      const left = [];
      const s = await io.eval(`(() => { const c = document.querySelector('.g-hero-bleed-probe').getBoundingClientRect();
        const p = document.querySelector('.g-swipe .tn-segpane').getBoundingClientRect(); const y = c.top + c.height / 2;
        const hit = (x) => !!document.elementFromPoint(x, y)?.closest('.g-hero-bleed-probe');
        return { cl: Math.round(c.left), cr: Math.round(c.right), w: innerWidth, pl: Math.round(p.left), pr: Math.round(p.right),
          atLeft: hit(2), atRight: hit(innerWidth - 3), sw: document.scrollingElement.scrollWidth }; })()`);
      if (s.cl > 0 || s.cr < s.w) left.push(`the bleed hero in the swipe pane does not reach the screen edges (${s.cl}…${s.cr} of 0…${s.w})`);
      if (!s.atLeft || !s.atRight) left.push(`the bleed hero is cut off by the swipe pane (visible at the left edge: ${s.atLeft}, at the right edge: ${s.atRight})`);
      if (s.pl < 0 || s.pr > s.w) left.push(`the swipe pane reaches beyond the screen (${s.pl}…${s.pr} of 0…${s.w})`);
      if (s.sw > s.w) left.push(`the page scrolls sideways (${s.sw} > ${s.w})`);
      return left;
    } },
  // ---- Back by levels (createApp back: 'levels', js/levels.js): the real browser history, driven with taps and history.back() ----
  { id: 'back-views', page: 'board', hash: 'overview', overlay: '.tn-nav-item.is-active', focus: false, when: (sz) => sz.w >= 1000,
    // three view changes, then one Back: the default view; the history grew by one entry at most
    open: async (io) => {
      await io.eval('(() => { window.__h0 = history.length; return true; })()');
      for (const v of ['jobs', 'hosts', 'deploy']) { await io.press(`.tn-nav-item[href="#/${v}"]`); await io.settle(); }
    },
    assert: async (io) => {
      const left = [];
      const st = await io.eval(`({ hash: location.hash, grew: history.length - window.__h0 })`);
      if (st.hash !== '#/deploy') left.push(`after three view changes the hash is ${st.hash}`);
      if (st.grew > 1) left.push(`three view changes added ${st.grew} history entries (at most 1)`);
      await browserBack(io);
      const back = await io.until(`location.hash === '#/overview' && document.querySelector('.tn-nav-item.is-active')?.getAttribute('href') === '#/overview'`, 1000);
      if (!back) left.push(`Back after three view changes shows ${await io.eval('location.hash')} instead of the default view`);
      return left;
    } },
  { id: 'back-detail', page: 'board', hash: 'jobs', overlay: 'dialog.tn-sheet[open], .tn-inspector:not([hidden])', focus: 'modal',
    open: (io) => io.press('[data-key="offsite-sync"], tr[data-key="offsite-sync"], .tn-row-btn', 'Offsite archive sync'),
    // detail, then Back: the same view without the detail; Back again: the default view
    assert: async (io) => {
      const left = [];
      await browserBack(io); await io.gone('dialog.tn-sheet[open], .tn-inspector:not([hidden])', 600);
      if (await io.count('dialog.tn-sheet[open], .tn-inspector:not([hidden])')) left.push('Back does not close the detail');
      const h1 = await io.eval('location.hash');
      if (h1 !== '#/jobs') left.push(`Back from the detail shows ${h1} instead of #/jobs`);
      await browserBack(io);
      if (!(await io.until(`location.hash === '#/overview'`, 1000))) left.push(`second Back shows ${await io.eval('location.hash')} instead of the default view`);
      return left;
    } },
  { id: 'back-deeplink', page: 'board', hash: 'jobs?open=offsite-sync', overlay: 'dialog.tn-sheet[open], .tn-inspector:not([hidden])', focus: false,
    // a deep link at level 2 (also from a notification), then one touch (it adds both missing entries), then the browser's Back walks down the levels
    open: async (io) => { await io.press('dialog.tn-sheet[open] .tn-sheet-title, .tn-inspector:not([hidden]) .tn-sheet-title'); await sleep(60); },
    assert: async (io) => {
      const left = [];
      await browserBack(io); await io.gone('dialog.tn-sheet[open], .tn-inspector:not([hidden])', 600);
      if (await io.count('dialog.tn-sheet[open], .tn-inspector:not([hidden])')) left.push('Back does not close the deep-linked detail');
      if ((await io.eval('location.hash')) !== '#/jobs') left.push(`Back from the deep link shows ${await io.eval('location.hash')} instead of #/jobs`);
      await browserBack(io);
      if (!(await io.until(`location.hash === '#/overview'`, 1000))) left.push(`second Back shows ${await io.eval('location.hash')} instead of the default view`);
      return left;
    } },
  // ---- subpages and paths (0.32, K3): a host's page in the sample board (#/hosts/<id>), a job's detail as a path (#/jobs/<id>) ----
  { id: 'back-sub', page: 'board', hash: 'overview', overlay: '.tn-toolbar-back', focus: false,
    // a subpage opened from a row of the overview: the overview stays marked, Back in the toolbar (the phone: in place of the burger), the page
    // at its top; the browser's Back returns to the overview where it was left (scroll position) and the toolbar loses Back
    open: async (io) => {
      // scrolled down as far as the row stays below the toolbar (the phone's overview is long enough; a desktop one may not scroll at all)
      const p = await io.eval(`(() => { const r = document.querySelector('.tn-content .tn-row-btn[data-go="sub"]'); const top = r.getBoundingClientRect().top + scrollY - 72;
        scrollTo(0, Math.max(0, Math.min(top, document.scrollingElement.scrollHeight - innerHeight)));
        window.__y0 = Math.round(scrollY); window.__key = r.dataset.key; const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
      await io.tapAt(p.x, p.y);   // where it is: press() would first scroll the row to the middle
      await io.until(`location.hash.startsWith('#/hosts/')`, 1000); await io.settle();
    },
    assert: async (io) => {
      const left = [];
      const st = await io.eval(`({ hash: location.hash, key: window.__key, y0: window.__y0, y: Math.round(scrollY), nav: document.querySelector('.tn-nav-item.is-active')?.getAttribute('href') || null,
        title: document.querySelector('.tn-toolbar-title').textContent, burger: getComputedStyle(document.querySelector('.tn-sb-toggle')).display, w: innerWidth })`);
      if (st.hash !== `#/hosts/${st.key}`) left.push(`a tap on the row shows ${st.hash} instead of #/hosts/${st.key}`);
      if (st.nav !== '#/overview') left.push(`on the subpage the navigation marks ${st.nav} instead of the page it was opened from (#/overview)`);
      if (st.title !== st.key) left.push(`the subpage's title is “${st.title}” instead of the thing's name`);
      if (st.y > 1) left.push(`the subpage opens scrolled to ${st.y} instead of its top`);
      if (st.w < 600 && st.y0 < 40) left.push(`scenario: the overview did not scroll before the tap (${st.y0}), the way back to the scroll position is not checked`);
      if (st.w < 600 && st.burger !== 'none') left.push('the phone toolbar shows the burger beside Back');
      await browserBack(io);
      if (!(await io.until(`location.hash === '#/overview'`, 1000))) left.push(`Back from the subpage shows ${await io.eval('location.hash')} instead of #/overview`);
      await sleep(60);
      const b = await io.eval(`({ y: Math.round(scrollY), back: document.querySelector('.tn-toolbar-back').checkVisibility(), nav: document.querySelector('.tn-nav-item.is-active')?.getAttribute('href') || null })`);
      if (Math.abs(b.y - st.y0) > 2) left.push(`Back returns to the overview scrolled to ${b.y} instead of where it was left (${st.y0})`);
      if (b.back) left.push('the overview still shows Back in the toolbar');
      if (b.nav !== '#/overview') left.push(`back on the overview the navigation marks ${b.nav}`);
      return left;
    } },
  { id: 'hero-head', page: 'gallery', hash: 'media', overlay: '.tn-toolbar-back', focus: false,
    // hero({ head: true }) as the page head (0.45): the device page opened from the hero demo on “Cards with pictures”. On the phone the picture
    // starts at the screen's top edge under a transparent toolbar without its title and freshness text, Back a round button on the media veil inside
    // the picture; once the picture is under the toolbar the toolbar is opaque with its title (the same as the hero's), back at the top transparent
    // again. Wider the layout stays, only the toolbar's title waits while the picture is in view. A page whose hero has no picture keeps the
    // normal toolbar (fallback). Back returns to the page it was opened from.
    open: async (io) => {
      await io.press('.g-hero-page-link');
      await io.until(`location.hash.startsWith('#/media/device/')`, 1000); await io.settle();
    },
    assert: async (io) => {
      const left = [];
      /* alpha of a computed colour: 0 for transparent, the alpha otherwise (an opaque colour has none) */
      const alpha = (c) => {
        const m = /rgba?\(([^)]+)\)/.exec(c);
        if (!m) return /^transparent$/.test(c) ? 0 : 1;
        const p = m[1].split(/[\s,/]+/).filter(Boolean);
        return p.length > 3 ? Number(p[3]) : 1;
      };
      const look = () => io.eval(`(() => {
        const app = document.querySelector('.tn-app'), tb = document.querySelector('.tn-toolbar');
        const media = document.querySelector('.tn-hero-page .tn-hero-media'), back = document.querySelector('.tn-toolbar-back');
        const title = document.querySelector('.tn-toolbar-title'), heroTitle = document.querySelector('.tn-hero-title');
        if (!app || !tb || !media || !title) return null;
        const m = media.getBoundingClientRect(), t = tb.getBoundingClientRect(), b = back ? back.getBoundingClientRect() : null;
        const ts = getComputedStyle(tb), ttl = getComputedStyle(title), bs = back ? getComputedStyle(back) : null;
        return { head: app.hasAttribute('data-hero-head'), scrolled: app.hasAttribute('data-hero-scrolled'), w: innerWidth,
          imgTop: Math.round(m.top), imgBottom: Math.round(m.bottom), tbBottom: Math.round(t.bottom),
          tbBg: ts.backgroundColor, tbBorder: ts.borderBottomColor,
          titleVis: ttl.visibility, titleOpacity: ttl.opacity, title: title.textContent, heroTitle: heroTitle ? heroTitle.textContent : null,
          backVisible: !!back && back.checkVisibility(), backBg: bs ? bs.backgroundColor : null, backRadius: bs ? bs.borderRadius : null,
          back: b ? [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)] : null,
          box: [Math.round(m.left), Math.round(m.top), Math.round(m.width), Math.round(m.height)] };
      })()`);
      const s = await look();
      if (!s) return ['the device page with the hero head did not open'];
      const desk = s.w >= 600;
      if (!s.head) left.push('the app does not carry data-hero-head on a page that starts with a hero and a picture');
      if (s.title !== s.heroTitle) left.push(`the toolbar's title is “${s.title}” instead of the hero's “${s.heroTitle}”`);
      if (desk) {
        if (s.titleVis !== 'hidden' && Number(s.titleOpacity) !== 0) left.push('the toolbar title is visible while the hero picture is in view (wider layout)');
        if (alpha(s.tbBg) === 0) left.push('the toolbar is transparent on the wider layout');
        if (s.imgTop <= s.tbBottom) left.push(`the hero picture is pulled up on the wider layout (top ${s.imgTop}, toolbar bottom ${s.tbBottom})`);
      } else {
        if (Math.abs(s.imgTop) > 1) left.push(`the picture starts at ${s.imgTop} px instead of the screen's top edge (0)`);
        if (alpha(s.tbBg) > 0) left.push('the toolbar has a background over the picture (it should be transparent)');
        if (alpha(s.tbBorder) > 0) left.push('the toolbar shows its separator line over the picture');
        if (s.titleVis !== 'hidden' && Number(s.titleOpacity) !== 0) left.push('the toolbar title is visible while the hero title stands on the picture');
        if (!s.backVisible) left.push('the toolbar shows no Back on the subpage');
        if (s.back && s.box && !(s.back[0] >= s.box[0] && s.back[1] >= s.box[1] && s.back[0] + s.back[2] <= s.box[0] + s.box[2] && s.back[1] + s.back[3] <= s.box[1] + s.box[3])) left.push('the Back button does not lie inside the hero picture');
        if (s.back && Math.abs(s.back[2] - s.back[3]) > 1) left.push(`the Back button is not round (${s.back[2]} × ${s.back[3]} px)`);
        if (s.back && s.backRadius && !/%/.test(s.backRadius) && parseFloat(s.backRadius) < s.back[2] / 2 - 1) left.push(`the Back button is not round (radius ${s.backRadius})`);
        if (s.backBg == null || alpha(s.backBg) === 0) left.push('the Back button has no veil over the picture');
      }
      /* scroll until the picture has gone under the toolbar */
      await io.eval(`(() => { const m = document.querySelector('.tn-hero-page .tn-hero-media').getBoundingClientRect();
        scrollTo(0, Math.min(Math.round(m.bottom + scrollY + 20), document.scrollingElement.scrollHeight - innerHeight)); return true; })()`);
      if (!(await io.until(`document.querySelector('.tn-app').hasAttribute('data-hero-scrolled')`, 1000))) left.push('the app never reports the picture under the toolbar (data-hero-scrolled)');
      await io.settle();
      const gone = await look();
      if (gone) {
        if (gone.titleVis === 'hidden' || Number(gone.titleOpacity) === 0) left.push('the toolbar title stays hidden after the picture is scrolled away');
        if (gone.title !== gone.heroTitle) left.push(`after scrolling the toolbar's title is “${gone.title}” instead of “${gone.heroTitle}”`);
        if (alpha(gone.tbBg) === 0) left.push('the toolbar stays transparent after the picture is scrolled away');
        if (!desk && alpha(gone.tbBorder) === 0) left.push('the toolbar shows no separator line after the picture is scrolled away');
        if (!desk && gone.backBg != null && alpha(gone.backBg) > 0) left.push('the Back button keeps its veil after the picture is scrolled away');
      }
      /* and back to the top: transparent again, the title hidden again */
      await io.eval('scrollTo(0, 0)');
      if (!(await io.until(`!document.querySelector('.tn-app').hasAttribute('data-hero-scrolled')`, 1000))) left.push('the app keeps the scrolled state after returning to the top');
      await io.settle();
      const back = await look();
      if (back) {
        if (desk) {
          if (back.titleVis !== 'hidden' && Number(back.titleOpacity) !== 0) left.push('at the top the wider layout shows the toolbar title again although the picture is in view');
        } else {
          if (alpha(back.tbBg) > 0) left.push('at the top the toolbar is not transparent again');
          if (back.titleVis !== 'hidden' && Number(back.titleOpacity) !== 0) left.push('at the top the toolbar title is visible again although the hero title stands on the picture');
        }
      }
      /* Back in the toolbar returns to the page the device page was opened from */
      await io.press('.tn-toolbar-back');
      if (!(await io.until(`location.hash === '#/media'`, 1000))) left.push(`the toolbar's Back shows ${await io.eval('location.hash')} instead of #/media`);
      /* the same page without a picture: the normal toolbar (fallback) */
      await io.eval(`location.hash = '#/media/device/no-picture'`);
      await io.until(`location.hash.includes('no-picture') && !!document.querySelector('.tn-hero-page')`, 1000); await io.settle();
      const f = await io.eval(`(() => { const app = document.querySelector('.tn-app'), tb = document.querySelector('.tn-toolbar');
        const title = document.querySelector('.tn-toolbar-title'), hero = document.querySelector('.tn-hero-page');
        if (!app || !tb || !title || !hero) return null;
        const ttl = getComputedStyle(title), ts = getComputedStyle(tb);
        return { head: app.hasAttribute('data-hero-head'), img: !!hero.querySelector('.tn-hero-img'), empty: hero.classList.contains('is-empty'),
          titleVis: ttl.visibility, titleOpacity: ttl.opacity, tbBg: ts.backgroundColor }; })()`);
      if (!f) left.push('the device page without a picture did not open');
      else {
        if (f.head) left.push('a hero without a picture still turns on the page head');
        if (f.img) left.push('the page without a picture draws an image');
        if (!f.empty) left.push('the hero without a picture is not marked is-empty');
        if (f.titleVis === 'hidden' || Number(f.titleOpacity) === 0) left.push('the toolbar title is hidden on the page whose hero has no picture');
        if (alpha(f.tbBg) === 0) left.push('the toolbar is transparent on the page whose hero has no picture');
      }
      return left;
    } },
  { id: 'sub-back-button', page: 'board', hash: 'hosts', overlay: '.tn-toolbar-back', focus: false,
    // the toolbar's Back on a subpage goes one page down (the page it was opened from), and adds nothing: the browser's Back then reaches the default view
    open: async (io) => { await io.press('.tn-content .tn-row-btn[data-go="sub"]'); await io.until(`location.hash.startsWith('#/hosts/')`, 1000); await io.settle(); },
    assert: async (io) => {
      const left = [];
      await io.press('.tn-toolbar-back');
      if (!(await io.until(`location.hash === '#/hosts'`, 1000))) left.push(`the toolbar's Back shows ${await io.eval('location.hash')} instead of #/hosts`);
      await io.settle();
      await browserBack(io);
      if (!(await io.until(`location.hash === '#/overview'`, 1000))) left.push(`after the toolbar's Back the browser's Back shows ${await io.eval('location.hash')} instead of the default view`);
      return left;
    } },
  { id: 'sub-deeplink', page: 'board', hash: 'servers/nas-b', overlay: 'dialog.tn-sheet[open], .tn-inspector:not([hidden])', focus: false,
    // an old address (the board's redirect) of a subpage, opened directly: written as the new path, standing on its parent (Hosts marked); a job row
    // on it opens the job's detail there (the first touch, it adds the missing entries); Back walks: detail, page, parent, default view
    setup: async (io) => {
      io.subStart = await io.eval(`({ hash: location.hash, nav: document.querySelector('.tn-nav-item.is-active')?.getAttribute('href') || null, title: document.querySelector('.tn-toolbar-title').textContent })`);
    },
    open: (io) => io.press('.tn-content .tn-row-btn[data-key="offsite-sync"]'),
    assert: async (io) => {
      const left = [];
      const s0 = io.subStart;
      if (s0.hash !== '#/hosts/nas-b') left.push(`the old address #/servers/nas-b shows ${s0.hash} instead of #/hosts/nas-b`);
      if (s0.nav !== '#/hosts') left.push(`a subpage opened directly marks ${s0.nav} instead of its parent #/hosts`);
      if (s0.title !== 'nas-b') left.push(`the subpage opened directly is titled “${s0.title}”`);
      const h1 = await io.eval('location.hash');
      if (h1 !== '#/hosts/nas-b?open=offsite-sync') left.push(`a job's detail on the subpage shows ${h1} instead of #/hosts/nas-b?open=offsite-sync`);
      const steps = [];
      for (const want of ['#/hosts/nas-b', '#/hosts', '#/overview']) {
        await browserBack(io);
        await io.until(`location.hash === ${JSON.stringify(want)}`, 1000);
        steps.push(await io.eval('location.hash'));
      }
      if (steps.join(' ') !== '#/hosts/nas-b #/hosts #/overview') left.push(`Back, Back, Back from the detail on the subpage show ${steps.join(', ')} instead of #/hosts/nas-b, #/hosts, #/overview`);
      return left;
    } },
  { id: 'back-unstamped', page: 'board', hash: 'hosts/nas-b', overlay: '.tn-toolbar-back', focus: false,
    // the page's own entry without the shell's state when the missing entries are pushed (a page that loads with a user activation pushes at once,
    // before it ever stamped its entry): Back onto that entry must still walk down instead of being taken for a foreign entry
    setup: (io) => io.eval('(() => { history.replaceState(null, "", location.hash); return true; })()'),
    open: async (io) => { await io.press('.tn-toolbar-title'); await sleep(60); },
    assert: async (io) => {
      const steps = [];
      for (const want of ['#/hosts', '#/overview']) { await browserBack(io); await io.until(`location.hash === ${JSON.stringify(want)}`, 1000); steps.push(await io.eval('location.hash')); }
      return steps.join(' ') === '#/hosts #/overview' ? [] : [`Back, Back from a deep link whose entry had no state show ${steps.join(', ')} instead of #/hosts, #/overview`];
    } },
  { id: 'path-deeplink', page: 'board', hash: 'jobs/offsite-sync', overlay: 'dialog.tn-sheet[open], .tn-inspector:not([hidden])', focus: false,
    // a detail addressed by a path (#/jobs/<id>): it opens; a touch, then Back closes it (#/jobs), Back again the default view
    open: async (io) => { await io.press('dialog.tn-sheet[open] .tn-sheet-title, .tn-inspector:not([hidden]) .tn-sheet-title'); await sleep(60); },
    assert: async (io) => {
      const left = [];
      const h0 = await io.eval('location.hash');
      if (h0 !== '#/jobs/offsite-sync') left.push(`the path deep link reads ${h0} instead of #/jobs/offsite-sync`);
      await browserBack(io); await io.gone('dialog.tn-sheet[open], .tn-inspector:not([hidden])', 600);
      if (await io.count('dialog.tn-sheet[open], .tn-inspector:not([hidden])')) left.push('Back does not close the detail opened by its path');
      if ((await io.eval('location.hash')) !== '#/jobs') left.push(`Back from the path deep link shows ${await io.eval('location.hash')} instead of #/jobs`);
      await browserBack(io);
      if (!(await io.until(`location.hash === '#/overview'`, 1000))) left.push(`second Back shows ${await io.eval('location.hash')} instead of the default view`);
      return left;
    } },
  // ---- 0.40: Back as in a native app (js/levels.js navStack) – a detail from a detail stacks, a link is one entry more, a tab replaces, the way is
  //      at most MAX_LEVELS long; the scroll positions of page and detail come back ----
  { id: 'back-stack', page: 'board', hash: 'jobs', overlay: DETAIL_OPEN, focus: false,
    // a job named in another job's report opens on top of it (as a job from an agent report): Back returns to the first detail where it was
    // scrolled to, Back again closes it, then the default view; the detail's head shows Back only while one detail sits on another
    open: async (io) => {
      await io.press('.tn-content [data-key="media-scan"]');
      await io.until(`(${DETAIL_JS})?.title === 'Media library scan'`, 1500); await io.settle();
      const p = await io.eval(TAP_IN_BOX(DETAIL_LINK('thumbs')));
      io.dy0 = p.top;
      await io.tapAt(p.x, p.y);
      await io.until(`location.hash === '#/jobs/thumbs'`, 1000); await io.settle();
    },
    assert: async (io) => {
      const left = [];
      const s1 = await io.eval(DETAIL_JS);
      if (s1?.title !== 'Thumbnail generation') left.push(`a job linked in the open detail shows “${s1?.title ?? 'no detail'}” (${await io.eval('location.hash')}) instead of Thumbnail generation`);
      if (!s1?.back) left.push('a detail on another detail shows no Back in its head');
      await browserBack(io);
      await io.until(`location.hash === '#/jobs/media-scan'`, 1000); await io.settle();
      const h2 = await io.eval('location.hash'), s2 = await io.eval(DETAIL_JS);
      if (h2 !== '#/jobs/media-scan' || s2?.title !== 'Media library scan') left.push(`Back from the stacked detail shows ${h2} (“${s2?.title ?? 'no detail'}”) instead of the first detail #/jobs/media-scan`);
      else {
        if (s2.back) left.push('the first detail still shows Back in its head');
        if (io.dy0 > 0 && Math.abs(s2.top - io.dy0) > 2) left.push(`Back returns to the first detail scrolled to ${s2.top} instead of where it was left (${io.dy0})`);
      }
      if (!(io.dy0 > 0)) left.push('scenario: the first detail did not scroll before the tap, the way back to its scroll position is not checked');
      await browserBack(io); await io.gone(DETAIL_OPEN, 800);
      if (await io.count(DETAIL_OPEN)) left.push('the second Back does not close the first detail');
      if ((await io.eval('location.hash')) !== '#/jobs') left.push(`the second Back shows ${await io.eval('location.hash')} instead of #/jobs`);
      await browserBack(io);
      if (!(await io.until(`location.hash === '#/overview'`, 1000))) left.push(`the third Back shows ${await io.eval('location.hash')} instead of the default view`);
      return left;
    } },
  { id: 'detail-back-button', page: 'board', hash: 'jobs', overlay: DETAIL_OPEN, focus: false,
    // the Back in the head of a stacked detail goes one level down, like the browser's Back; it adds nothing
    open: async (io) => {
      await io.press('.tn-content [data-key="media-scan"]');
      await io.until(`(${DETAIL_JS})?.title === 'Media library scan'`, 1500); await io.settle();
      await io.press(DETAIL_LINK('thumbs'));
      await io.until(`location.hash === '#/jobs/thumbs'`, 1000); await io.settle();
    },
    assert: async (io) => {
      const left = [];
      await io.press(DETAIL_SCOPE.map((s) => s + ' .tn-sheet-back').join(', '));
      await io.until(`location.hash === '#/jobs/media-scan'`, 1000); await io.settle();
      const s = await io.eval(DETAIL_JS);
      if (s?.title !== 'Media library scan') left.push(`Back in the stacked detail's head shows ${await io.eval('location.hash')} (“${s?.title ?? 'no detail'}”) instead of the first detail`);
      await browserBack(io); await io.gone(DETAIL_OPEN, 800);
      if ((await io.eval('location.hash')) !== '#/jobs') left.push(`after Back in the head the browser's Back shows ${await io.eval('location.hash')} instead of #/jobs`);
      return left;
    } },
  { id: 'back-link', page: 'board', hash: 'overview', overlay: DETAIL_OPEN, focus: false,
    // a detail in place on the overview, then its “Open in Jobs”: one entry more – Back returns to the overview with that detail open and the page
    // where it was scrolled to, Back again closes the detail
    open: async (io) => {
      const p = await io.eval(`(() => { const rows = [...document.querySelectorAll('.tn-content .tn-row-btn[data-go="detail"]')].filter((r) => r.checkVisibility()); const r = rows[rows.length - 1];
        const top = r.getBoundingClientRect().top + scrollY - 72; scrollTo(0, Math.max(0, Math.min(top, document.scrollingElement.scrollHeight - innerHeight)));
        window.__y0 = Math.round(scrollY); window.__key = r.dataset.key; const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
      await io.tapAt(p.x, p.y);
      await io.until(`!!(${DETAIL_JS})`, 1500); await io.settle();
      io.t0 = (await io.eval(DETAIL_JS))?.title;
      await io.press(DETAIL_SCOPE.map((s) => s + ' .tn-btn[data-go="view"]').join(', '));
      await io.until(`location.hash.startsWith('#/jobs/')`, 1000); await io.settle();
    },
    assert: async (io) => {
      const left = [];
      const st = await io.eval(`({ hash: location.hash, key: window.__key, y0: window.__y0, w: innerWidth, nav: document.querySelector('.tn-nav-item.is-active')?.getAttribute('href') || null })`);
      if (st.hash !== `#/jobs/${st.key}`) left.push(`“Open in Jobs” shows ${st.hash} instead of #/jobs/${st.key}`);
      if (st.nav !== '#/jobs') left.push(`in the view the link opened the navigation marks ${st.nav} instead of #/jobs`);
      await browserBack(io);
      const want = `#/overview?open=${st.key}`;
      await io.until(`location.hash === ${JSON.stringify(want)} && !!(${DETAIL_JS})`, 1000); await io.settle();
      const b = await io.eval(`({ hash: location.hash, y: Math.round(scrollY) })`), d = await io.eval(DETAIL_JS);
      if (b.hash !== want || d?.title !== io.t0) left.push(`Back from the view a link opened shows ${b.hash} (“${d?.title ?? 'no detail'}”) instead of the overview with the detail it came from (${want})`);
      else if (st.y0 > 40 && Math.abs(b.y - st.y0) > 2) left.push(`Back returns to the overview scrolled to ${b.y} instead of where it was left (${st.y0})`);
      if (st.w < 600 && st.y0 < 40) left.push(`scenario: the overview did not scroll before the tap (${st.y0}), the way back to the scroll position is not checked`);
      await browserBack(io); await io.gone(DETAIL_OPEN, 800);
      if (await io.count(DETAIL_OPEN)) left.push('the second Back does not close the detail');
      if ((await io.eval('location.hash')) !== '#/overview') left.push(`the second Back shows ${await io.eval('location.hash')} instead of #/overview`);
      return left;
    } },
  { id: 'back-tab', page: 'board', hash: 'history', overlay: '.tn-seg-btn[aria-checked="true"]', focus: false,
    // a tab (a switch that writes a view parameter) replaces: Back leaves the view instead of walking through the tabs
    open: async (io) => { await io.press('.tn-content .tn-seg-btn[data-value="48h"]'); await io.until(`location.hash === '#/history?cpu=48h'`, 1000); await io.settle(); },
    assert: async (io) => {
      const left = [];
      if ((await io.eval('location.hash')) !== '#/history?cpu=48h') left.push(`the switch shows ${await io.eval('location.hash')} instead of #/history?cpu=48h`);
      await io.press('.tn-content .tn-seg-btn[data-value="24h"]'); await io.until(`location.hash === '#/history?cpu=24h'`, 1000); await io.settle();
      await browserBack(io);
      if (!(await io.until(`location.hash === '#/overview'`, 1000))) left.push(`Back after two tab changes shows ${await io.eval('location.hash')} instead of the default view (a tab adds no level)`);
      return left;
    } },
  { id: 'back-depth', page: 'board', hash: 'jobs/media-scan', overlay: DETAIL_OPEN, focus: false, when: (sz) => sz.w < 600 || sz.w >= 1000,
    // twelve details stacked by links: the way back holds MAX_LEVELS (8) entries – seven Backs reach the default view
    open: async (io) => {
      await io.press(DETAIL_SCOPE.map((s) => s + ' .tn-sheet-title').join(', ')); await sleep(60);
      for (let i = 0; i < 12; i++) {
        const to = (await io.eval('location.hash')) === '#/jobs/thumbs' ? 'media-scan' : 'thumbs';
        await io.press(DETAIL_LINK(to));
        await io.until(`location.hash === '#/jobs/${to}'`, 1000);
      }
      await io.settle();
    },
    assert: async (io) => {
      const steps = [];
      for (let i = 0; i < 10; i++) {
        const h0 = await io.eval('location.hash');
        if (h0 === '#/overview') break;
        await browserBack(io); await io.until(`location.hash !== ${JSON.stringify(h0)}`, 1000);
        steps.push(await io.eval('location.hash'));
      }
      return steps.length === 7 && steps.at(-1) === '#/overview' ? [] : [`after twelve stacked details Back walks ${steps.length} steps (${steps.join(', ')}) instead of seven to the default view`];
    } },
  { id: 'sub-back-scroll', page: 'board', hash: 'overview', overlay: '.tn-toolbar-back', focus: false,
    // the toolbar's Back on a subpage returns to the page below where it was left (0.38.1: the browser's own scroll restoration put it at its top)
    open: async (io) => {
      const p = await io.eval(`(() => { const r = document.querySelector('.tn-content .tn-row-btn[data-go="sub"]'); const top = r.getBoundingClientRect().top + scrollY - 72;
        scrollTo(0, Math.max(0, Math.min(top, document.scrollingElement.scrollHeight - innerHeight)));
        window.__y0 = Math.round(scrollY); const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
      await io.tapAt(p.x, p.y);
      await io.until(`location.hash.startsWith('#/hosts/')`, 1000); await io.settle();
      await io.eval('(() => { scrollTo(0, document.scrollingElement.scrollHeight); return true; })()');   // read down the subpage first
      await sleep(100);
    },
    assert: async (io) => {
      const left = [];
      await io.press('.tn-toolbar-back');
      if (!(await io.until(`location.hash === '#/overview'`, 1000))) left.push(`the toolbar's Back shows ${await io.eval('location.hash')} instead of #/overview`);
      await sleep(150);
      const b = await io.eval(`({ y: Math.round(scrollY), y0: window.__y0, w: innerWidth })`);
      if (b.y0 > 40 && Math.abs(b.y - b.y0) > 2) left.push(`the toolbar's Back returns to the overview scrolled to ${b.y} instead of where it was left (${b.y0})`);
      if (b.w < 600 && b.y0 < 40) left.push(`scenario: the overview did not scroll before the tap (${b.y0}), the way back to the scroll position is not checked`);
      return left;
    } },
  { id: 'back-sheet', page: 'gallery', hash: 'states', overlay: 'dialog.tn-sheet[open]', focus: true,
    open: (io) => io.press('.tn-btn', 'Open sheet'),
    // a sheet closes on Back and nothing else changes
    assert: async (io) => {
      const left = [];
      await io.eval('history.back()'); await io.gone('dialog.tn-sheet[open]', 600);
      if (await io.count('dialog.tn-sheet[open]')) left.push('Back does not close the sheet');
      if ((await io.eval('location.hash')) !== '#/states') left.push(`Back on a sheet changes the view to ${await io.eval('location.hash')}`);
      return left;
    } },
  { id: 'back-confirm', page: 'gallery', hash: 'states', overlay: 'dialog.tn-confirm[open]', focus: 'modal',
    open: async (io) => {
      await io.eval(`${MOD}.then((m) => { window.__ans = 'open'; const b = m.button('Delete …', { variant: 'danger', onClick: () => m.confirm({ title: 'Delete?', danger: true }).then((v) => { window.__ans = v; }) });
        b.id = 'verify-delete'; document.querySelector('.tn-content').prepend(b); return true; })`);
      await io.press('#verify-delete'); await sleep(80);
    },
    // a confirm dialog closes on Back (answer: no) and nothing else changes
    assert: async (io) => {
      const left = [];
      await io.eval('history.back()'); await io.gone('dialog.tn-confirm[open]', 600);
      if (await io.count('dialog.tn-confirm[open]')) left.push('Back does not close the confirm dialog');
      if (!(await io.until('window.__ans === false', 500))) left.push('Back does not answer false');   // the dialog's close event comes one task later
      if ((await io.eval('location.hash')) !== '#/states') left.push(`Back on a confirm dialog changes the view to ${await io.eval('location.hash')}`);
      return left;
    } },
  { id: 'back-viewer', page: 'gallery', hash: 'table?open=offsite-sync', overlay: 'dialog.tn-viewer[open]', focus: true,
    // the image viewer opened from a detail (a board's photos): one touch first (it adds the missing entries), then the browser's Back closes the
    // viewer only, the next Back the detail, the next one goes to the default view
    open: async (io) => {
      await io.press('dialog.tn-sheet[open] .tn-sheet-title, .tn-inspector:not([hidden]) .tn-sheet-title'); await sleep(60);
      await io.eval(`${MOD}.then((m) => { m.openImageViewer(['./img/photo-1.svg', './img/photo-2.svg'], { index: 1 }); return true; })`);
      await sleep(80);
    },
    assert: async (io) => {
      const left = [], detail = 'dialog.tn-sheet[open], .tn-inspector:not([hidden])';
      await browserBack(io); await io.gone('dialog.tn-viewer[open]', 600);
      if (await io.count('dialog.tn-viewer[open]')) left.push('Back does not close the image viewer');
      if (!(await io.count(detail))) left.push('Back on the image viewer also closed the detail');
      if ((await io.eval('location.hash')) !== '#/table?open=offsite-sync') left.push(`Back on the image viewer changes the hash to ${await io.eval('location.hash')}`);
      await browserBack(io); await io.gone(detail, 600);
      if (await io.count(detail)) left.push('second Back does not close the detail');
      if ((await io.eval('location.hash')) !== '#/table') left.push(`second Back shows ${await io.eval('location.hash')} instead of #/table`);
      await browserBack(io);
      if (!(await io.until(`location.hash === '#/foundations'`, 1000))) left.push(`third Back shows ${await io.eval('location.hash')} instead of the default view`);
      return left;
    } },
  { id: 'image-viewer', page: 'gallery', hash: 'states', overlay: 'dialog.tn-viewer[open]', focus: true,
    open: (io) => io.press('.tn-imgstrip-btn'),
    // a thumbnail opens the viewer at its image; arrow keys page (no wrap, the button at an end is hidden), a swipe pages on touch, Esc closes and
    // gives the focus back to the thumbnail of the image last shown, a tap beside the image closes, a swipe down closes
    assert: async (io) => {
      const left = [];
      const st = () => io.eval(`(() => { const d = document.querySelector('dialog.tn-viewer[open]'); if (!d) return null;
        return { count: d.querySelector('.tn-viewer-count').textContent, src: d.querySelector('.tn-viewer-slide.is-current .tn-viewer-img').getAttribute('src'),
          prev: d.querySelector('.tn-viewer-prev').checkVisibility(), next: d.querySelector('.tn-viewer-next').checkVisibility(), alt: d.querySelector('.tn-viewer-slide.is-current .tn-viewer-img').alt }; })()`);
      let s = await st();
      if (!s || s.count !== '1 / 6' || !/photo-1/.test(s.src)) return [`the first thumbnail opens ${JSON.stringify(s)}`];
      if (s.prev || !s.next) left.push('on the first image the previous button shows or the next button is missing');
      // the whole image is visible below the head (a larger file is scaled down, never cut)
      const fit = await io.eval(`(() => { const d = document.querySelector('dialog.tn-viewer[open]'); const i = d.querySelector('.tn-viewer-slide.is-current .tn-viewer-img').getBoundingClientRect(), hd = d.querySelector('.tn-viewer-head').getBoundingClientRect();
        const vw = document.documentElement.clientWidth, n = d.querySelector('.tn-viewer-next').getBoundingClientRect();   // never under a reserved scrollbar gutter
        return { ok: i.width > 0 && i.top >= hd.bottom - 1 && i.bottom <= innerHeight + 1 && i.left >= -1 && i.right <= vw + 1 && n.right <= vw + 1, r: [i.left, i.top, i.right, i.bottom, n.right, vw].map(Math.round).join(',') }; })()`);
      if (!fit.ok) left.push(`the image does not fit the free area below the head (${fit.r})`);
      if (s.alt !== 'Front view, image 1 of 6') left.push(`image name is “${s.alt}”`);
      // counter, close and paging lie over the picture (a zoomed image reaches under the head): each wears the viewer's own background, opaque –
      // beside an image of another aspect ratio it melts into the margin, over the picture the text stays readable (contrast ≥ 4.5 on that
      // background); targets ≥ 44 px, outside the zooming stage. Paging: a visible circle of about 36 px (the background's content box), 8–14 px
      // from the screen edge
      const chrome = await io.eval(`(() => { const d = document.querySelector('dialog.tn-viewer[open]');
        const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
        const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const p = cx.getImageData(0, 0, 1, 1).data; return { r: p[0], g: p[1], b: p[2], a: Math.round(p[3] / 2.55) / 100 }; };   // any CSS colour (oklch too) as sRGB
        const lum = (rgb) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]); };
        const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
        const own = rgba(getComputedStyle(d).backgroundColor), vw = Math.min(document.documentElement.clientWidth, d.getBoundingClientRect().right);
        return [['counter', '.tn-viewer-badge'], ['close', '.tn-viewer-x'], ['next', '.tn-viewer-next']].map(([name, sel]) => {
          const el = d.querySelector(sel), s = getComputedStyle(el), bg = rgba(s.backgroundColor), fg = rgba(s.color), r = el.getBoundingClientRect();
          const same = bg.a === 1 && ['r', 'g', 'b'].every((k) => Math.abs(bg[k] - own[k]) <= 1);
          const fgOn = [fg.r, fg.g, fg.b].map((v, i) => v * fg.a + [bg.r, bg.g, bg.b][i] * (1 - fg.a));
          const pad = s.backgroundClip === 'content-box' ? parseFloat(s.paddingRight) || 0 : 0;
          return { name, same, bg: s.backgroundColor, own: getComputedStyle(d).backgroundColor, contrast: Math.round(ratio(fgOn, [bg.r, bg.g, bg.b]) * 100) / 100,
            w: Math.round(r.width), h: Math.round(r.height), circle: Math.round(r.width - 2 * pad), gap: Math.round(vw - (r.right - pad)),
            inStage: !!el.closest('.tn-viewer-stage'), button: el.tagName === 'BUTTON' };
        }); })()`);
      for (const c of chrome) {
        if (!c.same) left.push(`the ${c.name} does not wear the viewer background (${c.bg} on ${c.own})`);
        if (c.contrast < 4.5) left.push(`the ${c.name} is not readable (contrast ${c.contrast} on its background)`);
        if (c.button && (c.w < 44 || c.h < 44)) left.push(`the ${c.name} button is ${c.w}×${c.h} px, below 44 px`);
        if (c.inStage) left.push(`the ${c.name} lies inside the stage and zooms with the picture`);
        if (c.name === 'next' && (c.circle < 34 || c.circle > 38)) left.push(`the paging circle is ${c.circle} px, not about 36 px`);
        if (c.name === 'next' && (c.gap < 8 || c.gap > 14)) left.push(`the paging circle is ${c.gap} px from the screen edge, not 8–14 px`);
      }
      await io.key('ArrowRight', 39); await sleep(40);
      s = await st();
      if (s.count !== '2 / 6' || !/photo-2/.test(s.src)) left.push(`ArrowRight shows ${s.count}`);
      await io.key('End', 35); await sleep(40);
      s = await st();
      if (s.count !== '6 / 6' || s.next || !s.prev) left.push(`End shows ${s.count}, next button ${s.next ? 'visible' : 'hidden'}`);
      await io.key('ArrowRight', 39); await sleep(40);
      if ((await st()).count !== '6 / 6') left.push('ArrowRight on the last image wraps');
      if (io.mobile) {
        const c = await io.eval(`(() => { const r = document.querySelector('dialog.tn-viewer[open] .tn-viewer-stage').getBoundingClientRect(); return { x: Math.round(r.left + r.width * 0.7), y: Math.round(r.top + r.height / 2) }; })()`);
        await io.swipe(c.x, c.y, 160); await sleep(250);
        if ((await st()).count !== '5 / 6') left.push(`a swipe to the right shows ${(await st()).count} instead of 5 / 6`);
      }
      await io.key('Escape'); await io.gone('dialog.tn-viewer[open]', 600);
      if (await io.count('dialog.tn-viewer[open]')) return [...left, 'Esc does not close the viewer'];
      const back = await io.eval(`(() => { const b = [...document.querySelectorAll('.tn-imgstrip-btn')]; return b.indexOf(document.activeElement); })()`);
      if (back !== (io.mobile ? 4 : 5)) left.push(`after Esc the focus is on thumbnail ${back + 1}, not on the image last shown`);
      if ((await io.eval('location.hash')) !== '#/states') left.push(`closing the viewer changed the hash to ${await io.eval('location.hash')}`);
      // a tap beside the image (the stage's left edge, below the head, the image is centred and narrower) closes
      await io.press('.tn-imgstrip-btn', ''); await io.until(`!!document.querySelector('dialog.tn-viewer.is-open')`, 500); await sleep(60);
      const edge = await io.eval(`(() => { return { x: Math.round(innerWidth / 2), y: Math.round(innerHeight - 6), hit: document.elementFromPoint(innerWidth / 2, innerHeight - 6)?.className || '' }; })()`);
      await io.tapAt(edge.x, edge.y); await io.gone('dialog.tn-viewer[open]', 900);   // a single tap waits for a possible second one first
      if (await io.count('dialog.tn-viewer[open]')) left.push(`a tap beside the image (on ${edge.hit}) does not close the viewer`);
      return left;
    } },
  { id: 'image-column', page: 'gallery', hash: 'states', overlay: 'dialog.tn-viewer[open]', focus: true,
    // the image page (imageStrip({ column: true })): a tap on the third image opens the viewer there, the images lie one under the other and are
    // never wider than the content, and Back closes the viewer while the page stays where it was
    open: async (io) => {
      const p = await io.eval(`(() => { const b = [...document.querySelectorAll('.g-imgcol .tn-imgstrip-btn')][2]; if (!b) return null;
        b.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      if (!p) throw Object.assign(new Error('the gallery has no image column'), { missing: true });
      await io.tapAt(p.x, p.y);
      await io.until(`!!document.querySelector('dialog.tn-viewer[open]')`, 1000);
    },
    assert: async (io) => {
      const left = [];
      const st = await io.eval(`(() => { const d = document.querySelector('dialog.tn-viewer[open]'); if (!d) return null; const sl = d.querySelector('.tn-viewer-slide.is-current');
        return { count: d.querySelector('.tn-viewer-count').textContent, src: sl ? sl.querySelector('.tn-viewer-img').getAttribute('src') : '' }; })()`);
      if (!st) return ['a tap on the third image does not open the viewer'];
      if (st.count !== '3 / 4' || !/scene-1/.test(st.src)) left.push(`the third image opens ${st.count} (${st.src})`);
      const layout = await io.eval(`(() => { const u = document.querySelector('.g-imgcol'), ur = u.getBoundingClientRect();
        return { left: Math.round(ur.left), right: Math.round(ur.right), width: Math.round(ur.width),
          imgs: [...u.querySelectorAll('.tn-imgstrip-btn')].map((b) => { const r = b.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top + scrollY), w: Math.round(r.width) }; }) }; })()`);
      for (const [i, b] of layout.imgs.entries()) {
        if (b.l < layout.left - 1 || b.l + b.w > layout.right + 1 || b.w > layout.width + 1) left.push(`image ${i + 1} is wider than the content (${b.w} of ${layout.width} px)`);
        if (i && b.l !== layout.imgs[0].l) left.push(`image ${i + 1} does not stand under the first one (left ${b.l} against ${layout.imgs[0].l})`);
        if (i && b.t <= layout.imgs[i - 1].t) left.push(`image ${i + 1} does not stand below image ${i} (top ${b.t} against ${layout.imgs[i - 1].t})`);
      }
      const y0 = await io.eval('Math.round(scrollY)');
      await browserBack(io); await io.gone('dialog.tn-viewer[open]', 600);
      if (await io.count('dialog.tn-viewer[open]')) left.push('Back does not close the viewer');
      const y = await io.eval('Math.round(scrollY)');
      if (Math.abs(y - y0) > 1) left.push(`the page moves from ${y0} to ${y} when the viewer closes`);
      return left;
    } },
  { id: 'image-zoom', page: 'gallery', hash: 'states', overlay: 'dialog.tn-viewer[open]', focus: true,
    open: (io) => io.press('.tn-imgstrip-btn'),
    // the carousel and the zoom, on image 2 of 6 (neighbours on both sides): a double tap steps 1× → 2× → 3.5× → 1× and never closes; on touch
    // the neighbour is loaded and in view while a finger drags; zoomed, a drag pans inside the limits, a drag down does not close, and only a
    // drag beyond the image's edge pages (the new image at 1×); a pinch zooms; zoomed, a fast drag glides on (not with reduced motion) and a new
    // finger holds it; a single tap beside the image closes after the double-tap wait
    assert: async (io) => {
      const left = [];
      const VIEW = 'dialog.tn-viewer[open]';
      const look = () => io.eval(`(() => { const d = document.querySelector('${VIEW}'); if (!d) return null;
        const sl = d.querySelector('.tn-viewer-slide.is-current'), img = sl.querySelector('.tn-viewer-img'), tr = getComputedStyle(img).transform;
        const m = new DOMMatrix(tr === 'none' ? undefined : tr), f = sl.querySelector('.tn-viewer-frame').getBoundingClientRect(), r = img.getBoundingClientRect();
        return { count: d.querySelector('.tn-viewer-count').textContent, s: Math.round(m.a * 100) / 100, tx: Math.round(m.e), ty: Math.round(m.f),
          lx: Math.round(Math.max(0, (m.a * img.offsetWidth - f.width) / 2)), ly: Math.round(Math.max(0, (m.a * img.offsetHeight - f.height) / 2)),
          cx: Math.round(f.left + f.width / 2), cy: Math.round(f.top + f.height / 2), bottom: Math.round(Math.min(innerHeight - 6, r.bottom + (innerHeight - r.bottom) / 2)) }; })()`);
      // look() is null once the viewer is gone; st() is for every place that reads the state and needs the viewer: a closed viewer there is a finding
      // ("overlay-missing", naming the step), never a null read that aborts the whole measurement
      const st = async () => { const z = await look(); if (!z) throw Object.assign(new Error('the viewer is gone where the scenario still needs it (a tap or key closed it earlier)'), { missing: true }); return z; };
      // the slide after the current one: its image loaded and decoded, and (while a finger drags) partly in view
      const nextSlide = () => io.eval(`(() => { const d = document.querySelector('${VIEW}'); const sl = d.querySelector('.tn-viewer-slide.is-current + .tn-viewer-slide'); if (!sl) return null;
        const img = sl.querySelector('.tn-viewer-img'), r = img.getBoundingClientRect();
        return { ready: img.complete && img.naturalWidth > 0, inView: r.width > 0 && r.left < document.documentElement.clientWidth - 20 && r.right > 0, left: Math.round(r.left) }; })()`);
      // wait for the image to come to rest instead of a fixed pause. Judged per animation frame, in the page, from a fresh start on every call: the
      // visible count, the current and next slide's position and the zoom are identical in three frames in a row and nothing in the viewer is
      // animating (CSS transition; the glide is script-driven and not in getAnimations, but it moves the zoom on every frame). A call never
      // inherits a "calm" from the call before (a counter kept in the page made the wait return at once, before the first frame of a glide that
      // had just been released, under load: found 29.11.2026), and it needs at least two frames of its own, so a change the last input has
      // only just caused is seen before the page counts as resting. Resolves true at rest or when the viewer is gone, false after max ms.
      const calm = (max = 1500) => io.eval(`new Promise((resolve) => {
        const t0 = performance.now(); let prev = null, same = 0;
        const tick = () => {
          const d = document.querySelector('${VIEW}'); if (!d) return resolve(true);
          const sl = d.querySelector('.tn-viewer-slide.is-current'), nx = sl.nextElementSibling, img = sl.querySelector('.tn-viewer-img');
          const k = [d.querySelector('.tn-viewer-count').textContent, getComputedStyle(img).transform, sl.getBoundingClientRect().left, nx ? nx.getBoundingClientRect().left : 0].join('|');
          same = k === prev ? same + 1 : 0; prev = k;
          if (same >= 2 && d.getAnimations({ subtree: true }).length === 0) return resolve(true);
          if (performance.now() - t0 >= ${max}) return resolve(false);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      })`);
      // a double tap: both taps carry exact event times (40 ms down, 60 ms between, DOUBLE_TAP_MS is 300) instead of pauses this process may
      // overshoot on a loaded host; two taps that miss the window are two single taps, and the second one closes the viewer. The mouse needs the
      // same: its clicks take their event.timeStamp from the engine as well, so two clicks sent 60 ms apart arrived more than 300 ms apart under
      // load (a flaky "two single taps"); the clickCount makes the pair a real double click (1, then 2). All events of one pair go out at once
      // (Promise.all) instead of one round trip after the other: the viewer starts a real setTimeout(DOUBLE_TAP_MS) for the first tap, so a loaded
      // host's round trips between the events could let it fire before the second tap and turn one double tap into two single ones. CDP keeps the
      // order of the commands sent together; the events reach the renderer's input queue before that timer.
      const dbl = async (x, y) => {
        if (io.mobile) {
          const t0 = Date.now() / 1000, ev = (type, ms) => io.page.send('Input.dispatchTouchEvent', { type, timestamp: t0 + ms / 1000, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(x), y: Math.round(y), id: 0 }] });
          await Promise.all([ev('touchStart', 0), ev('touchEnd', 40), ev('touchStart', 100), ev('touchEnd', 140)]);
        } else {
          const t0 = Date.now() / 1000, px = Math.round(x), py = Math.round(y);
          const ev = (type, ms, clickCount) => io.page.send('Input.dispatchMouseEvent', { type, timestamp: t0 + ms / 1000, x: px, y: py, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount, pointerType: 'mouse' });
          await io.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, button: 'none', clickCount: 0, pointerType: 'mouse' });
          await Promise.all([ev('mousePressed', 0, 1), ev('mouseReleased', 40, 1), ev('mousePressed', 100, 2), ev('mouseReleased', 140, 2)]);
        }
        await calm();
      };
      const tp = (type, pts) => io.page.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: Math.round(p.x), y: Math.round(p.y), id })) });
      // a finger drag in 8 steps; end: false keeps the finger down (for a look during the drag), finish() lifts it
      const drag = async (x, y, dx, dy, end = true) => {
        await tp('touchStart', [{ x, y }]); await sleep(30);
        for (let i = 1; i <= 8; i++) { await tp('touchMove', [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }]); await sleep(16); }
        if (end) { await tp('touchEnd', []); await calm(); }
      };
      const lift = async () => { await tp('touchEnd', []); await calm(); };
      await io.key('ArrowRight', 39); await calm();
      let s = await look();
      if (!s || s.count !== '2 / 6') return [`ArrowRight shows ${JSON.stringify(s)} instead of 2 / 6`];
      const steps = [];
      for (let i = 0; i < 4; i++) { await dbl(s.cx, s.cy); const z = await look(); steps.push(z ? z.s : 'closed'); }
      if (steps.join(' ') !== '2 3.5 1 2') left.push(`double taps step through ${steps.join(' → ')} instead of 2 → 3.5 → 1 → 2`);
      if (!(await io.count(VIEW))) return [...left, 'a double tap closed the viewer'];
      if (io.mobile) {
        // zoomed 2×: a drag down pans (here: nothing to pan vertically) and does not close
        s = await st();
        await drag(s.cx, s.cy, 0, 200);
        let z = await look();
        if (!z) return [...left, 'a drag down on a zoomed image closes the viewer'];
        if (z.s !== 2 || Math.abs(z.ty) > z.ly + 1) left.push(`a drag down at 2× leaves scale ${z.s}, shift ${z.ty} (limit ${z.ly})`);
        // a short drag left pans the image and stays on it (its edge is not reached)
        await drag(s.cx, s.cy, -Math.round(z.lx * 0.6), 0);
        z = await st();
        if (z.count !== '2 / 6') left.push(`a drag inside the zoomed image pages to ${z.count} before its edge`);
        else if (!(z.tx < -5) || Math.abs(z.tx) > z.lx + 1) left.push(`a drag inside the zoomed image shifts it by ${z.tx} (limit ${z.lx})`);
        // a long drag on: the image stops at its edge, the rest pulls the next slide in; on release it pages and the new image is at 1×
        await drag(s.cx, s.cy, -Math.round(z.lx + 200), 0, false);
        const mid = await st(), nb = await nextSlide();
        if (Math.abs(mid.tx + mid.lx) > 1) left.push(`the zoomed image does not stop at its edge (${mid.tx}, limit -${mid.lx})`);
        if (!nb || !nb.ready || !nb.inView) left.push(`dragging beyond the zoomed image's edge does not pull the next image in (${JSON.stringify(nb)})`);
        await lift();
        z = await st();
        if (z.count !== '3 / 6' || z.s !== 1) left.push(`a drag beyond the zoomed image's edge shows ${z.count} at ${z.s}× instead of 3 / 6 at 1×`);
        // at 1×: the neighbour is loaded and slides in with the finger (never black); dragged back, nothing pages
        await drag(z.cx, z.cy, -120, 0, false);
        const nb2 = await nextSlide();
        if (!nb2 || !nb2.ready || !nb2.inView) left.push(`while a finger drags, the next image is not in view or not loaded (${JSON.stringify(nb2)})`);
        await tp('touchMove', [{ x: z.cx, y: z.cy }]); await lift();
        if ((await st()).count !== '3 / 6') left.push('a drag that comes back to its start pages');
        // a pinch from 60 to 220 px apart zooms in about the fingers' centre
        await tp('touchStart', [{ x: z.cx - 30, y: z.cy }, { x: z.cx + 30, y: z.cy }]); await sleep(30);
        for (let i = 1; i <= 8; i++) { const h2 = 30 + (80 * i) / 8; await tp('touchMove', [{ x: z.cx - h2, y: z.cy }, { x: z.cx + h2, y: z.cy }]); await sleep(16); }
        await lift();
        const p = await look();
        if (!p || !(p.s > 2)) left.push(`a pinch to the 3.7-fold distance gives scale ${p && p.s}`);
        // fling: zoomed, a fast drag that is released while moving glides on in its direction and slows down; it never pages; a new finger holds
        // it where it is (and that press does not close); with reduced motion the image stops where the finger lifted
        // The release speed is measured from the events' own times (FLING_WINDOW, FLING_IDLE = 40 ms), so the events carry exact CDP timestamps
        // instead of depending on how fast this process can send them: on a loaded host the pauses between the sends stretched past FLING_IDLE and
        // the release counted as a resting finger (no glide: a flaky "stops where the finger lifts", found 29.11.2026).
        const fast = async (dx) => {   // 60 px in 6 moves of 8 ms (1 px/ms), released 8 ms after the last move
          const t0 = Date.now() / 1000, ev = (type, ms, x) => io.page.send('Input.dispatchTouchEvent', { type, timestamp: t0 + ms / 1000, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(x), y: Math.round(p.cy), id: 0 }] });
          await ev('touchStart', 0, p.cx);
          for (let i = 1; i <= 6; i++) await ev('touchMove', 20 + 8 * i, p.cx + (dx * i) / 6);
          await ev('touchEnd', 20 + 8 * 7, p.cx + dx);
        };
        if (p && p.s > 2 && p.lx > 300) {
          let f0 = await st();
          if (f0.count !== '3 / 6') f0 = null;
          if (f0) {
            await fast(-60); await sleep(30);
            const a1 = await st(); await calm(2500);   // the glide runs out
            const a2 = await st();
            if (a2.count !== f0.count) left.push(`a fling inside the zoomed image pages to ${a2.count}`);
            else if (!(a2.tx < a1.tx - 20)) left.push(`a fast drag on a zoomed image stops where the finger lifts (${a1.tx} → ${a2.tx} px, no glide)`);
            else if (Math.abs(a2.tx) > a2.lx + 1) left.push(`the glide goes beyond the image's edge (${a2.tx}, limit ${a2.lx})`);
            // a new finger during the glide holds the image
            await fast(60); await sleep(30);
            await tp('touchStart', [{ x: p.cx, y: p.cy }]); await sleep(30);
            const h1 = await st(); await sleep(150);
            const h2 = await st();
            if (Math.abs(h2.tx - h1.tx) > 1) left.push(`a finger on a gliding image does not stop it (${h1.tx} → ${h2.tx} px)`);
            await tp('touchEnd', []); await sleep(450);
            if (!(await io.count(VIEW))) return [...left, 'the finger that stopped a glide closed the viewer'];
            // reduced motion: no glide
            await io.page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
            await fast(-60); await sleep(30);
            const r1 = await st(); await sleep(200);
            const r2 = await st();
            await io.page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
            if (Math.abs(r2.tx - r1.tx) > 1) left.push(`with reduced motion a zoomed image still glides (${r1.tx} → ${r2.tx} px)`);
            await calm(2500);   // a faulty glide is over before the next taps (a press on a gliding image is no tap)
          } else left.push('before the fling check the viewer is not on image 3 / 6');
        } else left.push(`the pinch left no room for a fling check (${JSON.stringify(p)})`);
      }
      // a double tap beside the image zooms there and never closes; a single tap beside it closes, but only after the double-tap wait
      s = await st();
      await dbl(s.cx, s.bottom);
      if (!(await io.count(VIEW))) return [...left, 'a double tap beside the image closes the viewer'];
      await io.key('-'); await calm();   // back to 1× (zoomed on a wide screen the image covers everything: no "beside" left)
      const back = await look();
      if (!back) return [...left, 'the viewer is gone after a double tap beside the image and the - key (a late single tap closed it, or the key did)'];
      if (back.s !== 1) left.push('the - key does not zoom back to 1×');
      await io.tapAt(s.cx, back.bottom); await sleep(120);
      if (!(await io.count(VIEW))) left.push('a single tap closes before the double-tap wait is over');
      await io.gone(VIEW, 900);
      if (await io.count(VIEW)) left.push('a single tap beside the image does not close the viewer');
      return left;
    } },
  { id: 'back-drawer', page: 'board', hash: 'jobs', overlay: '.tn-sidebar', when: (sz) => sz.w < 1000,
    open: (io) => io.press('.tn-sb-toggle'),
    // the phone drawer closes on Back and nothing else changes
    assert: async (io) => {
      const left = [];
      await io.eval('history.back()');
      if (!(await io.until(`document.querySelector('.tn-app').dataset.drawer !== 'open'`, 800))) left.push('Back does not close the drawer');
      if ((await io.eval('location.hash')) !== '#/jobs') left.push(`Back on the drawer changes the view to ${await io.eval('location.hash')}`);
      return left;
    } },
  { id: 'exit-hint', page: 'board', hash: 'overview', overlay: '.tn-toolbar-title', focus: false, when: (sz) => sz.mobile,
    // installed app (emulated display-mode standalone): Back on the default view shows the exit hint and stays; a browser tab has none
    open: async (io) => {
      await io.page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'display-mode', value: 'standalone' }] });
      if (!(await io.eval(`matchMedia('(display-mode: standalone)').matches`))) {
        // this Chrome ignores the emulated display-mode (157 does): a script answers matchMedia for display-mode as an installed app, before the kit loads
        const { identifier } = await io.page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const mm = window.matchMedia.bind(window);
          window.matchMedia = (q) => /display-mode/.test(q) ? { matches: /standalone/.test(q), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false } : mm(q); })()` });
        await io.page.send('Page.reload', {});
        await sleep(200); await io.until(`document.readyState === 'complete' && !!document.querySelector('.tn-toolbar-title')?.textContent`, 3000); await io.settle();
        await io.page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
      }
      await io.press('.tn-toolbar-title');   // the first touch sets the entry that catches Back
    },
    assert: async (io) => {
      const left = [];
      if (!(await io.eval(`matchMedia('(display-mode: standalone)').matches`))) return ['display-mode standalone could not be emulated'];
      await io.eval('history.back()');
      const hint = await io.until(`[...document.querySelectorAll('.tn-toast')].some((e) => e.textContent.includes('Press back again to close'))`, 1000);
      if (!hint) left.push('Back on the default view of an installed app shows no exit hint');
      if ((await io.eval('location.hash')) !== '#/overview') left.push(`the exit hint changed the view to ${await io.eval('location.hash')}`);
      return left;
    } },
  { id: 'detail', page: 'board', hash: 'jobs', overlay: 'dialog.tn-sheet[open], .tn-inspector:not([hidden])', focus: 'modal',
    open: (io) => io.press('[data-key="offsite-sync"], tr[data-key="offsite-sync"], .tn-row-btn', 'Offsite archive sync') },
  { id: 'touch-press', page: 'board', hash: 'jobs', overlay: '.tn-toolbar-title', focus: false, when: (sz) => sz.mobile,
    // round 11 (HL board on a phone): a touch that starts a scroll or a swipe on a row lights nothing up (no .is-down, no :active colour
    // while the finger rests); a real tap (down and up in place) shows a short pressed flash that goes away by itself
    open: (io) => io.until(`!!document.querySelector('[data-key="offsite-sync"]')`, 3000),
    assert: async (io) => {
      const left = [];
      const tp = (type, px, py) => io.page.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y: py, id: 0 }] });
      await io.eval(`(() => { window.__downs = []; new MutationObserver((ms) => { for (const m of ms) if (m.target.classList?.contains('is-down')) window.__downs.push(m.target.tagName); })
        .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); document.querySelector('[data-key="offsite-sync"]').scrollIntoView({ block: 'center', behavior: 'instant' }); return null; })()`);
      const SEL = JSON.stringify('[data-key="offsite-sync"]');
      const look = () => io.eval(`(() => { const r = document.querySelector(${SEL}); const td = r.querySelector('td'); const b = r.getBoundingClientRect();
        return { bg: getComputedStyle(r).backgroundColor + '|' + (td ? getComputedStyle(td).backgroundColor : ''), x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), down: r.classList.contains('is-down') }; })()`);
      const rest = await look();
      // the thumb rests on the row, then scrolls the page up
      await tp('touchStart', rest.x, rest.y); await sleep(180);
      const held = await look();
      if (held.bg !== rest.bg || held.down) left.push('a finger resting on a row (start of a scroll) already shows the pressed state');
      for (let i = 1; i <= 10; i++) { await tp('touchMove', rest.x, rest.y - 12 * i); await sleep(16); }
      await tp('touchEnd', rest.x, rest.y - 120); await sleep(250);
      // a sideways swipe across the row
      const r2 = await look();
      await tp('touchStart', r2.x, r2.y); await sleep(30);
      for (let i = 1; i <= 10; i++) { await tp('touchMove', r2.x - 14 * i, r2.y); await sleep(16); }
      await tp('touchEnd', r2.x - 140, r2.y); await sleep(250);
      const n = await io.eval('window.__downs.length');
      if (n) left.push(`a scroll or a swipe that started on a row set the pressed state ${n}×`);
      if (await io.eval(`!!document.querySelector('dialog.tn-sheet[open], .tn-inspector:not([hidden])')`)) left.push('a scroll that started on a row opened its detail');
      // a real tap: a short flash, then gone
      const r3 = await look();
      await tp('touchStart', r3.x, r3.y); await sleep(40); await tp('touchEnd', r3.x, r3.y);
      if (!(await io.until('window.__downs.length > 0', 400))) left.push('a real tap on a row shows no pressed flash');
      if (!(await io.until(`!document.querySelector('.is-down')`, 1000))) left.push('the pressed flash after a tap does not go away');
      return left;
    } },
  { id: 'detail-mark-cleared', page: 'board', hash: 'jobs', overlay: '.tn-toolbar-title', focus: false,
    // round 11 (HL board, phone): a row is marked while its detail is open and looks like every other row once the detail is closed, by
    // any path – here the close button and Back, on a phone also after the tap left its (sticky) :hover on the row, beside an inspector
    // also Escape. Checked: no is-selected, no aria-current, the row's colour (row and cell) equals the colour it had before the tap.
    open: (io) => io.until(`!!document.querySelector('[data-key="offsite-sync"]')`, 3000),
    assert: async (io) => {
      const left = [];
      const KEY = JSON.stringify('[data-key="offsite-sync"]');
      const DET = 'dialog.tn-sheet[open], .tn-inspector:not([hidden])';
      const look = () => io.eval(`(() => { const r = document.querySelector(${KEY}); const td = r.querySelector('td');
        return { bg: getComputedStyle(r).backgroundColor + '|' + (td ? getComputedStyle(td).backgroundColor : ''), sel: r.classList.contains('is-selected'), cur: r.hasAttribute('aria-current') }; })()`);
      const rest = await look();
      const inspector = io.size.w >= 1000;
      const closers = [
        ['the close button', () => io.press(`dialog.tn-sheet[open] .tn-sheet-head .tn-iconbtn, .tn-inspector:not([hidden]) .tn-sheet-head .tn-iconbtn`)],
        ['Back', () => io.eval('(history.back(), null)')],
        ...(inspector ? [['Escape', () => io.key('Escape')]] : []),
      ];
      for (const [name, close] of closers) {
        await io.press('[data-key="offsite-sync"]');
        if (!(await io.until(`!!document.querySelector(${JSON.stringify(DET)})`, 2000))) { left.push(`a tap on the row opened no detail (before ${name})`); break; }
        await sleep(200);
        const open = await look();
        if (!open.cur) left.push('the row whose detail is open has no aria-current');
        if (inspector && !open.sel) left.push('the row beside the open inspector is not marked');
        await close();
        await io.gone(DET, 1500); await sleep(250);
        const after = await look();
        if (after.sel || after.cur || after.bg !== rest.bg) left.push(`after closing the detail with ${name} the row stays marked (${[after.sel && 'is-selected', after.cur && 'aria-current', after.bg !== rest.bg && `colour ${after.bg}`].filter(Boolean).join(', ')})`);
      }
      return left;
    } },
  { id: 'table-sort-dir', page: 'board', hash: 'jobs', overlay: '.tn-table-dir', focus: false, when: (sz) => sz.w < 700,
    // round 11: in list mode the direction is a button of its own beside the column menu – an arrow, aria-label ascending/descending; one tap
    // reverses the rows and the arrow, the column stays
    open: (io) => io.until(`!!document.querySelector('.tn-table-wrap.is-list .tn-table-dir')`, 3000),
    assert: async (io) => {
      const left = [];
      const st = () => io.eval(`(() => { const w = [...document.querySelectorAll('.tn-table-wrap.is-list')].find((x) => x.querySelector('.tn-table-dir')); const b = w.querySelector('.tn-table-dir');
        return { label: b.getAttribute('aria-label'), icon: b.querySelector('svg')?.innerHTML, col: w.querySelector('.tn-table-sortbar .tn-btn').textContent.trim(),
          keys: [...w.querySelectorAll('tbody tr[data-key]')].map((r) => r.dataset.key).join(',') }; })()`);
      const a = await st();
      if (!/^(Ascending|Descending)$/.test(a.label || '')) left.push(`the direction button is not labelled Ascending/Descending (${a.label})`);
      await io.press('.tn-table-wrap.is-list .tn-table-dir');
      await sleep(150);
      const b = await st();
      if (b.label === a.label) left.push('a tap on the direction button does not change the direction');
      if (b.col !== a.col) left.push(`a tap on the direction button changed the column (${a.col} → ${b.col})`);
      if (b.icon === a.icon) left.push('the arrow does not turn with the direction');
      if (b.keys === a.keys) left.push('a tap on the direction button does not reorder the rows');
      return left;
    } },
  { id: 'media-row', page: 'gallery', hash: 'rows', overlay: '.tn-mrow', focus: false, when: (sz) => sz.mobile,
    // mediaRow() (0.9.3, Markt-Scout listing rows): the whole row is the button, the title takes the full width beside the picture and up to
    // three lines, no chevron and no status dot; the picture keeps its square
    open: (io) => io.eval(`(() => { document.querySelector('.tn-mrow').scrollIntoView({ block: 'center', behavior: 'instant' }); return true; })()`),
    assert: async (io) => {
      const left = [];
      const st = await io.eval(`(() => { const row = document.querySelector('.tn-mrow'), title = row.querySelector('.tn-mrow-title'), main = row.querySelector('.tn-mrow-main');
        const media = row.querySelector('.tn-mrow-media').getBoundingClientRect(), r = row.getBoundingClientRect(), tr = title.getBoundingClientRect(), mr = main.getBoundingClientRect();
        const lh = parseFloat(getComputedStyle(title).lineHeight) || 20;
        return { button: row.tagName === 'BUTTON', chevron: !!row.querySelector('.tn-go'), dot: !!row.querySelector('.tn-row-status'),
          fullWidth: Math.abs(tr.right - mr.right) <= 1 && mr.right >= r.right - 24, lines: Math.round(tr.height / lh), clipped: title.scrollHeight > title.clientHeight + 1,
          square: Math.abs(media.width - media.height) <= 1 && media.width >= 56 }; })()`);
      if (!st.button) left.push('the media row is not a button');
      if (st.chevron || st.dot) left.push('the media row shows a chevron or a status dot');
      if (!st.fullWidth) left.push('the title does not take the full width beside the picture');
      if (st.lines > 3 || (st.clipped && st.lines !== 3)) left.push(`the long title takes ${st.lines} line(s)${st.clipped ? ' and is cut' : ''} (up to 3 lines, then "…", expected)`);
      if (!st.square) left.push('the picture is not a square of at least 56 px');
      return left;
    } },
  { id: 'media-grid', page: 'gallery', hash: 'media', overlay: '.g-shelf', focus: false,
    // mediaGrid() (0.30): 24 cards at first, the rest step by step while scrolling; every picture keeps its box before it loads (no jump); a redraw keeps the
    // drawn cards (id); the arrow keys move between the cards (mouse sizes); a tap opens the detail in the view
    open: (io) => io.eval(`(() => { document.querySelector('.g-shelf').scrollIntoView({ block: 'start', behavior: 'instant' }); return true; })()`),
    assert: async (io) => {
      const left = [];
      const n = () => io.eval(`document.querySelectorAll('.g-shelf .tn-mgrid > .tn-mcard').length`);
      const n0 = await n();
      // steps of 24: as many as the visible area and the look-ahead need, never all 120 (a desktop draws two steps at once)
      if (!(n0 >= 24 && n0 % 24 === 0 && n0 < 120)) left.push(`the grid draws ${n0} cards at first (steps of 24, fewer than all 120 expected)`);
      const box = await io.eval(`(() => { const c = [...document.querySelectorAll('.g-shelf .tn-mgrid > .tn-mcard .tn-mcard-media')]; if (c.length < 2) return null;
        const a = c[0].getBoundingClientRect(), z = c[c.length - 1].getBoundingClientRect(), img = c[c.length - 1].querySelector('img');
        return { w: a.width, h: a.height, zh: z.height, zw: z.width, loaded: !!img && img.complete && img.naturalWidth > 0 }; })()`);
      if (!box) return [...left, 'the grid has no cards'];
      if (Math.abs(box.h - box.w * 1.5) > 1.5) left.push(`a cover is ${Math.round(box.w)} × ${Math.round(box.h)} px (2:3 expected)`);
      if (Math.abs(box.zh - box.h) > 1 || Math.abs(box.zw - box.w) > 1) left.push(`the last drawn card's picture is ${Math.round(box.zw)} × ${Math.round(box.zh)} px, the first ${Math.round(box.w)} × ${Math.round(box.h)}${box.loaded ? '' : ' (its image has not loaded yet: the box must not wait for it)'}`);
      for (let i = 0; i < 8 && (await n()) < 120; i++) {   // the reader scrolls on: every time the end comes near, the next step is drawn
        const before = await n();
        await io.eval(`(() => { document.querySelector('.g-shelf .tn-grow-end').scrollIntoView({ block: 'end', behavior: 'instant' }); return null; })()`);
        await io.until(`document.querySelectorAll('.g-shelf .tn-mgrid > .tn-mcard').length > ${before}`, 1500);
      }
      if ((await n()) < 120) left.push(`scrolling on to the end of the grid drew only ${await n()} of 120 cards`);
      // a redraw of the view (fresh data) keeps the drawn cards: the reader is not thrown back
      const y0 = await io.eval('scrollY');
      await io.eval('(() => { window.tnApp.refresh(); return null; })()');
      await io.settle();
      const n2 = await n(), y1 = await io.eval('scrollY');
      if (n2 < 120) left.push(`after a redraw the grid draws ${n2} cards (it had 120)`);
      if (Math.abs(y1 - y0) > 4) left.push(`a redraw moved the page by ${Math.round(y1 - y0)} px`);
      if (!io.mobile) {
        // keyboard: Right to the neighbour, Down one row (as many cards as the first row holds), Home to the first
        const k = await io.eval(`(() => { const b = [...document.querySelectorAll('.g-shelf .tn-mgrid > .tn-mcard > .tn-mcard-btn')]; const t0 = b[0].getBoundingClientRect().top;
          const cols = b.filter((x) => Math.abs(x.getBoundingClientRect().top - t0) < 1).length; b[0].focus(); return { cols }; })()`);
        const at = () => io.eval(`[...document.querySelectorAll('.g-shelf .tn-mgrid > .tn-mcard > .tn-mcard-btn')].indexOf(document.activeElement)`);
        await io.key('ArrowRight', 39);
        if ((await at()) !== 1) left.push(`ArrowRight on the first card moves the focus to card ${await at()} (1 expected)`);
        await io.key('ArrowDown', 40);
        if ((await at()) !== 1 + k.cols) left.push(`ArrowDown moves the focus to card ${await at()} (${1 + k.cols} expected, one row of ${k.cols})`);
        await io.key('Home', 36);
        if ((await at()) !== 0) left.push(`Home moves the focus to card ${await at()} (0 expected)`);
      }
      // a tap on a card opens its detail in this view (detail in place)
      await io.press('.g-shelf .tn-mgrid > .tn-mcard > .tn-mcard-btn');
      if (!(await io.until(`location.hash.startsWith('#/media?open=book-') && !!document.querySelector('.tn-inspector .tn-figs, dialog.tn-sheet[open] .tn-figs')`, 1500))) left.push(`a tap on a card does not open its detail in the view (${await io.eval('location.hash')})`);
      return left;
    } },
  { id: 'sticky-top', page: 'gallery', hash: 'viewtabs', overlay: '.tn-content > .tn-segset > .tn-segbar', focus: false,
    // what sticks at the top of the content starts where it sticks (0.41): measured below the toolbar at the top of the page and scrolled by 200 px
    // – the same place, else it slides a few px up before it sticks. A tab bar first in the content; a table head (tableHead in a card) first in the
    // tab's pane, below a wrapper of the board's own; a table head first in the content; a table's head row first in the content
    open: (io) => io.eval(`(() => { const sp = document.createElement('div'); sp.style.height = '1600px'; sp.setAttribute('data-verify-ignore', ''); document.querySelector('.tn-content').append(sp); return null; })()`),
    assert: async (io) => {
      const left = [];
      const at = (sels, y) => io.eval(`new Promise((r) => { scrollTo(0, ${y}); requestAnimationFrame(() => requestAnimationFrame(() => { const tb = document.querySelector('.tn-toolbar').getBoundingClientRect().bottom;
        r(${JSON.stringify(sels)}.map((s) => { const e = document.querySelector(s); return e && e.checkVisibility() ? Math.round((e.getBoundingClientRect().top - tb) * 10) / 10 : null; })); })); })`);
      const same = async (what, sels) => {
        await io.settle();
        const a = await at(sels, 0), b = await at(sels, 200);
        sels.forEach((s, i) => {
          if (a[i] == null) left.push(`${what}: ${s} is not shown`);
          else if (Math.abs(a[i] - (b[i] ?? NaN)) > 0.5 || !(Math.abs(a[i] - (b[i] ?? NaN)) <= 0.5)) left.push(`${what}: ${s} starts ${a[i]} px below the toolbar and sticks at ${b[i]} px (it slides before it sticks)`);
        });
      };
      await same('a tab bar first in the content', ['.tn-content > .tn-segset > .tn-segbar']);
      // 0.51: on a phone the stuck tab bar reaches the screen edges (the content's side padding too) – a bleed card or hero below it is that
      // wide, and with a band only as wide as the content its rows and pictures showed beside the bar; wider it keeps the content's width
      const band = await io.eval(`(() => { const e = document.querySelector('.tn-content > .tn-segset > .tn-segbar'), b = e.getBoundingClientRect(), c = document.querySelector('.tn-content').getBoundingClientRect();
        const cs = getComputedStyle(document.querySelector('.tn-content')), pl = innerWidth < 600 ? 0 : parseFloat(cs.paddingLeft), pr = innerWidth < 600 ? 0 : parseFloat(cs.paddingRight);
        return { l: Math.round((b.left - c.left - pl) * 10) / 10, r: Math.round((c.right - pr - b.right) * 10) / 10, bg: getComputedStyle(e).backgroundColor }; })()`);
      if (Math.abs(band.l) > 0.5 || Math.abs(band.r) > 0.5) left.push(`the stuck tab bar is ${band.l} px off on the left and ${band.r} px on the right (${io.mobile ? 'the screen edges' : 'the content width'} expected; rows and pictures show beside it)`);
      if (/rgba\(0, 0, 0, 0\)|transparent/.test(band.bg)) left.push('the stuck tab bar has no background');
      // a list with tableHead first in the shown tab's pane (in a wrapper of the board's own), built with the kit
      const built = await io.eval(`(async () => { const k = await import('/js/tarn.js');
        const rows = Array.from({ length: 30 }, (_, i) => ({ id: 'r' + i, name: 'Host ' + (i + 1), cpu: i / 30 }));
        const mk = () => { const tbl = k.table({ columns: [{ key: 'name', label: 'Host', mobile: 'title' }, { key: 'cpu', label: 'CPU', align: 'right', mobile: 'value' }], rows, rowKey: (r) => r.id, sortBar: false, caption: 'Hosts' });
          return k.card({ flush: true, bleed: true }, k.tableHead({ table: tbl, count: () => rows.length + ' hosts' }), tbl); };
        window.__tnStickyMk = mk;
        const body = document.querySelector('.tn-content .tn-segpane-body'); if (!body) return false;
        const w = document.createElement('div'); w.append(mk()); body.prepend(w); return true; })()`);
      if (!built) return [...left, 'the tab pane of the view is missing'];
      await same('a table head first in a tab pane', ['.tn-content > .tn-segset > .tn-segbar', '.tn-content .tn-segpane-body .tn-thead']);
      // a table head first in the content
      await io.eval(`(() => { const c = document.querySelector('.tn-content'), sp = c.lastElementChild; c.replaceChildren(window.__tnStickyMk(), sp); return null; })()`);
      await same('a table head first in the content', ['.tn-content .tn-thead']);
      // a table's head row first in the content (a wide table; on a phone it is a list without a head row)
      if (!io.mobile) {
        await io.eval(`(async () => { const k = await import('/js/tarn.js'); const c = document.querySelector('.tn-content'), sp = c.lastElementChild;
          const rows = Array.from({ length: 30 }, (_, i) => ({ id: 'r' + i, name: 'Host ' + (i + 1), cpu: i / 30 }));
          c.replaceChildren(k.card({ flush: true }, k.table({ columns: [{ key: 'name', label: 'Host' }, { key: 'cpu', label: 'CPU', align: 'right' }], rows, rowKey: (r) => r.id, caption: 'Hosts' })), sp); return null; })()`);
        await same('a table first in the content', ['.tn-content .tn-table thead th']);
        // a table in a wrapper element below a table head (a grid/table switch, 0.43): its head row sticks right below the head
        await io.eval(`(async () => { const k = await import('/js/tarn.js'); const c = document.querySelector('.tn-content'), sp = c.lastElementChild;
          const rows = Array.from({ length: 30 }, (_, i) => ({ id: 'r' + i, name: 'Host ' + (i + 1), cpu: i / 30 }));
          const tbl = k.table({ columns: [{ key: 'name', label: 'Host' }, { key: 'cpu', label: 'CPU', align: 'right' }], rows, rowKey: (r) => r.id, sortBar: false, caption: 'Hosts' });
          const w = document.createElement('div'); w.append(tbl);
          c.replaceChildren(k.card({ flush: true, bleed: true }, k.tableHead({ table: tbl, count: () => rows.length + ' hosts' }), w), sp); return null; })()`);
        await io.settle();
        const gap = (y) => io.eval(`new Promise((r) => { scrollTo(0, ${y}); requestAnimationFrame(() => requestAnimationFrame(() => {
          const head = document.querySelector('.tn-content .tn-thead'), th = document.querySelector('.tn-content .tn-table thead th');
          r(head && th && head.checkVisibility() && th.checkVisibility() ? Math.round((th.getBoundingClientRect().top - head.getBoundingClientRect().bottom) * 10) / 10 : null); })); })`);
        const g0 = await gap(0), g200 = await gap(200);
        if (g0 == null || g200 == null) left.push('a table in a wrapper below a table head: the table head or its head row is not shown');
        else if (Math.abs(g0) > 0.5 || Math.abs(g200) > 0.5) {
          const off = Math.abs(g0) > 0.5 ? g0 : g200;
          left.push(`a table in a wrapper below a table head: its head row sticks ${off} px ${off < 0 ? 'above' : 'below'} the table head (0 px expected)`);
        }
      }
      return left;
    } },
  { id: 'sticky-top-filter', page: 'board', hash: 'jobs', overlay: '.tn-filterbar.is-main', focus: false, when: (sz) => sz.w >= 600,
    // the main filter bar first in the content and the table below it: both start where they stick (0.41; on a phone the bar sits in place)
    open: (io) => io.eval(`(() => { const sp = document.createElement('div'); sp.style.height = '1600px'; sp.setAttribute('data-verify-ignore', ''); document.querySelector('.tn-content').append(sp); return null; })()`),
    assert: async (io) => {
      await io.settle();
      const sels = ['.tn-content > .tn-filterbar.is-main', '.tn-content .tn-table thead th'];
      const at = (y) => io.eval(`new Promise((r) => { scrollTo(0, ${y}); requestAnimationFrame(() => requestAnimationFrame(() => { const tb = document.querySelector('.tn-toolbar').getBoundingClientRect().bottom;
        r(${JSON.stringify(sels)}.map((s) => { const e = document.querySelector(s); return e && e.checkVisibility() ? Math.round((e.getBoundingClientRect().top - tb) * 10) / 10 : null; })); })); })`);
      const a = await at(0), b = await at(200);
      // the table's head row only where the table is wide (narrower it is a list without one)
      return sels.flatMap((s, i) => (a[i] == null ? (i ? [] : [`${s} is not shown`]) : !(Math.abs(a[i] - (b[i] ?? NaN)) <= 0.5) ? [`${s} starts ${a[i]} px below the toolbar and sticks at ${b[i]} px (it slides before it sticks)`] : []));
    } },
  { id: 'media-rail-back', page: 'gallery', hash: 'media', overlay: '.g-rail-new', focus: false,
    // a row keeps its place when the page it stands on is taken out and put back (0.37: a board keeps its view's node, a subpage replaces it,
    // Back shows the same node – the rows started at 0): scrolled, the section removed and put back, the row stands where it was
    open: (io) => io.eval(`(() => { document.querySelector('.g-rail-new').scrollIntoView({ block: 'center', behavior: 'instant' }); return true; })()`),
    assert: async (io) => {
      const x0 = await io.eval(`(() => { const t = document.querySelector('.g-rail-new .tn-mrail-track'); t.scrollLeft = Math.round((t.scrollWidth - t.clientWidth) / 2); return new Promise((r) => setTimeout(() => r(t.scrollLeft), 150)); })()`);
      if (!(x0 > 0)) return [`the row does not scroll (${x0})`];
      const x1 = await io.eval(`(() => { const s = document.querySelector('.g-rail-new'), p = s.parentNode, n = s.nextSibling; s.remove();
        return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => { p.insertBefore(s, n);
          requestAnimationFrame(() => requestAnimationFrame(() => r(s.querySelector('.tn-mrail-track').scrollLeft))); }))); })()`);
      return Math.abs(x1 - x0) > 2 ? [`taken out and put back, the row stands at ${Math.round(x1)} px (it was at ${Math.round(x0)} px)`] : [];
    } },
  { id: 'media-rail', page: 'gallery', hash: 'media', overlay: '.g-rail-dev', focus: false,
    // mediaRail() (0.30, arrows 0.49): from 700 px the two round arrows over the row's edges page through it and land on a card's start, disabled
    // and invisible at the ends, gone when everything fits – on a touch screen at tablet/desktop width too; only a narrow touch screen without a
    // fine pointer (a phone) has none. With a mouse they stay invisible until the row is hovered or holds a keyboard focus. There a sideways swipe
    // scrolls the row and a vertical one the page (never the row). The pictures of a row load only near its visible part.
    open: async (io) => {
      return io.eval(RAIL_AT_REST('.g-rail-dev'));
    },
    assert: async (io) => {
      const left = [];
      const st = (sel) => io.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)}), t = r.querySelector('.tn-mrail-track');
        const prev = r.querySelector('.tn-rail-prev'), next = r.querySelector('.tn-rail-next');
        const pad = parseFloat(getComputedStyle(t).scrollPaddingLeft) || 0;
        return { x: Math.round(t.scrollLeft), top: t.scrollTop, max: t.scrollWidth - t.clientWidth, nav: !!next && next.checkVisibility(),
          prev: !!prev && prev.disabled, next: !!next && next.disabled, prevShown: !!prev && prev.checkVisibility({ visibilityProperty: true }),
          onStart: [...t.children].some((c) => Math.abs(c.offsetLeft - pad - t.scrollLeft) <= 1) }; })()`);
      // the pictures of a long row load near its visible part only, the rest when it scrolls there
      const pics = () => io.eval(`(() => { const i = [...document.querySelectorAll('.g-rail-new .tn-mcard-img')]; return { n: i.length, loaded: i.filter((x) => x.complete && x.naturalWidth > 0).length }; })()`);
      await io.eval(`(() => { document.querySelector('.g-rail-new').scrollIntoView({ block: 'center', behavior: 'instant' }); return null; })()`);
      await io.until(`!!document.querySelector('.g-rail-new .tn-mcard-img')?.complete`, 1500);
      const p0 = await pics();
      if (!(p0.loaded > 0 && p0.loaded < p0.n)) left.push(`the row loads ${p0.loaded} of ${p0.n} pictures before it scrolls (only those near its visible part expected)`);
      await io.eval(`(() => { const t = document.querySelector('.g-rail-new .tn-mrail-track'); t.scrollLeft = t.scrollWidth; return null; })()`);
      // at its end every picture in view has loaded (the ones in between were never near: they wait)
      const inView = `(() => { const t = document.querySelector('.g-rail-new .tn-mrail-track'), b = t.getBoundingClientRect(); const i = [...t.querySelectorAll('.tn-mcard-img')].filter((x) => { const r = x.getBoundingClientRect(); return r.right > b.left + 1 && r.left < b.right - 1; }); return { n: i.length, ok: i.filter((x) => x.complete && x.naturalWidth > 0).length }; })()`;
      if (!(await io.until(`(${inView}).ok === (${inView}).n`, 3000))) { const v = await io.eval(inView); left.push(`scrolled to its end the row shows ${v.ok} of the ${v.n} pictures in view`); }
      await io.eval(`(() => { document.querySelector('.g-rail-new .tn-mrail-track').scrollLeft = 0; document.querySelector('.g-rail-dev').scrollIntoView({ block: 'center', behavior: 'instant' }); return null; })()`);
      await io.settle();
      let s = await st('.g-rail-dev');
      if (s.max <= 0) return [...left, 'the devices row fits without scrolling (it should be wider than its box)'];
      // The rule of the kit (css/components.css): arrows at every width from 700 px up – a touch laptop or monitor included – and on a narrow
      // screen while a fine pointer is there; only a narrow, touch-only screen (a phone) has none.
      const mq = await io.eval(`({ w: innerWidth, fine: matchMedia('(any-pointer: fine)').matches, coarse: matchMedia('(any-pointer: coarse)').matches })`);
      if (!(mq.w >= 700 || mq.fine)) {
        if (s.nav) left.push('the arrows of a row show on a narrow touch screen without a fine pointer');
      } else if (!s.nav) left.push(`the row shows no arrows at ${mq.w} px`);
      else {
        if (!s.prev || s.next) left.push(`at the start the back arrow is ${s.prev ? 'disabled' : 'enabled'} and the forward arrow ${s.next ? 'disabled' : 'enabled'}`);
        if (s.prevShown) left.push('at the start the back arrow is visible (it should be hidden at the end of the row)');
        // with a mouse the arrows rest invisible and fade in while the row is hovered; a touch screen always shows them
        if (!mq.coarse) {
          const opacity = () => io.eval(`parseFloat(getComputedStyle(document.querySelector('.g-rail-dev .tn-rail-next')).opacity)`);
          await io.hover('.g-rail-dev .tn-mrail-track', { away: true });
          if (!(await io.until(`parseFloat(getComputedStyle(document.querySelector('.g-rail-dev .tn-rail-next')).opacity) === 0`, 1500)))
            left.push(`the forward arrow shows without hovering the row (opacity ${await opacity()})`);
          await io.hover('.g-rail-dev .tn-mrail-track');
          if (!(await io.until(`parseFloat(getComputedStyle(document.querySelector('.g-rail-dev .tn-rail-next')).opacity) === 1`, 1500)))
            left.push(`hovering the row leaves the forward arrow at opacity ${await opacity()}`);
        }
        const rest = (js) => io.until(`(() => { const t = document.querySelector('.g-rail-dev .tn-mrail-track'); const x = t.scrollLeft; return new Promise((r) => setTimeout(() => r(t.scrollLeft === x && (${js})), 120)); })()`, 2000);
        await io.press('.g-rail-dev .tn-rail-next');
        await rest('x > 0');
        s = await st('.g-rail-dev');
        if (!(s.x > 0)) left.push('the forward arrow does not scroll the row');
        else if (!s.onStart && s.x < s.max - 1) left.push(`after the forward arrow the row stops at ${s.x} px, not at the start of a card (nor at its end)`);
        if (s.prev) left.push('after scrolling forward the back arrow stays disabled');
        await io.press('.g-rail-dev .tn-rail-prev');
        await rest('x < 2');
        s = await st('.g-rail-dev');
        if (s.x > 1) left.push(`the back arrow leaves the row at ${s.x} px (0 expected)`);
        // a row whose cards all fit has no arrows (both are disabled, and the disabled arrow is invisible)
        const fit = await io.eval(`(() => { const r = [...document.querySelectorAll('.tn-mrail')].find((x) => x.textContent.includes('Fits without scrolling')); const n = r?.querySelector('.tn-rail-next'); return !r ? 'missing' : !!n && n.checkVisibility({ visibilityProperty: true }); })()`);
        if (fit === 'missing') left.push('the row that fits is missing');
        else if (fit) left.push('a row whose cards all fit shows arrows');
      }
      if (!io.mobile) return left;
      // touch: a sideways swipe scrolls the row, a flick coasts on after the finger lifts (no snapping), a vertical swipe scrolls the page
      const r = await io.eval(`(() => { const b = document.querySelector('.g-rail-dev .tn-mrail-track').getBoundingClientRect(); return { x: Math.round(b.left + b.width * 0.7), y: Math.round(b.top + b.height * 0.3) }; })()`);
      await io.swipe(r.x, r.y, -160); await sleep(400);
      s = await st('.g-rail-dev');
      if (!(s.x > 0)) left.push('a sideways swipe on the row does not scroll it');
      // a flick coasts on after the finger lifts, like the page vertically (0.41): no snapping on touch – mandatory snapping ended the coast at
      // the next snap point, about half as far (120 px in 60 ms: 405 px with it, 756 px without), and a slow swipe jumped a whole card
      const rail = `document.querySelector('.g-rail-new .tn-mrail-track')`;
      await io.eval(`(() => { const t = ${rail}; t.scrollLeft = 0; t.scrollIntoView({ block: 'center', behavior: 'instant' }); return null; })()`);
      await io.settle();
      const f = await io.eval(`(() => { const t = ${rail}, b = t.getBoundingClientRect(); return { x: Math.round(b.left + b.width * 0.8), y: Math.round(b.top + b.height * 0.4), snap: getComputedStyle(t).scrollSnapType, max: t.scrollWidth - t.clientWidth }; })()`);
      await io.flick(f.x, f.y, -120, 60);
      const coast = Math.round(await io.eval(SCROLL_AT_REST(`${rail}.scrollLeft`, 5000))) - 120;
      if (f.snap !== 'none') left.push(`on touch the row snaps (scroll-snap-type ${f.snap}): a flick stops at the next card instead of coasting on`);
      if (f.max > 1000 && coast < 600) left.push(`a flick of 120 px coasts on only ${coast} px after the finger lifts (600 px expected, like the page vertically)`);
      // room below (the gallery may end soon after the demo): a vertical swipe on the row must scroll the page
      await io.eval(`(() => { const sp = document.createElement('div'); sp.style.height = '1200px'; sp.setAttribute('data-verify-ignore', ''); document.querySelector('.tn-content').append(sp); return null; })()`);
      const y0 = await io.eval('scrollY');
      const r2 = await io.eval(`(() => { const b = document.querySelector('.g-rail-dev .tn-mrail-track').getBoundingClientRect(); return { x: Math.round(b.left + b.width * 0.5), y: Math.round(b.top + b.height * 0.5) }; })()`);
      await io.swipeY(r2.x, r2.y, -200); await sleep(400);
      const s2 = await st('.g-rail-dev');
      if (!((await io.eval('scrollY')) > y0)) left.push('a vertical swipe on the row does not scroll the page');
      if (s2.top !== 0) left.push(`a vertical swipe scrolled the row itself by ${s2.top} px`);
      return left;
    } },
  { id: 'rail-arrows-touch', page: 'gallery', hash: 'media', overlay: '.g-rail-dev', focus: false, when: (sz) => sz.name === 'desktop',
    // 0.48/0.49: a touch screen at a desktop width (a laptop, a monitor with touch) keeps the arrows of mediaRail() and of imageStrip(); a phone
    // without a fine pointer has none. At the start the back arrow is disabled and invisible; a click pages about a visible width forward and back
    // to 0. Each forward arrow stands over the right edge of its row, vertically on the first picture and not in the row's heading; a hit in its
    // centre reaches it. After one step the back arrow mirrors it on the left edge. The scenario emulates the sizes itself: 1440×900 with touch,
    // then 390×844 with touch.
    open: async (io) => {
      await emulate(io.page, parseSize('1440x900t'), 'dark');
      await io.settle();
      return io.eval(RAIL_AT_REST('.g-rail-dev'));
    },
    assert: async (io) => {
      const left = [];
      // one row: its wrapper, the two arrow buttons and the scroller inside it
      const state = (wrapJs, track) => io.eval(`(() => { const w = ${wrapJs}; if (!w) return null;
        const p = w.querySelector('.tn-rail-prev'), n = w.querySelector('.tn-rail-next'), t = w.querySelector(${JSON.stringify(track)}); if (!p || !n || !t) return null;
        return { nav: n.checkVisibility(), prev: p.disabled, next: n.disabled, prevShown: p.checkVisibility({ visibilityProperty: true }),
          x: Math.round(t.scrollLeft), w: t.clientWidth, max: t.scrollWidth - t.clientWidth }; })()`);
      // where a round arrow sits: inside the row's box, over its right (or left) edge, vertically on the first picture, not in the heading, on top
      const layout = (wrapJs, track, media) => io.eval(`(() => { const w = ${wrapJs}; if (!w) return null;
        const t = w.querySelector(${JSON.stringify(track)}), n = w.querySelector('.tn-rail-next'), p = w.querySelector('.tn-rail-prev');
        const m = w.querySelector(${JSON.stringify(media)}), head = w.querySelector('.tn-section-head');
        if (!t || !n || !p) return null;
        const tr = t.getBoundingClientRect(), nr = n.getBoundingClientRect(), pr = p.getBoundingClientRect(), mr = m && m.getBoundingClientRect();
        const hit = document.elementFromPoint(nr.left + nr.width / 2, nr.top + nr.height / 2);
        const prevHit = document.elementFromPoint(pr.left + pr.width / 2, pr.top + pr.height / 2);
        return {
          inside: nr.left >= tr.left - 0.5 && nr.right <= tr.right + 0.5 && nr.top >= tr.top - 0.5 && nr.bottom <= tr.bottom + 0.5,
          prevInside: pr.left >= tr.left - 0.5 && pr.right <= tr.right + 0.5 && pr.top >= tr.top - 0.5 && pr.bottom <= tr.bottom + 0.5,
          onMedia: !!mr && nr.top + nr.height / 2 > mr.top && nr.top + nr.height / 2 < mr.bottom,
          right: nr.left > tr.left + tr.width / 2, leftMirror: pr.right < tr.left + tr.width / 2,
          head: !!head && head.contains(n), hit: !!hit && (hit === n || n.contains(hit)),
          prevHit: !!prevHit && (prevHit === p || p.contains(prevHit)), prevShown: p.checkVisibility({ visibilityProperty: true }),
        }; })()`);
      const pager = async (label, wrapJs, track, media) => {
        const s0 = await state(wrapJs, track);
        if (!s0) { left.push(`${label} is missing`); return; }
        if (!s0.nav) { left.push(`${label}: a touch screen at a desktop width shows no arrows`); return; }
        if (s0.max <= 0) { left.push(`${label} fits (it should be wider than its box)`); return; }
        // 0.49: a touch screen shows the arrows without a hover (with a mouse they rest at opacity 0 until the row is hovered)
        const shownJs = `(() => { const w = ${wrapJs}; const n = w && w.querySelector('.tn-rail-next'); return !!n && !w.classList.contains('is-hover') && parseFloat(getComputedStyle(n).opacity) === 1; })()`;
        if (!(await io.until(shownJs, 1500))) left.push(`${label}: on a touch screen the forward arrow is not fully visible without a hover`);
        if (!s0.prev || s0.next) left.push(`${label}: at the start the back arrow is ${s0.prev ? 'disabled' : 'enabled'} and the forward arrow ${s0.next ? 'disabled' : 'enabled'}`);
        if (s0.prevShown) left.push(`${label}: at the start the back arrow is visible`);
        const g0 = await layout(wrapJs, track, media);
        if (!g0) left.push(`${label}: the arrows or the row are missing`);
        else {
          if (!g0.inside) left.push(`${label}: the forward arrow lies outside the row's box`);
          if (!g0.onMedia) left.push(`${label}: the forward arrow is not centred on the first picture`);
          if (!g0.right) left.push(`${label}: the forward arrow is not over the right edge of the row`);
          if (g0.head) left.push(`${label}: the forward arrow sits in the row's heading`);
          if (!g0.hit) left.push(`${label}: a hit in the middle of the forward arrow does not reach it`);
        }
        const rest = (js) => io.until(`(() => { const w = ${wrapJs}; const t = w && w.querySelector(${JSON.stringify(track)}); if (!t) return true; const x = t.scrollLeft; return new Promise((r) => setTimeout(() => r(t.scrollLeft === x && (${js})), 120)); })()`, 2500);
        await io.eval(`(() => { const w = ${wrapJs}; const n = w && w.querySelector('.tn-rail-next'); if (n) n.click(); return true; })()`);
        await rest('x > 1');
        const s1 = await state(wrapJs, track);
        if (!(s1.x > 0)) left.push(`${label}: the forward arrow does not page it`);
        else if (s1.x < Math.min(s1.max, s0.w / 2)) left.push(`${label}: the forward arrow pages only ${s1.x} px (about a width, ${s0.w} px, expected)`);
        if (s1.prev) left.push(`${label}: after paging forward the back arrow stays disabled`);
        const g1 = await layout(wrapJs, track, media);
        if (g1) {
          if (!g1.leftMirror) left.push(`${label}: after paging forward the back arrow is not over the left edge of the row`);
          if (!g1.prevInside) left.push(`${label}: after paging forward the back arrow lies outside the row's box`);
          if (!g1.prevShown) left.push(`${label}: after paging forward the back arrow stays invisible`);
          if (!g1.prevHit) left.push(`${label}: a hit in the middle of the back arrow does not reach it after paging`);
        }
        await io.eval(`(() => { const w = ${wrapJs}; const p = w && w.querySelector('.tn-rail-prev'); if (p) p.click(); return true; })()`);
        await rest('x < 2');
        const s2 = await state(wrapJs, track);
        if (s2.x > 1) left.push(`${label}: the back arrow leaves it at ${s2.x} px (0 expected)`);
      };
      const RAIL = `document.querySelector('.g-rail-dev')`;
      const STRIP = `document.querySelector('.tn-imgstrip-wrap')`;
      await pager('the devices row (mediaRail)', RAIL, '.tn-mrail-track', '.tn-mcard-media');
      // the image strip below the row: scroll it into view (the gallery above grows while scrolling) and page it with its own arrows
      await io.eval(`(() => { document.querySelector('.g-strip-long').scrollIntoView({ block: 'center', behavior: 'instant' }); return true; })()`);
      await io.settle();
      await pager('the image strip', STRIP, '.g-strip-long', '.tn-imgstrip-btn');
      // a phone without a fine pointer keeps the finger alone: no arrows on either row
      await emulate(io.page, parseSize('390x844t'), 'dark');
      await io.settle();
      if (!(await io.eval(`matchMedia('(any-pointer: fine)').matches`))) {
        if ((await state(RAIL, '.tn-mrail-track'))?.nav) left.push('the row shows arrows on a phone without a fine pointer');
        if ((await state(STRIP, '.g-strip-long'))?.nav) left.push('the image strip shows arrows on a phone without a fine pointer');
      }
      return left;
    } },
  { id: 'table-live-keep', page: 'gallery', hash: 'table', overlay: '.tn-toolbar-title', focus: false,
    // live updates in place (0.35, a long live list): a table with order 'keep' that gets the same rows again keeps every row element (no redraw,
    // no new measuring of the whole list, the table/list mode stays); a change in one row (here: the selection) replaces only that row
    open: (io) => io.until(`(document.querySelector('.g-thead .tn-table-wrap tbody')?.rows.length || 0) >= 3`, 3000),
    assert: async (io) => {
      const r = await io.eval(`(() => { const w = document.querySelector('.g-thead .tn-table-wrap'); const rows = () => [...w.querySelector('tbody').rows];
        const a = rows(); const list = w.isList(); w.update({});
        const kept = rows().filter((tr, i) => tr === a[i]).length; const n = a.length;
        const k = a[1].dataset.key; const b = rows(); w.update({ selected: k }); const c = rows();
        const changed = c.map((tr, i) => (tr === b[i] ? null : i)).filter((i) => i != null);
        const sel = c[1].classList.contains('is-selected'); w.update({ selected: null });
        return { n, kept, list, listAfter: w.isList(), changed, sel }; })()`);
      const left = [];
      if (r.kept !== r.n) left.push(`an update with the same rows drew ${r.n - r.kept} of ${r.n} rows anew (all kept expected)`);
      if (r.list !== r.listAfter) left.push('an update with the same rows switched between table and list');
      if (!r.sel) left.push('the selected row is not marked after update({ selected })');
      if (r.changed.join() !== '1') left.push(`selecting the second row replaced rows ${r.changed.join(', ') || 'none'} (only row 1 expected)`);
      return left;
    } },
  { id: 'table-mode-switch', page: 'gallery', hash: 'table', overlay: '.tn-toolbar-title', focus: false, when: (sz) => sz.w >= 1000, console: true,
    // 0.56: a width change across the list threshold switches the mode. The table observes a ruler, not its wrap: the wrap changes height inside
    // the observer's callback when the rows take the other shape, a ResizeObserver loop (reported as a console error). Focus stays on its row.
    open: (io) => io.until(`!!document.querySelector('.g-services .tn-table-wrap:not(.is-list) tbody tr')`, 3000),
    assert: async (io) => {
      const left = [];
      const st = () => io.eval(`(() => { const sec = document.querySelector('.g-services'), w = sec.querySelector('.tn-table-wrap'), tr = w.querySelector('tbody tr');
        return { w: w.isList(), focus: document.activeElement === tr || w.contains(document.activeElement) ? document.activeElement?.dataset.key : null }; })()`);
      const before = await io.eval(`(() => { const tr = document.querySelector('.g-services .tn-table-wrap tbody tr'); tr.focus(); return tr.dataset.key; })()`);
      await io.eval(`document.querySelector('.g-services').style.width = '480px'; true`);
      if (!(await io.until(`document.querySelector('.g-services .tn-table-wrap').isList()`, 1000))) left.push('a narrow container does not turn the table into a list');
      await sleep(80);
      const narrow = await st();
      if (narrow.focus !== before) left.push(`switching to the list loses the focus (on ${narrow.focus || 'nothing'}, row ${before} expected)`);
      await io.eval(`document.querySelector('.g-services').style.width = ''; true`);
      if (!(await io.until(`!document.querySelector('.g-services .tn-table-wrap').isList()`, 1000))) left.push('a wide container does not turn the list into a table');
      await sleep(80);
      const wide = await st();
      if (wide.focus !== before) left.push(`switching back to the table loses the focus (on ${wide.focus || 'nothing'}, row ${before} expected)`);
      return left;
    } },
  { id: 'table-status-name', page: 'gallery', hash: 'table', overlay: '.tn-toolbar-title', focus: false,
    // a row's state with the board's own name (0.37: a board's list said “OK” on the phone where its column says “Running”):
    // table({ status: (r) => ({ tone, label }) }) – the list row's dot is named by the label, a plain tone keeps the kit's name
    open: (io) => io.until(`(document.querySelector('.g-bleed .tn-table-wrap tbody')?.rows.length || 0) >= 3`, 3000),
    assert: async (io) => {
      const r = await io.eval(`(() => { const w = document.querySelector('.g-bleed .tn-table-wrap');
        const named = [...w.querySelectorAll('tbody tr')].map((tr) => [tr.querySelector('.tn-td-status .tn-dot')?.getAttribute('aria-label') || '', tr.querySelector('.tn-td-status .tn-dot')?.className || '']);
        const plain = document.querySelector('.g-narrow .tn-td-status .tn-dot')?.getAttribute('aria-label') || '';
        return { list: w.isList(), named, plain }; })()`);
      const left = [];
      const want = { 'tn-s-ok': ['Sending', 'Idle'], 'tn-s-info': ['Loading'], 'tn-s-off': ['Stopped'] };
      for (const [name, c] of r.named) { const tone = (c.match(/tn-s-\w+/) || [''])[0]; if (!(want[tone] || []).includes(name)) left.push(`a row's dot (${tone}) is named “${name}”, not by the board's state`); }
      if (r.named.length < 4) left.push(`only ${r.named.length} rows with a dot in the transfers list`);
      if (!r.plain || ['Sending', 'Idle', 'Loading', 'Stopped'].includes(r.plain)) left.push(`a plain status tone has no kit name (“${r.plain}”)`);
      if (io.mobile && !r.list) left.push('the transfers table is no list on a phone');
      return left;
    } },
  { id: 'table-load-more', page: 'gallery', hash: 'table?rows=300', overlay: '.tn-toolbar-title', focus: false,
    // long tables (0.9.2): 50 rows at first, the next 50 come by themselves when the footer scrolls near the visible area; the "Show more"
    // button stays and still works (fallback); at the end the footer disappears
    open: (io) => io.until(`!!document.querySelector('.tn-table-more:not([hidden])')`, 4000),
    assert: async (io) => {
      const left = [];
      const n = () => io.eval(`Math.max(...[...document.querySelectorAll('.tn-table')].map((t) => t.tBodies[0]?.rows.length || 0))`);
      const n0 = await n();
      if (n0 !== 50) left.push(`the table draws ${n0} rows at first (50 expected)`);
      await io.eval(`(() => { document.querySelector('.tn-table-more').scrollIntoView({ block: 'end', behavior: 'instant' }); return null; })()`);
      if (!(await io.until(`Math.max(...[...document.querySelectorAll('.tn-table')].map((t) => t.tBodies[0]?.rows.length || 0)) >= 100`, 2000))) left.push(`scrolling to the end of the table loaded nothing (${await n()} rows)`);
      const n1 = await n();
      await io.press('.tn-table-more .tn-btn');
      await sleep(200);
      if (!((await n()) > n1)) left.push('the "Show more" button no longer adds rows');
      for (let i = 0; i < 10 && (await n()) < 300; i++) {
        await io.eval(`(() => { const m = document.querySelector('.tn-table-more'); if (m && !m.hidden) m.scrollIntoView({ block: 'end', behavior: 'instant' }); return null; })()`);
        await sleep(150);
      }
      if ((await n()) !== 300) left.push(`scrolling down did not reach all rows (${await n()} of 300)`);
      if (!(await io.eval(`!!document.querySelector('.tn-table-more')?.hidden`))) left.push('the footer stays after the last row');
      return left;
    } },
  { id: 'detail-long-title', page: 'board', hash: 'jobs?open=offsite-sync', overlay: 'dialog.tn-sheet[open], .tn-inspector:not([hidden])', focus: false,
    // the title of a detail is always whole (0.9.2, Markt-Scout: long listing titles ended in "…"): it wraps, nothing is cut, the close button
    // keeps its place; also in a sheet opened through openSheet()
    open: (io) => io.until(`!!document.querySelector('dialog.tn-sheet[open] .tn-sheet-title, .tn-inspector:not([hidden]) .tn-sheet-title')`, 3000),
    assert: async (io) => {
      const left = [];
      const LONG = 'Offsite archive sync of the complete photo library and all family videos to the second NAS in the garage, weekly full run with checksum verification';
      const probe = (sel) => io.eval(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.textContent = ${JSON.stringify(LONG)};
        const s = getComputedStyle(el), r = el.getBoundingClientRect(), lh = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.3;
        const x = el.closest('.tn-sheet-head')?.querySelector('button')?.getBoundingClientRect();
        return { cut: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 || s.textOverflow === 'ellipsis' || s.whiteSpace === 'nowrap',
          lines: Math.round(r.height / lh), inside: r.right <= innerWidth + 1, xOk: !x || (x.width >= 24 && x.left >= r.right - 1) }; })()`);
      const a = await probe('dialog.tn-sheet[open] .tn-sheet-title, .tn-inspector:not([hidden]) .tn-sheet-title');
      if (!a) return ['no detail title'];
      if (a.cut) left.push('the detail title is cut off instead of wrapping');
      if (a.lines < 2) left.push(`the long detail title takes ${a.lines} line(s)`);
      if (!a.inside || !a.xOk) left.push('the wrapped title pushes the close button away or leaves the screen');
      await io.eval(`(() => { window.tnApp.closeDetail(); return true; })()`); await sleep(300);
      await io.eval(`${MOD}.then((m) => { m.openSheet({ title: 'x', body: ['text'] }); return true; })`); await sleep(400);
      const b = await probe('dialog.tn-sheet[open] .tn-sheet-title');
      if (b && b.cut) left.push('the title of openSheet() is cut off instead of wrapping');
      return left;
    } },
  { id: 'sheet', page: 'gallery', hash: 'states', overlay: 'dialog.tn-sheet[open]', focus: true,
    open: (io) => io.press('.tn-btn', 'Open sheet') },
  { id: 'count-view-source', page: 'gallery', hash: 'cards', overlay: '.tn-nav-item[href="#/datasources"] .tn-badge', focus: false, when: (sz) => sz.w >= 1000,
    // count(ctx) of a view with its own source (0.34, K7): the counter at its entry comes from that source while another view is shown
    // (countEvery loads it after the start) – the gallery's Data sources counts the nodes reporting; opening the view and leaving it keeps it
    open: (io) => io.until(`!!document.querySelector('.tn-nav-item[href="#/datasources"] .tn-badge')`, 3000),
    assert: async (io) => {
      const left = [];
      const n = () => io.eval(`document.querySelector('.tn-nav-item[href="#/datasources"] .tn-badge')?.textContent.trim() || null`);
      const a = await n();
      if (!(Number(a) >= 1)) left.push(`the counter of Data sources reads ${a} on another view (the nodes reporting expected, from the view's own source)`);
      await io.eval(`(() => { location.hash = '#/datasources'; return true; })()`); await io.settle();
      const tile = await io.until(`[...document.querySelectorAll('.tn-content .tn-stat')].find((s) => s.textContent.includes('Nodes reporting'))?.querySelector('.tn-stat-value')?.textContent.trim()`, 2000);
      if (a !== tile) left.push(`the counter read ${a} before the view was opened, the view shows ${tile} nodes`);
      await io.eval(`(() => { location.hash = '#/cards'; return true; })()`); await io.settle();
      const b = await n();
      if (b !== tile) left.push(`after opening and leaving Data sources its counter reads ${b} (${tile} expected)`);
      return left;
    } },
  { id: 'card-click', page: 'gallery', hash: 'cards', overlay: 'dialog.tn-sheet[open], .tn-inspector:not([hidden])', focus: false,
    // card({ onClick }) (0.34, K7): a tap anywhere on the card – here on its chart, not on the row – opens the detail; the
    // card's button covers the card and carries aria-current; Enter on the focused card opens it, the focus ring is drawn; a control inside the
    // card keeps its own tap (the menu opens, no detail)
    open: async (io) => {
      const p = await io.eval(`(() => { const s = document.querySelector('.g-card-click .tn-spark, .g-card-click svg'); s.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      await io.tapAt(p.x, p.y);
      await io.until(`location.hash.includes('open=offsite-sync')`, 1000); await io.settle();
    },
    assert: async (io) => {
      const left = [];
      const st = await io.eval(`(() => { const c = document.querySelector('.g-card-click'), b = c.querySelector(':scope > .tn-card-hit'); const r = c.getBoundingClientRect(), q = b.getBoundingClientRect();
        return { hash: location.hash, cur: b.getAttribute('aria-current'), name: b.getAttribute('aria-label'), covers: Math.abs(r.width - q.width) <= 2 && Math.abs(r.height - q.height) <= 2 }; })()`);
      if (!st.hash.includes('open=offsite-sync')) left.push(`a tap on the card's chart does not open its detail (${st.hash})`);
      if (st.cur !== 'true') left.push('the card whose detail is open has no aria-current');
      if (!st.covers) left.push('the button of the card does not cover the card');
      if (st.name !== 'Offsite archive sync') left.push(`the card's button is named “${st.name}”`);
      await io.eval('(() => { window.tnApp.closeDetail(); return true; })()'); await io.gone('dialog.tn-sheet[open], .tn-inspector:not([hidden])', 600);
      if (!io.mobile) {
        await io.eval(`(() => { const b = document.querySelector('.g-card-click-menu > .tn-card-hit'); b.scrollIntoView({ block: 'center', behavior: 'instant' }); b.focus(); return true; })()`);
        await io.key('Shift', 16); await sleep(30);
        const ring = await io.eval(`(() => { const b = document.activeElement; return b?.classList.contains('tn-card-hit') && b.matches(':focus-visible') && getComputedStyle(b).outlineStyle !== 'none'; })()`);
        if (!ring) left.push('the focused card draws no focus ring');
        // a real Enter (keyDown with its text): the native activation of the button, as a keyboard does it
        await io.page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
        await io.page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
        if (!(await io.until(`location.hash.includes('open=media-scan')`, 1000))) left.push(`Enter on the focused card does not open its detail (${await io.eval('location.hash')})`);
        await io.eval('(() => { window.tnApp.closeDetail(); return true; })()'); await io.gone('dialog.tn-sheet[open], .tn-inspector:not([hidden])', 1500);
      }
      // the content takes its full width again once the detail is closed (the inspector beside it): tap the menu only when the layout stands still
      await io.settle();
      await io.press('.g-card-click-menu [aria-label="Media scan actions"]');
      const menu = await io.until(`!!document.querySelector('.tn-menu:not([hidden])')`, 1500);
      if (!menu) left.push('the menu inside the card does not open on a tap');
      if ((await io.eval('location.hash')).includes('open=media-scan')) left.push('a tap on the menu inside the card opens the detail of the card');
      return left;
    } },
  { id: 'segmented-disabled', page: 'gallery', hash: 'controls', overlay: '.tn-tooltip:not([hidden])', focus: false,
    // 0.34 (K7): an option that cannot be chosen – a tap on it changes nothing and shows its reason in the hint; it is aria-disabled with the
    // reason as its description; the arrow keys step over it
    open: async (io) => { await io.press('.g-seg-locked .tn-seg-btn', 'After backup'); await io.until(`!!document.querySelector('.tn-tooltip:not([hidden])')`, 600); },
    assert: async (io) => {
      const left = [];
      const st = await io.eval(`(() => { const b = [...document.querySelectorAll('.g-seg-locked .tn-seg-btn')]; const d = b.find((x) => x.textContent.includes('After backup'));
        const why = d && document.getElementById(d.getAttribute('aria-describedby') || '');
        return { checked: b.map((x) => x.getAttribute('aria-checked')).join(','), disabled: d?.getAttribute('aria-disabled'), why: why?.textContent || null,
          out: document.querySelector('.g-seg-locked-out')?.textContent, tip: document.querySelector('.tn-tooltip:not([hidden])')?.textContent || null }; })()`);
      if (st.checked !== 'true,false,false') left.push(`a tap on the locked option changed the choice (${st.checked})`);
      if (st.out !== 'Order: now') left.push(`a tap on the locked option called onChange (${st.out})`);
      if (st.disabled !== 'true') left.push('the locked option is not aria-disabled');
      if (!st.why?.includes('snapshot')) left.push('the locked option has no description with its reason');
      if (!st.tip?.includes('snapshot')) left.push(`a tap on the locked option does not show its reason (hint: ${st.tip})`);
      if (!io.mobile) {
        await io.eval(`(() => { document.querySelector('.g-seg-locked .tn-seg-btn[aria-checked="true"]').focus(); return true; })()`);
        await io.key('ArrowRight', 39); await sleep(60);
        const k = await io.eval(`[...document.querySelectorAll('.g-seg-locked .tn-seg-btn')].map((x) => x.getAttribute('aria-checked')).join(',') + ' ' + document.querySelector('.g-seg-locked-out').textContent`);
        if (k !== 'false,false,true Order: night') left.push(`ArrowRight from the first option does not step over the locked one (${k})`);
      }
      return left;
    } },
  { id: 'sheet-foot-wrap', page: 'gallery', hash: 'states', overlay: 'dialog.tn-sheet[open] .tn-sheet-foot', focus: false,
    // 0.34 (K7): three long buttons in a sheet's foot – on a phone they wrap onto rows that fill the width, wider they stand on the right;
    // no button runs out of the sheet or the screen
    open: (io) => io.press('.tn-btn', 'Sheet with three long buttons'),
    assert: async (io, size) => {
      const left = [];
      const st = await io.eval(`(() => { const f = document.querySelector('dialog.tn-sheet[open] .tn-sheet-foot'); const s = f.closest('.tn-sheet').getBoundingClientRect();
        const b = [...f.querySelectorAll('.tn-btn')].map((x) => { const r = x.getBoundingClientRect(); return { name: x.textContent.trim(), l: r.left, r: r.right, t: Math.round(r.top) }; });
        const fr = f.getBoundingClientRect(), pad = parseFloat(getComputedStyle(f).paddingRight);
        return { sl: s.left, sr: s.right, w: innerWidth, fr: fr.right - pad, b, rows: [...new Set(b.map((x) => x.t))].length }; })()`);
      for (const x of st.b) if (x.l < st.sl - 1 || x.r > st.sr + 1 || x.r > st.w + 1) left.push(`“${x.name}” runs out of the sheet (${Math.round(x.l)}…${Math.round(x.r)} of ${Math.round(st.sl)}…${Math.round(st.sr)})`);
      if (size.w < 700 && st.rows < 2) left.push('three long buttons stand in one row on a phone');
      if (size.w < 700 && st.b.some((x) => x.r < st.fr - 2 && !st.b.some((y) => y.t === x.t && y.l > x.r))) left.push('a row of buttons does not fill the width on a phone');
      return left;
    } },
  { id: 'sheet-menu', page: 'board', hash: 'jobs?open=offsite-sync', overlay: '.tn-menu', focus: true, locks: true, locksTouch: true, anchored: true,
    open: (io) => io.press('dialog.tn-sheet[open] [aria-label="More actions"], .tn-inspector [aria-label="More actions"]') },
  { id: 'sheet-toast', page: 'board', hash: 'jobs?open=offsite-sync', overlay: '.tn-toast:last-child',
    open: (io) => io.press('dialog.tn-sheet[open] .tn-btn, .tn-inspector .tn-btn', 'Run now') },
  { id: 'sheet-tooltip', page: 'gallery', hash: 'states', overlay: '.tn-tooltip:not([hidden])',
    open: async (io) => {
      // open a sheet with a tooltip button through the public API (as a board would), then hover/long press
      await io.eval(`${MOD}.then((m) => { const b = m.tooltip(m.iconButton('info', { label: 'Info about the run' }), 'Explanation in the sheet');
        b.id = 'verify-tip'; m.openSheet({ title: 'Check', body: [b] }); return true; })`);
      await io.settle();
      return io.hint('#verify-tip');
    } },
  // ---- Behaviour ----
  { id: 'board-switcher', page: 'board', hash: 'overview', overlay: '.tn-boards-body', focus: false, locks: true, locksTouch: true, anchored: true,
    // Board switcher (popover ≥ 700 px, bottom sheet below): on top, tiles are links, exactly one current board,
    // arrow keys move through the grid, Esc closes and returns the focus to the title
    open: async (io) => { if (io.size.w < 1000) await io.press('.tn-sb-toggle'); await io.press('.tn-brand-btn'); },
    assert: async (io) => {
      const left = [];
      const st = await io.eval(`(() => { const r = document.querySelector('.tn-boards-body'); const t = [...r.querySelectorAll('a.tn-board')];
        return { n: t.length, links: t.every((a) => a.getAttribute('href')), current: [...r.querySelectorAll('[aria-current="true"]')].map((a) => a.dataset.id), cats: r.querySelectorAll('.tn-boards-cat').length,
          expanded: document.querySelector('.tn-brand-btn').getAttribute('aria-expanded'), letters: r.querySelectorAll('.tn-bicon.is-letter').length }; })()`);
      if (st.n < 5 || !st.links) left.push(`tiles are not links (${st.n} tiles)`);
      if (st.current.length !== 1 || st.current[0] !== 'sample') left.push(`current board not marked exactly once (${st.current.join(',') || 'none'})`);
      if (st.cats !== 4) left.push(`${st.cats} category headings instead of 4`);
      if (st.expanded !== 'true') left.push('aria-expanded is not true');
      if (st.letters < 2) left.push('letter tiles for boards without an icon are missing');
      const cut = await io.eval(`(() => { const rg = document.createRange(); const bad = [];
        for (const el of document.querySelectorAll('.tn-boards-body .tn-board-name')) { const n = el.firstChild; if (!n) continue;
          for (const m of n.nodeValue.matchAll(/\\p{L}{10,}/gu)) { rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
            const tops = [...rg.getClientRects()].map((r) => Math.round(r.top)); if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 3) bad.push(m[0]); } }
        return bad; })()`);
      if (cut.length) left.push(`tile name broken letter by letter: ${cut.join(', ')}`);
      const id0 = await io.eval(`(() => { const a = document.querySelector('.tn-boards-body a.tn-board'); a.focus(); return a.dataset.id; })()`);
      await io.key('ArrowRight', 39); await sleep(50);
      const id1 = await io.eval('document.activeElement?.dataset?.id');
      if (!id1 || id1 === id0) left.push('arrow right does not move the focus');
      await io.key('ArrowDown', 40); await sleep(50);
      const id2 = await io.eval('document.activeElement?.dataset?.id');
      if (!id2 || id2 === id1) left.push('arrow down does not move the focus');
      await io.key('Escape'); await io.gone('.tn-boards-body', 400);
      if (await io.count('.tn-boards-body')) left.push('Esc does not close the switcher');
      if (!(await io.eval(`document.activeElement === document.querySelector('.tn-brand-btn')`))) left.push('focus does not return to the title after Esc');
      return left;
    } },
  { id: 'detail-board-switcher', page: 'board', hash: 'jobs?open=offsite-sync', overlay: '.tn-boards-body', focus: false, when: (sz) => sz.w >= 1000, locks: true,
    // from the open detail (inspector, not modal): the switcher is on top
    open: (io) => io.press('.tn-brand-btn') },
  { id: 'install', page: 'board', hash: 'overview', overlay: '.tn-install', focus: false,
    // “Install as app”: after beforeinstallprompt (here an artificial event; a real Chrome fires it for the
    // manifest itself) at the bottom of the sidebar; a click calls prompt() and
    // hides it; in standalone mode the button stays away
    open: async (io) => {
      await io.eval(`(() => { window.__fake = () => { const e = new Event('beforeinstallprompt', { cancelable: true }); window.__prompted = 0;
        e.prompt = () => { window.__prompted++; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); }; window.__fake(); return true; })()`);
      if (io.size.w < 1000) await io.press('.tn-sb-toggle');
    },
    assert: async (io) => {
      const left = [];
      await sleep(250);
      const pos = await io.eval(`(() => { const b = document.querySelector('.tn-install'); const s = b.closest('.tn-sidebar').getBoundingClientRect(), r = b.getBoundingClientRect(); return { fromBottom: Math.round(s.bottom - r.bottom), text: b.textContent.trim() }; })()`);
      if (pos.fromBottom > 40) left.push(`button not at the bottom of the sidebar (distance ${pos.fromBottom} px)`);
      if (pos.text !== 'Install as app') left.push(`label “${pos.text}”`);
      await io.press('.tn-install'); await io.until('window.__prompted === 1', 150);
      if ((await io.eval('window.__prompted')) !== 1) left.push('click does not call prompt()');
      if (await io.count('.tn-install')) left.push('button stays visible after the click');
      const standalone = (on) => io.eval(`Object.defineProperty(navigator, 'standalone', { value: ${on}, configurable: true })`); // iOS way; display-mode cannot be emulated
      await standalone(true); await io.eval('window.__fake()'); await sleep(150);
      if (await io.count('.tn-install')) left.push('button visible in standalone mode');
      await standalone(false); await io.eval('window.__fake()'); await sleep(150);
      if (!(await io.count('.tn-install'))) left.push('button does not come back after standalone mode');
      return left;
    } },
  { id: 'panel-close', page: 'board', hash: 'jobs', overlay: 'dialog.tn-sheet[open]', focus: 'modal', when: (sz) => sz.w >= 700 && sz.w < 1000,
    open: (io) => io.press('[data-key="offsite-sync"], tr[data-key="offsite-sync"], .tn-row-btn', 'Offsite archive sync'),
    // 700–999 px: panel from the right; swipe right, Esc and Back close it
    assert: async (io, size) => {
      const left = [], open = () => io.count('dialog.tn-sheet[open]');
      const r = await evaluate(io.page, `(() => { const d = document.querySelector('dialog.tn-sheet[open]'); const b = d.getBoundingClientRect(); return { x: b.left, w: b.width, r: Math.round(b.right) }; })()`);
      if (Math.abs(r.r - size.w) > 1 || r.w >= size.w) left.push(`no panel from the right (width ${Math.round(r.w)} of ${size.w})`);
      await io.swipe(r.x + 60, 120, 220); await io.gone('dialog.tn-sheet[open]', 400);
      if (await open()) left.push('swipe right does not close the panel');
      await io.eval("location.hash = '#/jobs?open=offsite-sync'"); await io.settle();
      await io.key('Escape'); await io.gone('dialog.tn-sheet[open]', 400);
      if (await open()) left.push('Esc does not close the panel');
      await io.eval("location.hash = '#/jobs?open=offsite-sync'"); await io.settle();
      await io.eval('history.back()'); await io.gone('dialog.tn-sheet[open]', 400);
      if (await open()) left.push('Back does not close the panel');
      return left;
    } },
  { id: 'info', page: 'gallery', hash: 'cards', overlay: '.tn-info', focus: true, locks: true, anchored: true,
    open: (io) => io.press('.tn-card .tn-card-head .tn-info-btn') },
  { id: 'sheet-info', page: 'gallery', hash: 'cards', overlay: '.tn-info', focus: true, locks: true,
    open: async (io) => {
      // a card with an info inside a sheet, through the public API (as a board would), then tap the "i"
      await io.eval(`${MOD}.then((m) => { m.openSheet({ title: 'Check', body: [m.card({ title: 'Runs', info: 'Explanation in the sheet' }, m.h('p', null, 'x'))] }); return true; })`);
      await io.settle();
      return io.press('dialog.tn-sheet[open] .tn-info-btn');
    },
    // Esc closes the explanation first, not the sheet, and the focus is back on the "i"; a second tap on the "i" opens it again
    assert: async (io) => {
      await io.key('Escape'); await sleep(120);
      const left = [];
      if (await io.count('.tn-info')) left.push('Esc does not close the explanation');
      if (!(await io.count('dialog.tn-sheet[open]'))) left.push('Esc closes the sheet instead of the explanation first');
      if (!(await io.eval(`document.activeElement?.classList.contains('tn-info-btn')`))) left.push('focus is not back on the "i" after Esc');
      return left;
    } },
  // ---- time range (0.7.0): the control in the toolbar is a kit menu; a choice replaces the history entry and never shows the old range's data under the new label ----
  { id: 'range-menu', page: 'gallery', hash: 'datasources', overlay: '.tn-menu', focus: true, steady: true, locks: true, locksTouch: true, anchored: true,
    open: (io) => io.press('.tn-range-btn') },
  { id: 'range-change', page: 'gallery', hash: 'datasources', overlay: '.tn-menu', focus: true, steady: true,
    open: async (io) => { await io.until(`!!document.querySelector('[aria-label^="Busy CPU"]')`, 3000); await io.press('.tn-range-btn'); },
    // every redraw is recorded (range button text, span the chart says it shows, whether it is marked refreshing); while the button says the
    // new range the chart shows the new range's data or is marked as refreshing (aria-busy); its box does not move (steady)
    assert: async (io) => {
      const left = [];
      await io.eval(`(() => { window.__h0 = history.length; window.__rs = [];
        const rec = () => { const c = document.querySelector('[aria-label^="Busy CPU"]'); window.__rs.push([document.querySelector('.tn-range-btn')?.textContent || '', c?.getAttribute('aria-label') || null, !!c?.closest('[aria-busy="true"]')]); };
        rec(); new MutationObserver(rec).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); return true; })()`);
      const before = await io.eval(`window.__rs[0]`);
      await io.press('.tn-menu-item', '7');
      const done = await io.until(`(() => { const l = document.querySelector('[aria-label^="Busy CPU"]')?.getAttribute('aria-label'); return !!l && l !== ${JSON.stringify('')} + window.__rs[0][1]; })()`, 3000);
      if (!done) { left.push('after choosing 7 days the chart does not show a new range'); return left; }
      const st = await io.eval(`({ hash: location.hash, grew: history.length - window.__h0, rs: window.__rs, now: [document.querySelector('.tn-range-btn')?.textContent, document.querySelector('[aria-label^="Busy CPU"]')?.getAttribute('aria-label')] })`);
      if (!/[?&]range=7d\b/.test(st.hash)) left.push(`the hash after choosing 7 days is ${st.hash} (range=7d expected)`);
      if (st.grew > 0) left.push(`choosing a range added ${st.grew} history entries (it replaces)`);
      if (st.now[0] === before[0]) left.push(`the range button still says “${st.now[0]}”`);
      const wrong = st.rs.filter(([btn, chart, busy]) => btn === st.now[0] && chart && chart !== st.now[1] && !busy);
      if (wrong.length) left.push(`under “${st.now[0]}” the chart showed “${wrong[0][1]}” (data of the old range) without the refreshing mark`);
      if (!st.rs.some(([btn, chart, busy]) => btn === st.now[0] && chart && busy) && st.rs.some(([btn, chart]) => btn === st.now[0] && !chart)) left.push(`under “${st.now[0]}” the chart was gone while the new range loaded (loading state instead of the old values)`);
      return left;
    } },
  // ---- freshness text (0.8.0): a click opens the source list of the view (every source with age and interval, the note); reload turns visibly
  //      for at least ~0.5 s even when the answer is instant, then the text shows the new age; the view's blocks do not move ----
  { id: 'fresh-sources', page: 'gallery', hash: 'datasources', overlay: '.tn-pop', focus: true, steady: true, locks: true, anchored: true,
    open: async (io) => { await io.until(`!!document.querySelector('[aria-label^="Busy CPU"]')`, 3000); await io.press('.tn-fresh'); },
    assert: async (io) => {
      const left = [];
      const rows = await io.eval(`[...document.querySelectorAll('.tn-pop-src')].map((r) => r.textContent)`);
      if (rows.length < 3) left.push(`the source list shows ${rows.length} sources (app, metrics, snapshot expected)`);
      if (!rows.some((r) => /Snapshot/.test(r) && /collector/.test(r))) left.push('the snapshot source shows neither its label nor its note');
      if (!rows.every((r) => /every /.test(r))) left.push('a source in the list has no refresh interval');
      await io.eval(`(() => { window.__rl = []; const b = document.querySelector('.tn-pop-reload'); const rec = () => window.__rl.push([performance.now(), b.classList.contains('is-busy'), !!b.querySelector('svg.tn-spin')]);
        new MutationObserver(rec).observe(b, { subtree: true, attributes: true }); return true; })()`);
      await io.press('.tn-pop-reload');
      const done = await io.until(`!document.querySelector('.tn-pop-reload')?.classList.contains('is-busy')`, 4000);
      const rl = await io.eval(`window.__rl`);
      const on = rl.find((r) => r[1]), off = rl.findLast((r) => !r[1]);
      if (!on) left.push('the reload button shows no busy state');
      else if (!on[2]) left.push('the reload icon does not turn while the reload runs');
      if (!done) left.push('the reload button stays busy for more than 4 s');
      else if (on && off && off[0] - on[0] < 450) left.push(`the reload was visible for ${Math.round(off[0] - on[0])} ms only (≥ 500 ms expected)`);
      if (!(await io.count('.tn-pop'))) left.push('the source list closed on reload');
      return left;
    } },
  { id: 'menu-height', page: 'gallery', hash: 'feedback', overlay: '.tn-menu', focus: true,
    open: (io) => io.press('button[aria-label="Actions"]'),
    // the address bar slides in/out: only the height changes, the menu stays
    assert: async (io, size) => { await io.resize(size.w, size.h - 70); await sleep(150); return (await io.count('.tn-menu')) ? [] : ['menu closes on a pure height change']; } },
  { id: 'menu-width', page: 'gallery', hash: 'feedback', overlay: '.tn-menu', focus: true,
    open: (io) => io.press('button[aria-label="Actions"]'),
    // real width change (rotating, window): the menu closes (positive control for menu-height). On a phone the menu is a sheet and closes
    // with its animation: wait until it is gone instead of a fixed pause (the count would otherwise see the closing dialog)
    assert: async (io, size) => { await io.resize(size.w - 120, size.h); await io.gone('.tn-menu', 700); return (await io.count('.tn-menu')) ? ['menu stays open on a width change'] : []; } },
  { id: 'sheet-menu-esc', page: 'board', hash: 'jobs?open=offsite-sync', overlay: '.tn-menu', focus: true,
    open: (io) => io.press('dialog.tn-sheet[open] [aria-label="More actions"], .tn-inspector [aria-label="More actions"]'),
    // Esc closes the menu first, not the sheet/detail. On a phone the menu is a sheet: wait for its closing animation
    assert: async (io) => {
      await io.key('Escape'); await io.gone('.tn-menu', 700);
      const left = [];
      if (await io.count('.tn-menu')) left.push('Esc does not close the menu');
      if (!(await io.count('dialog.tn-sheet[open], .tn-inspector:not([hidden])'))) left.push('Esc closes the detail instead of the menu first');
      return left;
    } },
  { id: 'menu-sheet', page: 'board', hash: 'jobs?open=offsite-sync', overlay: '.tn-menu', focus: true,
    // 0.46: below 700 px a menu is a bottom sheet, above a dropdown. A disabled entry's reason is a line of its own under the label and wraps
    // instead of being cut; Back closes the menu sheet only, the detail under it stays
    open: (io) => io.press('dialog.tn-sheet[open] [aria-label="More actions"], .tn-inspector [aria-label="More actions"]'),
    assert: async (io) => {
      const left = [];
      const st = await io.eval(`(() => {
        const dlg = [...document.querySelectorAll('dialog.tn-sheet[data-kind="menu"]')].filter((d) => d.checkVisibility()).pop() || null;
        const m = [...document.querySelectorAll('.tn-menu')].filter((e) => e.checkVisibility()).pop();
        if (!m) return { missing: true };
        const dis = [...m.querySelectorAll('.tn-menu-item')].find((b) => b.getAttribute('aria-disabled') === 'true');
        if (!dis) return { missing: true };
        const l = dis.querySelector('.tn-menu-label'), h = dis.querySelector('.tn-menu-hint');
        const lr = l.getBoundingClientRect(), hr = h.getBoundingClientRect(), dr = dlg ? dlg.getBoundingClientRect() : null;
        return { dialog: !!dlg, sheet: !!m.closest('dialog.tn-sheet[data-kind="menu"]'), bottom: dr ? Math.round(dr.bottom) : null, vh: innerHeight,
          label: l.textContent, hint: h.textContent, below: hr.top >= lr.bottom - 1, labelCut: l.scrollWidth > l.clientWidth + 1, hintCut: h.scrollWidth > h.clientWidth + 1 };
      })()`);
      if (st.missing) return ['the menu shows no disabled entry with a reason'];
      const phone = io.size.w < 700;
      if (phone && !st.dialog) left.push('the menu on a phone is not a sheet');
      if (phone && !st.sheet) left.push('the phone menu is not the kit menu sheet');
      if (phone && (st.bottom == null || st.bottom < st.vh - 2)) left.push(`the menu sheet does not reach the bottom of the screen (${st.bottom} of ${st.vh})`);
      if (!phone && st.dialog) left.push('the menu on a wide screen is a sheet (a dropdown expected)');
      if (!st.below) left.push(`the reason of “${st.label}” does not stand under the label (${st.hint})`);
      if (st.hintCut) left.push(`the reason of “${st.label}” is cut (“${st.hint}”)`);
      if (phone && st.labelCut) left.push(`the label “${st.label}” is cut in the menu sheet`);
      if (phone) {
        await io.eval('history.back()');
        const shut = await io.until(`!document.querySelector('dialog.tn-sheet[data-kind="menu"][open]')`, 1000);
        if (!shut) left.push('Back does not close the menu sheet');
        if (!(await io.count('dialog.tn-sheet[open][data-kind="detail"], .tn-inspector:not([hidden])'))) left.push('Back closes the detail under the menu sheet');
      }
      return left;
    } },
  { id: 'menu-sheet-toast', page: 'board', hash: 'jobs?open=offsite-sync', overlay: '.tn-menu', focus: true, when: (sz) => sz.w < 700,
    // 0.46: an item that shows a toast while its menu sheet closes: the toast must not land in the closing dialog (it would go with it)
    open: (io) => io.press('dialog.tn-sheet[open] [aria-label="More actions"]'),
    assert: async (io) => {
      const left = [];
      await io.press('dialog.tn-sheet[data-kind="menu"] .tn-menu-item', 'Open log');
      await io.gone('.tn-menu', 800);
      const st = await io.eval(`(() => { const t = [...document.querySelectorAll('.tn-toast')].filter((e) => e.checkVisibility()).pop();
        return t ? { text: t.textContent, closing: !!t.closest('[data-closing]') } : null; })()`);
      if (!st) left.push('the toast of the menu item is gone after the sheet closed');
      else if (st.closing) left.push('the toast sits in the closing menu sheet');
      return left;
    } },
  { id: 'tooltip-stays', page: 'gallery', hash: 'controls', overlay: '.tn-tooltip:not([hidden])', when: (sz) => sz.mobile,
    open: (io) => io.hint('button[aria-label="Info"]'),
    // touch: after release the hint stays; a tap elsewhere closes it
    assert: async (io) => {
      const left = [];
      await sleep(500);
      if (!(await io.count('.tn-tooltip:not([hidden])'))) left.push('tooltip disappears on release');
      await io.tapAt(8, 8); await sleep(120);
      if (await io.count('.tn-tooltip:not([hidden])')) left.push('tap elsewhere does not close the tooltip');
      return left;
    } },
  { id: 'datacard', page: 'gallery', hash: 'charts', overlay: '.tn-datacard:not([hidden])',
    open: async (io) => (io.mobile ? io.tap('.tn-heat-cell:not(.tn-heat-none)') : io.hover('.tn-heat-cell:not(.tn-heat-none)')),
    assert: async (io) => {
      if (io.mobile) return [];
      await io.hover('.tn-heat-cell:not(.tn-heat-none)', { away: true });
      return (await io.count('.tn-datacard:not([hidden])')) ? ['data card stays after leaving'] : [];
    } },
  { id: 'hint-truncated', page: 'gallery', hash: 'controls', overlay: '.tn-tooltip:not([hidden])', when: (sz) => !sz.mobile,
    open: (io) => io.hover('.g-clip', { text: 'offsite-sync' }),
    // fully visible text gets no hint
    assert: async (io) => { await io.hover('.g-clip', { text: 'Short' }); await sleep(500); return (await io.count('.tn-tooltip:not([hidden])')) ? ['hint on fully visible text'] : []; } },

  // ---- Notifications (stage N): every state of the sheet over mocked browser APIs, the flow, the install hint, the phone settings ----
  { id: 'notifications', page: 'gallery', hash: 'shell', overlay: 'dialog.tn-sheet[open]', focus: true,
    // the real way: the sidebar entry opens the sheet (mock browser and backend of the gallery); then every state through the demo buttons
    open: async (io) => { if (io.size.w < 1000) await io.press('.tn-sb-toggle'); await io.press('.tn-notif-entry'); },
    assert: async (io) => {
      const left = [];
      const kind = (k) => io.until(`!!document.querySelector('dialog.tn-sheet[open] .tn-notif[data-kind="${k}"]')`, 1500);
      // a button is ready when it exists and is not locked by a running action (the sheet redraws after every step)
      const tap = async (act) => { await io.until(`(() => { const b = document.querySelector('dialog.tn-sheet[open] [data-act="${act}"]'); return !!b && !b.disabled; })()`, 2000); await io.press(`dialog.tn-sheet[open] [data-act="${act}"]`); };
      if (!(await kind('off'))) { left.push('the sheet does not reach the state “not asked yet” (off)'); return left; }
      if (!(await io.count('dialog.tn-sheet[open] [data-act="enable"]'))) left.push('state off: no button that asks');
      await io.key('Escape'); await io.gone('dialog.tn-sheet[open]', 600);
      // state → what must be there (a button of its own, the steps, …)
      const EXPECT = { off: ['[data-act="enable"]'], on: ['[data-act="test"]', '[data-act="disable"]'], blocked: ['[data-act="retry"]'], unsupported: [], insecure: [],
        'ios-install': ['.tn-steps li:nth-child(3)'], disabled: [], unreachable: ['[data-act="retry"]'], error: ['[data-act="retry"]'] };
      const texts = new Set();
      for (const [k, need] of Object.entries(EXPECT)) {
        await io.eval(`document.querySelector('[data-notif-state="${k}"]').scrollIntoView({ block: 'center' })`);
        await io.press(`[data-notif-state="${k}"]`);
        if (!(await kind(k))) { left.push(`state ${k}: the sheet does not show it`); await io.key('Escape'); await io.gone('dialog.tn-sheet[open]', 600); continue; }
        await io.settle(); await sleep(350);   // the sheet slides in
        const st = await io.eval(`(() => { const p = document.querySelector('dialog.tn-sheet[open] .tn-notif'); const r = p.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + 10);
          return { text: p.textContent.trim(), top: !!e && p.closest('dialog').contains(e), asked: globalThis.__tnPushMock?.server.asked.count }; })()`);
        for (const sel of need) if (!(await io.count(`dialog.tn-sheet[open] ${sel}`))) left.push(`state ${k}: ${sel} is missing`);
        if (!st.top) left.push(`state ${k}: the sheet is not on top`);
        if (st.text.length < 25) left.push(`state ${k}: no text`);
        if (texts.has(st.text)) left.push(`state ${k}: the same text as another state`);
        texts.add(st.text);
        if (st.asked) left.push(`state ${k}: the permission was asked without a tap on the button`);
        if (k === 'off') {
          // the flow: tap → permission asked once → on → test → server saw it → off again
          await tap('enable');
          if (!(await kind('on'))) left.push('enable: the state does not become on');
          const a = await io.eval(`({ asked: globalThis.__tnPushMock.server.asked.count, sub: globalThis.__tnPushMock.server.calls.filter((c) => c.path === 'subscribe').length, msg: document.querySelectorAll('dialog.tn-sheet[open] .tn-banner-ok').length })`);
          if (a.asked !== 1 || a.sub !== 1) left.push(`enable: permission asked ${a.asked}×, subscribe sent ${a.sub}× (1 and 1 expected)`);
          if (!a.msg) left.push('enable: no confirmation message');
          // 0.29 notifications({ events }): while on, one switch per kind of message; the subscription carried the default choice, a switch tells the server
          const ev = await io.eval(`({ n: document.querySelectorAll('dialog.tn-sheet[open] .tn-notif-events [data-event]').length, sub: (globalThis.__tnPushMock.server.calls.find((c) => c.path === 'subscribe')?.body?.events || []).join(',') })`);
          if (ev.n !== 3) left.push(`on: ${ev.n} event switches (3 expected)`);
          if (ev.sub !== 'failed,attention') left.push(`enable: subscribe sent the events "${ev.sub}" (the defaults failed,attention expected)`);
          await tap('event-attention');
          if (!(await io.until(`(globalThis.__tnPushMock.server.calls.filter((c) => c.path === 'events').pop()?.body?.events || ['?']).join(',') === 'failed'`, 1500))) left.push('an event switch does not tell the server the new choice');
          await tap('test');
          if (!(await io.until(`document.querySelectorAll('dialog.tn-sheet[open] .tn-banner-ok').length === 1 && globalThis.__tnPushMock.server.calls.some((c) => c.path === 'test')`, 1500))) left.push('test: the server did not get the request');
          await tap('disable');
          if (!(await kind('off'))) left.push('disable: the state does not become off');
          if (!(await io.eval(`globalThis.__tnPushMock.server.calls.some((c) => c.path === 'unsubscribe')`))) left.push('disable: the server was not told');
        }
        await io.key('Escape'); await io.gone('dialog.tn-sheet[open]', 600);
      }
      return left;
    } },
  { id: 'install-hint', page: 'board', hash: 'overview', overlay: '.tn-install', focus: false,
    // Safari and iPhone have no install prompt: the install entry is still there and shows "Add to Home Screen" instead (steps in a sheet)
    open: async (io) => {
      await io.eval(`(() => { Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', configurable: true });
        window.dispatchEvent(new Event('appinstalled')); return true; })()`);
      if (io.size.w < 1000) await io.press('.tn-sb-toggle');
    },
    assert: async (io) => {
      const left = [];
      await sleep(250);
      if (!(await io.count('.tn-install'))) { left.push('no install entry on iPhone without an install prompt'); return left; }
      await io.press('.tn-install');
      if (!(await io.until(`!!document.querySelector('dialog.tn-sheet[open] .tn-steps')`, 1500))) { left.push('the install entry does not show the Add-to-Home-Screen hint'); return left; }
      const n = await io.eval(`document.querySelectorAll('dialog.tn-sheet[open] .tn-steps li').length`);
      if (n !== 3) left.push(`${n} steps instead of 3`);
      await io.key('Escape'); await io.gone('dialog.tn-sheet[open]', 600);
      await io.eval(`Object.defineProperty(navigator, 'standalone', { value: true, configurable: true })`);
      await io.eval(`window.dispatchEvent(new Event('appinstalled'))`); await sleep(150);
      if (await io.count('.tn-install')) left.push('the entry stays visible in an installed app');
      return left;
    } },
  { id: 'settings', page: 'gallery', hash: 'foundations', overlay: 'dialog.tn-sheet[open]', focus: true,
    // theme, density and language are ONE settings entry: a normal entry (icon + label "Settings"/"Einstellungen") at the top of the sidebar foot
    // (the phone's drawer), above Notifications and the install entry, same row style and height as they (0.26; 0.24-0.25: a gear button on the right
    // of the install entry); the sheet changes them, and on the phone the drawer is closed behind it
    open: async (io) => {
      if (io.size.w < 1000 && (await io.eval(`!!document.querySelector('.tn-sidebar .tn-settings-entry')`))) { await io.press('.tn-sb-toggle'); await sleep(320); }
      await io.press('.tn-settings-entry');
    },
    assert: async (io) => {
      const left = [];
      const where = await io.eval(`(() => { const b = document.querySelector('.tn-settings-entry'), foot = b?.closest('.tn-sidebar-foot');
        const kids = foot ? [...foot.children].filter((e) => !e.hidden) : [], rows = kids.map((e) => Math.round(e.getBoundingClientRect().height));
        const r = b?.getBoundingClientRect();
        return { n: document.querySelectorAll('.tn-settings-entry').length, old: document.querySelectorAll('.tn-settings-btn, .tn-sidebar-row').length, foot: !!foot,
          first: kids[0] === b, label: (b?.textContent || '').trim(), name: b?.getAttribute('aria-label') || '', icon: !!b?.querySelector('.tn-icon'), rows,
          width: r ? Math.round(r.width) : 0, footW: foot ? Math.round(foot.getBoundingClientRect().width) : 0,
          toolbar: document.querySelectorAll('.tn-toolbar .tn-settings-entry, .tn-toolbar .tn-hide-phone[aria-label*="' + (b?.textContent.trim() || '-') + '"]').length,
          order: kids.map((e) => (e.className.match(/tn-(settings-entry|notif-entry|install)/) || ['?'])[0]),
          drawer: document.querySelector('.tn-app')?.dataset.drawer || '' }; })()`);
      if (where.n !== 1 || !where.foot) left.push(`settings entry: ${where.n} found, in the sidebar foot: ${where.foot} (1 in the foot expected)`);
      if (where.old) left.push('the old gear button / .tn-sidebar-row is still there (settings is a normal entry since 0.26)');
      if (!where.first) left.push(`the settings entry is not the first entry of the sidebar foot (order: ${where.order.join(' > ')}; settings > notifications > install expected)`);
      if (!where.icon || !where.label) left.push(`the settings entry has icon: ${where.icon} and label: "${where.label}" (icon + label expected)`);
      if (new Set(where.rows).size > 1) left.push(`foot entries differ in height (${where.rows.join(', ')} px; the same row style expected)`);
      if (where.footW && where.width < where.footW - 2) left.push(`the settings entry is ${where.width} px wide in a ${where.footW} px foot (full row expected)`);
      if (where.toolbar) left.push('a settings entry sits in the toolbar');
      if (io.size.w < 1000 && where.drawer === 'open') left.push('the drawer stays open behind the settings sheet');
      const n = await io.eval(`({ seg: document.querySelectorAll('dialog.tn-sheet[open] .tn-seg').length, sel: document.querySelectorAll('dialog.tn-sheet[open] select').length })`);
      if (n.seg !== 2 || n.sel !== 1) left.push(`settings sheet: ${n.seg} segmented controls and ${n.sel} language choice (2 and 1 expected: theme, density, language)`);
      await io.press('dialog.tn-sheet[open] .tn-seg-btn[data-value="light"]'); await sleep(80);
      if ((await io.eval(`document.documentElement.dataset.theme`)) !== 'light') left.push('the theme choice does not apply');
      await io.press('dialog.tn-sheet[open] .tn-seg-btn[data-value="comfortable"]'); await sleep(80);
      if ((await io.eval(`document.documentElement.getAttribute('data-density')`)) !== 'comfortable') left.push('the density choice does not apply');
      await io.eval(`(() => { localStorage.removeItem('tn-theme'); localStorage.removeItem('tn-density'); return true; })()`);
      return left;
    } },

  // ---- 0.29: icon rail, About entry ----
  { id: 'sidebar-rail', page: 'gallery', hash: 'foundations', overlay: '.tn-sidebar', focus: false, when: (sz) => sz.w >= 1000,
    // createApp({ rail: true }) (the gallery has it): folded, the desktop sidebar is a rail of icons. Every icon – navigation, foot, board icon – keeps its
    // place to the pixel in both states (group headings never move them), the rail stays usable (not inert, a tap on an icon navigates) and names an
    // entry in the hint; unfolded again everything is where it was
    open: async () => {},
    assert: async (io) => {
      const left = [];
      const POS = `[...document.querySelectorAll('.tn-nav-item > .tn-icon, .tn-sidebar-foot > .tn-btn:not([hidden]) > .tn-icon, .tn-sidebar-head .tn-bicon, .tn-sidebar-head img')]
        .map((el) => { const b = el.getBoundingClientRect(); return Math.round(b.left) + ',' + Math.round(b.top); }).join(' ')`;
      // counters on the rail: a number and a long text (0.29: a text such as "240 GB" folds to a dot, nothing sticks out of the rail)
      await io.eval(`(() => { window.tnApp.setCount('rows', 3, 'bad'); window.tnApp.setCount('charts', '240 GB', 'warn'); return true; })()`);
      const before = await io.eval(POS);
      await io.press('.tn-sb-toggle'); await sleep(400);
      const badges = await io.eval(`(() => { const r = document.querySelector('.tn-sidebar').getBoundingClientRect();
        return [...document.querySelectorAll('.tn-nav-item .tn-badge')].map((b) => { const x = b.getBoundingClientRect(); return { t: b.textContent, out: x.right > r.right + 0.5 || x.left < r.left - 0.5, w: Math.round(x.width), vis: x.width > 0 && getComputedStyle(b).visibility !== 'hidden' }; }); })()`);
      for (const b of badges) {
        if (b.out) left.push(`folded, the counter "${b.t}" sticks out of the rail`);
        if (!b.vis) left.push(`folded, the counter "${b.t}" is not shown`);
      }
      if (badges.length < 2) left.push(`${badges.length} counters on the rail (the scenario sets 2)`);
      const st = await io.eval(`(() => { const sb = document.querySelector('.tn-sidebar'), app = document.querySelector('.tn-app'), it = document.querySelector('.tn-nav-item[href="#/rows"]');
        const ib = it.querySelector('.tn-icon').getBoundingClientRect(), hit = document.elementFromPoint(ib.left + ib.width / 2, ib.top + ib.height / 2);
        return { sb: app.dataset.sb, w: Math.round(sb.getBoundingClientRect().width), main: Math.round(document.querySelector('.tn-main').getBoundingClientRect().left), inert: sb.inert,
          vis: getComputedStyle(sb).visibility, op: getComputedStyle(it.querySelector('.tn-ellipsis')).opacity, hit: !!hit && it.contains(hit) }; })()`);
      const after = await io.eval(POS);
      if (st.sb !== 'closed') left.push('the toggle does not fold the sidebar');
      if (st.vis !== 'visible' || st.inert || !st.hit) left.push(`folded, the rail is not usable (visibility ${st.vis}, inert ${st.inert}, icon reachable ${st.hit})`);
      if (st.w > 80 || st.w < 32) left.push(`folded rail is ${st.w} px wide (a column of icons expected)`);
      if (st.main > st.w + 1) left.push(`the content starts at ${st.main} px beside a ${st.w} px rail`);
      if (Number(st.op) > 0.01) left.push('folded, the labels are still visible');
      if (after !== before) {
        const a = before.split(' '), b = after.split(' '), i = a.findIndex((p, k) => p !== b[k]);
        left.push(`icons move when the sidebar folds (${a.length} icons; icon ${i}: ${a[i]} → ${b[i]})`);
      }
      await io.hover('.tn-nav-item[href="#/charts"]');
      if (!(await io.until(`(document.querySelector('.tn-tooltip:not([hidden])')?.textContent || '').includes('240 GB')`, 1500))) left.push('folded, the hint of an entry with a long counter does not name the counter');
      await io.hover('.tn-nav-item[href="#/rows"]');
      if (!(await io.until(`/^Rows and facts/.test(document.querySelector('.tn-tooltip:not([hidden])')?.textContent || '')`, 1500))) left.push('folded, an icon does not name its entry in the hint');
      await io.press('.tn-nav-item[href="#/rows"]');
      if (!(await io.until(`location.hash.startsWith('#/rows')`, 1000))) left.push('folded, a tap on an icon does not navigate');
      await io.press('.tn-sb-toggle'); await sleep(400);
      if ((await io.eval(POS)) !== before) left.push('unfolded again, the icons are not where they were');
      await io.eval(`(() => { localStorage.removeItem('tn-sb'); window.tnApp.setCount('rows', null); window.tnApp.setCount('charts', null); return true; })()`);
      return left;
    } },
  { id: 'about', page: 'gallery', hash: 'foundations', overlay: 'dialog.tn-sheet[open]', focus: true,
    // createApp({ about }): an entry "About" in the sidebar foot after Notifications (the phone's drawer) opens a sheet with the board's text, its version,
    // the kit's version and the links; an internal link closes the sheet and shows its view
    open: async (io) => {
      if (io.size.w < 1000) { await io.press('.tn-sb-toggle'); await sleep(320); }
      await io.press('.tn-about-entry');
    },
    assert: async (io) => {
      const left = [];
      const s = await io.eval(`(() => { const d = document.querySelector('dialog.tn-sheet[open]'), foot = document.querySelector('.tn-sidebar-foot');
        const order = [...foot.children].filter((e) => !e.hidden).map((e) => (e.className.match(/tn-(settings-entry|notif-entry|about-entry|install)/) || ['?'])[0]);
        return { text: d?.innerText || '', rows: d ? d.querySelectorAll('.tn-row-btn[data-go="view"]').length : 0, order, drawer: document.querySelector('.tn-app')?.dataset.drawer || '' }; })()`);
      if (!/Tarn \d+\.\d+\.\d+/.test(s.text)) left.push('the About sheet does not name the kit version');
      if (!/Gallery \d/.test(s.text) || !s.text.includes('building block')) left.push('the board text or version is missing in the About sheet');
      if (s.rows !== 2) left.push(`${s.rows} link rows in the About sheet (2 expected)`);
      const want = ['tn-settings-entry', 'tn-notif-entry', 'tn-about-entry'];
      if (want.some((c, i) => s.order[i] !== c)) left.push(`foot order ${s.order.join(' > ')} (settings > notifications > about expected)`);
      if (io.size.w < 1000 && s.drawer === 'open') left.push('the drawer stays open behind the About sheet');
      await io.press('dialog.tn-sheet[open] .tn-row-btn', 'Shell and boards');
      await io.gone('dialog.tn-sheet[open]', 800);
      if (await io.count('dialog.tn-sheet[open]')) left.push('an internal link leaves the About sheet open');
      if (!(await io.until(`location.hash.startsWith('#/shell')`, 1000))) left.push('an internal link does not show its view');
      return left;
    } },

  // ---- 0.31: density per view ----
  { id: 'density-view', page: 'gallery', hash: 'density', overlay: '.tn-menu', focus: true,
    // a view with density: 'comfortable' in the compact gallery: its content, the menu, toast and detail opened from it take the comfortable tokens;
    // the frame (sidebar, toolbar, the toolbar's sources pop-up) stays compact; sticky offsets inside the view use the frame's toolbar height; the
    // search field's icon leaves the text start free at the view's icon size; the next view is compact again
    open: (io) => io.press('.tn-content button[aria-label="Actions"]'),
    assert: async (io) => {
      const left = [];
      const hit = (sel) => `(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((x) => x.checkVisibility()).pop(); return e ? getComputedStyle(e).getPropertyValue('--tn-hit').trim() : 'missing'; })()`;
      const m = await io.eval(hit('.tn-menu'));
      if (m !== '48px') left.push(`menu opened from the view: --tn-hit ${m} (48px: an overlay takes the density of the element it opens from)`);
      await io.key('Escape'); await io.gone('.tn-menu', 500);
      const st = await io.eval(`(() => { const c = document.querySelector('.tn-content'), tb = document.querySelector('.tn-toolbar'), nav = document.querySelector('.tn-nav-item');
        return { fs: getComputedStyle(c).fontSize, navFs: getComputedStyle(nav).fontSize, tbH: Math.round(tb.getBoundingClientRect().height), tbTok: parseFloat(getComputedStyle(c).getPropertyValue('--tn-toolbar-h')) || 0,
          sbHit: getComputedStyle(document.querySelector('.tn-sidebar')).getPropertyValue('--tn-hit').trim() }; })()`);
      if (st.fs !== '17px') left.push(`content of the comfortable view: ${st.fs} (17px expected)`);
      if (st.navFs === '17px' || st.sbHit === '48px') left.push('the sidebar took the view\'s density (the frame stays the page\'s)');
      if (Math.abs(st.tbTok - st.tbH) > 1) left.push(`sticky offsets inside the view count a ${st.tbTok} px toolbar, the toolbar is ${st.tbH} px`);
      const s = await io.eval(`(() => { const f = [...document.querySelectorAll('.tn-content .tn-search')].find((x) => x.checkVisibility()); if (!f) return null; const i = f.querySelector('.tn-icon').getBoundingClientRect(), inp = f.querySelector('.tn-input'), r = inp.getBoundingClientRect(); return { icon: Math.round(i.right), text: Math.round(r.left + parseFloat(getComputedStyle(inp).paddingLeft)) }; })()`);
      if (s && s.icon > s.text) left.push(`search field: the icon ends at ${s.icon}, the text starts at ${s.text} (the icon covers the placeholder)`);
      await io.press('.tn-content .tn-btn', 'Show toast');
      await io.until(`!!document.querySelector('.tn-toast')`, 800);
      const tt = await io.eval(hit('.tn-toast'));
      if (tt !== '48px') left.push(`toast from the view: --tn-hit ${tt} (48px expected)`);
      if (await io.count('.tn-fresh')) {
        await io.press('.tn-fresh');
        await io.until(`!!document.querySelector('.tn-pop')`, 800);
        const pop = await io.eval(hit('.tn-pop'));
        if (pop === '48px') left.push('the sources pop-up of the toolbar took the view\'s density (it belongs to the frame)');
        await io.key('Escape'); await io.gone('.tn-pop', 500);
      }
      await io.press('.g-dens-jobs tbody tr');
      await io.until(`!!document.querySelector('dialog.tn-sheet[open], .tn-inspector:not([hidden])')`, 1000);
      const d = await io.eval(`(() => { const e = document.querySelector('dialog.tn-sheet[open]') || document.querySelector('.tn-inspector:not([hidden])'); return e ? getComputedStyle(e).getPropertyValue('--tn-hit').trim() + ' ' + getComputedStyle(e).fontSize : 'missing'; })()`);
      if (d !== '48px 17px') left.push(`detail of the comfortable view: ${d} (48px 17px expected)`);
      await io.eval(`(location.hash = '#/foundations', true)`);
      await io.until(`location.hash.startsWith('#/foundations') && !document.querySelector('.tn-content').hasAttribute('data-density')`, 1000);
      const after = await io.eval(`(() => { const c = document.querySelector('.tn-content'); return getComputedStyle(c).fontSize + ' ' + getComputedStyle(c).getPropertyValue('--tn-hit').trim(); })()`);
      if (after === '17px 48px') left.push('the next view (compact) keeps the comfortable density');
      return left;
    } },

  // ---- Gb: a filter bar survives a data refresh ----
  { id: 'filter-refresh', page: 'board', hash: 'jobs', overlay: '.tn-filterbar input[type="search"]', focus: true, when: (sz) => !sz.mobile,   // phone: toolbar-search
    // the sample board rebuilds its filter bar on every redraw (app.refresh() after new data): the search field keeps focus, caret and text, and typing goes on
    open: async (io) => { await io.press('.tn-filterbar input[type="search"]'); await io.page.send('Input.insertText', { text: 'back' }); await sleep(120); },
    assert: async (io) => {
      const left = [];
      await io.eval(`(() => { document.querySelector('.tn-filterbar input[type="search"]').__old = true; window.tnApp.refresh(); return true; })()`);
      await sleep(150);
      const st = await io.eval(`(() => { const a = document.activeElement, q = document.querySelector('.tn-filterbar input[type="search"]');
        return { same: a === q, rebuilt: !!q && !q.__old, value: q?.value, caret: q ? [q.selectionStart, q.selectionEnd] : null, shown: document.querySelector('.tn-filterbar')?.textContent.replace(/\\s+/g, ' ') }; })()`);
      if (!st.rebuilt) left.push('the redraw did not rebuild the filter bar (the check proves nothing)');
      if (!st.same) left.push('the search field lost the focus on a redraw');
      if (st.value !== 'back') left.push(`the search text is “${st.value}” after a redraw (“back” expected)`);
      if (!st.caret || st.caret[0] !== 4 || st.caret[1] !== 4) left.push(`the caret is at ${st.caret} after a redraw (4 expected)`);
      await io.page.send('Input.insertText', { text: 's' }); await sleep(120);
      const v = await io.eval(`document.querySelector('.tn-filterbar input[type="search"]')?.value`);
      if (v !== 'backs') left.push(`typing after a redraw gives “${v}” (“backs” expected)`);
      return left;
    } },

  { id: 'toolbar-search', page: 'board', hash: 'jobs', overlay: '.tn-toolbar', focus: false,
    // round 11b (HL board on a phone): the view's controls stay, its content scrolls. Phone: the main filter bar's search is an icon in the toolbar
    // that turns the title into a search field (typing filters the content, a redraw keeps field, focus and text, the filter icon beside it opens
    // the filter sheet, Escape clears and closes it); the bar's own search row is not in the content. Wider: the filter bar stays in the content and
    // sticks under the toolbar while the content scrolls; no toolbar icon.
    open: (io) => io.until(`!!document.querySelector('.tn-filterbar.is-main') && !!document.querySelector('[data-key="offsite-sync"]')`, 3000),
    assert: async (io) => {
      const left = [];
      const vis = (sel) => io.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; })()`);
      const rows = () => io.eval(`document.querySelectorAll('.tn-content [data-key]').length`);
      if (io.size.w >= 600) {
        if (await vis('.tn-tsearch-btn')) left.push('the toolbar shows a search icon beside a visible search field');
        if (!(await vis('.tn-filterbar.is-main .tn-filter-row input'))) left.push('the search field is not shown in the content');
        await io.eval(`(() => { const s = document.createElement('div'); s.className = 'g-pad'; s.style.height = '3000px'; document.querySelector('.tn-content').append(s); window.scrollTo(0, 600); return null; })()`);
        await sleep(120);
        const st = await io.eval(`(() => { const t = document.querySelector('.tn-toolbar').getBoundingClientRect(), f = document.querySelector('.tn-filterbar.is-main').getBoundingClientRect(); return { y: scrollY, gap: Math.round(f.top - t.bottom), h: Math.round(f.height) }; })()`);
        if (st.y < 300) left.push(`the page did not scroll (${st.y} px), the check proves nothing`);
        else if (st.gap < -1 || st.gap > 8 || st.h < 20) left.push(`after scrolling the filter bar is ${st.gap} px from the toolbar (fixed under it expected)`);
        return left;
      }
      if (await vis('.tn-filterbar.is-main .tn-filter-row input')) left.push('the main filter bar shows its own search row in the content on a phone');
      if (!(await vis('.tn-tsearch-btn'))) return [...left, 'no search icon in the toolbar on a phone'];
      const before = await rows();
      await io.press('.tn-tsearch-btn'); await sleep(80);
      const open = await io.eval(`(() => { const i = document.querySelector('.tn-tsearch input'); return { field: !!i && i.getBoundingClientRect().width > 120, focus: document.activeElement === i, title: document.querySelector('.tn-toolbar-title').getBoundingClientRect().width }; })()`);
      if (!open.field) left.push('the search icon does not open a search field in the toolbar');
      if (!open.focus) left.push('the opened search field has no focus');
      if (open.title > 0) left.push('the view title stays beside the open search field');
      await io.page.send('Input.insertText', { text: 'back' }); await sleep(150);
      const typed = await io.eval(`document.querySelector('.tn-filterbar.is-main .tn-filter-row input')?.value`);
      if (typed !== 'back') left.push(`typing in the toolbar field gives “${typed}” in the filter bar (“back” expected)`);
      const after = await rows();
      if (!(after > 0 && after < before)) left.push(`the search does not filter the content (${before} → ${after} rows)`);
      await io.eval(`(() => { window.tnApp.refresh(); return null; })()`); await sleep(150);
      await io.page.send('Input.insertText', { text: 'u' }); await sleep(150);
      const re = await io.eval(`({ v: document.querySelector('.tn-filterbar.is-main .tn-filter-row input')?.value, open: document.querySelector('.tn-toolbar').classList.contains('is-search') })`);
      if (!re.open || re.v !== 'backu') left.push(`after a redraw typing gives “${re.v}”, field ${re.open ? 'open' : 'closed'} (“backu”, open expected)`);
      await io.press('.tn-tfilter-btn'); await sleep(200);
      if (!(await io.until(`!!document.querySelector('dialog.tn-sheet[open] .tn-fgroup')`, 1500))) left.push('the filter icon beside the search field opens no filter sheet');
      await io.key('Escape', 27); await sleep(200);
      await io.eval(`(() => { document.querySelector('.tn-tsearch input')?.focus(); return null; })()`);
      await io.key('Escape', 27); await sleep(150);
      const shut = await io.eval(`({ open: document.querySelector('.tn-toolbar').classList.contains('is-search'), v: document.querySelector('.tn-filterbar.is-main .tn-filter-row input')?.value, title: document.querySelector('.tn-toolbar-title').getBoundingClientRect().width })`);
      if (shut.open) left.push('Escape in the search field does not close it');
      if (shut.v !== '') left.push(`closing the search keeps “${shut.v}” as the query`);
      if (!(shut.title > 0)) left.push('the view title does not come back after the search closes');
      if ((await rows()) !== before) left.push('closing the search does not show all rows again');
      return left;
    } },

  { id: 'param-redraw', page: 'board', hash: 'history', overlay: '.tn-seg', focus: false,
    // a switch that writes a view parameter (app.go(view, { params })) redraws the same view at once: clicked, not opened by link; the same
    // parameters again, opening and closing a detail draw nothing; the history does not grow, the page does not jump
    open: (io) => io.until(`!!document.querySelector('.tn-seg-btn[data-value="48h"]') && !!document.querySelector('.tn-chart .tn-line')`, 3000),
    assert: async (io) => {
      const left = [];
      const pts = `(document.querySelector('.tn-chart .tn-line')?.getAttribute('d') || '').split('L').length`;
      const st0 = await io.eval(`(() => { window.__y0 = scrollY; document.querySelector('.tn-chart').__old = true; return { pts: ${pts} }; })()`);
      if (st0.pts !== 24) left.push(`the CPU chart shows ${st0.pts} points before the switch (24 expected)`);
      await io.press('.tn-seg-btn[data-value="48h"]');
      const drawn = await io.until(`${pts} === 48`, 2000);
      const st = await io.eval(`(() => { const c = document.querySelector('.tn-chart');
        return { hash: location.hash, rebuilt: !!c && !c.__old, pts: ${pts}, checked: document.querySelector('.tn-seg-btn[aria-checked="true"]')?.dataset.value, dy: scrollY - window.__y0 }; })()`);
      if (!/[?&]cpu=48h\b/.test(st.hash)) left.push(`the hash after the switch is ${st.hash} (cpu=48h expected)`);
      if (!drawn || !st.rebuilt) left.push(`after the switch the view still shows ${st.pts} points (the parameter changed, the view was not redrawn)`);
      if (st.checked !== '48h') left.push(`the switch shows “${st.checked}” after the redraw (48h expected)`);
      if (st.dy) left.push(`the page scrolled by ${st.dy} px on the redraw`);
      // the first touch adds the entries the deep link is missing (Back by levels); the history is measured from there: switching back replaces
      await io.eval(`(() => { window.__h1 = history.length; return true; })()`);
      await io.press('.tn-seg-btn[data-value="24h"]');
      const back = await io.until(`${pts} === 24`, 2000);
      const st2 = await io.eval(`({ hash: location.hash, grew: history.length - window.__h1 })`);
      if (!back) left.push('switching back to 24 h did not redraw the view');
      if (/[?&]cpu=48h\b/.test(st2.hash)) left.push(`the hash after switching back is ${st2.hash}`);
      if (st2.grew > 0) left.push(`switching added ${st2.grew} history entries (a parameter replaces)`);
      await io.eval(`(() => { document.querySelector('.tn-chart').__mark = 1; window.tnApp.go('history', { params: { cpu: '24h' } }); return true; })()`);
      await sleep(120);
      if (!(await io.eval(`document.querySelector('.tn-chart')?.__mark === 1`))) left.push('the same parameters again redrew the view');
      await io.eval(`(() => { window.tnApp.open('x-none'); return true; })()`); await sleep(200);
      await io.eval(`(() => { window.tnApp.closeDetail(); return true; })()`); await sleep(200);
      if (!(await io.eval(`document.querySelector('.tn-chart')?.__mark === 1`))) left.push('opening or closing a detail redrew the view');
      return left;
    } },

  { id: 'param-stale-open', page: 'board', hash: 'history', overlay: '.tn-seg', focus: false,
    // a view drawn while a detail is open (new data: refresh()) and a switch that keeps the other parameters (go(view, { params: { ...ctx.params,
    // x } })): after the detail is closed, the switch must not open it again – ctx.params never holds `open` (0.9.1, Markt-Scout: swiping to the
    // next tab after closing a listing reopened it). go() also drops an `open` handed in through params.
    open: (io) => io.until(`!!document.querySelector('.tn-seg-btn[data-value="48h"]')`, 3000),
    assert: async (io) => {
      const left = [];
      const shown = `!!document.querySelector('dialog.tn-sheet[open], .tn-inspector:not([hidden])')`;
      await io.eval(`(() => { window.tnApp.open('offsite-sync'); return true; })()`);
      if (!(await io.until(shown, 2000))) return ['the detail did not open'];
      await io.eval(`(() => { window.tnApp.refresh(); return true; })()`); await sleep(150);   // the view is drawn anew while the detail is open
      await io.eval(`(() => { window.tnApp.closeDetail(); return true; })()`);
      if (!(await io.until(`!(${shown})`, 2000))) left.push('the detail did not close');
      await sleep(300);
      await io.press('.tn-seg-btn[data-value="48h"]');
      await sleep(400);
      const st = await io.eval(`({ hash: location.hash, open: ${shown}, id: window.tnApp.openId })`);
      if (!/[?&]cpu=48h\b/.test(st.hash)) left.push(`the switch did not take (hash ${st.hash})`);
      if (st.open || st.id || /[?&]open=/.test(st.hash)) left.push(`the switch after closing the detail opened it again (hash ${st.hash}, open ${st.id})`);
      await io.eval(`(() => { window.tnApp.go('history', { params: { cpu: '24h', open: 'offsite-sync' } }); return true; })()`); await sleep(400);
      if (await io.eval(`${shown} || !!window.tnApp.openId`)) left.push('go() opened a detail handed in through params (only `open` opens one)');
      return left;
    } },

  { id: 'edge-scrollbar', page: 'board', hash: 'jobs', overlay: '.tn-tooltip:not([hidden])', focus: false, when: (sz) => !sz.mobile && sz.w >= 1000,
    // a control at the right edge with a scrollbar that takes space: the hint and the menu stay inside the laid-out page, both while the page
    // does not scroll (html { scrollbar-gutter: stable } reserves the gutter, documentElement.clientWidth still counts it) and while it scrolls
    // since 0.24 the kit puts no menu and no hint button at the right edge of the toolbar (theme and language moved into the settings sheet): the
    // probe adds a board's own menu and a button with a hint there, as toolbarExtra would
    open: async (io) => {
      await io.eval(`(async () => { const tb = document.querySelector('.tn-toolbar'); if (tb.querySelector('[aria-haspopup="menu"]')) return true;
        const m = await import('/js/tarn.js'); const b = m.iconButton('more', { label: 'Probe menu' }); m.menu(b, [{ label: 'One' }, { label: 'Two' }]); tb.append(b, m.iconButton('info', { label: 'Probe hint' })); return true; })()`);
      await io.eval(`(() => { const bs = [...document.querySelectorAll('.tn-toolbar button')].filter((b) => b.checkVisibility());
        bs[bs.length - 1].dataset.tnProbe = 'tip'; const m = bs.filter((b) => b.getAttribute('aria-haspopup') === 'menu').pop(); if (m) m.dataset.tnProbe = 'menu'; return true; })()`);
      await io.hover('[data-tn-probe="tip"]');
    },
    assert: async (io) => {
      const left = [];
      const box = `(() => { const d = document.documentElement, r = d.getBoundingClientRect(), o = document.querySelector(SEL); const q = o && o.checkVisibility() ? o.getBoundingClientRect() : null;
        return { page: r.right, gutter: innerWidth - r.width, scrolls: d.scrollHeight > d.clientHeight, right: q ? q.right : null }; })()`;
      for (const scroll of [false, true]) {
        if (scroll) {
          await io.eval(`(() => { document.querySelector('.tn-main').append(Object.assign(document.createElement('div'), { className: 'tn-probe-tall' })); document.querySelector('.tn-probe-tall').style.height = '3000px'; return true; })()`);
          await io.hover('[data-tn-probe="tip"]', { away: true }); await io.hover('[data-tn-probe="tip"]');
        }
        const how = scroll ? 'page scrolls' : 'page does not scroll';
        const tip = await io.eval(box.replace('SEL', JSON.stringify('.tn-tooltip:not([hidden])')));
        if (tip.gutter < 1) { left.push('the test Chrome shows no scrollbar that takes space (the check proves nothing)'); return left; }
        if (tip.scrolls !== scroll) left.push(`${how} expected, the page ${tip.scrolls ? 'scrolls' : 'does not scroll'} (the check proves nothing)`);
        if (tip.right == null) left.push(`${how}: the hint of the last toolbar button does not appear`);
        else if (tip.right > tip.page + 0.5) left.push(`${how}: the hint ends at ${Math.round(tip.right)} px, the page at ${Math.round(tip.page)} px (cut by the ${Math.round(tip.gutter)} px scrollbar)`);
        if (!(await io.eval(`!!document.querySelector('[data-tn-probe="menu"]')`))) continue;
        await io.press('[data-tn-probe="menu"]'); await sleep(150);
        const m = await io.eval(box.replace('SEL', JSON.stringify('.tn-menu')));
        if (m.right == null) left.push(`${how}: the menu at the right edge does not open`);
        else if (m.right > m.page + 0.5) left.push(`${how}: the menu ends at ${Math.round(m.right)} px, the page at ${Math.round(m.page)} px`);
        await io.key('Escape'); await sleep(100);
      }
      await io.eval(`(() => { document.querySelector('.tn-probe-tall')?.remove(); return true; })()`);
      return left;
    } },

  { id: 'confirm-typed', page: 'gallery', hash: 'states', overlay: 'dialog.tn-confirm[open]', focus: 'modal', when: (sz) => !sz.mobile,
    // confirm({ typeToConfirm }): a click beside the dialog keeps it and the typed text; Enter while an input method composes a character does
    // not confirm; the real Enter does
    open: async (io) => {
      await io.eval(`${MOD}.then((m) => { window.__ans = 'open'; const b = m.button('Remove …', { variant: 'danger', onClick: () => m.confirm({ title: 'Remove?', danger: true, typeToConfirm: 'nas-a' }).then((v) => { window.__ans = v; }) });
        b.id = 'verify-typed'; document.querySelector('.tn-content').prepend(b); return true; })`);
      await io.press('#verify-typed'); await sleep(80);
    },
    assert: async (io) => {
      const left = [];
      await io.page.send('Input.insertText', { text: 'nas-' }); await sleep(60);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await io.page.send('Input.dispatchMouseEvent', { type, x: 6, y: 6, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 });
      await sleep(150);
      const st = await io.eval(`({ open: !!document.querySelector('dialog.tn-confirm[open]'), ans: window.__ans, value: document.querySelector('dialog.tn-confirm input')?.value })`);
      if (!st.open) left.push(`a click beside the dialog closed it (answer ${st.ans}) and dropped the typed text`);
      else if (st.value !== 'nas-') left.push(`the typed text is “${st.value}” after a click beside the dialog (“nas-” expected)`);
      if (!st.open) return left;
      await io.eval(`(() => { const q = document.querySelector('dialog.tn-confirm input'); q.focus(); return true; })()`);
      await io.page.send('Input.insertText', { text: 'a' }); await sleep(60);
      await io.eval(`(() => { document.querySelector('dialog.tn-confirm input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, isComposing: true, bubbles: true, cancelable: true })); return true; })()`);
      await sleep(120);
      if (!(await io.eval(`!!document.querySelector('dialog.tn-confirm[open]') && window.__ans === 'open'`))) left.push('Enter during an input method composition confirmed');
      await io.key('Enter', 13); await sleep(150);
      const end = await io.eval(`({ open: !!document.querySelector('dialog.tn-confirm[open]'), ans: window.__ans })`);
      if (end.open || end.ans !== true) left.push(`Enter after the composition did not confirm (open ${end.open}, answer ${end.ans})`);
      return left;
    } },
  { id: 'combobox-ime', page: 'gallery', hash: 'inputs', overlay: '.tn-combo-pop', focus: false, when: (sz) => !sz.mobile, locks: true,
    // Enter in the combobox search while an input method composes a character does not choose; the real Enter does
    open: (io) => io.press('.tn-combo-btn'),
    assert: async (io) => {
      const left = [];
      await io.key('ArrowDown', 40); await sleep(60);
      await io.eval(`(() => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, isComposing: true, bubbles: true, cancelable: true })); return true; })()`);
      await sleep(120);
      if (!(await io.eval(`!!document.querySelector('.tn-combo-pop') && document.querySelector('.tn-combo-pop').checkVisibility()`))) left.push('Enter during an input method composition chose an option and closed the list');
      await io.key('Enter', 13); await sleep(150);
      if (await io.eval(`!!document.querySelector('.tn-combo-pop')?.checkVisibility()`)) left.push('the real Enter did not choose');
      return left;
    } },

  { id: 'menu-hints', page: 'gallery', hash: 'feedback', overlay: '.tn-menu', focus: true,
    // 0.38 (a board's menu entry: “Relea…” beside its description): a hint never takes the label's room – a label that fits the menu
    // is whole, a hint that does not fit beside it stands below it inside the menu; a short hint (“V”) stays on the label's line at the right
    open: (io) => io.press('.tn-btn', 'Manage backup'),
    assert: async (io) => {
      const st = await io.eval(`(() => { const m = document.querySelector('.tn-menu'); const mr = m.getBoundingClientRect();
        return [...m.querySelectorAll('.tn-menu-item')].map((b) => { const l = b.querySelector('.tn-menu-label'); const hn = b.querySelector('.tn-menu-hint');
          const lr = l.getBoundingClientRect(); const hr = hn ? hn.getBoundingClientRect() : null;
          return { label: l.textContent, cut: l.scrollWidth > l.clientWidth + 1, below: hr ? hr.top >= lr.bottom - 1 : null, beside: hr ? Math.abs(hr.top + hr.height / 2 - (lr.top + lr.height / 2)) < 4 && hr.left >= lr.right : null,
            out: hr ? hr.right > mr.right + 1 || hr.left < mr.left - 1 || hr.bottom > b.getBoundingClientRect().bottom + 1 : false, short: hn ? hn.textContent.length < 3 : false }; }); })()`);
      const left = [];
      if (!st || st.length < 4) return ['the gallery menu “Manage backup” is missing'];
      for (const x of st) {
        if (x.cut) left.push(`label “${x.label}” is cut beside its hint`);
        if (x.out) left.push(`hint of “${x.label}” sticks out of its item or the menu`);
        // below 700 px the menu is a sheet and every hint stands on its own line under the label; a short key hint stays at the right only in
        // the dropdown (0.46)
        if (io.size.w >= 700 && x.short && !x.beside) left.push(`short hint of “${x.label}” left its line (expected at the right end of the label's line)`);
        if (!x.short && x.below === false && !x.beside) left.push(`hint of “${x.label}” is neither beside nor below its label`);
      }
      return left;
    } },

  { id: 'menu-disabled', page: 'gallery', hash: 'feedback', overlay: '.tn-menu', focus: true, when: (sz) => !sz.mobile,
    // a disabled menu item stays in the menu with its reason: reachable with the arrow keys, aria-disabled (not the disabled attribute, which hides
    // it from the arrow keys and from some screen readers), its reason in its text; choosing it does nothing
    open: (io) => io.press('button[aria-label="Actions"]'),
    assert: async (io) => {
      const left = [];
      const st = await io.eval(`(() => { const it = [...document.querySelectorAll('.tn-menu .tn-menu-item')].find((b) => b.textContent.includes('Pause'));
        return it ? { aria: it.getAttribute('aria-disabled'), attr: it.disabled, text: it.textContent } : null; })()`);
      if (!st) { left.push('the gallery menu has no “Pause” item'); return left; }
      if (st.aria !== 'true') left.push('the disabled item has no aria-disabled="true"');
      if (st.attr) left.push('the disabled item carries the disabled attribute (arrow keys and some screen readers skip it)');
      if (!/Already off/.test(st.text)) left.push(`the disabled item does not show its reason (“${st.text}”)`);
      let reached = false;
      for (let i = 0; i < 6 && !reached; i++) { await io.key('ArrowDown', 40); await sleep(40); reached = await io.eval(`!!document.activeElement?.textContent.includes('Pause')`); }
      if (!reached) left.push('the arrow keys never reach the disabled item');
      else {
        await io.key('Enter', 13); await sleep(120);
        if (!(await io.eval(`!!document.querySelector('.tn-menu')?.checkVisibility()`))) left.push('Enter on the disabled item closed the menu (it acted)');
      }
      return left;
    } },

  { id: 'row-refresh', page: 'board', hash: 'jobs', overlay: '.tn-table [data-key]', focus: false, when: (sz) => !sz.mobile,
    // a row focused with the keyboard keeps the focus when new data redraws the view (app.refresh())
    open: async (io) => { await io.until(`!!document.querySelector('.tn-table [data-key]')`, 3000); },
    assert: async (io) => {
      const left = [];
      const key = await io.eval(`(() => { const r = document.querySelectorAll('.tn-table [data-key]')[2]; r.focus(); r.__old = true; window.tnApp.refresh(); return r.dataset.key; })()`);
      await sleep(120);
      const st = await io.eval(`(() => { const a = document.activeElement; return { key: a?.dataset?.key ?? null, rebuilt: !a?.__old, tag: a?.tagName }; })()`);
      if (st.key !== key) left.push(`after a redraw the focus is on ${st.tag}${st.key ? ` (${st.key})` : ''}, not on the row ${key}`);
      else if (!st.rebuilt) left.push('the redraw did not rebuild the row (the check proves nothing)');
      return left;
    } },

  // ---- Gb: detail in place – a row that stands for a thing another view owns opens that thing's detail HERE; the way to the other view is a link inside ----
  { id: 'detail-in-place', page: 'board', hash: 'overview', overlay: 'dialog.tn-sheet[open], .tn-inspector:not([hidden])', focus: 'modal',
    open: (io) => io.press('.tn-row-btn[data-key]'),
    assert: async (io) => {
      const left = [];
      await sleep(150);
      const st = await io.eval(`({ hash: location.hash, link: [...document.querySelectorAll('dialog.tn-sheet[open] .tn-btn, .tn-inspector:not([hidden]) .tn-btn')].map((b) => b.textContent.trim()).filter((x) => /^(Open in|In .+ öffnen)/.test(x)) })`);
      if (!/^#\/overview\?open=/.test(st.hash)) left.push(`tapping a problem row moved to ${st.hash} instead of opening the detail in the overview`);
      if (st.link.length !== 1) left.push(`${st.link.length} “Open in …” links in the detail (1 expected: the explicit way to the other view)`);
      if (!st.link.length) return left;
      await io.press('dialog.tn-sheet[open] .tn-btn, .tn-inspector:not([hidden]) .tn-btn', 'Open in');
      await sleep(250);
      const h2 = await io.eval('location.hash');
      // the owning view with the thing open: #/jobs?open=<id>, or its path where the board declares one (the sample board: #/jobs/<id>, 0.32)
      if (!/^#\/(jobs|hosts)(\?open=|\/[^/?]+$)/.test(h2)) left.push(`the link inside the detail leads to ${h2} (the owning view with the thing open expected)`);
      return left;
    } },

  { id: 'detail-current-row', page: 'board', hash: 'overview', overlay: 'dialog.tn-sheet[open], .tn-inspector:not([hidden])', focus: false,
    // aria-current marks the row whose detail is open and no other – also when opening or switching the detail draws nothing anew (0.15.0: it was
    // set only by drawing, so it depended on data arriving afterwards and stayed on the row of the detail opened before)
    open: (io) => io.press('.tn-row-btn[data-key]'),
    assert: async (io) => {
      const left = [];
      await sleep(150);
      const st = () => io.eval(`(() => { const open = new URLSearchParams(location.hash.split('?')[1] || '').get('open');
        const cur = [...document.querySelectorAll('.tn-content [data-key][aria-current]')].map((e) => e.dataset.key);
        const keys = [...new Set([...document.querySelectorAll('.tn-content .tn-row-btn[data-key]')].map((e) => e.dataset.key))];
        const rows = open ? document.querySelectorAll('.tn-content .tn-row-btn[data-key="' + CSS.escape(open) + '"]').length : 0;
        return { open, cur, keys, rows }; })()`);
      let s = await st();
      if (!s.open) return ['tapping a row opened no detail'];
      // 0.34: the same thing may stand in two lists of one view (a failing job that is also up next): each of its rows is marked, no other row
      if (!s.cur.length || s.cur.some((k) => k !== s.open) || s.cur.length !== s.rows) left.push(`after opening ${s.open}, aria-current is on [${s.cur.join(', ')}] (exactly the ${s.rows} row(s) of the open thing expected)`);
      const other = s.keys.find((k) => k !== s.open);
      if (!other) return left;
      const was = s.open;
      await io.eval(`(() => { location.hash = location.hash.replace(/open=[^&]*/, 'open=' + encodeURIComponent(${JSON.stringify(other)})); return null; })()`);
      await sleep(250);
      s = await st();
      if (s.open !== other) return [...left, `switching the detail by address shows ${s.open} instead of ${other}`];
      if (s.cur.includes(was)) left.push(`after switching to ${other}, the row of ${was} still carries aria-current`);
      if (!s.cur.includes(other)) left.push(`after switching to ${other}, its row does not carry aria-current`);
      return left;
    } },

  // ---- Inputs, filters, forms (stage D) ----
  /* Global search (0.35, createApp({ search }), gallery/gallery-search.js). gs* helpers: the active field (the toolbar's, or the full-screen one), set
     its text as typing does, the shown hits */
  { id: 'global-search', page: 'gallery', hash: 'foundations', overlay: '.tn-gs-pop', focus: false, when: (sz) => sz.w >= 600, locks: true, anchored: true, anchor: '.tn-gs-field',
    // the field in the toolbar: “/” focuses it; groups in the board's order; arrows mark a hit (aria-activedescendant), Enter picks it (the search
    // closes, the hit's view opens, the query becomes a recent one); hits of a fast source show while a slow one still runs; a late answer of an older
    // query never replaces a newer one; a failing search says so with Try again; nothing found is one line; Esc closes, clears, leaves
    open: async (io) => {
      await io.eval(`(() => { localStorage.removeItem('tn-search-recent:' + location.pathname); document.activeElement?.blur?.(); return true; })()`);
      await io.key('/', 191); await sleep(60);
      await io.typeText('the');
      await io.until(`document.querySelectorAll('.tn-gs-pop [role=option]').length >= 3`, 1500);
    },
    assert: async (io) => {
      const left = [];
      const st = () => io.eval(GS_STATE);
      const typed = async (v) => { await io.eval(GS_TYPE(v)); };
      let s = await st();
      if (!s.focus) left.push('“/” does not put the focus into the toolbar search field');
      if (!s.expanded) left.push('aria-expanded is not true on the field while the hits show');
      if (s.groups[0] !== 'Books' || s.opts < 3) left.push(`the pop-up shows ${JSON.stringify(s.groups)} with ${s.opts} hits (Books with ≥ 3 expected)`);
      await io.key('ArrowDown', 40); await sleep(40);
      s = await st();
      if (s.active !== 0 || !s.desc) left.push(`ArrowDown marks hit ${s.active} (0 expected, aria-activedescendant ${s.desc ? 'set' : 'missing'})`);
      await io.key('ArrowDown', 40); await io.key('ArrowUp', 38); await io.key('ArrowUp', 38); await sleep(40);
      s = await st();
      if (s.active !== -1) left.push(`Up from the first hit leaves hit ${s.active} marked (back to the field expected)`);
      await io.key('ArrowDown', 40); await io.key('Enter', 13);
      await io.until(`/[#/]media/.test(location.hash) && !document.querySelector('.tn-gs-pop')`, 1000);
      const picked = await io.eval(`({ hash: location.hash, pop: !!document.querySelector('.tn-gs-pop'), recent: localStorage.getItem('tn-search-recent:' + location.pathname) })`);
      if (!/media/.test(picked.hash) || !/open=book-1|book-1/.test(picked.hash)) left.push(`Enter on the first hit opens ${picked.hash} (the book's detail in Cards with pictures expected)`);
      if (picked.pop) left.push('the pop-up stays open after a pick');
      if (!/"the"/.test(picked.recent || '')) left.push('the query that led to the pick is not kept as a recent one');
      await io.eval(`(() => { window.tnApp.go('foundations'); return true; })()`); await sleep(150);
      // the field keeps the last query (from hit to hit); the empty field offers the recent query
      await io.press('.tn-gs-field input'); await sleep(120);
      if ((await io.eval(`document.querySelector('.tn-gs-field input').value`)) !== 'the') left.push('the field does not keep the last query after a pick');
      await typed(''); await sleep(60);
      s = await st();
      if (!s.groups.includes('Recent searches')) left.push(`the empty field shows ${JSON.stringify(s.groups)} (the recent searches expected)`);
      // partial hits: Books first, the authors later, “Searching …” at the end meanwhile
      await typed('in');
      const early = await io.until(`(() => { const g = [...document.querySelectorAll('.tn-gs-pop .tn-gs-group')].map((x) => x.getAttribute('aria-label'));
        return g.includes('Books') && !g.includes('Authors') && !!document.querySelector('.tn-gs-pop .tn-gs-status') && g; })()`, 650);
      if (!early) left.push('hits of the fast source do not show while the slow one runs (update())');
      const late = await io.until(`(() => { const g = [...document.querySelectorAll('.tn-gs-pop .tn-gs-group')].map((x) => x.getAttribute('aria-label'));
        return g.includes('Authors') && !document.querySelector('.tn-gs-pop .tn-gs-status'); })()`, 1500);
      if (!late) left.push('the slow source does not arrive, or “Searching …” stays after the last answer');
      // a late answer of an older query: “slow” answers after 1.2 s, “slo” at once – “slo” must stay
      await typed('slow'); await sleep(450);
      await typed('slo');
      await io.until(`(document.querySelector('.tn-gs-pop .tn-gs-title')?.textContent || '').includes('“slo”')`, 1000);
      await sleep(1300);
      const ans = await io.eval(`[...document.querySelectorAll('.tn-gs-pop .tn-gs-title')].map((x) => x.textContent).join(' | ')`);
      if (!/“slo”/.test(ans) || /“slow”/.test(ans)) left.push(`after “slow” then “slo” the pop-up shows “${ans}” (the answer to “slo” expected; a late answer replaced the newer one)`);
      await typed('fail');
      if (!(await io.until(`!!document.querySelector('.tn-gs-pop .tn-gs-status.is-error .tn-btn')`, 1200))) left.push('a failing search shows no error line with Try again');
      else if (await io.count('.tn-gs-pop [role=option]')) left.push('the failure shows hits of another query beside it');
      await typed('zzzz');
      if (!(await io.until(`(document.querySelector('.tn-gs-pop .tn-gs-status')?.textContent || '').includes('zzzz')`, 1200))) left.push('nothing found is not said (one line with the query)');
      await io.key('Escape'); await sleep(60);
      s = await st();
      if (s.pop) left.push('Esc does not close the pop-up');
      if (!s.focus) left.push('Esc closing the pop-up takes the focus from the field');
      await io.key('Escape'); await sleep(40);
      if ((await io.eval(`document.querySelector('.tn-gs-field input').value`)) !== '') left.push('the second Esc does not clear the field');
      await io.key('Escape'); await sleep(40);
      if ((await st()).focus) left.push('the third Esc does not leave the field');
      return left;
    } },
  { id: 'global-search-phone', page: 'gallery', hash: 'foundations', overlay: 'dialog.tn-gs-full[open]', focus: 'modal', when: (sz) => sz.w < 600,
    // the phone: the toolbar's search icon opens the search over the whole screen, the keyboard focus in its field; Back closes it and changes nothing
    // else; a pick closes it and opens the hit, leaving no entry of the search behind (0.40: the hit is one entry more, Back returns to where the search
    // began); on a view whose
    // main filter bar holds the toolbar's search the global icon steps aside (one search per view in the toolbar)
    open: (io) => io.press('.tn-gs-btn'),
    assert: async (io) => {
      const left = [];
      if (!(await io.eval(`document.activeElement?.matches('dialog.tn-gs-full input')`))) left.push('the full-screen search opens without the focus in its field');
      await io.typeText('the');
      if (!(await io.until(`document.querySelectorAll('dialog.tn-gs-full [role=option]').length >= 3`, 1500))) left.push('typing shows no hits in the full-screen search');
      await browserBack(io); await io.gone('dialog.tn-gs-full[open]', 600);
      if (await io.count('dialog.tn-gs-full[open]')) return [...left, 'Back does not close the full-screen search'];
      if ((await io.eval('location.hash')) !== '#/foundations') left.push(`Back on the search changes the view to ${await io.eval('location.hash')}`);
      await io.press('.tn-gs-btn'); await sleep(120);
      if ((await io.eval(`document.querySelector('dialog.tn-gs-full input')?.value`)) !== 'the') left.push('the search opens again without the last query');
      await io.until(`document.querySelectorAll('dialog.tn-gs-full [role=option]').length >= 3`, 1500);
      await io.press('dialog.tn-gs-full [role=option]'); await io.gone('dialog.tn-gs-full[open]', 600);
      await io.until(`/media/.test(location.hash)`, 600); await sleep(150);
      const h1 = await io.eval('location.hash');
      if (!/media/.test(h1) || !/book-1/.test(h1)) left.push(`a tap on the first hit opens ${h1} (the book's detail expected)`);
      await browserBack(io); await io.until(`location.hash === '#/foundations'`, 600); await sleep(150);
      const h2 = await io.eval('location.hash');
      if (h2 !== '#/foundations') left.push(`Back after a pick shows ${h2} (#/foundations expected, where the search began – the search left an entry behind)`);
      else if (await io.count('dialog.tn-sheet[open], .tn-inspector:not([hidden]), dialog.tn-gs-full[open]')) left.push('Back after a pick leaves the hit\'s detail or the search open');
      await io.eval(`(() => { window.tnApp.go('table'); return true; })()`); await sleep(200);
      const yield_ = await io.eval(`(() => { const v = (s) => !!document.querySelector(s)?.checkVisibility(); return { g: v('.tn-gs-btn'), f: v('.tn-tsearch-btn') }; })()`);
      if (!yield_.f || yield_.g) left.push(`on a view with a main filter bar the phone toolbar shows ${yield_.g ? 'the global search icon' : 'no global icon'} and ${yield_.f ? 'the filter search' : 'no filter search'} (only the filter search expected)`);
      return left;
    } },
  { id: 'global-search-mode', page: 'gallery', hash: 'media', overlay: '.tn-gs-pop, dialog.tn-gs-full[open]', focus: false,
    // modes: on Cards with pictures the toolbar searches the shelf (ViewDef.search: 'shelf': its placeholder, only books, a switch per row);
    // app.search.open({ mode: 'reading' }) adds books and stays open after a pick; closing returns to the view's mode; a view with search: false has none,
    // but its “Add …” button still opens a mode there (0.39: the field shows for that task and goes again when it closes; the phone's full screen)
    open: async (io) => {
      await io.press(io.size.w < 600 ? '.tn-gs-btn' : '.tn-gs-field input'); await sleep(100);
      await io.typeText('the');
      await io.until(`document.querySelectorAll('.tn-gs-list [role=option]').length >= 3`, 1500);
    },
    assert: async (io) => {
      const left = [];
      const ph = () => io.eval(`(document.querySelector('dialog.tn-gs-full[open] input') || document.querySelector('.tn-gs-field input')).placeholder`);
      const groups = () => io.eval(`[...document.querySelectorAll('.tn-gs-list .tn-gs-group')].map((g) => g.getAttribute('aria-label'))`);
      if ((await ph()) !== 'Search the shelf') left.push(`the view's mode is not used (placeholder “${await ph()}”)`);
      const g = await groups();
      if (g.join() !== 'Books') left.push(`the shelf mode shows ${JSON.stringify(g)} (only Books expected)`);
      if (!(await io.count('.tn-gs-list [role=option] .tn-gs-act[aria-pressed]'))) left.push('the shelf mode shows no switch in its rows');
      await io.eval(`(() => { window.tnApp.search.close(); window.tnApp.search.open({ mode: 'reading' }); return true; })()`); await sleep(150);
      if ((await ph()) !== 'Add a book to the reading list') left.push(`open({ mode: 'reading' }) shows the placeholder “${await ph()}”`);
      await io.typeText('the');
      await io.until(`document.querySelectorAll('.tn-gs-list [role=option]').length >= 3`, 1500);
      const key = await io.eval(`document.querySelector('.tn-gs-list [role=option]:nth-child(3)')?.id || ''`);
      await io.press(`.tn-gs-list [role=option]:nth-of-type(3) .tn-gs-main`); await sleep(300);
      const after = await io.eval(`({ open: !!document.querySelector('.tn-gs-pop, dialog.tn-gs-full[open]'), toast: [...document.querySelectorAll('.tn-toast')].map((x) => x.textContent).join(' | ') })`);
      if (!after.open) left.push('a pick in a mode with stay closes the search');
      if (!/reading list/.test(after.toast)) left.push(`the pick in the reading mode did nothing (toast “${after.toast}”, row ${key})`);
      await io.eval(`(() => { window.tnApp.search.close(); return true; })()`); await sleep(150);
      if ((await io.eval(`document.querySelector('.tn-gs-field input').placeholder`)) !== 'Search the shelf') left.push('after closing, the field does not return to the view\'s mode');
      await io.eval(`(() => { window.tnApp.go('chat'); return true; })()`); await sleep(200);
      if (await io.count('.tn-gs')) left.push('a view with search: false still shows the global search');
      await io.eval(`(() => { window.tnApp.search.open({ mode: 'reading' }); return true; })()`); await sleep(150);
      const off = await io.eval(`(() => { const d = document.querySelector('dialog.tn-gs-full[open] input'), i = document.querySelector('.tn-gs-field input');
        const f = d || (i.checkVisibility() ? i : null); return f ? { ph: f.placeholder, focus: document.activeElement === f } : null; })()`);
      if (!off) left.push('open({ mode }) on a view with search: false shows no search field');
      else {
        if (off.ph !== 'Add a book to the reading list') left.push(`open({ mode: 'reading' }) on a view with search: false shows the placeholder “${off.ph}”`);
        if (!off.focus) left.push('open({ mode }) on a view with search: false leaves the focus outside its field');
      }
      await io.eval(`(() => { window.tnApp.search.close(); return true; })()`); await sleep(150);
      if (await io.count('.tn-gs')) left.push('after closing a mode, a view with search: false shows the global search');
      return left;
    } },
  { id: 'combobox', page: 'gallery', hash: 'inputs', overlay: '.tn-combo-pop', focus: false, locks: true, anchored: true,
    // popover in the overlay layer: on top, inside the viewport, search field with focus (not on touch: the keyboard would cover the list),
    // arrow keys + Enter choose, the choice closes it and the focus returns to the button; Esc closes first
    open: (io) => io.press('.tn-combo-btn'),
    assert: async (io) => {
      const left = [];
      const st = await io.eval(`(() => { const p = document.querySelector('.tn-combo-pop'), b = document.querySelector('.tn-combo-btn[aria-expanded="true"]'); const r = p.getBoundingClientRect();
        return { opts: p.querySelectorAll('[role=option]').length, expanded: !!b, selected: p.querySelectorAll('[aria-selected=true]').length, inView: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1,
          search: !!p.querySelector('input[role=combobox]'), focusQ: !!document.activeElement?.matches('.tn-combo-q') }; })()`);
      if (!st.expanded) left.push('aria-expanded is not true on the button');
      if (st.opts < 10) left.push(`${st.opts} options instead of 16`);
      if (st.selected !== 1) left.push(`${st.selected} options marked as selected instead of 1`);
      if (!st.inView) left.push('popover reaches outside the viewport');
      if (!st.search) left.push('no search field');
      if (!io.mobile) {
        if (!st.focusQ) left.push('focus is not in the search field');
        const a0 = await io.eval(`[...document.querySelectorAll('.tn-combo-opt')].findIndex((o) => o.classList.contains('is-active'))`);
        await io.key('ArrowDown', 40); await sleep(40);
        const a1 = await io.eval(`[...document.querySelectorAll('.tn-combo-opt')].findIndex((o) => o.classList.contains('is-active'))`);
        if (a1 !== a0 + 1) left.push('arrow down does not move the active option');
        await io.eval(`(() => { const q = document.querySelector('.tn-combo-q'); q.value = 'mist'; q.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`); await sleep(40);
        const n = await io.eval(`document.querySelectorAll('.tn-combo-opt').length`);
        if (n !== 1) left.push(`search “mist” leaves ${n} options instead of 1`);
        await io.key('Enter', 13); await sleep(60);
        if (await io.count('.tn-combo-pop')) left.push('Enter does not choose and close');
        const lab = await io.eval(`(() => { const b = document.querySelector('.tn-combo-btn'); return { t: b.textContent.trim(), f: document.activeElement === b }; })()`);
        if (lab.t !== 'mistral') left.push(`choice not shown on the button (“${lab.t}”)`);
        if (!lab.f) left.push('focus does not return to the button after choosing');
        await io.press('.tn-combo-btn'); await sleep(60);
        await io.key('Escape'); await sleep(60);
        if (await io.count('.tn-combo-pop')) left.push('Esc does not close the popover');
        if (!(await io.eval(`document.activeElement === document.querySelector('.tn-combo-btn')`))) left.push('focus does not return to the button after Esc');
      } else {
        await io.press('.tn-combo-opt', 'mistral'); await sleep(60);
        if (await io.count('.tn-combo-pop')) left.push('tapping an option does not close the popover');
        if (!(await io.eval(`document.querySelector('.tn-combo-btn').textContent.includes('mistral')`))) left.push('choice not shown on the button');
      }
      return left;
    } },
  { id: 'sheet-combobox', page: 'gallery', hash: 'inputs', overlay: '.tn-combo-pop', focus: false, locks: true,
    // from an open sheet: the popover is above it, usable, Esc closes the popover first (not the sheet), a multiple choice keeps the search field focused
    open: async (io) => { await io.press('.tn-btn', 'Open sheet with inputs'); await io.settle(); await io.press('dialog.tn-sheet[open] .tn-combo-btn'); },
    assert: async (io) => {
      const left = [];
      if (!io.mobile) {
        const f = await io.eval(`document.activeElement?.matches('.tn-combo-q')`);
        if (!f) left.push('focus is not in the search field inside the sheet');
      }
      await io.key('Escape'); await sleep(80);
      if (await io.count('.tn-combo-pop')) left.push('Esc does not close the popover');
      if (!(await io.count('dialog.tn-sheet[open]'))) left.push('Esc closes the sheet instead of the popover first');
      // multiple: choosing keeps the popover open
      await io.press('dialog.tn-sheet[open] .tn-field:nth-of-type(2) .tn-combo-btn'); await sleep(80);
      const multi = await io.eval(`document.querySelector('.tn-combo-list')?.getAttribute('aria-multiselectable')`);
      if (multi !== 'true') left.push('multiple choice is not marked aria-multiselectable');
      await io.press('.tn-combo-opt', 'cedar'); await sleep(80);
      if (!(await io.count('.tn-combo-pop'))) left.push('a multiple choice closes the popover');
      await io.key('Escape'); await sleep(60);
      return left;
    } },
  { id: 'confirm-over-panel', page: 'gallery', hash: 'states', overlay: 'dialog.tn-confirm[open]', focus: 'modal',
    // confirm() opened by a tap inside an open sheet/panel: on top, focus inside (on “Cancel” for dangerous actions), a toast sits above it,
    // Esc answers “no” and leaves the sheet open
    open: async (io) => {
      await io.eval(`${MOD}.then((m) => { window.__ans = 'open';
        const b = m.button('Restart …', { variant: 'danger', onClick: () => m.confirm({ title: 'Restart delta?', text: 'Running jobs are interrupted.', danger: true, confirmLabel: 'Restart' }).then((v) => { window.__ans = v; }) });
        b.id = 'verify-restart'; m.openSheet({ title: 'Host delta', body: b }); return true; })`);
      await io.settle();
      await io.press('#verify-restart'); await sleep(80);
    },
    assert: async (io) => {
      const left = [];
      const f = await io.eval(`document.activeElement?.textContent`);
      if (f !== 'Cancel') left.push(`focus starts on “${f}” instead of Cancel for a dangerous action`);
      await io.eval(`${MOD}.then((m) => { m.toast('Saved', { tone: 'ok', duration: 0 }); return true; })`); await sleep(120);
      const top = await io.eval(`(() => { const t = [...document.querySelectorAll('.tn-toast')].pop(); if (!t) return 'missing'; const r = t.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t.contains(e) ? 'top' : 'under ' + e?.className; })()`);
      if (top !== 'top') left.push(`toast over confirm: ${top}`);
      await io.key('Escape'); await sleep(150);
      if (await io.count('dialog.tn-confirm[open]')) left.push('Esc does not close the confirm dialog');
      if ((await io.eval('window.__ans')) !== false) left.push('Esc does not answer false');
      if (!(await io.count('dialog.tn-sheet[open]'))) left.push('the sheet closed with the confirm dialog');
      return left;
    } },
  { id: 'table-head', page: 'gallery', hash: 'table', overlay: '.g-thead .tn-thead', focus: false, when: (sz) => sz.w < 600,
    // 0.20: the head of a list in one line. Search: the icon turns the line into a field with the focus in it, typing filters the rows at
    // once, Escape clears and closes. Sort: one button opens a sheet with the columns; a tap on another column sorts by it (and closes), a tap on
    // the current one turns the direction. While the sheet is open a finger dragging on the backdrop does not scroll the page, and a tap on the
    // backdrop closes the sheet without opening the row behind it.
    open: async (io) => {
      await io.until(`!!document.querySelector('.g-thead .tn-table-wrap.is-list')`, 3000);
      await io.eval(`document.querySelector('.g-thead').scrollIntoView({ block: 'start', behavior: 'instant' })`);
      await io.settle();
    },
    assert: async (io) => {
      const left = [];
      const keys = () => io.eval(`[...document.querySelectorAll('.g-thead tbody tr[data-key]')].map((r) => r.dataset.key).join(',')`);
      const all = await keys();
      await io.press('.g-thead .tn-thead-searchbtn'); await sleep(80);
      const f = await io.eval(`({ focus: !!document.activeElement?.matches('.g-thead .tn-thead-q input') })`);
      if (!f.focus) left.push('the search icon does not put the focus into the search field');
      await io.typeText('backup'); await sleep(120);
      const found = await keys();
      if (found === all || !found) left.push('typing does not filter the rows at once');
      await io.key('Escape'); await sleep(80);
      const back = await io.eval(`({ q: document.querySelector('.g-thead .tn-thead-q input').value, open: !document.querySelector('.g-thead .tn-thead-q').hidden })`);
      if (back.q || back.open) left.push('Escape does not clear and close the search');
      if ((await keys()) !== all) left.push('closing the search does not bring all rows back');
      const sortText = () => io.eval(`document.querySelector('.g-thead .tn-thead-sort').textContent.trim()`);
      const s0 = await sortText();
      await io.press('.g-thead .tn-thead-sort'); await sleep(250);
      if (!(await io.count('dialog.tn-sheet[open] .tn-sortopt'))) { left.push('the sort button opens no sheet with the columns'); return left; }
      const y0 = await io.eval('window.scrollY');
      const spot = await io.eval(`(() => { const r = document.querySelector('dialog.tn-sheet[open]').getBoundingClientRect(); return { x: Math.round(innerWidth / 2), y: Math.max(24, Math.round(r.top / 2)) }; })()`);
      await io.swipeY(spot.x, spot.y + 60, -140); await sleep(250);
      if (Math.abs((await io.eval('window.scrollY')) - y0) > 1) left.push('dragging on the backdrop of the sort sheet scrolls the page behind it');
      await io.press('dialog.tn-sheet[open] .tn-sortopt', 'Name'); await sleep(300);
      if (await io.count('dialog.tn-sheet[open]')) left.push('choosing a column does not close the sort sheet');
      const s1 = await sortText();
      if (s1 === s0 || !/Name/.test(s1)) left.push(`the sort button does not show the chosen column (${s0} → ${s1})`);
      const k1 = await keys();
      await io.press('.g-thead .tn-thead-sort'); await sleep(250);
      await io.press('dialog.tn-sheet[open] .tn-sortopt.is-on'); await sleep(300);
      if ((await keys()) === k1) left.push('a tap on the current column does not turn the direction');
      await io.press('.g-thead .tn-thead-sort'); await sleep(250);
      await io.tapAt(spot.x, spot.y); await sleep(400);
      if (await io.count('dialog.tn-sheet[open][data-kind="sort"]')) left.push('a tap on the backdrop does not close the sort sheet');
      if (await io.count('dialog.tn-sheet[open]:not([data-kind]), .tn-inspector:not([hidden])')) left.push('a tap on the backdrop opens the row behind it');
      return left;
    } },
  { id: 'thead-wide', page: 'gallery', hash: 'table', overlay: '.tn-fpop', focus: true, when: (sz) => sz.w >= 1400, locks: true, anchored: true,
    // 0.28: the wide head. Where the line has room: the search field on the left, the filters as buttons in the line, the count on the right, no
    // filter icon. A filter button opens its popover (on top, focus inside); a tap on a value filters the rows at once, the popover stays open, the button
    // names the choice (one value) or counts it (several); Escape closes it and gives the focus back; a yes/no filter is a toggle; “Clear” brings all rows
    // back. Choosing never flips the line. The layout switch draws the same rows as a grid and back. The same head in a narrow box is the phone line.
    open: async (io) => {
      await io.eval(`document.querySelector('.g-whead').scrollIntoView({ block: 'start', behavior: 'instant' })`);
      await io.settle();
      await io.press('.g-whead-demos > .tn-card:first-child .tn-thead-fbtn[data-key="status"]'); await sleep(120);
    },
    assert: async (io) => {
      const left = [];
      const C = `document.querySelector('.g-whead-demos > .tn-card:first-child')`;
      const keys = () => io.eval(`[...${C}.querySelectorAll('tbody tr[data-key]')].map((r) => r.dataset.key).join(',')`);
      const head = () => io.eval(`(() => { const c = ${C}, h = c.querySelector('.tn-thead'), r = h.querySelector('.tn-thead-row').getBoundingClientRect(), f = h.querySelector('.tn-thead-field')?.getBoundingClientRect(), n = h.querySelector('.tn-thead-count')?.getBoundingClientRect();
        return { wide: h.classList.contains('is-wide'), filterIcon: !!h.querySelector('.tn-thead-filterbtn'), buttons: h.querySelectorAll('.tn-thead-fbtn').length, fieldLeft: f ? Math.round(f.left - r.left) : null, countRight: n ? Math.round(r.right - n.right) : null }; })()`);
      const h0 = await head();
      if (!h0.wide) { left.push('the head with room is not wide (search field, filter buttons)'); return left; }
      if (h0.filterIcon) left.push('the wide head still shows the filter icon');
      if (h0.buttons !== 5) left.push(`${h0.buttons} filter buttons instead of 5`);
      if (h0.fieldLeft == null || h0.fieldLeft > 24) left.push('the search field is not on the left of the line');
      if (h0.countRight == null || h0.countRight > 24) left.push('the count is not on the right of the line');
      const all = await io.eval(`${C}.querySelectorAll('tbody tr[data-key]').length`);
      const n = async () => ((await keys()) || '').split(',').filter(Boolean).length;
      await io.press('.tn-fpop .tn-fopt', 'Error'); await sleep(120);
      const s1 = await io.eval(`(() => { const b = ${C}.querySelector('.tn-thead-fbtn[data-key="status"]'), v = b.querySelector('.tn-thead-fval'), a = document.activeElement; return { open: !!document.querySelector('.tn-fpop'), on: b.classList.contains('is-on'), val: v && !v.hidden ? v.textContent : '', focus: !!a?.matches('.tn-fpop .tn-fopt') && a.textContent.includes('Error'), pressed: a?.getAttribute('aria-pressed') }; })()`);
      const n1 = await n();
      if (!n1 || n1 >= all) left.push('choosing a value does not filter the rows at once');
      if (!s1.open) left.push('the popover closes after a choice (several values can be chosen)');
      if (!s1.on || s1.val !== 'Error') left.push(`the button does not name the choice (“${s1.val}”)`);
      if (!s1.focus || s1.pressed !== 'true') left.push('the focus leaves the chosen value, or it is not marked as chosen');
      await io.press('.tn-fpop .tn-fopt', 'Warning'); await sleep(120);
      const n2 = await io.eval(`(() => { const x = ${C}.querySelector('.tn-thead-fbtn[data-key="status"] .tn-thead-fn'); return x && !x.hidden ? x.textContent : ''; })()`);
      if (n2 !== '2') left.push(`two values are not counted on the button (“${n2}”)`);
      if (!(await head()).wide) left.push('choosing filters flips the head into the narrow line');
      await io.key('Escape'); await sleep(120);
      const esc = await io.eval(`({ open: !!document.querySelector('.tn-fpop'), focus: !!document.activeElement?.matches('.tn-thead-fbtn[data-key="status"]') })`);
      if (esc.open) left.push('Escape does not close the popover');
      if (!esc.focus) left.push('the focus does not go back to the filter button');
      await io.press('.g-whead-demos > .tn-card:first-child .tn-thead-fbtn[data-key="status"]'); await sleep(120);
      await io.eval(`(() => { const o = [...document.querySelectorAll('.tn-fpop button')].filter((b) => b.offsetParent); o[o.length - 1].focus(); return o[o.length - 1].className; })()`);
      await io.key('Tab', 9); await sleep(120);
      const tab = await io.eval(`({ open: !!document.querySelector('.tn-fpop'), on: document.activeElement?.closest?.('.tn-thead-filters') ? document.activeElement.dataset.key : (document.activeElement?.className || 'body') })`);
      if (tab.open || tab.on !== 'host') left.push(`Tab past the last value does not close the popover and move on to the next filter (focus: ${tab.on})`);
      await io.press('.g-whead-demos > .tn-card:first-child .tn-thead-fbtn[data-key="status"]'); await sleep(120);
      if (!(await io.count('.tn-fpop .tn-fpop-foot:not([hidden]) .tn-fgroup-clear'))) left.push('the popover of an active filter has no “Clear”');
      else { await io.press('.tn-fpop .tn-fgroup-clear'); await sleep(120); }
      if ((await n()) !== all) left.push('“Clear” does not bring all rows back');
      await io.key('Escape'); await sleep(80);
      await io.press('.g-whead-demos > .tn-card:first-child .tn-thead-fbtn[data-key="failing"]'); await sleep(120);
      const t1 = await io.eval(`${C}.querySelector('.tn-thead-fbtn[data-key="failing"]').getAttribute('aria-pressed')`);
      const nf = await n();
      if (t1 !== 'true' || nf >= all) left.push('the yes/no toggle does not filter');
      if (await io.count('.tn-fpop')) left.push('the yes/no toggle opens a popover');
      await io.press('.g-whead-demos > .tn-card:first-child .tn-thead-fbtn[data-key="failing"]'); await sleep(120);
      if ((await n()) !== all) left.push('a second tap on the toggle does not stop the filter');
      await io.press('.g-whead-demos > .tn-card:first-child .tn-thead-fbtn[data-key="duration"]'); await sleep(120);
      if ((await io.count('.tn-fpop [role="slider"]')) !== 2) left.push('the range filter opens no slider with two thumbs');
      await io.key('Escape'); await sleep(80);
      await io.press('.g-whead-demos > .tn-card:first-child .tn-thead-field input'); await io.typeText('backup'); await sleep(120);
      const nq = await n();
      if (!nq || nq >= all) left.push('typing in the search field does not filter the rows at once');
      await io.key('Escape'); await sleep(80);
      const q0 = await io.eval(`${C}.querySelector('.tn-thead-field input').value`);
      if (q0 || (await n()) !== all) left.push('Escape does not clear the search field');
      await io.press('.g-whead-demos > .tn-card:first-child .tn-thead-layout .tn-seg-btn[data-value="grid"]'); await sleep(150);
      const g = await io.eval(`({ tiles: ${C}.querySelectorAll('.tn-tiles > :not([data-tn-ruler])').length, rows: ${C}.querySelectorAll('tbody tr[data-key]').length, sort: !${C}.querySelector('.tn-thead-sort').hidden })`);
      if (g.tiles !== all || g.rows) left.push(`the layout switch does not draw the rows as a grid (${g.tiles} tiles, ${g.rows} rows)`);
      if (!g.sort) left.push('the grid has no sort button (the table headers are gone)');
      await io.press('.g-whead-demos > .tn-card:first-child .tn-thead-layout .tn-seg-btn[data-value="table"]'); await sleep(150);
      if ((await n()) !== all) left.push('switching back does not draw the table');
      const nb = await io.eval(`(() => { const h = document.querySelector('.g-whead-narrow .tn-thead'); return { wide: h.classList.contains('is-wide'), icon: !!h.querySelector('.tn-thead-filterbtn'), buttons: h.querySelectorAll('.tn-thead-fbtn').length }; })()`);
      if (nb.wide || !nb.icon || nb.buttons) left.push('the head in a narrow box is not the phone line (filter icon, no buttons)');
      return left;
    } },
  { id: 'thead-narrow', page: 'gallery', hash: 'table', overlay: 'dialog.tn-sheet[open]', focus: true, when: (sz) => sz.w < 600,
    // 0.28: on a phone the wide head is the phone line: the filter icon opens the sheet with all filters, a choice there filters the rows and shows a chip
    open: async (io) => {
      await io.eval(`document.querySelector('.g-whead').scrollIntoView({ block: 'start', behavior: 'instant' })`);
      await io.settle();
      await io.press('.g-whead-demos > .tn-card:first-child .tn-thead-filterbtn'); await sleep(300);
    },
    assert: async (io) => {
      const left = [];
      const C = `document.querySelector('.g-whead-demos > .tn-card:first-child')`;
      if (await io.eval(`${C}.querySelector('.tn-thead').classList.contains('is-wide')`)) left.push('the head is wide on a phone');
      const groups = await io.eval(`document.querySelectorAll('dialog.tn-sheet[open] .tn-fgroup').length`);
      if (groups !== 5) left.push(`${groups} filter groups in the sheet instead of 5`);
      const n0 = await io.eval(`${C}.querySelectorAll('tbody tr[data-key]').length`);
      await io.press('dialog.tn-sheet[open] .tn-pill', 'Error'); await sleep(150);
      const st = await io.eval(`({ rows: ${C}.querySelectorAll('tbody tr[data-key]').length, chips: [...${C}.querySelectorAll('.tn-thead-chips .tn-chip')].map((c) => c.textContent.trim()).join('|') })`);
      if (st.rows >= n0) left.push('a choice in the sheet does not filter the rows');
      if (!/Error/.test(st.chips)) left.push('no chip for the choice in the phone line');
      return left;
    } },
  { id: 'thead-layout-narrow', page: 'gallery', hash: 'table', overlay: '.g-whead-narrow .tn-thead', focus: false,
    // 0.51: the narrow line holds one layout button instead of the switch of two icons (on a phone it cut the sort name short):
    // the button shows the next layout and names it, a tap draws that layout and the button then offers the other one; the sort name is not cut
    open: async (io) => { await io.eval(`document.querySelector('.g-whead-narrow').scrollIntoView({ block: 'center', behavior: 'instant' })`); await io.settle(); },
    assert: async (io) => {
      const left = [];
      const C = `document.querySelector('.g-whead-narrow .tn-card')`;
      const st = () => io.eval(`(() => { const c = ${C}, h = c.querySelector('.tn-thead'), b = h.querySelector('.tn-thead-row .tn-thead-layoutbtn'), s = h.querySelector('.tn-thead-sorttext');
        return { wide: h.classList.contains('is-wide'), seg: !!h.querySelector('.tn-thead-row .tn-thead-layout'), btn: !!b && b.checkVisibility(), next: b ? b.dataset.value : null, label: b ? b.getAttribute('aria-label') || '' : '',
          tiles: c.querySelectorAll('.tn-tiles > :not([data-tn-ruler])').length, rows: c.querySelectorAll('tbody tr[data-key]').length, cut: !!s && s.checkVisibility() && s.scrollWidth > s.clientWidth + 0.5 }; })()`);
      const s0 = await st();
      if (s0.wide) return ['the head in the narrow box is wide'];
      if (s0.seg) left.push('the narrow line shows the switch of all layouts (one button expected)');
      if (!s0.btn) return [...left, 'the narrow line has no layout button'];
      if (s0.next !== 'grid' || !/Grid/.test(s0.label)) left.push(`the layout button of the table offers “${s0.next}” (“${s0.label}”), the grid expected`);
      if (s0.cut) left.push('the sort name is cut in the narrow line');
      const all = s0.rows;
      await io.press('.g-whead-narrow .tn-thead-layoutbtn'); await sleep(150);
      const s1 = await st();
      if (s1.tiles !== all || s1.rows) left.push(`a tap on the layout button does not draw the grid (${s1.tiles} tiles, ${s1.rows} rows)`);
      if (s1.next !== 'table' || !/Table/.test(s1.label)) left.push(`after the switch the button offers “${s1.next}” (“${s1.label}”), the table expected`);
      await io.press('.g-whead-narrow .tn-thead-layoutbtn'); await sleep(150);
      const s2 = await st();
      if (s2.rows !== all || s2.next !== 'grid') left.push(`a second tap does not bring the table back (${s2.rows} rows, offers “${s2.next}”)`);
      return left;
    } },
  { id: 'filter-checks', page: 'gallery', hash: 'table', overlay: 'dialog.tn-sheet[open]', focus: false, when: (sz) => sz.w < 600,
    // 0.21 (round 4): a checkbox that stands for a set of values of one group (“Only active” = Sending + Loading) shows the same state as the chips – ticking
    // chooses exactly those values, choosing another one unticks it, ticking again brings back exactly the set; a yes/no filter placed `into` a group has no
    // heading of its own and sits inside that group
    open: async (io) => {
      await io.until(`!!document.querySelector('.g-chips .tn-table-wrap.is-list')`, 3000);
      await io.eval(`document.querySelector('.g-chips').scrollIntoView({ block: 'start', behavior: 'instant' })`);
      await io.settle();
      await io.press('.g-chips .tn-thead-filterbtn'); await sleep(300);
    },
    assert: async (io) => {
      const left = [];
      const chips = () => io.eval(`[...document.querySelectorAll('.g-chips .tn-thead-chips .tn-chip:not(.tn-chip-clear)')].map((c) => c.textContent.trim()).join('|')`);
      const on = (label) => io.eval(`(() => { const t = [...document.querySelectorAll('dialog.tn-sheet[open] .tn-tick')].find((x) => x.textContent.includes(${JSON.stringify(label)})); return t ? t.querySelector('input')?.checked : null; })()`);
      if ((await on('Only active')) !== false) left.push('“Only active” is not there, or ticked before anything is chosen');
      await io.press('dialog.tn-sheet[open] .tn-tick', 'Only active'); await sleep(120);
      const c1 = await chips();
      if (!/Sending/.test(c1) || !/Loading/.test(c1) || /Idle|Stopped/.test(c1)) left.push(`ticking “Only active” does not choose exactly Sending and Loading (chips: ${c1})`);
      if ((await on('Only active')) !== true) left.push('“Only active” does not stay ticked');
      await io.press('dialog.tn-sheet[open] .tn-pill', 'Idle'); await sleep(120);
      if ((await on('Only active')) !== false) left.push('choosing another value does not untick “Only active”');
      await io.press('dialog.tn-sheet[open] .tn-tick', 'Only active'); await sleep(120);
      const c2 = await chips();
      if (!/Sending/.test(c2) || !/Loading/.test(c2) || /Idle/.test(c2)) left.push(`ticking again does not bring back exactly the set (chips: ${c2})`);
      await io.press('dialog.tn-sheet[open] .tn-tick', 'Only with a hold'); await sleep(120);
      const own = await io.eval(`(() => { const t = [...document.querySelectorAll('dialog.tn-sheet[open] .tn-tick')].find((x) => x.textContent.includes('Only with a hold')); const g = t?.closest('.tn-fgroup'); return { group: g?.querySelector('.tn-fgroup-title')?.textContent, own: [...document.querySelectorAll('dialog.tn-sheet[open] .tn-fgroup-title')].some((x) => x.textContent === 'Hold'), checked: t?.querySelector('input')?.checked }; })()`);
      if (own.group !== 'Source') left.push(`“Only with a hold” is not inside the Source group (group: ${own.group})`);
      if (own.own) left.push('the yes/no filter placed into a group still has a heading of its own');
      if (!own.checked || !/Hold/.test(await chips())) left.push('ticking “Only with a hold” gives no chip');
      return left;
    } },
  { id: 'filter-sheet', page: 'gallery', hash: 'table', overlay: 'dialog.tn-sheet[open]', focus: true,
    // filter sheet with all types: choosing keeps the focus on the pressed control (no re-render), a chip appears, a combobox in the sheet is on top
    // (the host filter asks for it with combo: true since 0.20; without it a long option list folds behind “Show all n”)
    open: async (io) => { if (io.size.w < 600) { await io.press('.tn-tsearch-btn'); await io.press('.tn-tfilter-btn'); } else await io.press('.tn-btn', 'Filter'); },
    assert: async (io) => {
      const left = [];
      const groups = await io.eval(`document.querySelectorAll('dialog.tn-sheet[open] .tn-fgroup').length`);
      if (groups < 6) left.push(`${groups} filter groups instead of 6`);
      await io.press('dialog.tn-sheet[open] .tn-pill', 'Backup'); await sleep(80);
      const st = await io.eval(`(() => { const a = document.activeElement; return { pill: a?.matches('.tn-pill') && a.textContent.includes('Backup'), on: a?.getAttribute('aria-pressed'), chips: [...document.querySelectorAll('.tn-filterbar .tn-chip')].map((c) => c.textContent.trim()).join('|') }; })()`);
      if (!st.pill) left.push('focus is lost after choosing a pill');
      if (st.on !== 'true') left.push('pill is not marked as pressed');
      if (!/Backup/.test(st.chips)) left.push('no chip for the choice');
      // 0.20: a yes/no filter is a checkbox (the segment All · Yes · No only with tri: true)
      await io.press('dialog.tn-sheet[open] .tn-fgroup[data-type="bool"] .tn-tick'); await sleep(80);
      await io.press('dialog.tn-sheet[open] .tn-combo-btn'); await sleep(80);
      const pop = await io.eval(`(() => { const p = document.querySelector('.tn-combo-pop'); if (!p) return 'missing'; const r = p.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + 40); return p.contains(e) ? 'top' : 'under ' + e?.className; })()`);
      if (pop !== 'top') left.push(`host combobox in the filter sheet: ${pop}`);
      await io.key('Escape'); await sleep(80);
      if (!(await io.count('dialog.tn-sheet[open]'))) left.push('Esc closes the sheet instead of the combobox first');
      const chips = await io.eval(`[...document.querySelectorAll('.tn-filterbar .tn-chip')].map((c) => c.textContent.trim())`);
      if (!chips.some((c) => /Yes/.test(c))) left.push('no chip for the yes/no choice');
      return left;
    } },
  { id: 'form-submit', page: 'gallery', hash: 'states', overlay: 'dialog.tn-sheet[open]', focus: true,
    // form in a sheet: invalid fields show an error and focus the first field (nothing is sent); a valid submit sends exactly once, even when it is
    // pressed again while it runs (button, Enter); the button says “Running …” and the fields are locked meanwhile
    open: async (io) => {
      await io.eval(`${MOD}.then((m) => { window.__subs = 0; const f = m.form({ fields: [{ name: 'v', label: 'Version', value: '', required: true }, { name: 'n', type: 'toggle', label: 'Notify' }], submitLabel: 'Send',
        onSubmit: async () => { window.__subs++; await new Promise((r) => setTimeout(r, 500)); } });
        window.__f = f; m.openSheet({ title: 'Check', body: f, footer: f.buttons() }); return true; })`);
      await io.settle();
    },
    assert: async (io) => {
      const left = [];
      // the error and the focus come up at once: wait for them (at most the old 120 ms), then read the state
      await io.press('dialog.tn-sheet[open] button[type=submit]');
      await io.until(`!!document.querySelector('dialog.tn-sheet[open] .tn-form .tn-field-error:not([hidden])') && !!document.activeElement?.matches('.tn-form input[type=text]')`, 120);
      const e = await io.eval(`({ err: document.querySelectorAll('dialog.tn-sheet[open] .tn-form .tn-field-error:not([hidden])').length, focus: document.activeElement?.matches('.tn-form input[type=text]'), subs: window.__subs, invalid: document.querySelector('dialog.tn-sheet[open] .tn-form input[type=text]')?.getAttribute('aria-invalid') })`);
      if (e.subs !== 0) left.push('an invalid form is submitted');
      if (e.err < 1 || e.invalid !== 'true') left.push('no error on the empty required field');
      if (!e.focus) left.push('focus does not go to the first invalid field');
      await io.eval(`(() => { const i = document.querySelector('dialog.tn-sheet[open] .tn-form input[type=text]'); i.value = '1.0.0'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
      await io.press('dialog.tn-sheet[open] button[type=submit]'); await io.until('!!window.__f.busy', 60);
      // the second tap: a running button no longer takes pointer events, so the repeated click is sent to the element itself (a double tap on a slow device)
      await io.eval(`document.querySelector('dialog.tn-sheet[open] button[type=submit]').click()`); await sleep(30);
      await io.eval(`window.__f.requestSubmit()`);
      await io.until(`document.querySelector('dialog.tn-sheet[open] button[type=submit]')?.textContent.trim() === 'Running …' && document.querySelectorAll('dialog.tn-sheet[open] .tn-form .is-disabled').length > 0`, 100);
      const run = await io.eval(`({ label: document.querySelector('dialog.tn-sheet[open] button[type=submit]').textContent.trim(), busy: window.__f.busy, locked: document.querySelectorAll('dialog.tn-sheet[open] .tn-form .is-disabled').length })`);
      if (run.label !== 'Running …') left.push(`button says “${run.label}” while running`);
      if (run.locked < 1) left.push('fields are not locked while running');
      await io.until('!window.__f.busy', 700);
      const done = await io.eval(`({ subs: window.__subs, label: document.querySelector('dialog.tn-sheet[open] button[type=submit]').textContent.trim(), busy: window.__f.busy })`);
      if (done.subs !== 1) left.push(`${done.subs} submits instead of 1`);
      if (done.busy || done.label !== 'Send') left.push('the form does not return to its normal state');
      return left;
    } },
  { id: 'chat', page: 'gallery', hash: 'chat', overlay: '.tn-chat', focus: false,
    // 0.27: the chat. Typing fills the draft and enables Send (it is off for an empty field); Send (button, and Ctrl+Enter) puts the own message into the
    // history at once, empties the field and shows “working” until the other side has answered; the answer arrives as Markdown (bold becomes <strong>);
    // text set from outside (setDraft) is in the field and can be sent as it is
    open: async (io) => {
      await io.eval(`(() => { const all = [...document.querySelectorAll('.tn-chat')]; all.at(-1).dataset.vt = 'live'; all.at(-2).dataset.vt = 'filled'; all.at(-3).dataset.vt = 'plain'; return all.length; })()`);
      await io.eval(`document.querySelector('[data-vt=live]').scrollIntoView({ block: 'center', behavior: 'instant' })`);
      await io.settle();
    },
    assert: async (io) => {
      const left = [];
      const live = (js) => io.eval(`(() => { const c = document.querySelector('[data-vt=live]'), ta = c.querySelector('textarea'), btn = c.querySelector('button[type=submit]'); return (${js}); })()`);
      const filled = await io.eval(`(() => { const c = document.querySelector('[data-vt=filled]'); return { text: c.querySelector('textarea').value, off: c.querySelector('button[type=submit]').disabled }; })()`);
      if (!/^Go ahead with:\n- Cache service/.test(filled.text)) left.push(`text set from outside is not in the field (“${filled.text.slice(0, 30)}”)`);
      if (filled.off) left.push('Send is off although the field holds text set from outside');
      const plain = await io.eval(`document.querySelector('[data-vt=plain]').querySelector('button[type=submit]').disabled`);
      if (!plain) left.push('Send is on for an empty field');
      const n0 = await live(`c.querySelectorAll('.tn-chat-msg').length`);
      if ((await live(`btn.disabled`)) !== true) left.push('Send is on for an empty field (live chat)');
      await io.press('[data-vt=live] textarea');
      await io.typeText('Hello board'); await sleep(60);
      if ((await live(`btn.disabled`)) !== false) left.push('typing does not turn Send on');
      await io.press('[data-vt=live] button[type=submit]');
      await io.until(`document.querySelectorAll('[data-vt=live] .tn-chat-msg').length > ${n0}`, 250);
      const sent = await live(`({ n: c.querySelectorAll('.tn-chat-msg').length, own: [...c.querySelectorAll('.tn-chat-msg.is-me .tn-chat-text')].at(-1)?.textContent, field: ta.value, off: btn.disabled })`);
      if (sent.n !== n0 + 1 || sent.own !== 'Hello board') left.push(`the own message is not in the history after sending (${sent.n} messages, last own “${sent.own}”)`);
      if (sent.field !== '') left.push('the field is not empty after sending');
      if (!sent.off) left.push('Send stays on after sending');
      await io.until(`!!document.querySelector('[data-vt=live] .tn-chat-working')`, 1200);
      if (!(await live(`!!c.querySelector('.tn-chat-working')`))) left.push('no “working” state while the other side prepares its answer');
      await io.until(`!document.querySelector('[data-vt=live] .tn-chat-working') && !!document.querySelector('[data-vt=live] .tn-chat-msg.is-agent strong')`, 3500);
      const answer = await live(`({ working: !!c.querySelector('.tn-chat-working'), strong: [...c.querySelectorAll('.tn-chat-msg.is-agent strong')].map((e) => e.textContent), last: c.querySelector('.tn-chat-msg:last-of-type')?.classList.contains('is-agent') })`);
      if (answer.working) left.push('“working” does not go away when the answer is there');
      if (!answer.strong.includes('Hello board')) left.push('the answer is not shown as Markdown (bold text expected)');
      // Ctrl+Enter sends, too
      await io.press('[data-vt=live] textarea');
      await io.typeText('second'); await sleep(40);
      await io.page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 2 });
      await io.page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 2 });
      await io.until(`document.querySelector('[data-vt=live] textarea').value === ''`, 400);
      if ((await live(`ta.value`)) !== '') left.push('Ctrl+Enter does not send');
      await io.until(`!document.querySelector('[data-vt=live] .tn-chat-working')`, 3500);
      return left;
    } },
];

/** Input/output helpers for a scenario. */
export function makeIO(page, size) {
  // a hint or data card shows after a delay (hover 500 ms, long press 650 ms): wait for it, at most the old fixed pause; when none is expected
  // (e.g. fully visible text) the whole pause passes, as before
  const popped = async (max) => {
    const t0 = Date.now();
    while (Date.now() - t0 < max) {
      if (await evaluate(page, `!!document.querySelector('.tn-tooltip:not([hidden]), .tn-datacard:not([hidden])')`)) { await sleep(60); return; }
      await sleep(20);
    }
  };
  // centre of the trigger; if a hit test there does not yet reach the trigger (transition running), wait briefly.
  const center = async (sel, text) => {
    for (let i = 0; i < 5; i++) {
      const r = await locate(sel, text);
      if (!r || r.hit) return r && (await sleep(50), r);
      await sleep(120);
    }
    return locate(sel, text);
  };
  const locate = async (sel, text) => {
    const r = await evaluate(page, `(() => {
      const t = ${JSON.stringify(text || '')};
      const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => e.checkVisibility() && (!t || e.textContent.includes(t)));
      if (!el) return null;
      el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      const r = el.getBoundingClientRect(), vv = window.visualViewport;
      const t2 = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      // input coordinates refer to the visible viewport (shifted on zoom/overflow)
      return { x: (r.left + r.width / 2 - vv.offsetLeft) * vv.scale, y: (r.top + r.height / 2 - vv.offsetTop) * vv.scale, hit: !!t2 && (t2 === el || el.contains(t2)) };
    })()`);
    if (!r) throw Object.assign(new Error(`trigger not found: ${sel}${text ? ` „${text}“` : ''}`), { missing: true });
    return r;
  };
  const touch = (type, p) => page.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: p.x, y: p.y, id: 0 }] });
  const mouse = (type, p) => page.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' });
  const IO = {
    mobile: size.mobile, page, size,
    async swipeY(x, y, dy) { // vertical drag with the finger (a scroll attempt)
      await touch('touchStart', { x, y }); await sleep(30);
      for (let i = 1; i <= 8; i++) { await touch('touchMove', { x, y: y + (dy * i) / 8 }); await sleep(16); }
      await touch('touchEnd', { x, y: y + dy });
    },
    typeText: (text) => page.send('Input.insertText', { text }),
    async swipe(x, y, dx) { // horizontal swipe with the finger
      await touch('touchStart', { x, y }); await sleep(30);
      for (let i = 1; i <= 8; i++) { await touch('touchMove', { x: x + (dx * i) / 8, y }); await sleep(16); }
      await touch('touchEnd', { x: x + dx, y });
    },
    async flick(x, y, dx, ms) { // a short fast sideways flick: dx px in ms, with event times (the browser's fling speed comes from them, not from the wall clock)
      const t0 = Date.now() / 1000, n = 6;
      const ev = (type, i) => page.send('Input.dispatchTouchEvent', { type, timestamp: t0 + (ms * i) / n / 1000, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(x + (dx * i) / n), y, id: 0 }] });
      await ev('touchStart', 0);
      for (let i = 1; i <= n; i++) { await sleep(ms / n); await ev('touchMove', i); }
      await ev('touchEnd', n);
    },
    async wheel(x, y, dy) { // a mouse wheel over a point (a scroll attempt), as a mouse gives it
      await mouse('mouseMoved', { x, y });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy, pointerType: 'mouse' });
      await sleep(200);
    },
    // a scenario script that reaches for an element the page does not have (a mutant removed it, the gallery moved it) reports it as missing
    // instead of aborting the whole measurement
    eval: (js) => evaluate(page, js).catch((e) => { if (/Cannot read properties of (null|undefined)/.test(e.message)) e.missing = true; throw e; }),
    settle: () => settle(page),
    count: (sel) => evaluate(page, `[...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.checkVisibility()).length`),
    // wait for a condition instead of a fixed pause: returns as soon as the expression is truthy, after at most `max` ms (the old pause) with the last value
    until: async (expr, max = 1000) => { const t0 = Date.now(); for (;;) { const v = await evaluate(page, expr); if (v || Date.now() - t0 >= max) return v; await sleep(20); } },
    // wait until no visible element matches (closing animation done); same upper bound as the pause it replaces
    gone: async (sel, max = 500) => { const t0 = Date.now(); const js = `![...document.querySelectorAll(${JSON.stringify(sel)})].some((e) => e.checkVisibility())`; for (;;) { if (await evaluate(page, js) || Date.now() - t0 >= max) return; await sleep(20); } },
    // change the viewport (height: address bar, width: rotating/window), the page stays loaded
    resize: (w, hgt) => page.send('Emulation.setDeviceMetricsOverride', { width: w, height: hgt, deviceScaleFactor: size.dpr, mobile: size.mobile }),
    key: async (k, code = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: k === 'Escape' ? 27 : code }); },
    async tapAt(x, y) {
      if (size.mobile) { await touch('touchStart', { x, y }); await sleep(40); await touch('touchEnd', { x, y }); }
      else { await mouse('mouseMoved', { x, y }); await mouse('mousePressed', { x, y }); await mouse('mouseReleased', { x, y }); }
    },
    async tap(sel, text) { const p = await center(sel, text); await IO.tapAt(p.x, p.y); },
    // mouse: move onto the element (away: move off)
    async hover(sel, o = {}) {
      const p = await center(sel, o.text);
      if (o.away) { await mouse('mouseMoved', { x: 2, y: 2 }); await sleep(80); return; }
      await mouse('mouseMoved', { x: p.x - 30, y: p.y - 30 }); await mouse('mouseMoved', p); await popped(o.wait ?? 500);
    },
    async press(sel, text) {
      const p = await center(sel, text);
      if (size.mobile) { await touch('touchStart', p); await sleep(40); await touch('touchEnd', p); }
      else { await mouse('mouseMoved', p); await mouse('mousePressed', p); await sleep(30); await mouse('mouseReleased', p); }
    },
    // trigger a tooltip: mouse = hover, touch = long press. Checked while the finger is held; the
    // returned function lifts it afterwards.
    async hint(sel) {
      const p = await center(sel);
      if (size.mobile) { await touch('touchStart', p); await popped(650); return () => touch('touchEnd', p); }
      await mouse('mouseMoved', { x: p.x - 30, y: p.y - 30 }); await mouse('mouseMoved', p); await popped(500);
      return null;
    },
  };
  return IO;
}

/* ---- Scroll lock (0.46) ---- */
/* An overlay that takes input holds the page behind it (js/overlay.js holdScroll). The attempt below must be able to fail: the page is made
   scrollable first (a tall spacer at the end of the view – gallery and sample board can end right after the trigger), added before the overlay
   opens so that a `steady` scenario records it in its baseline.
   The gesture depends on the device: a wheel on a desktop size, a swipe on a phone (`locksTouch`), and forms that a first touch outside closes
   by design (a dropdown or popover pops down on pointerdown: menu above 700 px, combobox list, filter popover, info) are not swiped – nothing
   would be left to scroll behind. A bottom sheet (menu sheet, board switcher) does not close on a swipe up. */
const makeScrollable = async (io) => {
  await io.eval(`(() => {
    const room = () => document.documentElement.scrollHeight - innerHeight;
    if (room() >= 800) return true;
    const host = document.querySelector('.tn-content') || document.body;
    const sp = document.createElement('div'); sp.style.height = '1600px'; sp.setAttribute('data-verify-ignore', '');
    host.append(sp);
    return true; })()`);
};
/* The overlay, where it stands relative to its trigger (the open control with aria-expanded), a point outside it and the direction with room. */
const holdState = (sel, touch) => `(() => {
  const ov = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.checkVisibility({ opacityProperty: true })).pop();
  if (!ov) return { missing: true };
  const o = ov.getBoundingClientRect();
  const a = [...document.querySelectorAll('[aria-expanded="true"]')].find((e) => e !== ov && !ov.contains(e) && e.checkVisibility());
  const ar = a ? a.getBoundingClientRect() : null;
  const vw = innerWidth, vh = innerHeight;
  const room = document.documentElement.scrollHeight - innerHeight - scrollY;
  const dir = room > 160 || scrollY < 160 ? 1 : -1;   // 1: the content scrolls down (wheel down, finger up)
  const ok = (x, y) => x > 4 && x < vw - 4 && y > 4 && y < vh - 4
    && !(x > o.left - 6 && x < o.right + 6 && y > o.top - 6 && y < o.bottom + 6)
    && ${touch ? '(dir > 0 ? y >= 180 && y <= vh - 60 : y <= vh - 180 && y >= 60)' : 'true'}
    && !!document.elementFromPoint(x, y);
  const cx = Math.round(vw / 2), cands = [];
  if (o.bottom + 40 < vh) cands.push({ x: cx, y: Math.round(o.bottom + 32) });
  if (o.top - 40 > 0) cands.push({ x: cx, y: Math.round(o.top - 32) });
  cands.push({ x: cx, y: Math.round(vh * 0.8) }, { x: Math.round(vw * 0.2), y: Math.round(vh * 0.8) }, { x: 20, y: Math.round(vh / 2) }, { x: vw - 20, y: Math.round(vh / 2) });
  let point = null;
  for (const c of cands) if (ok(c.x, c.y)) { point = c; break; }
  return { y: Math.round(scrollY), off: ar ? [Math.round(o.left - ar.left), Math.round(o.top - ar.bottom)] : null, point, dir };
})()`;
/* Scroll the page behind an open overlay (wheel or swipe outside it) and compare: scrollY and the overlay's place at its anchor. */
const holdFindings = async (io, sc, touch) => {
  const left = [];
  const before = await io.eval(holdState(sc.overlay, touch));
  if (before.missing) return left;
  if (!before.point) return left;   // the overlay covers the screen: no spot outside it to scroll from
  if (touch) await io.swipeY(before.point.x, before.point.y, before.dir > 0 ? -180 : 180);
  else await io.wheel(before.point.x, before.point.y, before.dir > 0 ? 320 : -320);
  await sleep(220);
  const after = await io.eval(holdState(sc.overlay, touch));
  if (after.missing) { left.push('the overlay closes while the page is scrolled behind it'); return left; }
  if (after.y !== before.y) left.push(`the page scrolls behind the open overlay (${before.y} → ${after.y} px, ${touch ? 'swipe' : 'wheel'} outside it)`);
  if (before.off && after.off && (Math.abs(after.off[0] - before.off[0]) > 1 || Math.abs(after.off[1] - before.off[1]) > 1)) {
    left.push(`the overlay no longer stands at its anchor (${before.off.join(',')} → ${after.off.join(',')} px)`);
  }
  return left;
};

/* ---- Anchored dropdowns (0.48) ---- */
/* A dropdown hangs on its trigger and stays in the layout area that trigger stands in: the main column (with its toolbar), the sidebar, the
   inspector or an open sheet. The area is computed here on its own (the kit's overlayBounds() makes the same definition), 1 px tolerance. Below
   700 px the menu and the board switcher are bottom sheets, not dropdowns: nothing to anchor. */
const ANCHOR_JS = (sel, anchorSel) => `(() => {
  const ovs = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.checkVisibility({ opacityProperty: true }));
  const ov = ovs[ovs.length - 1]; if (!ov) return { missing: true };
  const a = ${anchorSel ? `[...document.querySelectorAll(${JSON.stringify(anchorSel)})].find((e) => e.checkVisibility())` : `[...document.querySelectorAll('[aria-expanded="true"]')].find((e) => e !== ov && !ov.contains(e) && e.checkVisibility() && (e.hasAttribute('aria-haspopup') || (!!ov.id && e.getAttribute('aria-controls') === ov.id)))`};
  if (!a) return { anchor: true };
  const d = document.documentElement, w = d.getBoundingClientRect().width;
  const vw = w > 0 ? Math.min(d.clientWidth, Math.floor(w)) : d.clientWidth;
  const region = a.closest('dialog, .tn-sidebar, .tn-inspector, .tn-main');
  const rr = region ? region.getBoundingClientRect() : null;
  const o = ov.getBoundingClientRect(), r = a.getBoundingClientRect();
  return { vw, region: !!region, left: o.left, right: o.right, width: o.width, al: r.left, ar: r.right,
    bl: rr ? Math.max(0, rr.left) : 0, br: rr ? Math.min(vw, rr.right) : vw };
})()`;
const ANCHOR_TOL = 1;
/** @returns {Promise<string[]>} */
const anchorFindings = async (io, sc, size) => {
  if (!sc.anchored || size.w < 700) return [];
  const o = await io.eval(ANCHOR_JS(sc.overlay, sc.anchor || null));
  if (o.missing || o.anchor) return [];
  const left = [], n = (x) => Math.round(x);
  if (o.width > o.br - o.bl + 0.5) {
    // wider than its area: the viewport, 4 px inside, as anchored overlays were kept before there were areas
    if (o.left < 4 - ANCHOR_TOL || o.right > o.vw - 4 + ANCHOR_TOL) left.push(`a dropdown wider than its area does not stay 4 px inside the viewport (${n(o.left)}…${n(o.right)} of ${o.vw})`);
    return left;
  }
  if (o.left < o.bl - ANCHOR_TOL || o.right > o.br + ANCHOR_TOL) left.push(`the dropdown runs over the area of its trigger (${n(o.left)}…${n(o.right)} of ${n(o.bl)}…${n(o.br)})`);
  const startFits = o.al + o.width <= o.br + ANCHOR_TOL;
  const endFits = o.ar - o.width >= o.bl - ANCHOR_TOL;
  if (startFits) {
    if (Math.abs(o.left - o.al) > ANCHOR_TOL) left.push(`the dropdown starts at ${n(o.left)} although the left edge of its trigger (${n(o.al)}) fits`);
  } else if (endFits) {
    if (Math.abs(o.right - o.ar) > ANCHOR_TOL) left.push(`the dropdown ends at ${n(o.right)} although only the right edge of its trigger (${n(o.ar)}) fits`);
  }
  return left;
};

const STATE_JS = (sel, focus) => `(() => {
  const els = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.checkVisibility({ opacityProperty: true }));
  const el = els[els.length - 1];
  if (!el) return { missing: true };
  const r = el.getBoundingClientRect();
  const cx = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1), cy = Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 1);
  const pe = el.style.pointerEvents; el.style.pointerEvents = 'auto';
  const hit = document.elementFromPoint(cx, cy);
  el.style.pointerEvents = pe;
  const modal = [...document.querySelectorAll('dialog:modal')].pop();   // the topmost one is the one opened last
  const d = (e) => e ? e.tagName.toLowerCase() + (e.classList.length ? '.' + [...e.classList].slice(0, 2).join('.') : '') : 'nothing';
  el.setAttribute('data-verify-hit', 'overlay');
  return {
    top: !!hit && (hit === el || el.contains(hit)), hit: d(hit),
    inert: !!el.closest('[inert]') || (!!modal && !modal.contains(el)), modal: modal ? d(modal) : null,
    focus: ${focus === 'modal' ? "!el.matches('dialog:modal') || el.contains(document.activeElement)" : focus ? 'el.contains(document.activeElement)' : 'true'}, active: d(document.activeElement),
    rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
  };
})()`;

/** A script error inside a scenario (a null read in a scenario's own code, a lost browser) aborts the measurement; it must say where: scenario, size and step. */
export function scenarioError(e, sc, size, step) {
  const err = e instanceof Error ? e : new Error(String(e));
  if (err.missing) return err;   // a missing overlay is a finding of its own, not an abort
  if (!err.scenario) { err.scenario = `${sc.id} ${size.name}`; err.message = `overlay scenario ${sc.id} (${size.name}, ${step}): ${err.message}`; }
  return err;
}

/** One task per size × scenario (every task reloads the page: clean state; the unit that one worker runs). */
export function overlayTasks({ sizes, only, scenarios = SCENARIOS } = {}) {
  const list = sizes && sizes.length ? sizes : OVERLAY_SIZES.map(parseSize);
  const tasks = [];
  for (const size of list) for (const sc of scenarios) {
    if (only && !only.includes(sc.id)) continue;
    if (sc.when && !sc.when(size)) continue;
    tasks.push({ kind: 'overlay', size, sc, label: `overlay ${sc.id} ${size.name}` });
  }
  return tasks;
}

/**
 * One scenario at one size on one worker → { findings, scenarios: 1 }.
 * opts: { base?, outDir, css, js }; (scenarios carry `pg` for a board outside the kit); css/js: mutants for the self-test (inject CSS or a script after loading).
 */
export async function overlayTask(w, task, opts = {}) {
  const { size, sc } = task;
  const { outDir, css, js } = opts;
  const base = opts.base || w.base;
  const { page, con } = w;
  const findings = [];
  const pg = sc.pg || PAGES.find((p) => p.id === sc.page);   // a board outside the kit brings its own page object
  await emulate(page, size, 'dark');
  await load(page, `${base}${pg.path}#/${sc.hash}`, { push: con.push });
  await settle(page);
  if (css) await injectCss(page, css);
  if (js) await evaluate(page, js);
  const ctx = { check: 'overlay', page: sc.page, view: sc.id, size: size.name, theme: 'dark', sel: sc.overlay };
  const io = makeIO(page, size);
  let release = null;
  try {
    if (sc.setup) await sc.setup(io);   // preparation that is not the overlay under test (a board's generic menu scenario opens its sheet here)
    if (sc.locks) await makeScrollable(io);
    if (sc.steady) await evaluate(page, STEADY_START_JS);
    release = await sc.open(io);
  } catch (e) {
    if (!e.missing) throw scenarioError(e, sc, size, 'open');
    findings.push({ ...ctx, rule: 'overlay-missing', where: '', text: e.message });
    return { findings, scenarios: 1 };
  }
  await sleep(80);
  if (!release) await settle(page);
  const st = await evaluate(page, STATE_JS(sc.overlay, sc.focus));
  const add = (rule, text) => findings.push({ ...ctx, rule, where: sc.hash, text });
  try { for (const text of await anchorFindings(io, sc, size)) add('overlay-anchor', text); }
  catch (e) { if (!e.missing) throw scenarioError(e, sc, size, 'anchor'); }
  if (typeof release === 'function') await release();
  const holdMode = !sc.locks ? null : !size.mobile ? 'wheel' : sc.locksTouch && size.w < 700 ? 'touch' : null;
  if (holdMode) { for (const text of await holdFindings(io, sc, holdMode === 'touch')) add('overlay-scroll', text); }
  if (sc.assert) {
    try { for (const text of await sc.assert(io, size)) add('overlay-behaviour', text); }
    catch (e) { if (!e.missing) throw scenarioError(e, sc, size, 'assert'); add('overlay-missing', e.message); }
  }
  if (sc.steady) { await sleep(120); for (const text of await evaluate(page, STEADY_END_JS)) add('overlay-shift', text); }
  if (st.missing) add('overlay-missing', `${sc.overlay} does not appear`);
  else {
    if (!st.top) add('overlay-top', `lies under ${st.hit}${st.modal ? ` (open: ${st.modal})` : ''}`);
    if (st.inert) add('overlay-inert', `inert${st.modal ? ` – outside ${st.modal}` : ''}`);
    if (!st.focus) add('overlay-focus', `focus stays on ${st.active}`);
  }
  const errors = con.take();
  if (sc.console) for (const e of errors) add('console', e);
  if (outDir && findings.length) {
    const file = path.join(outDir, `overlay-${sc.id}-${size.name}.png`);
    await evaluate(page, `(() => { const el = document.querySelector('[data-verify-hit="overlay"]'); if (el) { el.style.outline = '2px solid magenta'; } return true; })()`).catch(() => {});
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    findings[findings.length - 1].shot = file;
  }
  return { findings, scenarios: 1 };
}

/* Steady scenarios: the blocks of the view (elements in .tn-content up to four levels deep, at least 24 px high, keyed by their place in the
   tree) are recorded before the first click, on every DOM change and every frame until the end; a block that moves, resizes, disappears or
   appears is a finding (1 px tolerance; scroll is taken out, the boxes are page coordinates). */
const STEADY_START_JS = `(() => {
  const root = document.querySelector('.tn-content'); if (!root) return false;
  const key = (el) => { const p = []; for (let e = el; e && e !== root; e = e.parentElement) p.unshift(e.tagName + '.' + ([...e.classList].filter((c) => !c.startsWith('is-')).join('.')) + ':' + [...e.parentElement.children].indexOf(e)); return p.join('>'); };
  const boxes = () => { const m = new Map(); const walk = (el, d) => { for (const c of el.children) { if (!(c instanceof HTMLElement) || c.hasAttribute('data-verify-ignore')) continue; const r = c.getBoundingClientRect(); if (r.height >= 24 && r.width > 0) m.set(key(c), [Math.round(r.x), Math.round(r.y + scrollY), Math.round(r.width), Math.round(r.height)]); if (d < 4) walk(c, d + 1); } }; walk(root, 1); return m; };
  const s = window.__steady = { base: boxes(), bad: [], on: true };
  const cmp = () => { if (!s.on || s.bad.length > 4) return; const now = boxes();
    for (const [k, b] of s.base) { const n = now.get(k); if (!n) { s.bad.push('block ' + k.split('>').pop() + ' disappeared'); return; }
      if (b.some((v, i) => Math.abs(v - n[i]) > 1)) { s.bad.push('block ' + k.split('>').pop() + ' moved or resized from ' + b.join(',') + ' to ' + n.join(',')); return; } }
    for (const k of now.keys()) if (!s.base.has(k)) { s.bad.push('block ' + k.split('>').pop() + ' appeared'); return; } };
  s.mo = new MutationObserver(cmp); s.mo.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
  const loop = () => { if (!s.on) return; cmp(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  return true; })()`;
const STEADY_END_JS = `(() => { const s = window.__steady; if (!s) return ['steady: the view has no .tn-content']; s.on = false; s.mo.disconnect(); return [...new Set(s.bad)].slice(0, 3); })()`;

/** Scenarios one after the other on one worker (mutants). opts: { sizes, only, scenarios, base, css, js } */
export async function runOverlayOn(w, opts = {}) {
  const out = { findings: [], scenarios: 0 };
  for (const task of overlayTasks(opts)) {
    const r = await overlayTask(w, task, opts);
    out.findings.push(...r.findings); out.scenarios += r.scenarios;
  }
  return out;
}

/** All scenarios on all workers of the pool, merged in task order. opts: { sizes, only, outDir } */
export async function runOverlay(pool, opts = {}) {
  const res = await pool.run(overlayTasks(opts), (t, w) => overlayTask(w, t, opts));
  return mergeOverlay(res);
}

export const mergeOverlay = (res) => ({ findings: res.flatMap((r) => r.findings), scenarios: res.reduce((n, r) => n + r.scenarios, 0) });
