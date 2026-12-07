// tarn · media cards, grid and rail: the pure parts (js/media-data.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEDIA_RATIOS, MEDIA_STEP, mediaRatio, mediaImage, gridColumns, gridMove, railTarget, railEnds } from '../js/media-data.js';

test('mediaRatio: the three known ratios, anything else is a cover (2:3)', () => {
  assert.deepEqual([...MEDIA_RATIOS], ['2:3', '16:9', '1:1']);
  for (const r of MEDIA_RATIOS) assert.equal(mediaRatio(r), r);
  for (const r of [undefined, null, '', '4:3', '3:2', 1.5]) assert.equal(mediaRatio(r), '2:3');
});

test('mediaImage: a URL or { src, alt }; no source is no picture', () => {
  assert.deepEqual(mediaImage('a.jpg'), { src: 'a.jpg', alt: '' });
  assert.deepEqual(mediaImage({ src: 'b.jpg', alt: 'Front' }), { src: 'b.jpg', alt: 'Front' });
  assert.deepEqual(mediaImage({ src: 'c.jpg' }), { src: 'c.jpg', alt: '' });
  for (const x of [undefined, null, '', {}, { src: null }, { src: '' }]) assert.equal(mediaImage(/** @type {any} */ (x)), null);
});

test('MEDIA_STEP fills the last drawn row of grids with 2, 3, 4, 6 and 8 columns', () => {
  for (const cols of [2, 3, 4, 6, 8]) assert.equal(MEDIA_STEP % cols, 0, `${cols} columns`);
});

test('gridColumns: items on the first line', () => {
  assert.equal(gridColumns([]), 1);
  assert.equal(gridColumns([10]), 1);
  assert.equal(gridColumns([10, 10, 10, 250, 250]), 3);
  assert.equal(gridColumns([10, 10.4, 9.7, 10]), 4);     // sub-pixel tops are the same line
  assert.equal(gridColumns([0, 300, 600]), 1);           // one column
});

test('gridMove: arrows, rows, ends', () => {
  // 3 columns, 8 items:  0 1 2 / 3 4 5 / 6 7
  assert.equal(gridMove(0, 'ArrowRight', 3, 8), 1);
  assert.equal(gridMove(2, 'ArrowRight', 3, 8), 3, 'Right at the end of a row goes on to the next row');
  assert.equal(gridMove(7, 'ArrowRight', 3, 8), null, 'Right on the last item stays');
  assert.equal(gridMove(0, 'ArrowLeft', 3, 8), null);
  assert.equal(gridMove(3, 'ArrowLeft', 3, 8), 2);
  assert.equal(gridMove(1, 'ArrowDown', 3, 8), 4);
  assert.equal(gridMove(4, 'ArrowDown', 3, 8), 7);
  assert.equal(gridMove(5, 'ArrowDown', 3, 8), 7, 'Down above the gap of an incomplete last row lands on the last item');
  assert.equal(gridMove(6, 'ArrowDown', 3, 8), null, 'Down in the last row stays');
  assert.equal(gridMove(7, 'ArrowUp', 3, 8), 4);
  assert.equal(gridMove(2, 'ArrowUp', 3, 8), null);
  assert.equal(gridMove(4, 'Home', 3, 8), 0);
  assert.equal(gridMove(4, 'End', 3, 8), 7);
  assert.equal(gridMove(0, 'Home', 3, 8), null, 'already there');
  assert.equal(gridMove(1, 'Enter', 3, 8), null, 'other keys do nothing');
  assert.equal(gridMove(0, 'ArrowDown', 3, 0), null);
  assert.equal(gridMove(9, 'ArrowLeft', 3, 8), null, 'an index outside the grid does nothing');
  assert.equal(gridMove(1, 'ArrowDown', 0, 8), 2, 'columns below 1 count as one column');
});

test('railTarget forward: the card cut at the right edge comes to the left edge', () => {
  const starts = [0, 158, 316, 474, 632, 790, 948];   // 150 px cards, 8 px gap
  const max = 948 + 150 - 400;
  assert.equal(railTarget({ left: 0, width: 400, max, starts }, 1), 316);
  assert.equal(railTarget({ left: 316, width: 400, max, starts }, 1), 632);
  assert.equal(railTarget({ left: 632, width: 400, max, starts }, 1), max, 'clamped to the end');
  // a view that ends exactly behind a card's gap: the next card starts the next page
  assert.equal(railTarget({ left: 0, width: 474, max: 1098 - 474, starts }, 1), 474);
  // inner padding (the page edge of a bleeding rail): the card lands after the padding
  assert.equal(railTarget({ left: 0, width: 400, max, pad: 12, starts: starts.map((s) => s + 12) }, 1), 316);
  // one card wider than the view: the next card
  assert.equal(railTarget({ left: 0, width: 400, max: 600, starts: [0, 500] }, 1), 500);
});

test('railTarget back: returns to where forward came from, never below 0', () => {
  const starts = [0, 158, 316, 474, 632, 790, 948];
  const max = 948 + 150 - 400;
  assert.equal(railTarget({ left: 632, width: 400, max, starts }, -1), 316);
  assert.equal(railTarget({ left: 316, width: 400, max, starts }, -1), 0);
  assert.equal(railTarget({ left: 100, width: 400, max, starts }, -1), 0);
  assert.equal(railTarget({ left: 0, width: 400, max, starts }, -1), 0);
  assert.equal(railTarget({ left: 632, width: 400, max, pad: 12, starts: starts.map((s) => s + 12) }, -1), 316);
  // back from the clamped end lands on a card start
  const back = railTarget({ left: max, width: 400, max, starts }, -1);
  assert.ok(starts.includes(back), `${back} is a card start`);
  assert.ok(back < max && back >= max - 400, `${back} is about one view back`);
});

test('railTarget without cards or width scrolls by the width', () => {
  assert.equal(railTarget({ left: 100, width: 300, max: 1000, starts: [] }, 1), 400);
  assert.equal(railTarget({ left: 100, width: 300, max: 1000, starts: [] }, -1), 0);
});

test('railEnds: start and end with 1 px tolerance', () => {
  assert.deepEqual(railEnds(0, 400, 1000), { start: true, end: false });
  assert.deepEqual(railEnds(0.6, 400, 1000), { start: true, end: false });
  assert.deepEqual(railEnds(300, 400, 1000), { start: false, end: false });
  assert.deepEqual(railEnds(599.5, 400, 1000), { start: false, end: true });
  assert.deepEqual(railEnds(0, 400, 400), { start: true, end: true }, 'everything fits: both ends');
});
