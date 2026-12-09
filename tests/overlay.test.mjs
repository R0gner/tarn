// tarn · anchored overlay placement (js/overlay-data.js): an overlay on a button begins at the button's left edge while that side has room,
// else closes with its right edge, else is pushed into the area the button stands in; wider than its area it goes to the viewport.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overlayX } from '../js/overlay-data.js';

const WIDE = { left: 0, right: 1000 };

test('overlayX: start preferred – the overlay begins at the anchor’s left edge while that fits in the area', () => {
  assert.equal(overlayX({ anchor: { left: 100, right: 200 }, width: 300, bounds: WIDE }), 100);
  assert.equal(overlayX({ anchor: { left: 4, right: 90 }, width: 300, bounds: WIDE }), 4);
  assert.equal(overlayX({ anchor: { left: 700, right: 800 }, width: 300, bounds: WIDE }), 700);   // exactly up to the edge
});

test('overlayX: only the end fits – the overlay closes with the anchor’s right edge', () => {
  assert.equal(overlayX({ anchor: { left: 800, right: 900 }, width: 300, bounds: WIDE }), 600);
  assert.equal(overlayX({ anchor: { left: 990, right: 1000 }, width: 200, bounds: WIDE }), 800);
});

test('overlayX: neither edge fits – pushed into the area, a 4 px margin', () => {
  // start 100 … 1050 and end −50 … 900 both run out; the narrow area pushes it to its right edge minus the margin
  assert.equal(overlayX({ anchor: { left: 100, right: 900 }, width: 950, bounds: WIDE }), 46);
  // align end: its right edge would start left of the area, the left margin holds it
  assert.equal(overlayX({ anchor: { left: 400, right: 900 }, width: 950, bounds: WIDE, align: 'end' }), 4);
  // the margin is an option
  assert.equal(overlayX({ anchor: { left: 100, right: 900 }, width: 950, bounds: WIDE, margin: 10 }), 40);
  assert.equal(overlayX({ anchor: { left: 100, right: 900 }, width: 950, bounds: WIDE, margin: 0 }), 50);
});

test('overlayX: wider than its area – the viewport, 4 px inside (as before there were areas)', () => {
  assert.equal(overlayX({ anchor: { left: 100, right: 200 }, width: 1200, bounds: WIDE, view: 1000 }), 4);
  // anchored at the right end of a narrow area: still only the viewport's margin
  assert.equal(overlayX({ anchor: { left: 900, right: 990 }, width: 600, bounds: { left: 700, right: 1000 }, view: 1000 }), 396);
  // the sidebar: the popover is wider than its area and starts at the anchor, inside the viewport
  assert.equal(overlayX({ anchor: { left: 8, right: 240 }, width: 520, bounds: { left: 0, right: 280 }, view: 1440 }), 8);
});

test('overlayX: center is preferred for the hint and the data card and falls back like the viewport clamp did', () => {
  assert.equal(overlayX({ anchor: { left: 400, right: 600 }, width: 100, bounds: WIDE, align: 'center' }), 450);
  // near the left edge the centered box is pushed inside (the old clamp to 4 px)
  assert.equal(overlayX({ anchor: { left: 10, right: 50 }, width: 100, bounds: { left: 0, right: 1000 }, view: 1000, align: 'center' }), 4);
  assert.equal(overlayX({ anchor: { left: 970, right: 990 }, width: 100, bounds: WIDE, view: 1000, align: 'center' }), 896);
});

test('overlayX: align end prefers the right edge and falls back to the left edge', () => {
  assert.equal(overlayX({ anchor: { left: 100, right: 200 }, width: 300, bounds: WIDE, align: 'end' }), 100);       // end fits? no: −100, so start
  assert.equal(overlayX({ anchor: { left: 800, right: 900 }, width: 300, bounds: WIDE, align: 'end' }), 600);
  assert.equal(overlayX({ anchor: { left: 100, right: 200 }, width: 50, bounds: WIDE, align: 'end' }), 150);
});

test('overlayX: an overlay as wide as its area stays inside (no margin fits on both sides)', () => {
  assert.equal(overlayX({ anchor: { left: 150, right: 250 }, width: 300, bounds: { left: 100, right: 400 } }), 100);
  const x = overlayX({ anchor: { left: 150, right: 250 }, width: 300, bounds: { left: 100, right: 400 }, margin: 8 });
  assert.ok(x >= 100 && x + 300 <= 400, `x ${x}`);
});
