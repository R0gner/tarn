// tarn · contrast of small text (0.25.1): the text tokens reach 4.5:1 on every surface they sit on, in light and dark – status badges on their tinted
// surface, muted text (text-2/text-3), the white text on --tn-primary (primary button, filter count) and tag text off the card. Tarn stays compact, but
// small text is never below 4.5:1 (docs/design.md "Contrast").
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATEGORY_COLORS } from '../js/category-data.js';

const tokens = fs.readFileSync(new URL('../css/tokens.css', import.meta.url), 'utf8');
const OK = '\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\)';

/** light-dark(oklch(L C H), oklch(L C H)) of a token in :root (the first definition) → { light: [L, C, H], dark: [L, C, H] }; a var() side resolves through `via` */
function pair(name, via = {}) {
  const line = new RegExp('--tn-' + name + ':\\s*light-dark\\(([^;]*?)\\)\\s*;').exec(tokens);
  assert.ok(line, '--tn-' + name + ' as light-dark(…, …)');
  const m = new RegExp('^oklch' + OK + ',\\s*(?:oklch' + OK + '|var\\(--tn-([a-z0-9-]+)\\))$').exec(line[1].trim());
  assert.ok(m, '--tn-' + name + ' sides: ' + line[1]);
  const light = m.slice(1, 4).map(Number);
  const dark = m[4] ? m.slice(4, 7).map(Number) : via[m[7]];
  assert.ok(dark, '--tn-' + name + ' dark side ' + m[7]);
  return { light, dark };
}
const enc = (x) => { x = Math.min(1, Math.max(0, x)); return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055; };   // sRGB-encoded: the browser blends in this space
function rgb([L, C, h]) {
  const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s].map(enc);
}
const lum = (c) => { const l = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
const ratio = (x, y) => { const a = lum(x), b = lum(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
const over = (fg, bg, p) => fg.map((v, i) => v * p + bg[i] * (1 - p));

// surfaces (tokens.css, same values): page, sunken page, card, input field / zebra, popover
const SURF = {
  light: { page: rgb([0.958, 0.004, 265]), sunken: rgb([0.935, 0.005, 265]), card: [1, 1, 1], field: rgb([0.975, 0.003, 265]), popover: [1, 1, 1] },
  dark: { page: rgb([0.185, 0.004, 265]), sunken: rgb([0.165, 0.004, 265]), card: rgb([0.232, 0.005, 265]), field: rgb([0.255, 0.005, 265]), popover: rgb([0.262, 0.006, 265]) },
};
const STATUS = { // fill token (light, dark) and the share of the tinted surface
  ok: { fill: { light: [0.64, 0.16, 152], dark: [0.70, 0.16, 152] }, p: 0.14 },
  warn: { fill: { light: [0.70, 0.15, 75], dark: [0.80, 0.15, 80] }, p: 0.16 },
  bad: { fill: { light: [0.58, 0.20, 25], dark: [0.66, 0.20, 25] }, p: 0.15 },
  info: { fill: { light: [0.60, 0.17, 256], dark: [0.66, 0.17, 256] }, p: 0.14 },
  pending: { fill: { light: [0.60, 0.18, 300], dark: [0.66, 0.18, 300] }, p: 0.14 },
};
// selected row (--tn-selected: dark = white at 6.5 % over the surface under it; light = ink at 8 %): list rows and table rows sit on the card, sometimes on the page
const WHITE = [1, 1, 1], INK = rgb([0.2, 0.01, 265]);
const selected = (th, name) => over(th === 'dark' ? WHITE : INK, SURF[th][name], th === 'dark' ? 0.065 : 0.08);
const selSurfaces = (th) => (th === 'dark' ? ['page', 'card'] : ['card']);   // rows sit on cards; light on the bare page would be 4.1–4.2:1 (no list sits there)
const worst = (fg, bgs) => Math.min(...bgs.map((b) => ratio(fg, b)));

test('status badges: -text token ≥ 4.5:1 on its tinted surface over page, card, input field and popover, light and dark', () => {
  for (const [k, st] of Object.entries(STATUS)) {
    const text = pair(k + '-text', { ok: STATUS.ok.fill.dark, warn: STATUS.warn.fill.dark, bad: STATUS.bad.fill.dark, info: STATUS.info.fill.dark, pending: STATUS.pending.fill.dark });
    for (const th of ['light', 'dark']) {
      const surfaces = ['page', 'card', 'field', 'popover'].map((n) => over(rgb(st.fill[th]), SURF[th][n], st.p));
      const against = ['page', 'card', 'field', 'popover'].map((n, i) => ratio(rgb(text[th]), surfaces[i]));
      assert.ok(Math.min(...against) >= 4.5, k + ' badge ' + th + ' ' + Math.min(...against).toFixed(2));
      // 0.25.2: also on a selected row (card; dark also page) – the badge tint lies over the selected surface
      const onSel = selSurfaces(th).map((n) => ratio(rgb(text[th]), over(rgb(st.fill[th]), selected(th, n), st.p)));
      assert.ok(Math.min(...onSel) >= 4.5, k + ' badge on a selected row ' + th + ' ' + Math.min(...onSel).toFixed(2));
    }
  }
});

test('muted text: text-3 ≥ 4.5:1 on page, card, input field and popover (light also on the sunken page); text-3-tint and text-2 never weaker', () => {
  const t3 = pair('text-3'), t3t = pair('text-3-tint', { 'text-3': pair('text-3').dark }), t2 = pair('text-2');
  for (const th of ['light', 'dark']) {
    const names = th === 'light' ? ['page', 'sunken', 'card', 'field', 'popover'] : ['page', 'card', 'field', 'popover'];
    assert.ok(worst(rgb(t3[th]), names.map((n) => SURF[th][n])) >= 4.5, 'text-3 ' + th);
    assert.ok(worst(rgb(t3t[th]), names.map((n) => SURF[th][n])) >= 4.5, 'text-3-tint ' + th);
    assert.ok(worst(rgb(t2[th]), names.map((n) => SURF[th][n])) >= 4.5, 'text-2 ' + th);
    const sel = selSurfaces(th).map((n) => selected(th, n));   // 0.25.2: muted text in a selected row
    assert.ok(worst(rgb(t3[th]), sel) >= 4.5, 'text-3 on a selected row ' + th + ' ' + worst(rgb(t3[th]), sel).toFixed(2));
    assert.ok(worst(rgb(t2[th]), sel) >= 4.5, 'text-2 on a selected row ' + th);
  }
});

test('neutral badge in an active sidebar item (text-2 on the hover tint over the selected tint over the page) ≥ 4.5:1 in light', () => {
  const ink = rgb([0.2, 0.01, 265]), act = over(ink, SURF.light.page, 0.08), badge = over(ink, act, 0.055);
  assert.ok(ratio(rgb(pair('text-2').light), badge) >= 4.5, ratio(rgb(pair('text-2').light), badge).toFixed(2));
});

test('--tn-primary: white text (primary button, filter count) ≥ 4.5:1 in light and dark', () => {
  const m = /--tn-primary:\s*light-dark\(oklch\(([\d.]+) ([\d.]+) ([\d.]+)\),\s*oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)\);/.exec(tokens);
  assert.ok(m, '--tn-primary as light-dark(oklch(…), oklch(…))');
  const n = m.slice(1).map(Number);
  assert.ok(ratio([1, 1, 1], rgb(n.slice(0, 3))) >= 4.5, 'light ' + ratio([1, 1, 1], rgb(n.slice(0, 3))).toFixed(2));
  assert.ok(ratio([1, 1, 1], rgb(n.slice(3))) >= 4.5, 'dark ' + ratio([1, 1, 1], rgb(n.slice(3))).toFixed(2));
});

test('tag text ≥ 4.5:1 on its tint over page, card and input field, and on a selected row (light; dark passed before)', () => {
  const FILL = { blue: [0.60, 0.17, 256], orange: [0.68, 0.16, 58], purple: [0.60, 0.18, 300], green: [0.64, 0.16, 152], red: [0.60, 0.19, 22], pink: [0.62, 0.19, 357], teal: [0.62, 0.12, 182], yellow: [0.64, 0.15, 92], cyan: [0.62, 0.14, 230], lime: [0.62, 0.18, 125], brown: [0.52, 0.09, 50], magenta: [0.60, 0.20, 325] };
  for (const c of CATEGORY_COLORS) {
    const text = pair(c + '-text');
    const fill = pair(c);
    assert.deepEqual(fill.light, FILL[c], c + ' fill unchanged (the test mirrors it)');
    for (const th of ['light', 'dark']) {
      const r = Math.min(...['page', 'card', 'field'].map((n) => ratio(rgb(text[th]), over(rgb(fill[th]), SURF[th][n], 0.15))));
      assert.ok(r >= 4.5, c + ' tag ' + th + ' ' + r.toFixed(2));
      // 0.34 (K7): a tag in a selected row (the board's tracker tile, a category in a marked list row): the 15 % tint over the selected surface
      const s = Math.min(...selSurfaces(th).map((n) => ratio(rgb(text[th]), over(rgb(fill[th]), selected(th, n), 0.15))));
      assert.ok(s >= 4.5, c + ' tag on a selected row ' + th + ' ' + s.toFixed(2));
    }
  }
});

test('sidebar counters: every status tone has an opaque surface in the nav item (light: card colour behind it), also on the selected item', () => {
  const css = fs.readFileSync(new URL('../css/components.css', import.meta.url), 'utf8');
  for (const tone of ['bad', 'warn', 'ok', 'info', 'pending']) {
    assert.match(css, new RegExp('\\.tn-nav-item \\.tn-badge-' + tone + ' \\{ background: light-dark\\(color-mix\\(in oklch, var\\(--tn-' + tone + '\\) \\d+%, var\\(--tn-card\\)\\)'), 'nav counter ' + tone);
  }
});

test('usageBar rest: the free track colour is ≥ 3:1 on the card and page in light and dark and distinct from the graphite series', () => {
  const rest = pair('usage-rest');
  const graph = pair('graphite');
  for (const th of ['light', 'dark']) {
    assert.ok(ratio(rgb(rest[th]), SURF[th].card) >= 3, 'usage-rest on card ' + th + ' ' + ratio(rgb(rest[th]), SURF[th].card).toFixed(2));
    assert.ok(ratio(rgb(rest[th]), SURF[th].page) >= 3, 'usage-rest on page ' + th + ' ' + ratio(rgb(rest[th]), SURF[th].page).toFixed(2));
    const a = rest[th], b = graph[th];
    const d = Math.hypot(a[0] - b[0], a[1] * Math.cos(a[2] * Math.PI / 180) - b[1] * Math.cos(b[2] * Math.PI / 180), a[1] * Math.sin(a[2] * Math.PI / 180) - b[1] * Math.sin(b[2] * Math.PI / 180));
    assert.ok(d >= 0.06, 'usage-rest differs from graphite ' + th + ' ' + d.toFixed(3));
  }
  const css = fs.readFileSync(new URL('../css/charts.css', import.meta.url), 'utf8');
  assert.match(css, /\.tn-tip-sw\.tn-usage-rest-sw \{ background: var\(--tn-usage-rest\); \}/, 'legend swatch takes the free track token');
  assert.match(css, /\.tn-usage-multi \{[^}]*background: color-mix\(in oklch, var\(--tn-usage-rest\) 16%, transparent\)/, 'empty track carries a faint tint of the same colour');
});

test('mouse: every segmented button (normal and small) has an invisible hit area of 24 px (guideline rule 17)', () => {
  const css = fs.readFileSync(new URL('../css/core.css', import.meta.url), 'utf8');
  const m = /@media not \(pointer: coarse\) \{\s*\.tn-seg-btn::before \{[^}]*height: max\(100%, var\(--tn-sz-24\)\)/.exec(css);
  assert.ok(m, '.tn-seg-btn::before (not only .tn-seg-sm) with height max(100%, 24px) under not (pointer: coarse)');
});
