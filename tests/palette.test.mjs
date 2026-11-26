// tarn · category colours (0.19): every hue of CATEGORY_COLORS has a fill and a text token, a chart class and a tag class; fills ≥ 3:1 against
// the card, tag text ≥ 4.5:1 on its tinted surface (15 % of the hue over the card), in light and dark; any two hues ≥ 0.075 apart in OKLab.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATEGORY_COLORS, categoryColor } from '../js/category-data.js';

const css = (f) => fs.readFileSync(new URL('../css/' + f, import.meta.url), 'utf8');
const tokens = css('tokens.css');

/** light-dark(oklch(L C H), oklch(L C H)) of a token → [[L, C, H] light, [L, C, H] dark] */
function lightDark(name) {
  const m = new RegExp('--tn-' + name + ':\\s*light-dark\\(oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\),\\s*oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\)\\)').exec(tokens);
  assert.ok(m, '--tn-' + name + ' as light-dark(oklch(…), oklch(…))');
  const n = m.slice(1).map(Number);
  return [n.slice(0, 3), n.slice(3)];
}
function oklch([L, C, h]) {
  const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
  return [L, a, b];
}
/** linear sRGB (clamped) of an OKLab colour */
function linear([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s]
    .map((x) => Math.min(1, Math.max(0, x)));
}
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const contrast = (x, y) => { const a = lum(x), b = lum(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
const over = (fg, bg, p) => fg.map((v, i) => v * p + bg[i] * (1 - p));
const CARD = { light: [1, 1, 1], dark: linear(oklch([0.232, 0.005, 265])) };

test('category colours: twelve distinct names, categoryColor wraps and never throws', () => {
  assert.equal(CATEGORY_COLORS.length, 12);
  assert.equal(new Set(CATEGORY_COLORS).size, 12);
  assert.deepEqual(CATEGORY_COLORS.slice(0, 5), ['blue', 'orange', 'purple', 'green', 'red']);
  assert.equal(categoryColor(0), 'blue');
  assert.equal(categoryColor(12), 'blue');
  assert.equal(categoryColor(-1), 'magenta');
  assert.equal(categoryColor(Number.NaN), 'blue');
  assert.equal(categoryColor(2.7), 'purple');
});

test('category colours: token, -text token, chart class and tag class for every hue', () => {
  const charts = css('charts.css'), core = css('core.css');
  for (const c of CATEGORY_COLORS) {
    lightDark(c);
    lightDark(c + '-text');
    assert.match(charts, new RegExp('\\.tn-c-' + c + ' \\{ --c: var\\(--tn-' + c + '\\); \\}'), 'chart class ' + c);
    assert.match(core, new RegExp('\\.tn-tag-' + c + ' \\{ --tc: var\\(--tn-' + c + '\\); --tc-text: var\\(--tn-' + c + '-text\\); \\}'), 'tag class ' + c);
  }
});

test('category colours: fill ≥ 3:1 against the card, tag text ≥ 4.5:1 on its surface, light and dark', () => {
  for (const c of CATEGORY_COLORS) {
    const fill = lightDark(c), text = lightDark(c + '-text');
    ['light', 'dark'].forEach((theme, k) => {
      const f = linear(oklch(fill[k])), surface = over(f, CARD[theme], 0.15);
      assert.ok(contrast(f, CARD[theme]) >= 3, c + ' fill ' + theme + ' ' + contrast(f, CARD[theme]).toFixed(2));
      const tc = contrast(linear(oklch(text[k])), surface);
      assert.ok(tc >= 4.5, c + ' text ' + theme + ' ' + tc.toFixed(2));
    });
  }
});

test('category colours: any two hues at least 0.075 apart in OKLab (light and dark)', () => {
  for (const k of [0, 1]) {
    const lab = CATEGORY_COLORS.map((c) => [c, oklch(lightDark(c)[k])]);
    for (let i = 0; i < lab.length; i++) {
      for (let j = i + 1; j < lab.length; j++) {
        const d = Math.hypot(...lab[i][1].map((v, n) => v - lab[j][1][n]));
        assert.ok(d >= 0.075, lab[i][0] + '/' + lab[j][0] + ' ' + (k ? 'dark' : 'light') + ' ' + d.toFixed(3));
      }
    }
  }
});

test('tag progress (0.21): the surface stays the 15 % tint (so the text contrast above holds) and the bar is the full hue along the lower edge', () => {
  const m = /\.tn-tag-progress \{([^}]*)\}/.exec(css('core.css'));
  assert.ok(m, '.tn-tag-progress in core.css');
  assert.match(m[1], /linear-gradient\(var\(--tc\), var\(--tc\)\) left bottom \/ calc\(var\(--tn-p, 0\) \* 100%\)/, 'the bar: the full hue, p of the width');
  assert.match(m[1], /,\s*color-mix\(in oklch, var\(--tc\) 15%, transparent\);\s*$/, 'the last layer is the 15 % surface of every tag');
});
