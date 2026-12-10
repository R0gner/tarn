// node --test tests/  ·  usage bar and stat tile with a minimal DOM stub (no browser): legend, head: false, chart slot
import { test } from 'node:test';
import assert from 'node:assert/strict';

/** Minimal element tree: h() needs createElement, append, setAttribute, addEventListener and style.setProperty. */
class DomNode {}
class DomEl extends DomNode {
  constructor(tag) {
    super();
    this.tag = tag;
    this.children = [];
    this.attrs = {};
    this.style = { setProperty: (p, v) => { this.attrs[`style.${p}`] = v; } };
    this.classList = { add() {}, contains: () => false };
  }
  append(...kids) { this.children.push(...kids); }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener() {}
}
globalThis.Node = DomNode;
globalThis.document = { createElement: (tag) => new DomEl(tag), addEventListener() {}, documentElement: { lang: '' } };
globalThis.window = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };

const { setLocale } = await import('../js/i18n.js');
setLocale('en');
const { usageBar } = await import('../js/widgets.js');
const { statTile } = await import('../js/components.js');
const { h } = await import('../js/dom.js');

/** All descendants (elements only) whose class list holds `name`. */
function findAll(el, name) {
  const out = [];
  for (const kid of el.children) {
    if (!(kid instanceof DomEl)) continue;
    if ((kid.attrs.class || '').split(' ').includes(name)) out.push(kid);
    out.push(...findAll(kid, name));
  }
  return out;
}
const text = (el) => el.children.map((k) => (k instanceof DomEl ? text(k) : String(k))).join('');

test('usageBar legend: one row per non-empty segment, same colours as the bar, formatted value', () => {
  const bar = usageBar({
    used: 612e9, total: 1e12, label: 'Free', legend: true, format: (n) => `${n / 1e9} GB`,
    segments: [
      { label: 'Photos', value: 320e9 },
      { label: 'Empty', value: 0 },
      { label: 'Documents', value: 90e9 },
      { label: 'Media', value: 202e9, color: 'green' },
    ],
  });
  const segs = findAll(bar, 'tn-usage-seg').map((el) => el.attrs.class);
  assert.deepEqual(segs, ['tn-usage-seg tn-c-blue', 'tn-usage-seg tn-c-purple', 'tn-usage-seg tn-c-orange', 'tn-usage-seg tn-c-green']);
  const items = findAll(bar, 'tn-legend-item');
  assert.equal(items.length, 3, 'a segment with value 0 is left out');
  const rows = items.map((it) => ({
    swatch: it.children[0].attrs.class,
    label: text(it.children[1]),
    value: text(it.children[2]),
    valueClass: it.children[2].attrs.class,
  }));
  assert.deepEqual(rows, [
    { swatch: 'tn-tip-sw tn-c-blue', label: 'Photos', value: '320 GB', valueClass: 'tn-legend-val tn-num' },
    { swatch: 'tn-tip-sw tn-c-orange', label: 'Documents', value: '90 GB', valueClass: 'tn-legend-val tn-num' },
    { swatch: 'tn-tip-sw tn-c-green', label: 'Media', value: '202 GB', valueClass: 'tn-legend-val tn-num' },
  ], 'the skipped segment does not shift the colours of the following ones');
  assert.equal(findAll(bar, 'tn-legend').length, 1);
});

test('usageBar legend: absent by default and without segments', () => {
  assert.equal(findAll(usageBar({ used: 1, total: 2, label: 'Pool' }), 'tn-legend').length, 0);
  assert.equal(findAll(usageBar({ used: 1, total: 2, label: 'Pool', segments: [{ label: 'A', value: 1 }] }), 'tn-legend').length, 0);
});

test('usageBar head: false drops the head row and keeps the label as the group name', () => {
  const withHead = usageBar({ used: 5, total: 10, label: 'Pool' });
  assert.equal(findAll(withHead, 'tn-progress-head').length, 1);
  assert.equal(withHead.attrs.role, undefined);
  assert.equal(withHead.attrs['aria-label'], undefined);

  const noHead = usageBar({ used: 5, total: 10, label: 'Pool', head: false });
  assert.equal(findAll(noHead, 'tn-progress-head').length, 0);
  assert.equal(noHead.attrs.role, 'group');
  assert.equal(noHead.attrs['aria-label'], 'Pool');

  const nodeLabel = usageBar({ used: 5, total: 10, label: h('span', null, 'Pool'), head: false });
  const sr = findAll(nodeLabel, 'tn-sr');
  assert.equal(sr.length, 1, 'a node label gets a visually hidden text of its own');
  assert.equal(text(sr[0]), 'Pool');
  assert.equal(nodeLabel.attrs.role, 'group');
  assert.equal(nodeLabel.attrs['aria-labelledby'], sr[0].attrs.id);
});

