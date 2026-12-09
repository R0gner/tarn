#!/usr/bin/env node
// tarn · lint: check kit rules statically. Node ≥ 22, no npm packages.
//
//   node tools/lint.mjs [-v] [--write-known]
//   node tools/lint.mjs --board <tarn-board.json | folder> [-v] [--write-known]    lint the CSS/JS/HTML of a board outside the kit
//
// Rules (list and exceptions: tools/lint/allow.json):
//   color       colour literal (#…, rgb(), oklch(), colour names …) outside css/tokens.css
//   size        length literal (px, rem, em, ch, vh …) outside css/tokens.css
//   radius      like size, in border-radius
//   duration    time literal (ms, s) outside css/tokens.css
//   transition  transition on anything but transform/opacity (background-color only for hover/press)
//   keyframes   animation (@keyframes) changes anything but transform/opacity
//   html        innerHTML, outerHTML, insertAdjacentHTML
//   timer       JS timer with a number literal (animation timers must read tokens)
//   i18n        visible text hard-wired in the code (kit, sample board): umlauts in literals or a text literal at
//               label/title/text/sub/placeholder/aria-label/h() children; everything goes through t()
//   title       native title attribute or SVG <title> (tooltips come from the kit: tooltip(), dataCard(); name via aria-label)
//   gallery     exported building block without a gallery entry (call in gallery/*.js)
//   docs        exported building block without a documentation entry (inline code span in docs/*.md)
//   emoji       emoji in UI texts
//   legacy      the old name or prefix (renamed from dashkit) anywhere in the repo except the migration code and the CHANGELOG
//   classified  a css/ or js/ file that is not in tools/lib/kit-files.mjs (core or shell), or a listed file that does not exist
//   layers      a core file imports a shell file (static import, export … from, import()): the core must work without the shell
//   page        HTML page without <link rel="icon"> or without a non-empty <title> (every board has a favicon and a title)
//   icon        a symbol name the kit does not have, written as a literal: icon('…'), iconButton('…'), { icon | iconPressed | iconMixed | iconAfter: '…' }
//               (0.37: an unknown name draws an empty symbol without a word; names in variables are found by verify's geometry rule icon)
//   one-icon    a button() call whose options literal sets both icon and iconAfter: a button carries at most one symbol
//
// --board: the board's own files (folders from its board file, never its vendored kit copy) against its own allow file: rules color, size,
// radius, duration, transition, keyframes, html, timer, i18n (texts via t(); catalogues are exempt), title, emoji, density, icon (against the names of its
// kit copy), one-icon and page (favicon + title).
// The kit-only rules (gallery, docs, legacy, classified, layers, starter) do not apply to a board.
//
// Checked: kit (css/, js/), sample board (example/) and starter page (starter/); html and emoji also gallery/.
// Output ≤ 10 lines, exit 0 green · 1 finding (new violations) · 2 tool error.
// An inventory of known violations may be listed as "known" in allow.json; --write-known writes the current
// state there (deliberately only, reason in the commit).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classification, layerOf } from './lib/kit-files.mjs';
import { loadBoard } from './lib/board.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ALLOW = path.join(ROOT, 'tools', 'lint', 'allow.json');

const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
const walk = (dir, ext) => {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, ext)); else if (ext.includes(path.extname(e.name))) out.push(p);
  }
  return out.sort();
};
const lineOf = (src, idx) => src.slice(0, idx).split('\n').length;

