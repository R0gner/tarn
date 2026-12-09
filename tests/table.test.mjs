import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wideColumns, metricLayout, metricTemplate, metricNeed, isBlankValue, listPlaces, listLabelled, sortChoices, nextSort, pickSort, flipSort, opensRow, keepOrder, firstDir, sortedShown, headNeed } from '../js/table-data.js';

test('list places: defaults of 0.10 stay (title, last right-aligned value, rest sub)', () => {
  assert.deepEqual(listPlaces([{}, {}, { align: 'right' }, { align: 'right' }]), ['title', 'sub', 'sub', 'value']);
  assert.deepEqual(listPlaces([{ mobile: 'hide' }, { mobile: 'title' }, {}]), ['hide', 'title', 'sub']);
});
test('list places: with a metric column no value is chosen by itself', () => {
  assert.deepEqual(listPlaces([{}, { align: 'right', mobile: 'metric' }, { align: 'right' }, { mobile: 'action' }]), ['title', 'metric', 'sub', 'action']);
});
test('list labels: metric labelled by default, value and sub not; listLabel wins', () => {
  assert.equal(listLabelled({}, 'metric'), true);
  assert.equal(listLabelled({}, 'sub'), false);
  assert.equal(listLabelled({ listLabel: true }, 'value'), true);
  assert.equal(listLabelled({ listLabel: false }, 'metric'), false);
});
test('sort choices: sortable columns with a label, current one checked', () => {
  const cols = [{ key: 'a', label: 'Name' }, { key: 'b', label: 'CPU' }, { key: 'w', label: 'Watch', sortable: false }, { key: 'x', label: '' }];
  assert.deepEqual(sortChoices(cols, { key: 'b', dir: 'desc' }), [{ key: 'a', label: 'Name', checked: false }, { key: 'b', label: 'CPU', checked: true }]);
});
test('next sort: same column flips, numbers start descending, text ascending', () => {
  assert.deepEqual(nextSort({ key: 'b', dir: 'desc' }, { key: 'b' }), { key: 'b', dir: 'asc' });
  assert.deepEqual(nextSort(null, { key: 'c', align: 'right' }), { key: 'c', dir: 'desc' });
  assert.deepEqual(nextSort({ key: 'b', dir: 'desc' }, { key: 'a' }), { key: 'a', dir: 'asc' });
});
test('phone sort: the menu picks a column (the current one keeps its direction), the arrow button flips', () => {
  assert.deepEqual(pickSort({ key: 'b', dir: 'desc' }, { key: 'b' }), { key: 'b', dir: 'desc' });
  assert.deepEqual(pickSort({ key: 'b', dir: 'asc' }, { key: 'c', align: 'right' }), { key: 'c', dir: 'desc' });
  assert.deepEqual(pickSort(null, { key: 'a' }), { key: 'a', dir: 'asc' });
  assert.deepEqual(flipSort({ key: 'a', dir: 'asc' }), { key: 'a', dir: 'desc' });
  assert.deepEqual(flipSort({ key: 'a', dir: 'desc' }), { key: 'a', dir: 'asc' });
});
test('a control inside a row does not open the row', () => {
  const row = { tag: 'tr' };
  const btn = { tag: 'button' };
  assert.equal(opensRow({ closest: () => btn }, row), false);
  assert.equal(opensRow({ closest: () => null }, row), true);
  assert.equal(opensRow({ closest: () => row }, row), true);
  assert.equal(opensRow(null, row), true);
  // the clicked icon was swapped out of its button before the click reached the row: closest() finds nothing, the event path still has the button
  const el = (tag) => ({ tag, matches: (sel) => sel.split(', ').includes(tag) });
  const tr = el('tr'), b = el('button'), svg = el('svg'), td = el('td');
  assert.equal(opensRow({ closest: () => null }, tr, [svg, b, td, tr, el('tbody')]), false);
  assert.equal(opensRow({ closest: () => null }, tr, [svg, td, tr]), true);
  assert.equal(opensRow({ closest: () => null }, tr, [td, tr]), true);
});