test('statTile chart: under value and sub, over the whole width, never coloured by status', () => {
  const chart = usageBar({ used: 612e9, total: 1e12, label: 'Free', head: false, legend: true, segments: [{ label: 'Photos', value: 320e9 }, { label: 'Documents', value: 90e9 }, { label: 'Media', value: 202e9 }] });
  const tile = statTile({ label: 'Free', value: '388 GB', sub: 'of 1 TB', status: 'bad', chart });
  assert.deepEqual(tile.children.map((el) => el.attrs.class), ['tn-stat-label', 'tn-stat-value tn-num', 'tn-stat-sub tn-t-bad', 'tn-stat-chart']);
  const slot = findAll(tile, 'tn-stat-chart');
  assert.equal(slot.length, 1);
  assert.equal(slot[0].attrs.class, 'tn-stat-chart', 'the chart slot takes no status tone');
  assert.equal(slot[0].children[0], chart, 'the chart is placed as given');

  const plain = statTile({ label: 'Free', value: '388 GB', sub: 'of 1 TB', status: 'bad' });
  assert.equal(findAll(plain, 'tn-stat-chart').length, 0, 'without chart the tile is unchanged');
});

test('statTile compact: label and value share the head line, sub and chart follow below', () => {
  const chart = usageBar({ used: 612e9, total: 1e12, label: 'Disk', head: false, legend: true, segments: [{ label: 'Photos', value: 320e9 }], rest: { label: 'Free' } });
  const tile = statTile({ compact: true, label: 'Total', value: '1 TB', sub: 'of 2 TB', chart });
  assert.equal(tile.attrs.class, 'tn-stat tn-stat-compact', 'the compact tile carries its modifier');
  assert.deepEqual(tile.children.map((el) => el.attrs.class), ['tn-stat-head', 'tn-stat-sub', 'tn-stat-chart'], 'head, sub and chart, no label and value of their own');
  const head = tile.children[0];
  assert.deepEqual(head.children.map((el) => el.attrs.class), ['tn-stat-label', 'tn-stat-value tn-num'], 'label, then value with its unit');
  assert.equal(text(head.children[0]), 'Total');
  assert.equal(text(head.children[1]), '1 TB');
  assert.equal(tile.children[2].children[0], chart, 'the chart sits below the head, as given');
  assert.equal(findAll(tile, 'tn-stat-label').length, 1, 'the label appears once');

  const plain = statTile({ label: 'Total', value: '1 TB' });
  assert.equal(plain.attrs.class, 'tn-stat', 'without compact the class is unchanged');
  assert.equal(findAll(plain, 'tn-stat-head').length, 0, 'without compact there is no head row');
  assert.equal(plain.children[0].attrs.class, 'tn-stat-label', 'the label stays the first child');
});

test('usageBar rest: free track as the last legend entry, value override, true minus and tone', () => {
  const fmt = (n) => `${n / 1e9} GB`;
  const segments = [{ label: 'Photos', value: 320e9 }, { label: 'Documents', value: 90e9 }, { label: 'Media', value: 202e9 }];
  const bar = usageBar({ used: 612e9, total: 1e12, label: 'Disk', legend: true, format: fmt, segments, rest: { label: 'Free' } });
  const items = findAll(bar, 'tn-legend-item');
  assert.equal(items.length, 4, 'the rest is one entry after the segments');
  const last = items[3];
  assert.equal(last.attrs.class, 'tn-legend-item tn-legend-rest');
  assert.equal(last.children[0].attrs.class, 'tn-tip-sw tn-usage-rest-sw', 'the neutral swatch of the free track');
  assert.equal(text(last.children[1]), 'Free');
  assert.equal(text(last.children[2]), '388 GB', 'total minus the segment values');
  assert.equal(last.children[2].attrs.class, 'tn-legend-val tn-num');
  assert.equal(last.children[3], undefined, 'without tone no status text');

  const given = findAll(usageBar({ used: 612e9, total: 1e12, label: 'Disk', legend: true, format: fmt, segments, rest: { label: 'Free', value: 5e9 } }), 'tn-legend-rest')[0];
  assert.equal(text(given.children[2]), '5 GB', 'a given value wins over total minus segments');

  const negative = findAll(usageBar({ used: 1e12, total: 1e12, label: 'Disk', legend: true, format: fmt, segments: [{ label: 'Photos', value: 1.2e12 }], rest: { label: 'Over' } }), 'tn-legend-rest')[0];
  assert.equal(text(negative.children[2]), '\u2212200 GB', 'a negative rest keeps a true minus sign');

  const toned = findAll(usageBar({ used: 612e9, total: 1e12, label: 'Disk', legend: true, format: fmt, segments, rest: { label: 'Free', tone: 'warn' } }), 'tn-legend-rest')[0];
  assert.equal(toned.children[2].attrs.class, 'tn-legend-val tn-num tn-t-warn', 'the tone colours the value');
  assert.equal(toned.children[3].attrs.class, 'tn-sr', 'and comes with its status text');
  assert.equal(text(toned.children[3]), 'Warning', 'the status text is the kit source, not a new wording');

  const noLegend = usageBar({ used: 612e9, total: 1e12, label: 'Disk', segments, rest: { label: 'Free' } });
  assert.equal(findAll(noLegend, 'tn-legend-rest').length, 0, 'rest needs legend and segments');
  assert.equal(findAll(usageBar({ used: 612e9, total: 1e12, label: 'Disk', legend: true, format: fmt, segments }), 'tn-legend-rest').length, 0, 'without rest the legend is unchanged');
});

