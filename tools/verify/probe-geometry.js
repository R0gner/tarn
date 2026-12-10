// tarn · geometry probe. Runs in the page context (injected via CDP Runtime.evaluate), not in the kit.
// Expression: (function …)(opts) → { findings: [...], warnings: [...], stats }
// Rules (finding = error, warning = hint only):
//   overflow   child sticks out of its container (parents with overflow: visible; scrolling/clipping ones excluded)
//   page       page wider than the viewport
//   clip       text cut off without an ellipsis (overflow hidden/clip, text sticks out, no text-overflow: ellipsis)
//   overlap    text boxes overlap; siblings in flex/grid overlap
//   align      siblings in a flex row or grid row misaligned (per align-items/align-self)
//   touch      touch target < minTouch px (hit area via elementFromPoint, only with opts.touch)
//   tiles-ragged  a row of tiles() does not end at the grid's right edge (empty cell, narrow last tile)
//   wrap-sub   a row sub line with wrapSub is cut off or ends in an ellipsis
//   icon       a symbol drawn with a name the kit does not have (icon() marks it data-icon-missing; it would be an empty box)
//   first-line a toggle (table column mobile: 'action') or a value (mobile: 'value', 0.43) in a list row with measurements is not centred on the title's first line (0.37)
//   row-middle a toggle in a plain list row (no measurements) is not in the middle of the row (0.39: a season's check sat at its first line)
//   metric-cut a measurement (label or value, .tn-lv-k / .tn-lv-v) is cut: its content is wider than its box
//   toolbar-title  phone 360–599 px: the toolbar's view title is cut off (the toolbar is crowded)
//   trigger-chevron a dropdown trigger with visible text (aria-haspopup menu or listbox) has no chevron: it reads as status, not as a selector
//   contained  moving part (toggle thumb, progress fill) sticks out of its track
//   scroll-trap  a box inside the page or inside another scroller keeps the swipe to itself (overscroll-behavior); only the one scroller of an overlay layer may
//   scroll-y   a scroller (overflow-y auto/scroll, or a horizontal scroller with overflow-y hidden) is 1–24 px taller inside than its box (not the scroller of an overlay layer)
//   select-chrome  shell chrome (board/view title, navigation, tab/segment labels, badges in controls) is selectable, or content is not
//   touch48    comfortable density (opts.strictTouch, or inside a comfortable container of a compact page): interactive element, own box < 48 px; no exceptions
//   contrast   text/background contrast below 4.5 (large 3) – warning
(function tnGeometry(opts) {
  const o = Object.assign({ tol: 1, alignTol: 1.5, minTouch: 32, touch: false, contrast: true, maxPerRule: 60 }, opts || {});
  const findings = [], warnings = [];
  const de = document.documentElement;
  const VW = de.clientWidth;
  const counts = {};
  const push = (list, f) => { counts[f.rule] = (counts[f.rule] || 0) + 1; if (counts[f.rule] <= o.maxPerRule) list.push(f); };

  /* ---- Helpers ---- */
  const pick = (el) => {
    const c = [...el.classList];
    const pref = c.filter((x) => /^(tn|g)-/.test(x) && !/^(is|has)-/.test(x));
    return (pref.length ? pref : c).slice(0, 2);
  };
  const desc = (el) => {
    if (!el || el.nodeType !== 1) return '?';
    const cl = pick(el);
    const role = el.getAttribute('role');
    return el.tagName.toLowerCase() + (cl.length ? '.' + cl.join('.') : '') + (!cl.length && role ? `[role=${role}]` : '');
  };
  const path = (el) => `${desc(el.parentElement)} > ${desc(el)}`;
  const where = (el) => {
    const host = el.closest('.tn-card, .tn-section, dialog, .tn-inspector, .tn-toolbar, .tn-sidebar');
    const head = host?.querySelector('.tn-card-title, .tn-section-title, .tn-sheet-title, h1, h2, h3');
    return (head?.textContent || '').trim().slice(0, 40) || desc(host || el.parentElement || el);
  };
  const snippet = (el) => (el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 50);
  const R = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  const cs = (el) => getComputedStyle(el);
  const inSvg = (el) => el instanceof SVGElement && el.tagName.toLowerCase() !== 'svg';
  const visible = (el) => el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : !!el.getClientRects().length;
  const ignored = (el) => !!el.closest('[inert], [data-verify-ignore]');
  const inFlow = (s) => s.position !== 'absolute' && s.position !== 'fixed';
  const isScroll = (v) => v === 'auto' || v === 'scroll';
  const clips = (v) => v !== 'visible';

  const all = [...document.querySelectorAll('body *')].filter((el) => !inSvg(el) && !ignored(el) && visible(el));
  const styleOf = new Map(all.map((el) => [el, cs(el)]));
  const S = (el) => styleOf.get(el) || cs(el);
  // screen-reader only (1 px box with clip): no visible text
  const srOnly = (el) => { const r = el.getBoundingClientRect(); return r.width <= 2 || r.height <= 2; };
  // Layer: open dialog, popover, fixed or sticky – content on different layers may cover each other
  const layerCache = new Map();
  const layerOf = (el) => {
    if (!el || el === document.body || el === de) return document.body;
    if (layerCache.has(el)) return layerCache.get(el);
    const s = S(el);
    const own = (el.tagName === 'DIALOG' && el.open) || el.matches(':popover-open') || s.position === 'fixed' || s.position === 'sticky';
    const v = own ? el : layerOf(el.parentElement);
    layerCache.set(el, v);
    return v;
  };

  /* ---- page: page wider than viewport ---- */
  if (de.scrollWidth > VW + o.tol) {
    let culprit = null;
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > VW + o.tol) { const p = el.parentElement, pr = p?.getBoundingClientRect(); if (!pr || pr.right <= VW + o.tol) { culprit = el; break; } }
    }
    push(findings, { rule: 'page', sel: culprit ? path(culprit) : 'html', where: culprit ? where(culprit) : '', px: de.scrollWidth - VW, text: `page ${de.scrollWidth} px wide, viewport ${VW} px` });
  }

  /* ---- scroll-x: a segmented control shows all its options; one that was squeezed scrolls sideways and hides some (.tn-seg has overflow-x: auto as a last resort) ---- */
  for (const el of document.querySelectorAll('.tn-seg')) {
    if (ignored(el) || !visible(el)) continue;
    if (el.scrollWidth > el.clientWidth + o.tol) push(findings, { rule: 'scroll-x', sel: path(el), where: where(el), px: el.scrollWidth - el.clientWidth, text: `segmented control scrolls sideways, options hidden (${el.scrollWidth} px in ${el.clientWidth} px)`, rect: R(el.getBoundingClientRect()), el });
  }

  /* ---- tiles-ragged: the rows of a tile grid close: every row ends at the right edge of the grid and starts at the left one (no empty cell, no narrow last tile) ---- */
  for (const el of document.querySelectorAll('.tn-tiles')) {
    if (ignored(el) || !visible(el)) continue;
    const g = el.getBoundingClientRect(), kids = [...el.children].filter((c) => !c.hasAttribute('data-tn-ruler') && c.checkVisibility && c.checkVisibility());
    const rowsMap = new Map();
    for (const k of kids) { const r = k.getBoundingClientRect(), top = Math.round(r.top / 4); (rowsMap.get(top) || rowsMap.set(top, []).get(top)).push(r); }
    if (rowsMap.size < 2) continue;
    for (const rs of rowsMap.values()) {
      const right = Math.max(...rs.map((r) => r.right)), left = Math.min(...rs.map((r) => r.left));
      if (Math.abs(right - g.right) > 1.5 || Math.abs(left - g.left) > 1.5) { push(findings, { rule: 'tiles-ragged', sel: path(el), where: where(el), px: Math.round(g.right - right), text: `tile row does not close: ${rs.length} of ${kids.length} tiles end ${Math.round(g.right - right)} px short of the grid edge`, rect: R(g), el }); break; }
    }
  }

  /* ---- wrap-sub: a row sub line that asked to wrap (metricRow({ wrapSub })) is readable in full: no "…", no cut-off text ---- */
  for (const el of document.querySelectorAll('.tn-row-sub-wrap')) {
    if (ignored(el) || !visible(el)) continue;
    const cs = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + o.tol || el.scrollHeight > el.clientHeight + o.tol || cs.textOverflow === 'ellipsis' || cs.whiteSpace === 'nowrap') push(findings, { rule: 'wrap-sub', sel: path(el), where: where(el), px: el.scrollWidth - el.clientWidth, text: `a sub line that wraps is cut off or ends in “…” (“${el.textContent.trim().slice(0, 40)}”)`, rect: R(el.getBoundingClientRect()), el });
  }

  /* ---- icon: a symbol whose name the kit does not know draws nothing – an empty button, a row without its sign (0.37) ---- */
  for (const svg of document.querySelectorAll('svg.tn-icon[data-icon-missing]')) {
    if (ignored(svg)) continue;
    const host = svg.closest('button, a, [role], .tn-row, tr, li') || svg.parentElement;
    push(findings, { rule: 'icon', sel: `${desc(svg.parentElement)} > svg.tn-icon`, where: where(svg), text: `unknown symbol “${svg.getAttribute('data-icon-missing')}”${host?.getAttribute?.('aria-label') ? ` in “${host.getAttribute('aria-label').slice(0, 30)}”` : ''}`, rect: R(svg.getBoundingClientRect()), el: svg });
  }

  /* ---- first-line: in a table's list row the toggle (mobile: 'action') stands at the title's first line – its centre on the centre of that line,
     whatever the title's length and the sub line below (a board's episode rows: a two-line title's toggle sat 11 px under its first line) ---- */
  for (const td of document.querySelectorAll('.tn-table-wrap.is-list.has-metrics .tn-table tbody tr > td[data-m="action"]')) {
    const ctl = td.firstElementChild, title = td.parentElement.querySelector(':scope > td[data-m="title"]');
    if (!ctl || !title || ignored(td) || !visible(ctl) || !visible(title)) continue;
    const tw = document.createTreeWalker(title, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
    const first = tw.nextNode();
    if (!first) continue;
    const rg = document.createRange(); rg.selectNodeContents(first);
    const line = [...rg.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5)[0];
    if (!line) continue;
    const lh = parseFloat(getComputedStyle(title).lineHeight) || line.height;
    const lineMid = line.top + line.height / 2, c = ctl.getBoundingClientRect(), mid = (c.top + c.bottom) / 2;
    const d = mid - lineMid;
    if (Math.abs(d) > Math.max(2, lh * 0.15)) push(findings, { rule: 'first-line', sel: `${desc(td.parentElement)} > ${desc(td)}`, where: where(td), px: Math.round(Math.abs(d) * 10) / 10, text: `the row's toggle is ${Math.round(Math.abs(d))} px ${d > 0 ? 'below' : 'above'} the title's first line (“${first.nodeValue.trim().slice(0, 24)}”)`, rect: R(c), el: ctl });
  }

  /* ---- first-line (0.43): a row's value (mobile: 'value') in a list row with measurements stands on the title's first line too, right of it –
     before 0.43 it had no place in that grid and fell into a line of its own below the measurements and chips (a book list's rating sat under its chips) ---- */
  for (const td of document.querySelectorAll('.tn-table-wrap.is-list.has-metrics .tn-table tbody tr > td[data-m="value"]')) {
    const title = td.parentElement.querySelector(':scope > td[data-m="title"]');
    if (!title || ignored(td) || !visible(td) || !visible(title) || !td.textContent.trim()) continue;
    const tw = document.createTreeWalker(title, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
    const first = tw.nextNode();
    if (!first) continue;
    const rg = document.createRange(); rg.selectNodeContents(first);
    const line = [...rg.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5)[0];
    if (!line) continue;
    const lh = parseFloat(getComputedStyle(title).lineHeight) || line.height;
    const c = td.getBoundingClientRect(), d = (c.top + c.bottom) / 2 - (line.top + line.height / 2);
    if (Math.abs(d) > Math.max(2, lh * 0.15)) push(findings, { rule: 'first-line', sel: `${desc(td.parentElement)} > ${desc(td)}`, where: where(td), px: Math.round(Math.abs(d) * 10) / 10, text: `the row's value is ${Math.round(Math.abs(d))} px ${d > 0 ? 'below' : 'above'} the title's first line (“${first.nodeValue.trim().slice(0, 24)}”)`, rect: R(c), el: td });
  }

  /* ---- row-middle: in a plain list row (no measurements) the toggle stands in the middle of the row, like the chevron – a check is the row's state
     (0.39; 0.37 put it at the title's first line and a season's check looked lifted above the row's middle) ---- */
  for (const td of document.querySelectorAll('.tn-table-wrap.is-list:not(.has-metrics) .tn-table tbody tr > td[data-m="action"]')) {
    const ctl = td.firstElementChild, tr = td.parentElement;
    if (!ctl || ignored(td) || !visible(ctl)) continue;
    const s = getComputedStyle(tr), r = tr.getBoundingClientRect(), c = ctl.getBoundingClientRect();
    const top = r.top + parseFloat(s.borderTopWidth) + parseFloat(s.paddingTop), bottom = r.bottom - parseFloat(s.borderBottomWidth) - parseFloat(s.paddingBottom);
    const d = (c.top + c.bottom) / 2 - (top + bottom) / 2;
    if (Math.abs(d) > 2) push(findings, { rule: 'row-middle', sel: `${desc(tr)} > ${desc(td)}`, where: where(td), px: Math.round(Math.abs(d) * 10) / 10, text: `the row's toggle is ${Math.round(Math.abs(d))} px ${d > 0 ? 'below' : 'above'} the row's middle`, rect: R(c), el: ctl });
  }

  /* ---- metric-cut: a measurement in the list's measurement line is never cut – a cut number is a wrong number (“1…” reads as 1); an outlier
     moves below its label instead (TN-26). Label and value: content wider than the box ---- */
  for (const el of document.querySelectorAll('.tn-lv-v, .tn-lv-k')) {
    if (ignored(el) || !visible(el)) continue;
    if (el.scrollWidth > el.clientWidth + o.tol) push(findings, { rule: 'metric-cut', sel: path(el), where: where(el), px: el.scrollWidth - el.clientWidth, text: `measurement ${el.classList.contains('tn-lv-k') ? 'label' : 'value'} cut (“${el.textContent.trim().slice(0, 30)}”, ${el.scrollWidth} px in ${el.clientWidth} px)`, rect: R(el.getBoundingClientRect()), el });
  }

  /* ---- toolbar-title: on a 390 px phone the view title is shown in full; buttons that crowd it out (theme, density, language, notifications) belong
     in the one settings entry. The toolbar title ellipsis is a last resort for long titles, not the normal case: 360–599 px wide only ---- */
  if (VW >= 360 && VW < 600) {
    for (const el of document.querySelectorAll('.tn-toolbar-title')) {
      if (!visible(el) || el.scrollWidth <= el.clientWidth + o.tol) continue;
      if (el.hasAttribute('data-title-data')) continue;   // views[].title(): a name from the data may end in …, the ⓘ shows it in full (0.12.1)
      push(findings, { rule: 'toolbar-title', sel: path(el), where: where(el), px: el.scrollWidth - el.clientWidth, text: `view title cut off in the toolbar (“${el.textContent.trim().slice(0, 30)}”, ${el.scrollWidth} px of ${el.clientWidth})`, rect: R(el.getBoundingClientRect()), el });
    }
  }

  /* ---- trigger-chevron: a dropdown trigger with text shows the chevron (icon-only triggers like “more” are exempt) ---- */
  for (const el of document.querySelectorAll('[aria-haspopup="menu"], [aria-haspopup="listbox"]')) {
    if (!visible(el) || !el.textContent.trim() || el.querySelector('svg path[d="m6 9 6 6 6-6"]')) continue;
    push(findings, { rule: 'trigger-chevron', sel: path(el), where: where(el), text: `dropdown trigger “${el.textContent.trim().slice(0, 30)}” has no chevron`, rect: R(el.getBoundingClientRect()) });
  }

  /* ---- section-gap: a section that follows other content has more room above its heading than the heading has to its own content ---- */
  for (const el of document.querySelectorAll('.tn-section')) {
    const prev = el.previousElementSibling, head = el.querySelector(':scope > .tn-section-head');
    if (!prev || !head || !visible(el) || !visible(prev)) continue;
    const gap = head.getBoundingClientRect().top - prev.getBoundingClientRect().bottom, own = parseFloat(S(el).rowGap) || 0;
    if (gap >= -1 && gap < own + 2) push(findings, { rule: 'section-gap', sel: `${desc(prev)} + ${desc(el)}`, where: where(el), px: Math.round(gap), text: `section heading “${head.textContent.trim().slice(0, 24)}” sits ${Math.round(gap)} px under the block above (its own heading-to-content gap is ${Math.round(own)} px)`, rect: R(head.getBoundingClientRect()), el });
  }

  /* ---- identity: every board has a favicon and a meaningful title “View · Board” ---- */
  if (!document.head.querySelector('link[rel~="icon"][href]')) push(findings, { rule: 'identity', sel: 'head', where: '', text: 'no <link rel="icon"> (every board has its own favicon)' });
  if (!/\S.*·.*\S/.test(document.title)) push(findings, { rule: 'identity', sel: 'head > title', where: '', text: `title “${document.title}” is not “View · Board”` });

  /* ---- scroll-x: timeline adapts to the width, no sideways scrolling (except opt-in minPxPerHour) ---- */
  for (const el of document.querySelectorAll('.tn-tl-scroll')) {
    if (!el.checkVisibility() || el.firstElementChild?.style.width) continue;
    if (el.scrollWidth > el.clientWidth + o.tol) push(findings, { rule: 'scroll-x', sel: path(el), where: where(el), px: el.scrollWidth - el.clientWidth, text: `timeline scrolls sideways (${el.scrollWidth} px in ${el.clientWidth} px)`, rect: R(el.getBoundingClientRect()), el });
  }

  /* ---- axis: chart axis labels are whole: each lies inside its chart, none touches its neighbour on the same axis ---- */
  for (const svg of document.querySelectorAll('.tn-chart svg')) {
    const sr = svg.getBoundingClientRect();
    if (!sr.width) continue;
    const rows = new Map();
    for (const tx of svg.querySelectorAll('text.tn-axis')) {
      const r = tx.getBoundingClientRect();
      if (!r.width) continue;
      if (r.left < sr.left - 1 || r.right > sr.right + 1) push(findings, { rule: 'axis', sel: `${desc(svg.closest('.tn-chart'))} > text.tn-axis`, where: where(svg), text: `axis label cut off at the chart edge: “${tx.textContent}”`, rect: R(r), el: tx });
      const k = Math.round(r.top);
      (rows.get(k) || rows.set(k, []).get(k)).push({ r, tx });
    }
    for (const row of rows.values()) {
      row.sort((a, b) => a.r.left - b.r.left);
      for (let i = 1; i < row.length; i++) if (row[i].r.left < row[i - 1].r.right + 2) push(findings, { rule: 'axis', sel: `${desc(svg.closest('.tn-chart'))} > text.tn-axis`, where: where(svg), text: `axis labels touch: “${row[i - 1].tx.textContent}” and “${row[i].tx.textContent}”`, rect: R(row[i].r), el: row[i].tx });
    }
  }

  /* ---- overflow: child sticks out of its container ---- */
  const flagged = new Set();
  for (const el of all) {
    const s = S(el);
    if (!inFlow(s) || s.display === 'contents' || el.tagName === 'DIALOG') continue;
    let p = el.parentElement;
    while (p && S(p).display === 'contents') p = p.parentElement;
    if (!p || p === document.body || p === de) continue;
    const ps = S(p);
    if (ps.display === 'inline') continue;
    if (flagged.has(p)) continue;
    /* a sticky cell (a table's head row under the toolbar) is moved by the scroll out of its row on purpose: its sticky box is the table, not the
       row (a page opened scrolled to a section further down showed the head of a table above it as sticking out of its row) */
    if (s.position === 'sticky' && /^table-/.test(ps.display)) continue;
    const r = el.getBoundingClientRect(), pr = p.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    const right = r.right - pr.right, left = pr.left - r.left, bottom = r.bottom - pr.bottom;
    /* card({ bleed }) (0.19) reaches the screen edge on a phone on purpose: it may stick out sideways by the page edge (--tn-page-x) and no
       further, only below 600 px viewport width and never beyond the viewport (mutants bleed-too-far, bleed-desktop, segpane-bleed-too-far) */
    /* the same for a swipe pane that holds a bleed card (0.23) or a bleed hero (0.47.2, hero): it reaches the screen edges so that its clip does
       not cut the card or the picture off (mutants segpane-clips-bleed, segpane-clips-hero-bleed) */
    /* and for the track of mediaRail({ bleed }) (0.30): the row of cards reaches the screen edges the same way (mutants rail-bleed-too-far, rail-bleed-desktop) */
    const bleeds = el.classList.contains('tn-card-bleed') || (el.classList.contains('tn-segpane-swipe') && !!el.querySelector('.tn-card-bleed, .tn-hero-bleed'))
      || (el.classList.contains('tn-mrail-track') && !!el.closest('.tn-mrail-bleed'))
      || el.classList.contains('tn-hero-bleed')    /* and hero({ bleed }) (0.42): the picture reaches the screen edges (mutants hero-bleed-too-far, hero-bleed-desktop) */
      || el.matches('.tn-content > .tn-segset > .tn-segbar, .tn-content > .tn-tabset > .tn-tabs');   /* and the view's tab bar (0.51): its band covers a bleed card or hero below it (mutants segbar-band-too-far, segbar-band-desktop) */
    const edge = bleeds && innerWidth < 600 ? (parseFloat(s.getPropertyValue('--tn-page-x')) || 0) : 0;
    const bleedOk = edge > 0 && Math.max(right, left) <= edge + o.tol && r.left >= -o.tol && r.right <= de.clientWidth + o.tol;
    const hx = !clips(ps.overflowX) && Math.max(right, left) > o.tol && !bleedOk;
    // vertical only for block children (inline boxes may extend beyond the line height)
    const hy = !clips(ps.overflowY) && bottom > o.tol && s.display !== 'inline';
    if (hx || hy) {
      flagged.add(el);
      const px = Math.round(hx ? Math.max(right, left) : bottom);
      push(findings, { rule: 'overflow', sel: `${desc(p)} > ${desc(el)}`, where: where(el), px, text: `sticks out ${px} px ${hx ? 'sideways' : 'at the bottom'} over ${desc(p)}`, rect: R(r), el });
    }
  }

  /* the width of the first character of a text and “…” in the font of el (what an ellipsis needs at least to be seen) */
  const measureCv = document.createElement('canvas').getContext('2d');
  const ellipsisRoom = (el, text) => {
    const cs = S(el);
    measureCv.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const first = [...text.trim()][0] || '';
    return measureCv.measureText(first + '\u2026').width + (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  };

  /* ---- clip: text cut off without an ellipsis ---- */
  const textNodes = [];
  {
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeValue.trim() && n.parentElement && styleOf.has(n.parentElement) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    for (let n; (n = tw.nextNode());) textNodes.push(n);
  }
  const range = document.createRange();
  const rectsOf = (n) => { range.selectNodeContents(n); return [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5); };
  const textRects = new Map(textNodes.map((n) => [n, rectsOf(n)]));
  for (const el of all) {
    const s = S(el);
    const cx = clips(s.overflowX) && !isScroll(s.overflowX), cy = clips(s.overflowY) && !isScroll(s.overflowY);
    if (!cx && !cy) continue;
    const overX = cx && el.scrollWidth > el.clientWidth + o.tol, overY = cy && el.scrollHeight > el.clientHeight + o.tol;
    if (!overX && !overY) continue;
    if (srOnly(el)) continue;
    const box = el.getBoundingClientRect();
    const bl = box.left + el.clientLeft, bt = box.top + el.clientTop, br = bl + el.clientWidth, bb = bt + el.clientHeight;
    for (const n of textNodes) {
      if (!el.contains(n)) continue;
      const tp = n.parentElement, ts = S(tp);
      const cut = textRects.get(n).some((r) => (overX && (r.right > br + o.tol || r.left < bl - o.tol)) || (overY && (r.bottom > bb + o.tol + 2 || r.top < bt - o.tol - 2)));
      if (!cut) continue;
      // ellipsis present: the element itself or an inline chain up to the clipping element with text-overflow: ellipsis
      let ell = false;
      for (let e = tp; e; e = e.parentElement) {
        const es = S(e);
        if (es.textOverflow === 'ellipsis' && clips(es.overflowX) && e === el) { ell = true; break; }
        if (e === el) break;
        if (!/^inline/.test(es.display)) break;
      }
      const clamp = s.webkitLineClamp && s.webkitLineClamp !== 'none';
      /* an ellipsis needs room: a box narrower than one character and “…” shows a cut piece of the text and no “…” at all (0.37: the count
         “12” of a phone table head was drawn as “1”) */
      if (overX && ell && el.clientWidth + o.tol < ellipsisRoom(el, n.nodeValue)) {
        push(findings, { rule: 'clip', sel: `${desc(el.parentElement)} > ${desc(el)}`, where: where(el), px: Math.round(ellipsisRoom(el, n.nodeValue) - el.clientWidth), text: `text cut off, no room for “…”: “${n.nodeValue.trim().slice(0, 40)}” in ${Math.round(el.clientWidth)} px`, rect: R(box), el });
        break;
      }
      if ((overX && ell) || (overY && !overX && clamp)) continue;
      push(findings, { rule: 'clip', sel: `${desc(el.parentElement)} > ${desc(el)}`, where: where(el), text: `text cut off without “…”: “${n.nodeValue.trim().slice(0, 40)}”`, rect: R(box), el });
      break;
    }
  }

  /* ---- wordbreak: words (letters only, ≥ 10 characters, e.g. German compounds) are never broken letter by letter ----
     Paths, IDs, URLs (with / . _ - digits) and code may break anywhere; a pure letter word gets instead
     an ellipsis + hint, a wider tile or hyphenation. */
  for (const n of textNodes) {
    const rects = textRects.get(n);
    if (rects.length < 2 || n.nodeValue.length < 10) continue;
    const p = n.parentElement;
    if (p.closest('pre, code, kbd, samp, svg, .tn-mono, .tn-log, [role="log"], .tn-sr')) continue;
    for (const m of n.nodeValue.matchAll(/(?<![\p{L}\p{N}\/._-])\p{L}{10,}(?![\p{L}\p{N}\/._-])/gu)) {
      if (m[0].length > 26) continue; // absurdly long stress words may break (names get an ellipsis, checked by the clip rule)
      range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
      const tops = [...range.getClientRects()].filter((r) => r.width > 0.5).map((r) => Math.round(r.top));
      if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 3) {
        push(findings, { rule: 'wordbreak', sel: `${desc(p.parentElement)} > ${desc(p)}`, where: where(p), text: `word broken letter by letter: “${m[0]}”`, rect: R(p.getBoundingClientRect()), el: p });
        break;
      }
    }
  }

  /* ---- overlap: text boxes ---- */
  const clipCache = new Map();
  const clipRect = (el) => {
    if (clipCache.has(el)) return clipCache.get(el);
    let r = { l: -1e9, t: -1e9, r: 1e9, b: 1e9 };
    const p = el.parentElement;
    if (p && p !== de) r = { ...clipRect(p) };
    const s = S(el);
    if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
      const b = el.getBoundingClientRect();
      if (s.overflowX !== 'visible') { r.l = Math.max(r.l, b.left); r.r = Math.min(r.r, b.right); }
      if (s.overflowY !== 'visible') { r.t = Math.max(r.t, b.top); r.b = Math.min(r.b, b.bottom); }
    }
    clipCache.set(el, r);
    return r;
  };
  const boxes = [];
  for (const n of textNodes) {
    const el = n.parentElement;
    if (el.closest('[aria-hidden="true"]') || srOnly(el)) continue;
    const c = clipRect(el), layer = layerOf(el);
    for (const r of textRects.get(n)) {
      const b = { l: Math.max(r.left, c.l), t: Math.max(r.top, c.t), r: Math.min(r.right, c.r), b: Math.min(r.bottom, c.b) };
      if (b.r - b.l > 1 && b.b - b.t > 1) boxes.push({ ...b, el, n, layer });
    }
  }
  {
    const CELL = 64, grid = new Map(), seen = new Set();
    boxes.forEach((b, i) => {
      for (let gx = Math.floor(b.l / CELL); gx <= Math.floor(b.r / CELL); gx++) for (let gy = Math.floor(b.t / CELL); gy <= Math.floor(b.b / CELL); gy++) {
        const k = gx + ':' + gy; (grid.get(k) || grid.set(k, []).get(k)).push(i);
      }
    });
    for (const idx of grid.values()) for (let a = 0; a < idx.length; a++) for (let z = a + 1; z < idx.length; z++) {
      const A = boxes[idx[a]], B = boxes[idx[z]];
      if (A.n === B.n || A.el === B.el || A.layer !== B.layer) continue;
      const w = Math.min(A.r, B.r) - Math.max(A.l, B.l), hh = Math.min(A.b, B.b) - Math.max(A.t, B.t);
      if (w <= 2 || hh <= Math.max(2, 0.3 * Math.min(A.b - A.t, B.b - B.t))) continue;
      const key = [idx[a], idx[z]].sort().join('-');
      if (seen.has(key)) continue; seen.add(key);
      push(findings, { rule: 'overlap', sel: `${desc(A.el)} ∩ ${desc(B.el)}`, where: where(A.el), text: `text overlaps: “${A.n.nodeValue.trim().slice(0, 20)}” and “${B.n.nodeValue.trim().slice(0, 20)}”`, rect: [Math.round(A.l), Math.round(A.t), Math.round(w), Math.round(hh)], el: A.el });
    }
  }

  /* ---- overlap (siblings) and align: flex/grid children ---- */
  const containers = all.filter((el) => /(^|-)(flex|grid)$/.test(S(el).display));
  for (const c of containers) {
    const s = S(c);
    const kids = [...c.children].filter((k) => styleOf.has(k) && inFlow(S(k)) && S(k).display !== 'contents').map((k) => ({ k, r: k.getBoundingClientRect(), s: S(k) })).filter((x) => x.r.width > 0 && x.r.height > 0);
    if (kids.length < 2) continue;
    // siblings overlap
    for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
      const A = kids[i], B = kids[j];
      const w = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left), hh = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
      if (w > o.tol && hh > o.tol) {
        if (A.s.position === 'sticky' || B.s.position === 'sticky') continue; // sticky deliberately covers scrolled content
        if (s.display.endsWith('grid') && A.s.gridArea === B.s.gridArea && A.s.gridRowStart !== 'auto') continue; // stacked on purpose
        push(findings, { rule: 'overlap', sel: `${desc(c)} > ${desc(A.k)} ∩ ${desc(B.k)}`, where: where(c), text: `siblings overlap ${Math.round(w)}×${Math.round(hh)} px`, rect: R(B.r), el: B.k });
      }
    }
    // alignment
    const isFlexRow = s.display.endsWith('flex') && s.flexDirection.startsWith('row');
    const isGrid = s.display.endsWith('grid');
    if (!isFlexRow && !isGrid) continue;
    const lines = [];
    if (isFlexRow) {
      let cur = [];
      // new flex line: wrap to the left or below the previous line
      for (const x of kids) {
        const bottom = Math.max(...cur.map((y) => y.r.bottom));
        if (cur.length && ((x.r.left < cur[cur.length - 1].r.left - o.tol && s.flexDirection === 'row') || x.r.top >= bottom - o.tol)) { lines.push(cur); cur = []; }
        cur.push(x);
      }
      lines.push(cur);
    } else {
      // Grid: form rows from overlapping vertical ranges
      for (const x of [...kids].sort((a, b) => a.r.top - b.r.top)) {
        const line = lines.find((l) => l.some((y) => Math.min(y.r.bottom, x.r.bottom) - Math.max(y.r.top, x.r.top) > Math.min(y.r.height, x.r.height) * 0.5));
        line ? line.push(x) : lines.push([x]);
      }
      // cells unknown (ranges spanning several rows): compare only elements of equal height
      for (let li = 0; li < lines.length; li++) {
        const l = lines[li], byH = new Map();
        for (const x of l) { const k = Math.round(x.r.height); const key = [...byH.keys()].find((q) => Math.abs(q - k) <= 1) ?? k; (byH.get(key) || byH.set(key, []).get(key)).push(x); }
        // two boxes of equal height that do not overlap stand in different rows: a box spanning both rows (a list row's toggle in the middle, 0.39)
        // joined them into one line – title and sub line were compared as if side by side. Likewise a box whose named area spans more rows than
        // another's is not in the same row (the toggle over title and sub line beside a two-line title of the same height)
        const rowsOf = (x) => {
          const name = String(x.s.gridRowStart || '');
          if (!name || name === 'auto' || /^-?\d|span/.test(name)) return 1;
          return (s.gridTemplateAreas.match(/"[^"]*"/g) || []).filter((q) => q.slice(1, -1).trim().split(/\s+/).includes(name)).length || 1;
        };
        const groups = [...byH.values()].flatMap((g) => [...Map.groupBy(g, rowsOf).values()]).flatMap((g) => {
          const out = [];
          for (const x of g) {
            const o2 = out.find((q) => q.some((y) => Math.min(y.r.bottom, x.r.bottom) - Math.max(y.r.top, x.r.top) > Math.min(y.r.height, x.r.height) * 0.5));
            o2 ? o2.push(x) : out.push([x]);
          }
          return out;
        });
        lines.splice(li, 1, ...groups); li += groups.length - 1;
      }
    }
    for (const line of lines) {
      if (line.length < 2) continue;
      const ref = (x) => {
        let a = x.s.alignSelf;
        if (a === 'auto' || a === 'normal') a = s.alignItems;
        if (a === 'normal') a = 'stretch';
        if (/baseline/.test(a)) return null;
        const mt = parseFloat(x.s.marginTop) || 0, mb = parseFloat(x.s.marginBottom) || 0;
        if (/center/.test(a)) return { k: 'Centre', v: (x.r.top - mt + x.r.bottom + mb) / 2, raw: (x.r.top + x.r.bottom) / 2 };
        if (/end/.test(a)) return { k: 'Bottom edge', v: x.r.bottom + mb, raw: x.r.bottom, neg: mb < 0 };
        return { k: 'Top edge', v: x.r.top - mt, raw: x.r.top, neg: mt < 0 };
      };
      const refs = line.map((x) => ({ x, a: ref(x) })).filter((y) => y.a);
      if (refs.length < 2) continue;
      // majority value, report outliers (the visible box counts, margins must not shift it)
      const vals = refs.map((y) => y.a.raw).sort((p, q) => p - q);
      const med = vals[Math.floor(vals.length / 2)];
      const majority = refs.filter((y) => Math.abs(y.a.raw - med) <= o.alignTol).length;
      if (majority < 1) continue;
      for (const y of refs) {
        const d = y.a.raw - med;
        // a negative margin on purpose: the box reaches past its line equally on both sides (a list row's toggle centred on the title's first line,
        // 0.37) – its margin box is what is aligned (a positive margin still never hides a shift)
        if (y.a.neg && Math.abs(y.a.v - med) <= o.alignTol) continue;
        if (Math.abs(d) > o.alignTol && (majority >= 2 || refs.length === 2)) {
          push(findings, { rule: 'align', sel: `${desc(c)} > ${desc(y.x.k)}`, where: where(c), px: Math.round(Math.abs(d) * 10) / 10, text: `${y.a.k} by ${Math.round(Math.abs(d) * 10) / 10} px misaligned (“${snippet(y.x.k).slice(0, 24)}”)`, rect: R(y.x.r), el: y.x.k });
          if (refs.length === 2) break;
        }
      }
    }
  }

  /* ---- contrast (warning) ---- */
  if (o.contrast) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const bgCache = new Map();
    const layers = (el) => {
      if (bgCache.has(el)) return bgCache.get(el);
      const s = S(el);
      let v;
      if (s.backgroundImage !== 'none') v = null;
      else {
        const parent = el.parentElement ? layers(el.parentElement) : ['canvas'];
        v = parent === null ? null : (s.backgroundColor && !/^rgba\(0, 0, 0, 0\)$|transparent/.test(s.backgroundColor) ? [...parent, s.backgroundColor] : parent);
      }
      bgCache.set(el, v);
      return v;
    };
    const paint = (list) => { g.globalCompositeOperation = 'copy'; g.fillStyle = '#000'; g.fillRect(0, 0, 1, 1); g.globalCompositeOperation = 'source-over'; for (const c of list) { g.fillStyle = c; g.fillRect(0, 0, 1, 1); } const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
    const lum = ([r, gg, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b); };
    const rootBg = S(document.body).backgroundColor;
    const done = new Set();
    // resolve colour tokens (for the contrast list: which token on which background)
    const tokenNames = new Set();
    for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch { continue; } for (const r of rules) if (r.style) for (const n of r.style) if (n.startsWith('--tn-')) tokenNames.add(n); }
    const probe = document.createElement('span'); document.body.append(probe);
    const tokenOf = new Map();
    for (const n of tokenNames) { probe.style.color = ''; probe.style.color = `var(${n})`; const v = getComputedStyle(probe).color; if (v && !tokenOf.has(v) && probe.style.color) tokenOf.set(v, n); }
    probe.remove();
    const bgTop = (el) => { for (let e = el; e && e !== de; e = e.parentElement) { const c = S(e).backgroundColor; if (c && !/^rgba\(0, 0, 0, 0\)$/.test(c)) return c; } return rootBg; };
    for (const n of textNodes) {
      const el = n.parentElement;
      if (done.has(el) || el.closest(':disabled, [aria-disabled="true"], [aria-hidden="true"]')) continue;
      done.add(el);
      const L = layers(el);
      if (!L) continue;
      const base = L[0] === 'canvas' ? L.slice(1) : L;
      const bgList = [de.style.background || cs(de).backgroundColor, rootBg, ...base].filter((c) => c && !/^rgba\(0, 0, 0, 0\)$/.test(c));
      const bg = paint(bgList), fg = paint([...bgList, S(el).color]);
      const l1 = lum(bg), l2 = lum(fg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const fs = parseFloat(S(el).fontSize), fw = parseInt(S(el).fontWeight, 10);
      const need = fs >= 24 || (fs >= 18.66 && fw >= 700) ? 3 : 4.5;
      if (ratio < need) push(warnings, { rule: 'contrast', sel: path(el), where: where(el), text: `contrast ${ratio.toFixed(2)} < ${need} (“${n.nodeValue.trim().slice(0, 24)}”)`, ratio: Math.round(ratio * 100) / 100,
        fg: tokenOf.get(S(el).color) || S(el).color, bg: tokenOf.get(bgTop(el)) || bgTop(el), size: fs, weight: fw });
    }
  }

  /* ---- touch: hit area ≥ minTouch (touch sizes only) ---- */
  const touchCandidates = [];
  if (o.touch) {
    const SEL = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=radio], [role=checkbox], [role=switch], [role=option], [tabindex]:not([tabindex="-1"])';
    for (const el of all) {
      if (!el.matches(SEL) || el.matches(':disabled')) continue;
      if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
      const s = S(el);
      // inline link in running text: exception under WCAG 2.5.8
      if (s.display === 'inline' && el.parentElement && [...el.parentElement.childNodes].some((c) => c !== el && c.nodeType === 3 && c.nodeValue.trim())) continue;
      // interactive element inside a larger interactive element: the outer one counts
      if (el.parentElement?.closest(SEL)) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= o.minTouch - 0.5 && r.height >= o.minTouch - 0.5) continue;
      touchCandidates.push(el);
    }
    const sx = scrollX, sy = scrollY;
    for (const el of touchCandidates) {
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const own = (x, y) => { const t = document.elementFromPoint(x, y); return !!t && (t === el || el.contains(t)); };
      if (!own(cx, cy)) continue; // covered (e.g. under an overlay) – cannot be assessed
      // measure the hit-area extension beyond the edge in quarter pixels (whole pixels swallowed up to 1 px per side,
      // so the result depended on fractions of the position: 39 instead of 40 px for a 36 px button with a 2 px extension)
      const ext = (dx, dy, half) => { let d = 0; while (d < o.minTouch && own(cx + dx * (half + d + 0.25), cy + dy * (half + d + 0.25))) d += 0.25; return d; };
      const w = r.width + ext(1, 0, r.width / 2) + ext(-1, 0, r.width / 2);
      const hgt = r.height + ext(0, 1, r.height / 2) + ext(0, -1, r.height / 2);
      if (w < o.minTouch - 0.5 || hgt < o.minTouch - 0.5) {
        push(findings, { rule: 'touch', sel: path(el), where: where(el), px: Math.round(Math.min(w, hgt)), text: `hit area ${Math.round(w)}×${Math.round(hgt)} px < ${o.minTouch} (“${snippet(el).slice(0, 24)}”)`, rect: R(r), el });
      }
    }
    window.scrollTo(sx, sy);
  }

  /* ---- touch48: comfortable density, every interactive element ≥ strictTouch px in both directions (own box, no exceptions) ----
     No hit-area extension (the box itself is the target), no skipped cases: disabled controls, inline links, nested controls and covered
     controls count. Checkbox and toggle: the native input is invisible, the target is its label row. Not interactive controls:
     scroll regions that are only focusable (tabindex) and the insides of SVG graphics. */
  /* Density per view (0.31): in a compact page a comfortable container (a view with ViewDef.density, its detail, the overlays opened from it) is held
     to the same rule – only the controls inside it; the frame around it stays compact. */
  const SCOPE48 = '[data-density="comfortable"]';
  const scoped48 = !o.strictTouch && !!document.querySelector(SCOPE48);
  if (o.strictTouch || scoped48) {
    const MIN = o.strictTouch || 48;
    const SEL48 = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=radio], [role=checkbox], [role=switch], [role=option], [role=combobox], [role=textbox]';
    const targets = new Set();
    for (const el of document.querySelectorAll(SEL48)) {
      if (ignored(el) || inSvg(el)) continue;
      if (scoped48 && !el.closest(SCOPE48)) continue;
      if (visible(el)) { targets.add(el); continue; }
      // invisible native checkbox/radio (opacity 0): the row around it is what is tapped
      if (el.matches('input[type=checkbox], input[type=radio]') && el.checkVisibility({ visibilityProperty: true }) !== false && getComputedStyle(el).display !== 'none') {
        const row = el.closest('label');
        if (row && visible(row)) targets.add(row); else targets.add(el);
      }
    }
    for (const el of targets) {
      const r = el.getBoundingClientRect();
      if (r.width >= MIN - 0.5 && r.height >= MIN - 0.5) continue;
      push(findings, { rule: 'touch48', sel: path(el), where: where(el), px: Math.round(Math.min(r.width, r.height)), text: `target ${Math.round(r.width)}×${Math.round(r.height)} px < ${MIN} (“${snippet(el).slice(0, 24)}”)`, rect: R(r), el });
    }
  }

  /* ---- scroll-trap: a scroller inside the page or inside another scroller hands the gesture on ----
     `overscroll-behavior` other than auto belongs to the one scroller of an overlay layer (sheet body, sidebar, inspector, popover). On a box in the content
     (a log in a sheet) it swallows the swipe, also when the box has nothing to scroll: the finger rests on it and nothing moves. */
  for (const el of all) {
    const s = S(el);
    if (!isScroll(s.overflowY) || s.overscrollBehaviorY === 'auto') continue;
    const layer = layerOf(el);
    let outer = layer === document.body ? de : null;
    for (let p = el === layer ? null : el.parentElement; !outer && p; p = p === layer ? null : p.parentElement) if (isScroll(S(p).overflowY)) outer = p;
    if (outer) push(findings, { rule: 'scroll-trap', sel: path(el), where: where(el), text: `overscroll-behavior ${s.overscrollBehaviorY} on a box inside ${outer === de ? 'the page' : desc(outer)}: a swipe on it does not scroll what is around it`, rect: R(el.getBoundingClientRect()), el });
  }

  /* ---- scroll-y: no scroller is vertically scrollable by a small accidental amount ----
     A box with overflow-y auto/scroll (also the one overflow-x auto makes: overflow-y then computes to auto) whose content is 1–24 px taller than
     the box catches a vertical swipe and moves by that much while the page stays put (the timeline fault). Either the content fits or the box
     does not scroll vertically (overflow-y hidden). The page itself and the root are not checked, nor a box that caps its own height with max-height
     (log, menu, list popup): there the amount depends on the data and scrolling is the purpose. */
  for (const el of all) {
    if (el === de || el === document.body) continue;
    const s = S(el);
    /* a horizontal scroller with overflow-y hidden counts as well: the hidden few px still move it vertically on focus or scrollIntoView, and its
       content must fit (scrollHeight === clientHeight) */
    if (!(isScroll(s.overflowY) || (isScroll(s.overflowX) && s.overflowY === 'hidden')) || s.maxHeight !== 'none') continue;
    /* the one scroller of an overlay layer (sheet body, inspector body, sidebar: overscroll-behavior set, rule scroll-trap keeps that to layers):
       scrolling is its purpose, how far depends on the data, and no page behind it waits for the swipe */
    if (isScroll(s.overflowY) && s.overscrollBehaviorY !== 'auto') continue;
    const extra = el.scrollHeight - el.clientHeight;
    if (extra < 1 || extra > 24) continue;
    push(findings, { rule: 'scroll-y', sel: path(el), where: where(el), px: extra, text: `scrolls ${extra} px vertically (overflow-y ${s.overflowY}${isScroll(s.overflowX) ? `, overflow-x ${s.overflowX}` : ''}): a vertical swipe on it moves the box, not the page`, rect: R(el.getBoundingClientRect()), el });
  }

  /* ---- select-chrome: shell chrome is interface, content stays selectable ----
     A long press or a stray tap on the board title, the view title, a navigation entry, a tab or segment label or a badge inside a control must not
     select text (user-select none). Content (table cells, values, log lines, Markdown, code) must stay selectable unless it sits inside a control. */
  const CHROME_SEL = '.tn-brand, .tn-toolbar-title, .tn-fresh, .tn-nav-item, .tn-nav-group, .tn-tab, .tn-seg-btn, :is(.tn-btn, .tn-iconbtn, .tn-nav-item, .tn-tab, .tn-seg-btn) .tn-badge';
  const CONTENT_SEL = '.tn-table td, .tn-kv dd, .tn-log-msg, .tn-md, .tn-banner-text, code, pre';
  const CONTROL_SEL = 'button, a[href], [role=button], [role=tab], [role=radio], [role=option], [role=menuitem], label';
  for (const el of document.querySelectorAll(CHROME_SEL)) {
    if (ignored(el) || !visible(el) || S(el).userSelect === 'none') continue;
    push(findings, { rule: 'select-chrome', sel: path(el), where: where(el), text: `shell chrome is selectable (user-select ${S(el).userSelect}): “${snippet(el).slice(0, 24)}”`, rect: R(el.getBoundingClientRect()), el });
  }
  for (const el of document.querySelectorAll(CONTENT_SEL)) {
    if (ignored(el) || !visible(el) || S(el).userSelect !== 'none' || el.closest(CONTROL_SEL)) continue;
    push(findings, { rule: 'select-chrome', sel: path(el), where: where(el), text: `content is not selectable (user-select none): “${snippet(el).slice(0, 24)}”`, rect: R(el.getBoundingClientRect()), el });
  }

  /* ---- contained: the moving part of a control lies inside its track (toggle thumb, determinate progress fill), in the state shown ----
     The gallery shows checked and unchecked toggles, so both states are measured. Rects in px; tolerance 0.5 px. */
  for (const [partSel, trackSel] of [['.tn-toggle-thumb', '.tn-toggle-track'], ['.tn-progress:not(.is-indeterminate) > .tn-progress-fill', '.tn-progress']]) {
    for (const part of document.querySelectorAll(partSel)) {
      const track = part.closest(trackSel);
      if (!track || ignored(part) || !visible(part)) continue;
      const a = part.getBoundingClientRect(), b = track.getBoundingClientRect();
      const over = Math.max(b.left - a.left, a.right - b.right, b.top - a.top, a.bottom - b.bottom);
      if (over > 0.5) push(findings, { rule: 'contained', sel: path(part), where: where(part), px: Math.round(over), text: `${partSel.replace(/:not\(.*?\)/, '').replace(/ > .*/, '')} sticks out ${Math.round(over * 10) / 10} px of its track (${track.closest('.tn-tick')?.querySelector('input')?.checked ? 'on' : 'off'})`, rect: R(a), el: part });
    }
  }

  // mark elements for the screenshot (data-verify-hit = running number), then remove el (not serialisable)
  let i = 0;
  for (const f of findings) { if (f.el) { f.el.setAttribute('data-verify-hit', String(++i)); f.hit = i; delete f.el; } }
  return { findings, warnings, stats: { elements: all.length, texts: textNodes.length, touch: touchCandidates.length, counts } };
})