test('measurement grid: as many per line as fit, balanced, at most six', () => {
  assert.equal(metricLayout([70, 80, 90], 300, 12).cols, 3);                 // three fit in one line
  assert.equal(metricLayout([70, 80, 90, 100, 85], 300, 12).cols, 3);        // 3 + 2, tracks per position
  assert.deepEqual(metricLayout([70, 80, 90, 100, 85], 300, 12).tracks, [100, 85, 90]);
  assert.equal(metricLayout([60, 60, 60, 60, 60], 300, 12).cols, 3);         // four fit, 4 + 1 is balanced to 3 + 2
  assert.equal(metricLayout([70, 80, 125, 95, 90], 252, 12).cols, 2);        // a long label widens only its own track
  assert.equal(metricLayout([200, 80], 150, 12).cols, 1);                    // nothing fits: one per line
  assert.equal(metricLayout(Array(6).fill(40), 2000, 12).cols, 6);           // six in one line
  assert.equal(metricLayout(Array(8).fill(40), 2000, 12).cols, 4);           // never more than six: 8 → 4 + 4
  assert.equal(metricLayout([50], 300, 12).cols, 1);
});
test('measurement grid: the template is fr shares (no px), cells never narrower than 0', () => {
  assert.equal(metricTemplate([100, 85.4]), 'minmax(0, 100fr) minmax(0, 85fr)');
});

test('measurement need: label + the value 80 % of the rows reach; an outlier moves below its label, it does not widen the grid; never narrower than an unbreakable piece', () => {
  assert.equal(metricNeed(90, [20, 25, 22, 70, 24], 4), 90 + 4 + 25);       // five rows: the second widest value
  assert.equal(metricNeed(30, [40], 4), 74);
  assert.equal(metricNeed(30, [], 4), 30);
  assert.equal(metricNeed(30, [10, 10, 10, 10, 90], 4, 60), 60);          // never narrower than the longest unbreakable piece (a number is never broken)
  assert.equal(metricNeed(55, [14, 14, 14, 14, 32], 4, 32), 55 + 4 + 14);  // the outlier itself does not widen the track, it moves below its label
});

test('metric need (0.19): placeholders do not pull the width down, but label + dash always fit', () => {
  // 95 of 104 rows show “–” (no rate): before, the 80 % value was the dash and every real rate moved below its label
  const real = [60, 62, 58, 64, 61];
  assert.equal(metricNeed(30, real, 4, 0, 8), Math.ceil(30 + 4 + 62));
  // only dashes: label + gap + dash
  assert.equal(metricNeed(30, [], 4, 0, 8), 42);
  // no dashes: as before
  assert.equal(metricNeed(30, real, 4), metricNeed(30, real, 4, 0, 0));
  assert.equal(metricNeed(30, [], 4), 30);
  assert.equal(isBlankValue('–'), true);
  assert.equal(isBlankValue(' '), true);
  assert.equal(isBlankValue(null), true);
  assert.equal(isBlankValue('0 B'), false);
  assert.equal(isBlankValue('1,2 MB/s'), false);
});