/* ---- CSS ---- */
const NAMED = 'white|black|red|green|blue|gray|grey|silver|orange|yellow|purple|pink|navy|teal|maroon|olive|lime|aqua|fuchsia|cyan|magenta';
const RE_COLOR = new RegExp(`#[0-9a-fA-F]{3,8}\\b|\\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\\(|(?<![\\w-])(?:${NAMED})(?![\\w-])`, 'g');
const RE_LEN = /(?<![\w.#-])-?(?:\d+\.?\d*|\.\d+)(px|rem|em|ch|ex|vh|vw|vmin|vmax|svh|dvh|lvh|svw|dvw|pt|cm|mm|in|cqi|cqw)\b/g;
const RE_TIME = /(?<![\w.#-])(?:\d+\.?\d*|\.\d+)(ms|s)\b/g;
const ANIM_OK = new Set(['transform', 'opacity']);

/** Split CSS into declarations: { prop, value, line, within } (comments removed, preludes skipped). */
function cssDecls(src) {
  const clean = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const out = [], stack = [];
  let start = 0;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (c !== '{' && c !== '}' && c !== ';') continue;
    const seg = clean.slice(start, i), off = start + (seg.length - seg.trimStart().length);
    if (c === '{') stack.push(seg.trim());
    else {
      const m = /^\s*([-\w]+)\s*:([\s\S]*)$/.exec(seg);
      if (m && seg.trim()) out.push({ prop: m[1].toLowerCase(), value: m[2].trim(), line: lineOf(clean, off), within: [...stack] });
      if (c === '}') stack.pop();
    }
    start = i + 1;
  }
  return out;
}
function keyframes(src) {
  const map = new Map();
  const re = /@keyframes\s+([-\w]+)\s*\{/g;
  for (let m; (m = re.exec(src));) {
    let depth = 1, i = re.lastIndex;
    for (; i < src.length && depth; i++) { if (src[i] === '{') depth++; else if (src[i] === '}') depth--; }
    const body = src.slice(re.lastIndex, i - 1);
    map.set(m[1], [...new Set([...body.matchAll(/([-\w]+)\s*:/g)].map((x) => x[1].toLowerCase()))]);
  }
  return map;
}

export function lintCss(file, add, { root = ROOT, kit = true } = {}) {
  const src = fs.readFileSync(file, 'utf8');
  const f = rel2(root, file);
  const isTokens = kit && f === 'css/tokens.css';   // a board has no tokens file of its own: every literal in its CSS is a finding
  const kf = keyframes(src);
  // density: the values of the comfortable density live in css/tokens.css only; a component never branches on it (no per-component hacks)
  if (!isTokens) {
    const bare = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
    for (const m of bare.matchAll(/data-density/g)) add({ rule: 'density', file: f, line: lineOf(bare, m.index), text: 'data-density outside css/tokens.css: give the control a token instead' });
  }
  for (const d of cssDecls(src)) {
    const where = { file: f, line: d.line };
    if (!isTokens) {
      const v = d.value.replace(/var\(--[\w-]+/g, '');
      for (const m of v.matchAll(RE_COLOR)) add({ rule: 'color', ...where, text: `${d.prop}: ${m[0].replace(/\($/, '()')}` });
      if (!/^(transition|animation)/.test(d.prop)) for (const m of v.matchAll(RE_LEN)) {
        if (parseFloat(m[0]) === 0) continue;
        add({ rule: /radius/.test(d.prop) ? 'radius' : 'size', ...where, text: `${d.prop}: ${m[0]}` });
      }
      for (const m of v.matchAll(RE_TIME)) if (parseFloat(m[0]) !== 0) add({ rule: 'duration', ...where, text: `${d.prop}: ${m[0]}` });
    }
    if (d.prop === 'transition' || d.prop === 'transition-property') {
      for (const part of d.value.split(',')) {
        const p = part.trim().split(/\s+/)[0];
        if (!p || p === 'none' || ANIM_OK.has(p) || /^var\(/.test(p)) continue;
        if (p === 'background-color') continue; // hover/press; "instant on press" is checked by tempo
        add({ rule: 'transition', ...where, text: `transition: ${p}` });
      }
    }
    if (d.prop === 'animation' || d.prop === 'animation-name') {
      for (const part of d.value.split(',')) {
        const name = part.trim().split(/\s+/).find((t) => kf.has(t));
        if (!name) continue;
        for (const p of kf.get(name)) if (!ANIM_OK.has(p)) add({ rule: 'keyframes', ...where, text: `@keyframes ${name}: ${p}` });
      }
    }
  }
}

/* ---- JS ---- */
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/[^\n]*/g, (m, a) => a + ' '.repeat(m.length - a.length));
const RE_EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;

/* Where a `/` starts a regular expression rather than a division: after these characters or keywords (no value stands before it). */
const RE_BEFORE_REGEX = /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\b(?:return|typeof|instanceof|case|do|else|in|of|new|delete|void|throw|yield|await))\s*$/;
/**
 * The string and template literals of comment-free code, read left to right as a JS tokenizer does: a literal ends at its own closing quote,
 * and regular expression literals are skipped (a quote or an umlaut inside `/ß/g` is no text). → [{ index, quote, body }]
 * Before 0.38.1 the i18n rule matched quotes pairwise across the code: the closing quote of an empty string and the opening one of the next
 * literal enclosed the regex between them (`.replace(/x/g, '').replace(/ß/g, 'ss')` reported „).replace(/ß/g, “ as visible text).
 * @param {string} code
 */
export function stringLiterals(code) {
  const out = [];
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c === '\'' || c === '"' || c === '`') {
      let j = i + 1;
      for (; j < code.length && code[j] !== c; j++) {
        if (code[j] === '\\') j++;
        else if (code[j] === '\n' && c !== '`') break;   // an unclosed quote ends at the line: no literal
      }
      if (code[j] === c) { out.push({ index: i, quote: c, body: code.slice(i + 1, j) }); i = j; }
      continue;
    }
    if (c === '/' && code[i + 1] !== '/' && code[i + 1] !== '*' && RE_BEFORE_REGEX.test(code.slice(Math.max(0, i - 12), i))) {
      let j = i + 1, cls = false;
      for (; j < code.length && code[j] !== '\n'; j++) {
        if (code[j] === '\\') { j++; continue; }
        if (code[j] === '[') cls = true;
        else if (code[j] === ']') cls = false;
        else if (code[j] === '/' && !cls) break;
      }
      if (code[j] === '/') i = j;   // a regex literal: skipped (flags are word characters, no quotes)
    }
  }
  return out;
}

/** The symbol names of a kit (its js/icons-data.js, generated by tools/icons.mjs): a set, or null when the file is missing. @param {string} kitDir */
export function iconNames(kitDir) {
  const p = path.join(kitDir, 'js', 'icons-data.js');
  if (!fs.existsSync(p)) return null;
  return new Set([...fs.readFileSync(p, 'utf8').matchAll(/^\s*"([a-z0-9-]+)"\s*:/gm)].map((m) => m[1]));
}

/** Literal symbol names in code that the kit does not have (rule icon). @param {string} code @param {Set<string>} names @param {string} f @param {(x: any) => void} add */
export function lintIcons(code, names, f, add) {
  const re = /\b(?:icon|iconButton)\(\s*(['"])([a-z0-9-]+)\1|\b(?:icon|iconPressed|iconMixed|iconAfter)\s*:\s*(['"])([a-z0-9-]+)\3/g;
  for (const m of code.matchAll(re)) {
    const name = m[2] ?? m[4];
    if (!names.has(name)) add({ rule: 'icon', file: f, line: lineOf(code, m.index), text: `unknown symbol “${name}” (node tools/icons.mjs add <lucide-name>)` });
  }
}

/** The text of an object literal at its own level, nested values and strings blanked (so only its own keys remain). @param {string} t */
function objectKeys(t) {
  let flat = '', depth = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '\'' || c === '"' || c === '`') {
      let j = i + 1;
      for (; j < t.length && t[j] !== c; j++) if (t[j] === '\\') j++;
      flat += ' '.repeat(j - i + 1); i = j;
      continue;
    }
    if ('([{'.includes(c)) { depth++; flat += depth === 1 ? c : ' '; }
    else if (')]}'.includes(c)) { depth--; flat += depth === 1 ? c : ' '; }
    else flat += depth === 1 ? c : ' ';
  }
  return flat;
}

/** Calls of button() whose options object literal sets both icon and iconAfter (rule one-icon: a button carries at most one symbol). @param {string} code @param {string} f @param {(x: any) => void} add */
export function lintOneIcon(code, f, add) {
  for (const m of code.matchAll(/\bbutton\s*\(/g)) {
    // the call's text up to its own closing parenthesis
    let depth = 0, end = m.index + m[0].length - 1;
    for (; end < code.length; end++) {
      const c = code[end];
      if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) { depth--; if (depth === 0) break; }
    }
    // its top-level arguments: an options literal is one that starts with '{' and ends with '}'
    const inner = code.slice(m.index + m[0].length, end);
    let d = 0, start = 0;
    const args = [];
    for (let i = 0; i < inner.length; i++) {
      const c = inner[i];
      if ('([{'.includes(c)) d++;
      else if (')]}'.includes(c)) d--;
      else if (c === ',' && d === 0) { args.push(inner.slice(start, i)); start = i + 1; }
    }
    args.push(inner.slice(start));
    for (const a of args) {
      const t = a.trim();
      if (!t.startsWith('{') || !t.endsWith('}')) continue;
      const keys = objectKeys(t);
      if (/\bicon\s*:/.test(keys) && /\biconAfter\s*:/.test(keys)) {
        add({ rule: 'one-icon', file: f, line: lineOf(code, m.index), text: 'button() with icon and iconAfter – a button carries at most one symbol' });
      }
    }
  }
}

export function lintJs(file, add, { timers = true, i18n = false, root = ROOT, icons = null } = {}) {
  const opts = { i18n };
  const src = fs.readFileSync(file, 'utf8');
  const code = stripComments(src);
  const f = rel2(root, file);
  if (icons) lintIcons(code, icons, f, add);
  lintOneIcon(code, f, add);
  for (const m of code.matchAll(/\b(innerHTML|outerHTML|insertAdjacentHTML)\b/g)) add({ rule: 'html', file: f, line: lineOf(code, m.index), text: m[1] });
  // density (0.31): code never sets or asks for the density attribute itself – a view says ViewDef.density, the kit passes it on (js/density.js);
  // theme-init.js applies the stored choice before the first paint
  if (!/^js\/(density|theme-init)\.js$/.test(f)) {
    for (const m of code.matchAll(/(?:(?:set|remove|has|get|toggle)Attribute\(\s*['"`]data-density|dataset\.density|\[data-density)/g)) add({ rule: 'density', file: f, line: lineOf(code, m.index), text: `${m[0]}: a view gets its density from ViewDef.density, never from code` });
  }
  if (timers) for (const m of code.matchAll(/\b(setTimeout|setInterval)\s*\(/g)) {
    // find the last argument inside the parentheses
    let depth = 0, i = m.index + m[0].length - 1, lastComma = -1;
    for (; i < code.length; i++) {
      const c = code[i];
      if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) { depth--; if (depth === 0) break; }
      else if (c === ',' && depth === 1) lastComma = i;
    }
    if (lastComma < 0) continue;
    const arg = code.slice(lastComma + 1, i).trim();
    if (/^[\d_.]+$/.test(arg)) add({ rule: 'timer', file: f, line: lineOf(code, m.index), text: `${m[1]}(…, ${arg})` });
  }
  // no native title tooltips (white, ~1 s delay): attribute in the h() call, .title =, setAttribute('title'), SVG <title>
  const titleHits = [
    ...code.matchAll(/\bh\(\s*(?:'[a-z0-9]+'|"[a-z0-9]+"|[\w.]+)\s*,\s*\{[^}]*\btitle\s*:/g),
    ...code.matchAll(/(?<![\w.])(?!document\.)[\w.]+\.title\s*=(?!=)/g),
    ...code.matchAll(/setAttribute\(\s*['"]title['"]/g),
    ...code.matchAll(/\bs\(\s*['"]title['"]/g),
  ];
  for (const m of titleHits) if (!/document\.title\s*=/.test(m[0])) add({ rule: 'title', file: f, line: lineOf(code, m.index), text: m[0].replace(/\s+/g, ' ').slice(0, 60) });
  // visible text must come from t(): umlauts in literals, or a text-like literal in a text-carrying position
  if (opts.i18n) {
    const seen = new Set();
    const hit = (idx, text) => { const l = lineOf(code, idx); if (!seen.has(`${l}|${text}`)) { seen.add(`${l}|${text}`); add({ rule: 'i18n', file: f, line: l, text: text.slice(0, 50) }); } };
    for (const s of stringLiterals(code)) if (/[äöüÄÖÜß]/.test(s.body)) hit(s.index, `„${s.body}“`);
    const TEXTY = (v) => /\p{L}{3}/u.test(v) && (/^\p{Lu}/u.test(v) || /\s/.test(v)) && !/^[\w.-]+(\/[\w.-]+)*$/.test(v) && !/[{}$<>=\\]/.test(v.replace(/\$\{[^}]*\}/g, ''));
    for (const m of code.matchAll(/(?:['"]?(?:aria-label|label|title|text|sub|placeholder|empty)['"]?)\s*:\s*(['"])([^'"\n]{3,})\1/g)) if (TEXTY(m[2])) hit(m.index, `${m[0].split(':')[0].trim()}: „${m[2]}“`);
    for (const m of code.matchAll(/\b(?:h|button|toast|banner|badge|empty|section|facts|statusDot)\(\s*(?:'[a-z0-9]+'\s*,\s*(?:null|\{[^{}]*\})\s*,\s*)?(['"])([^'"\n]{3,})\1/g)) if (TEXTY(m[2]) && !/^[a-z0-9]+$/.test(m[2])) hit(m.index, `„${m[2]}“`);
  }
  // emoji only in string/template literals
  for (const s of stringLiterals(code)) {
    const e = RE_EMOJI.exec(s.body);
    if (e) add({ rule: 'emoji', file: f, line: lineOf(code, s.index), text: `„${e[0]}“` });
  }
}
export function lintHtml(file, add, root = ROOT) {
  const rel = (p) => rel2(root, p);
  const src = fs.readFileSync(file, 'utf8');
  const body = src.replace(/<!--[\s\S]*?-->/g, '');
  if (!/<link\b[^>]*\brel\s*=\s*["'](?:shortcut )?icon["'][^>]*\bhref\s*=\s*["'][^"']+["']|<link\b[^>]*\bhref\s*=\s*["'][^"']+["'][^>]*\brel\s*=\s*["'](?:shortcut )?icon["']/i.test(body)) add({ rule: 'page', file: rel(file), line: 1, text: 'kein <link rel="icon">' });
  if (!/<title>\s*\S[^<]*<\/title>/i.test(body)) add({ rule: 'page', file: rel(file), line: 1, text: 'kein <title>' });
  const e = RE_EMOJI.exec(body);
  if (e) add({ rule: 'emoji', file: rel(file), line: lineOf(src, e.index), text: `„${e[0]}“` });
}

/* ---- Gallery and documentation coverage ---- */
function moduleExports(file, root = ROOT, seen = new Set()) {
  if (seen.has(file)) return [];
  seen.add(file);
  const src = stripComments(fs.readFileSync(file, 'utf8'));
  const names = [];
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([\w$]+)/g)) names.push({ name: m[1], mod: rel2(root, file) });
  for (const m of src.matchAll(/export\s*\{([^}]*)\}\s*(?:from\s*['"]([^'"]+)['"])?/g)) {
    const from = m[2] ? rel2(root, path.resolve(path.dirname(file), m[2])) : rel2(root, file);
    for (const part of m[1].split(',').map((x) => x.trim()).filter(Boolean)) names.push({ name: part.split(/\s+as\s+/).pop(), mod: from });
  }
  for (const m of src.matchAll(/export\s*\*\s*as\s+([\w$]+)\s+from\s*['"]([^'"]+)['"]/g)) names.push({ name: m[1], mod: rel2(root, path.resolve(path.dirname(file), m[2])) });
  for (const m of src.matchAll(/export\s*\*\s*from\s*['"]([^'"]+)['"]/g)) names.push(...moduleExports(path.resolve(path.dirname(file), m[1]), root, seen));
  return names;
}
export function lintGallery(add, allow, root = ROOT) {
  const entry = path.join(root, 'js', 'tarn.js');
  const exp = moduleExports(entry, root);
  const gal = walk(path.join(root, 'gallery'), ['.js']).map((f) => stripComments(fs.readFileSync(f, 'utf8')).replace(/^\s*import[\s\S]*?from\s*['"][^'"]+['"];?/gm, '')).join('\n');
  const skipMods = new Set(allow.galleryModules || []);
  for (const { name, mod } of exp) {
    if (skipMods.has(mod)) continue;
    if (!new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}\\s*[([.]`).test(gal)) add({ rule: 'gallery', file: mod, line: 0, text: name });
  }
}

/** Inline code spans of the Markdown files in docs/ (single backticks, fenced code blocks left out): their trimmed text. @param {string} root */
function docSpans(root) {
  const spans = [];
  for (const file of walk(path.join(root, 'docs'), ['.md'])) {
    let inFence = false;
    const text = [];
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      if (/^\s*(?:```|~~~)/.test(line)) { inFence = !inFence; continue; }
      if (!inFence) text.push(line);
    }
    for (const m of text.join('\n').matchAll(/(?<!`)`([^`\n]+)`(?!`)/g)) spans.push(m[1].trim());
  }
  return spans;
}
/** Every exported building block needs a documentation entry: an inline code span that begins with its name (rule docs). @param {(x: any) => void} add @param {{ docsModules?: string[] }} allow @param {string} root */
export function lintDocs(add, allow, root = ROOT) {
  const entry = path.join(root, 'js', 'tarn.js');
  const exp = moduleExports(entry, root);
  const spans = docSpans(root);
  const skipMods = new Set(allow.docsModules || []);
  const seen = new Set();
  for (const { name, mod } of exp) {
    if (skipMods.has(mod) || seen.has(name)) continue;
    seen.add(name);
    const documented = spans.some((s) => s.startsWith(name) && !/^[\w$]/.test(s.slice(name.length)));
    if (!documented) add({ rule: 'docs', file: mod, line: 0, text: name });
  }
}

/* ---- Legacy name (renamed from dashkit): allowed only in the migration code and in the CHANGELOG history ---- */
const LEGACY_ALLOWED = new Set(['CHANGELOG.md', 'js/theme-init.js', 'tools/lint.mjs']);
const LEGACY_SKIP_DIRS = new Set(['.git', 'node_modules', '.verify-out']);
const LEGACY_EXT = new Set(['.js', '.mjs', '.css', '.html', '.md', '.json', '.yml', '.yaml', '.svg', '.webmanifest', '.txt', '.py', '']);
const RE_LEGACY = new RegExp(['dash' + 'kit', '(?<![A-Za-z0-9_])d' + 'k-', '__d' + 'k', '\\bD' + 'K_', '\\bd' + 'kApp'].join('|'));
export function lintLegacy(add, root = ROOT) {
  const visit = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name), r = path.relative(root, p).split(path.sep).join('/');
      if (e.isDirectory()) { if (!LEGACY_SKIP_DIRS.has(e.name)) visit(p); continue; }
      if (RE_LEGACY.test(r)) add({ rule: 'legacy', file: r, line: 0, text: 'file name' });
      if (LEGACY_ALLOWED.has(r) || !LEGACY_EXT.has(path.extname(e.name))) continue;
      const lines = fs.readFileSync(p, 'utf8').split('\n');
      for (let i = 0; i < lines.length; i++) { const m = RE_LEGACY.exec(lines[i]); if (m) add({ rule: 'legacy', file: r, line: i + 1, text: m[0] }); }
    }
  };
  visit(root);
}

/* ---- Core / shell classification: every css/ and js/ file is listed once in tools/lib/kit-files.mjs ---- */
export function lintClassified(add, root = ROOT) {
  const c = classification(root);
  for (const f of c.unclassified) add({ rule: 'classified', file: f, line: 0, text: 'not in tools/lib/kit-files.mjs (core or shell?)' });
  for (const f of c.missing) add({ rule: 'classified', file: 'tools/lib/kit-files.mjs', line: 0, text: `listed but missing: ${f}` });
  for (const f of c.twice) add({ rule: 'classified', file: 'tools/lib/kit-files.mjs', line: 0, text: `listed twice: ${f}` });
}

/* ---- Import direction: core never imports shell ---- */
const RE_IMPORT = /(?:\bimport|\bexport)\s*(?:[\w$*{}\s,]*?\bfrom\s*)?['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
export function lintLayers(add, root = ROOT) {
  for (const file of walk(path.join(root, 'js'), ['.js'])) {
    const f = rel2(root, file);
    if (layerOf(f) !== 'core') continue;
    const code = stripComments(fs.readFileSync(file, 'utf8'));
    for (const m of code.matchAll(RE_IMPORT)) {
      const spec = m[1] || m[2];
      if (!spec.startsWith('.')) continue;
      const target = rel2(root, path.resolve(path.dirname(file), spec));
      if (layerOf(target) === 'shell') add({ rule: 'layers', file: f, line: lineOf(code, m.index), text: `core imports shell: ${target}` });
    }
  }
}
/** The starter page proves that the core stands alone: its scripts import only core files and its html loads no shell css or barrel. */
export function lintStarter(add, root = ROOT) {
  const dir = path.join(root, 'starter');
  for (const file of walk(dir, ['.js'])) {
    const f = rel2(root, file);
    const code = stripComments(fs.readFileSync(file, 'utf8'));
    for (const m of code.matchAll(RE_IMPORT)) {
      const spec = m[1] || m[2];
      if (!spec.startsWith('.')) continue;
      const target = rel2(root, path.resolve(path.dirname(file), spec));
      if (target.startsWith('js/') && layerOf(target) !== 'core') add({ rule: 'layers', file: f, line: lineOf(code, m.index), text: `starter page imports a non-core file: ${target}` });
    }
  }
  for (const file of walk(dir, ['.html'])) {
    const src = fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '));
    for (const m of src.matchAll(/(?:href|src)\s*=\s*["']([^"']+)["']/g)) {
      const target = rel2(root, path.resolve(path.dirname(file), m[1].split(/[?#]/)[0]));
      if (/^(css|js)\//.test(target) && layerOf(target) !== 'core') add({ rule: 'layers', file: rel2(root, file), line: lineOf(src, m.index), text: `starter page loads a non-core file: ${target}` });
    }
  }
}
const rel2 = (root, p) => path.relative(root, p).split(path.sep).join('/');

/* ---- Run ---- */
export function runLint({ allowFile = ALLOW } = {}) {
  const allow = JSON.parse(fs.readFileSync(allowFile, 'utf8'));
  const found = [];
  const add = (f) => found.push(f);
  for (const f of [...walk(path.join(ROOT, 'css'), ['.css']), ...walk(path.join(ROOT, 'example'), ['.css']), ...walk(path.join(ROOT, 'starter'), ['.css'])]) lintCss(f, add);
  const icons = iconNames(ROOT);
  for (const f of [...walk(path.join(ROOT, 'js'), ['.js']), ...walk(path.join(ROOT, 'example'), ['.js']), ...walk(path.join(ROOT, 'starter'), ['.js'])]) lintJs(f, add, { i18n: !/^(js\/locales\/|js\/i18n\.js|example\/messages\.js|starter\/messages\.js|js\/markdown\.js)/.test(rel(f)), icons });
  for (const f of walk(path.join(ROOT, 'gallery'), ['.js'])) lintJs(f, (x) => (x.rule === 'html' || x.rule === 'emoji' || x.rule === 'icon') && add(x), { timers: false, icons });
  for (const f of [...walk(path.join(ROOT, 'gallery'), ['.html']), ...walk(path.join(ROOT, 'example'), ['.html']), ...walk(path.join(ROOT, 'starter'), ['.html']), path.join(ROOT, 'index.html')].filter((x) => fs.existsSync(x))) lintHtml(f, add);
  lintGallery(add, allow);
  lintDocs(add, allow);
  lintLegacy(add);
  lintClassified(add);
  lintLayers(add);
  lintStarter(add);
  return applyAllow(found, allow);
}

/** Exceptions (with reasons) drop findings, the `known` inventory marks them: → { findings, excepted, allow } */
export function applyAllow(found, allow) {
  const sig = (x) => `${x.rule}|${x.file}|${x.text}`;
  const exc = (allow.exceptions || []).map((e) => ({ ...e, re: Object.fromEntries(Object.entries(e.match).map(([k, v]) => [k, new RegExp(v)])) }));
  const known = new Set((allow.known || []).map((k) => `${k.rule}|${k.file}|${k.text}`));
  const out = [];
  let excepted = 0;
  for (const x of found) {
    const e = exc.find((e) => Object.entries(e.re).every(([k, re]) => re.test(String(x[k] ?? ''))));
    if (e) { excepted++; continue; }
    out.push({ ...x, known: known.has(sig(x)) ? 'lint-backlog' : undefined });
  }
  return { findings: out, excepted, allow };
}

/** Files of a board folder: css, js, mjs, html under `dirs`, without `skip` paths, the kit copy, dot folders and node_modules. */
function boardFiles({ dirs, skip, kit }) {
  const skipped = [...skip, kit];
  const out = [];
  const visit = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (skipped.some((s) => p === s)) continue;
      if (e.isDirectory()) { if (!e.name.startsWith('.') && e.name !== 'node_modules') visit(p); }
      else if (e.isFile() && ['.css', '.js', '.mjs', '.html'].includes(path.extname(e.name))) out.push(p);
    }
  };
  for (const d of dirs) if (fs.existsSync(d)) visit(d);
  return [...new Set(out)].sort();
}

/**
 * Lint of a board that lives outside the kit (see tools/lib/board.mjs for the board file): the same rules on its own CSS, JS and HTML,
 * exceptions and inventory from its own allow file (missing file = empty). → { findings, excepted, allow, files }
 */
export function runBoardLint(board) {
  const { dir, lint, kit } = board;
  const allow = fs.existsSync(lint.allow) ? JSON.parse(fs.readFileSync(lint.allow, 'utf8')) : {};
  const found = [];
  const add = (f) => found.push(f);
  const files = boardFiles({ dirs: lint.dirs, skip: lint.skip, kit });
  const icons = iconNames(kit);   // the names of the board's own kit copy
  for (const f of files) {
    const ext = path.extname(f);
    if (ext === '.css') lintCss(f, add, { root: dir, kit: false });
    else if (ext === '.html') lintHtml(f, add, dir);
    else lintJs(f, add, { i18n: !lint.messages.includes(f), root: dir, icons });
  }
  return { ...applyAllow(found, allow), files: files.length };
}

/** Lint result in verify format (check 'lint'); a board run passes its own result. */
export function lintFindings(r = runLint()) {
  const fresh = r.findings.filter((x) => !x.known).length;
  return {
    findings: r.findings.map((x) => ({ check: 'lint', rule: x.rule, page: '-', view: x.file, size: '-', theme: '-', sel: `${x.file}${x.line ? `:${x.line}` : ''}`, where: '', text: x.text, known: x.known })),
    summary: `lint ${fresh ? `${fresh} new` : 'ok'} (${r.findings.length - fresh} inventory)`,
  };
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('-h') || argv.includes('--help')) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
    return 0;
  }
  const verbose = argv.includes('-v');
  let board = null;
  const bi = argv.indexOf('--board');
  if (bi >= 0) {
    if (!argv[bi + 1]) { console.log('lint: --board needs the board file or its folder'); return 2; }
    try { board = loadBoard(argv[bi + 1]); } catch (e) { console.log(`lint: ${e.message}`); return 2; }
  }
  const r = board ? runBoardLint(board) : runLint();
  const allowPath = board ? board.lint.allow : ALLOW;
  if (argv.includes('--write-known')) {
    const seen = new Set();
    r.allow.known = r.findings.map(({ rule, file, text }) => ({ rule, file, text })).filter((k) => { const s = `${k.rule}|${k.file}|${k.text}`; return !seen.has(s) && seen.add(s); });
    // compact: one entry per line so diffs stay readable
    const { known, ...rest } = r.allow;
    const empty = !Object.keys(rest).length;
    const head = empty ? '{' : JSON.stringify(rest, null, 1).replace(/\n}$/, '');
    fs.mkdirSync(path.dirname(allowPath), { recursive: true });
    fs.writeFileSync(allowPath, `${head}${empty ? '' : ','}\n "known": [\n${known.map((k) => `  ${JSON.stringify(k)}`).join(',\n')}\n ]\n}\n`);
    console.log(`lint: ${r.allow.known.length} inventory entries written to ${board ? allowPath : rel(ALLOW)}`);
    return 0;
  }
  const fresh = r.findings.filter((x) => !x.known), known = r.findings.filter((x) => x.known);
  const byRule = (list) => Object.entries(list.reduce((a, x) => ((a[x.rule] = (a[x.rule] || 0) + 1), a), {})).map(([k, n]) => `${k} ${n}`).join(', ');
  const lines = [`lint${board ? ` (${board.name}, ${r.files} files)` : ''}: ${r.findings.length + r.excepted} hits · ${fresh.length} new · ${known.length} inventory (${byRule(known) || '–'}) · ${r.excepted} exceptions`];
  const show = verbose ? r.findings : fresh.slice(0, 7);
  for (const x of show) lines.push(`${x.known ? 'KNOWN' : 'NEW  '} ${x.rule} ${x.file}${x.line ? `:${x.line}` : ''} – ${x.text}`);
  if (!verbose && fresh.length > show.length) lines.push(`… ${fresh.length - show.length} more (-v)`);
  lines.push(fresh.length ? `RED: ${fresh.length} new violations · exit 1` : `GREEN (inventory ${known.length}) · exit 0`);
  for (const l of lines) console.log(l);
  return fresh.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exit(main()); } catch (e) { console.log(`lint: internal error – ${e.message}`); process.exit(2); }
}
