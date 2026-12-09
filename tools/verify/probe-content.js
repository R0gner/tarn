// tarn · content probe. Runs in the page context (injected via CDP Runtime.evaluate) after the geometry probe, on the same states.
// Expression: (function …)(opts) → { findings: [...], runs?: [...] }. The rules of docs/dashboard-guidelines.md that a machine can measure:
//   prose        running text always visible on a view (not in a detail or sheet): a card, section, tile or row holds more than the limit of
//                visible prose characters. Prose is a text run of at least opts.words words; data does not count (values, table cells, logs,
//                code, Markdown, key–value facts, form fields, buttons, badges, charts)
//   banner-info  an info or neutral banner (tone info/off) on a view outside a detail: a note that is there regardless of the data
//   info-length  the text behind an "i" (card/section info) is longer than INFO_MAX characters
//   go-symbol    an element marked as a jump into another view (data-go="view": metricRow/statTile/mediaRow/table with go: 'view') does
//                not show the visible link symbol (arrow-up-right) or still shows the chevron; an element that stays in the view
//                (data-go="detail") shows the link symbol; one that opens a subpage (data-go="sub", 0.32) shows the chevron or the link symbol,
//                or – unless it is a picture (mediaRow, mediaCard, a hero picture) – no arrow. Symbols are found by their path, not by a class the
//                same code sets. A button (data-go on .tn-btn) shows no arrow at all: it names its target in its text. A hero picture with data-go
//                (hero({ go: 'sub' }), 0.47) leads to a page: it keeps the pointer instead of the zoom cursor, which is a finding of its own.
//   one-icon     a visible text button (.tn-btn, not .tn-btn-icononly) shows more than one symbol: a button carries at most one (icon before
//                the text or iconAfter behind it, never both)
//   primary-once more than one primary button (button({ variant: 'primary' })) in one area: a card, a section, a form, a sheet or dialog, the inspector,
//                the view outside these (0.39). The accent marks the one thing to do there; the others are default or ghost. A gallery state demo (.g-state) does not count
// Limits (opts): words, row, tile, card, section, info; measured on the gallery and the sample board (docs/checks.md "Content").
(function tnContent(opts) {
  const o = Object.assign({ words: 5, row: 120, tile: 40, card: 100, section: 60, info: 280, measure: false }, opts || {});
  const findings = [], runs = [];
  const LAYER = 'dialog, .tn-inspector, .tn-sidebar, .tn-toolbar, [popover], .tn-info, .tn-menu, .tn-toast, .tn-datacard, .tn-tooltip';
  const DATA = 'table, .tn-table, .tn-log, .tn-chat-log, pre, code, .tn-md, .tn-num, .tn-mono, .tn-kv, .tn-badge, .tn-chart, svg, .tn-heat, .tn-tl, .tn-field, .tn-form, '
    + 'input, textarea, select, label, button:not(.tn-row-btn):not(.tn-stat-btn):not(.tn-mcard-btn), .tn-seg, .tn-tabs, .tn-filterbar, .tn-progress, .tn-usage, .g-code, .g-state-l, .g-swatch';
  /* a media card (0.30) counts like a row: its title and lines are the thing's text, 120 characters at most */
  const UNIT = '.tn-row, .tn-mcard, .tn-stat, .tn-card, .tn-section';
  const kindOf = (el) => (el.matches('.tn-row, .tn-mcard') ? 'row' : el.matches('.tn-stat') ? 'tile' : el.matches('.tn-card') ? 'card' : 'section');
  const ignored = (el) => !!el.closest('[inert], [data-verify-ignore]');
  const visible = (el) => (el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : !!el.getClientRects().length);
  const words = (s) => (s.match(/\p{L}[\p{L}'’-]+/gu) || []).length;
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const desc = (el) => el.tagName.toLowerCase() + [...el.classList].filter((c) => /^(tn|g)-/.test(c)).slice(0, 2).map((c) => '.' + c).join('');
  const where = (el) => norm(el.querySelector('.tn-card-title, .tn-section-title, .tn-stat-label, .tn-row-title, .tn-mcard-title')?.textContent || '').slice(0, 40) || desc(el);
  const blockOf = (n) => {
    let el = n.parentElement;
    while (el && getComputedStyle(el).display.startsWith('inline') && !el.matches(UNIT)) el = el.parentElement;
    return el;
  };

  /* ---- prose per unit ---- */
  const units = [...document.querySelectorAll(UNIT)].filter((u) => !u.closest(LAYER) && !ignored(u) && visible(u));
  for (const u of units) {
    const kind = kindOf(u);
    const blocks = new Map();
    const tw = document.createTreeWalker(u, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const p = n.parentElement;
      if (!p || !n.nodeValue.trim() || p.closest(DATA) || p.closest(UNIT) !== u || ignored(p) || !visible(p)) continue;
      const b = blockOf(n);
      blocks.set(b, (blocks.get(b) || '') + n.nodeValue);
    }
    let chars = 0;
    const prose = [];
    for (const [b, txt] of blocks) {
      const s = norm(txt);
      const w = words(s);
      if (o.measure) runs.push({ kind, where: where(u), sel: desc(b), chars: s.length, words: w, text: s.slice(0, 60) });
      if (w >= o.words) { chars += s.length; prose.push(s); }
    }
    if (chars > o[kind]) {
      findings.push({ rule: 'prose', sel: `${kind} ${desc(u)}`, where: where(u), px: chars, el: u,
        text: `${chars} characters of always-visible text in a ${kind} (limit ${o[kind]}): “${prose[0].slice(0, 60)}”` });
    }
  }

  /* ---- banner-info: a note on a view regardless of the data ---- */
  for (const b of document.querySelectorAll('.tn-banner-info, .tn-banner-off')) {
    if (b.closest(LAYER) || ignored(b) || !visible(b)) continue;
    findings.push({ rule: 'banner-info', sel: desc(b), where: norm(b.textContent || '').slice(0, 40), el: b,
      text: `info banner on the view: “${norm(b.textContent || '').slice(0, 60)}” – a note goes into the report, a key behind an "i"` });
  }

  /* ---- info-length ---- */
  for (const btn of document.querySelectorAll('.tn-info-btn')) {
    if (ignored(btn)) continue;
    const v = /** @type {any} */ (btn).tnInfo;
    const s = norm(typeof v === 'string' ? v : v?.textContent || '');
    if (o.measure) runs.push({ kind: 'info', where: where(btn.closest(UNIT) || btn), sel: 'info', chars: s.length, words: words(s), text: s.slice(0, 60) });
    if (s.length > o.info) {
      findings.push({ rule: 'info-length', sel: desc(btn), where: where(btn.closest(UNIT) || btn), px: s.length, el: btn,
        text: `info text has ${s.length} characters (limit ${o.info}): “${s.slice(0, 60)}”` });
    }
  }

  /* ---- go-symbol: the chevron stays in the view, the link symbol leads into another one (HL-72/TN-22) ---- */
  const CHEVRON = 'm9 18 6-6-6-6', LINK = 'M7 17 17 7', SUB = 'm12 5 7 7-7 7';
  const marks = (el, d) => [...el.querySelectorAll(':scope > .tn-go path, :scope > .tn-td-go path, :scope > svg path')]
    .filter((p) => p.getAttribute('d') === d && visible(/** @type {Element} */ (p.closest('svg'))));
  for (const el of document.querySelectorAll('[data-go]')) {
    if (ignored(el) || !visible(el)) continue;
    const go = el.getAttribute('data-go'), link = marks(el, LINK).length, chev = marks(el, CHEVRON).length, sub = marks(el, SUB).length;
    const name = norm(el.getAttribute('aria-label') || el.textContent || '').slice(0, 40);
    /* a button names its target in its text and shows no arrow: the view change is what a reader expects of it */
    if (el.matches('.tn-btn')) {
      if (link || chev || sub) {
        findings.push({ rule: 'go-symbol', sel: desc(el), where: name || desc(el), el,
          text: `button “${name}” shows an arrow: a button names its target in its text` });
      }
      continue;
    }
    /* a list row that opens a detail shows its chevron, also beside a toggle of its own (0.25; a phone row with measurements and the eye had none) */
    const listRow = el.matches('tr') && !!el.closest('.tn-table-wrap.is-list');
    /* a subpage arrow: a picture says by itself that it opens (no symbol, like its detail case); everything else shows the arrow */
    const picture = el.matches('.tn-mrow, .tn-mcard-body, .tn-hero-btn');
    const bad = go === 'view' ? (!link ? 'shows no link symbol' : chev || sub ? 'shows the chevron as well' : '')
      : go === 'sub' ? (chev || link ? 'opens a subpage but shows the chevron or the link symbol' : !sub && !picture ? 'opens a subpage but shows no arrow' : '')
      : link || sub ? 'stays in the view but shows the link symbol'
      : listRow && !chev ? 'opens a detail but shows no chevron' : '';
    if (!bad) continue;
    findings.push({ rule: 'go-symbol', sel: desc(el), where: name || desc(el), el,
      text: `${go === 'view' ? 'jump into another view' : go === 'sub' ? 'way onto a subpage' : 'row/tile'} “${name}” ${bad} (go: '${go}')` });
  }
  /* a hero picture that leads to a page must not promise the image viewer: the pointer, not the zoom cursor (0.47) */
  for (const el of document.querySelectorAll('.tn-hero-btn[data-go]')) {
    if (ignored(el) || !visible(el) || getComputedStyle(el).cursor !== 'zoom-in') continue;
    const name = norm(el.getAttribute('aria-label') || el.textContent || '').slice(0, 40);
    findings.push({ rule: 'go-symbol', sel: desc(el), where: name || desc(el), el,
      text: `picture “${name}” leads to a page but shows the zoom cursor` });
  }

  /* ---- one-icon: a text button carries at most one symbol (icon or iconAfter, never both – a trigger of its own adds none) ---- */
  for (const b of document.querySelectorAll('.tn-btn:not(.tn-btn-icononly)')) {
    if (ignored(b) || !visible(b)) continue;
    const syms = [...b.querySelectorAll('svg')].filter((s) => visible(s)).length;
    if (syms < 2) continue;
    const name = norm(b.textContent || '').slice(0, 40);
    findings.push({ rule: 'one-icon', sel: desc(b), where: name || desc(b), el: b,
      text: `text button “${name}” shows ${syms} symbols – a button carries at most one (icon or iconAfter, never both)` });
  }

  /* ---- primary-once: at most one primary action per area (0.39) – a card, a sheet or dialog, the inspector, the view outside its cards ---- */
  const AREA = '.tn-card, form, section, dialog, .tn-inspector, .tn-content';   // a form's submit is its own area's primary
  const byArea = new Map();
  for (const b of document.querySelectorAll('.tn-btn-primary')) {
    if (ignored(b) || !visible(b) || b.closest('.g-state')) continue;
    const area = b.closest(AREA) || document.body;
    if (!byArea.has(area)) byArea.set(area, []);
    byArea.get(area).push(b);
  }
  for (const [area, list] of byArea) {
    if (list.length < 2) continue;
    const names = list.map((b) => `“${norm(b.getAttribute('aria-label') || b.textContent || '').slice(0, 24)}”`).join(', ');
    findings.push({ rule: 'primary-once', sel: desc(area), where: where(area), el: list[1],
      text: `${list.length} primary actions in one ${area.matches('.tn-card') ? 'card' : area.matches('form') ? 'form' : area.matches('section') ? 'section' : area.matches('dialog') ? 'sheet' : area.matches('.tn-inspector') ? 'detail' : 'view'}: ${names} – one in the accent, the others default or ghost` });
  }

  let i = document.querySelectorAll('[data-verify-hit]').length;
  for (const f of findings) { if (f.el) { f.el.setAttribute('data-verify-hit', String(++i)); f.hit = i; delete f.el; } }
  return { findings, runs };
})