test('firstDir: firstDir wins, otherwise numbers (right) descending and text ascending; nextSort starts there and a second tap turns', () => {
  assert.equal(firstDir({}), 'asc');
  assert.equal(firstDir({ align: 'right' }), 'desc');
  assert.equal(firstDir({ firstDir: 'desc' }), 'desc');
  assert.equal(firstDir({ align: 'right', firstDir: 'asc' }), 'asc');
  assert.deepEqual(nextSort({ key: 'name', dir: 'asc' }, { key: 'added', firstDir: 'desc' }), { key: 'added', dir: 'desc' });
  assert.deepEqual(nextSort({ key: 'added', dir: 'desc' }, { key: 'added', firstDir: 'desc' }), { key: 'added', dir: 'asc' });
  assert.deepEqual(pickSort(null, { key: 'added', firstDir: 'desc' }), { key: 'added', dir: 'desc' });
});
test('keepOrder: shown rows keep their place while values overtake each other; gone rows drop out; new ones go before the next shown row in sort order', () => {
  const k = (r) => r.id;
  const rows = (...ids) => ids.map((id) => ({ id }));
  const ids = (a) => a.map(k).join('');
  assert.equal(ids(keepOrder(null, rows('c', 'a', 'b'), k)), 'cab');                        // nothing shown yet: the sort
  assert.equal(ids(keepOrder(['a', 'b', 'c'], rows('c', 'b', 'a'), k)), 'abc');              // overtaking: no jump
  assert.equal(ids(keepOrder(['a', 'b', 'c'], rows('c', 'a'), k)), 'ac');                    // b is gone
  assert.equal(ids(keepOrder(['c', 'b', 'a'], rows('x', 'c', 'b', 'a'), k)), 'xcba');        // a new newest row on top (sort by added, nothing moved)
  assert.equal(ids(keepOrder(['a', 'b', 'c'], rows('x', 'c', 'b', 'a'), k)), 'abxc');        // new x goes in front of c, the first shown row after it in sort order
  assert.equal(ids(keepOrder(['a', 'b', 'c'], rows('b', 'y', 'a', 'c'), k)), 'yabc');        // y in front of a
  assert.equal(ids(keepOrder(['a', 'b'], rows('a', 'b', 'z'), k)), 'abz');                   // after the last shown row: at the end
  assert.equal(keepOrder(['a'], [], k).length, 0);
});
test('tags role: a tags column is a place of its own; sortList: false keeps a column out of the phone sort list, a wide header still sorts', () => {
  assert.deepEqual(listPlaces([{ mobile: 'title' }, { mobile: 'tags' }, { mobile: 'tags' }, { align: 'right', mobile: 'metric' }]), ['title', 'tags', 'tags', 'metric']);
  // 0.43: a suffix stays a suffix (the year after the title); the first column is still the title, a right-aligned suffix is never the value
  assert.deepEqual(listPlaces([{}, { align: 'right', mobile: 'suffix' }, { align: 'right', mobile: 'value' }, { align: 'right', mobile: 'metric' }]), ['title', 'suffix', 'value', 'metric']);
  assert.deepEqual(listPlaces([{}, { align: 'right', mobile: 'suffix' }]), ['title', 'suffix']);
  assert.deepEqual(listPlaces([{}, { mobile: 'tags' }, { align: 'right' }]), ['title', 'tags', 'value']);   // tags does not take the value place
  const cols = [{ key: 'name', label: 'Name' }, { key: 'src', label: 'Source', sortList: false }, { key: 'rate', label: 'Rate', align: 'right' }, { key: 'hid', label: 'Added', hidden: true }];
  assert.deepEqual(sortChoices(cols, null).map((c) => c.key), ['name', 'rate', 'hid']);
  assert.equal(cols[1].sortable, undefined);   // not turned off for the header: a wide table still sorts by it
});
test('whenSorted (0.22): the sorted value shows in the list row only when the row does not show it anyway, and only while it is the sort', () => {
  const cols = [{ key: 'name', mobile: 'title' }, { key: 'ratio', mobile: 'metric', whenSorted: true }, { key: 'size', mobile: 'hide', whenSorted: true },
    { key: 'added', hidden: true, mobile: 'hide', whenSorted: true }, { key: 'up', mobile: 'hide' }];
  assert.equal(sortedShown(cols, { key: 'size', dir: 'desc' })?.key, 'size');
  assert.equal(sortedShown(cols, { key: 'added', dir: 'desc' })?.key, 'added');     // a hidden sort key (with render) as well
  assert.equal(sortedShown(cols, { key: 'ratio', dir: 'desc' }), null);            // a measurement is in the row already
  assert.equal(sortedShown(cols, { key: 'up', dir: 'desc' }), null);               // without whenSorted: nothing extra
  assert.equal(sortedShown(cols, null), null);
  assert.equal(sortedShown(cols, { key: 'gone', dir: 'asc' }), null);
});

test('headNeed: the wide head needs its parts, the gaps between them and its padding (0.28)', () => {
  assert.equal(headNeed([180, 300, 120], 8, 24), 180 + 300 + 120 + 2 * 8 + 24);
  assert.equal(headNeed([180, 0, 120], 8, 0), 308);   // a hidden part takes no room and no gap
  assert.equal(headNeed([100.2, 50.3], 0, 0), 151);   // rounded up: a fraction too little would cut the last part
  assert.equal(headNeed([], 8, 24), 24);
});

test('wideColumns: wide: false leaves out a chip, measurement or sub-line column of the wide table, never one drawn in its own cell (0.43)', () => {
  const cols = [{ key: 'a', mobile: 'title', wide: false }, { key: 'b', mobile: 'tags', wide: false }, { key: 'c', mobile: 'metric', wide: false },
    { key: 'd', mobile: 'sub', wide: false }, { key: 'e', mobile: 'value', wide: false }, { key: 'f', mobile: 'action', wide: false },
    { key: 'g', mobile: 'suffix', wide: false }, { key: 'h', mobile: 'tags' }, { key: 'i', mobile: 'hide', wide: false }];
  assert.deepEqual(wideColumns(cols).map((c) => c.key), ['a', 'e', 'f', 'g', 'h', 'i']);
});
