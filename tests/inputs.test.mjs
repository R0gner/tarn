// node --test tests/  ·  input logic: number parsing, validation, option search, day presets, time zones
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setLocale } from '../js/i18n.js';
import { parseNumber, roundTo, validateValue, validationText, filterOptions, isoDay, addDays, rangeFromPreset, presetOf, dayStart, imeComposing, toggleKept, sliderStops, stopIndex, rangeOfStops, grabThumb, SLIDER_STOPS_MAX, ratingScale, ratingValue, ratingAt, ratingStep, ratingIcons } from '../js/inputs-data.js';

test('parseNumber: decimal comma and point, empty, junk', () => {
  assert.equal(parseNumber('1,5'), 1.5);
  assert.equal(parseNumber(' 12 000.25 '), 12000.25);
  assert.equal(parseNumber('-3'), -3);
  assert.equal(parseNumber('.5'), 0.5);
  assert.equal(parseNumber(''), null);
  assert.equal(parseNumber(null), null);
  assert.ok(Number.isNaN(parseNumber('abc')));
  assert.ok(Number.isNaN(parseNumber('1,2,3')));
  assert.ok(Number.isNaN(parseNumber(NaN)));
  assert.equal(roundTo(0.1 + 0.2, 0.1), 0.3);
  assert.equal(roundTo(5, 1), 5);
});

test('validateValue: required, number range, text length, pattern, custom', () => {
  setLocale('en');
  assert.equal(validateValue('', {}), null);
  assert.deepEqual(validateValue('', { required: true }), { key: 'validate.required' });
  assert.deepEqual(validateValue([], { required: true }), { key: 'validate.required' });
  assert.equal(validateValue(['a'], { required: true }), null);
  assert.equal(validateValue(5, { number: true, min: 1, max: 10 }), null);
  assert.deepEqual(validateValue(0, { number: true, min: 1 }), { key: 'validate.min', vars: { min: 1 } });
  assert.deepEqual(validateValue(11, { max: 10 }), { key: 'validate.max', vars: { max: 10 } });
  assert.deepEqual(validateValue(NaN, { number: true }), { key: 'validate.number' });
  assert.deepEqual(validateValue('ab', { minLength: 3 }), { key: 'validate.minLength', vars: { count: 3 } });
  assert.deepEqual(validateValue('abcd', { maxLength: 3 }), { key: 'validate.maxLength', vars: { count: 3 } });
  assert.deepEqual(validateValue('x y', { pattern: /^\S+$/ }), { key: 'validate.pattern' });
  assert.deepEqual(validateValue('bad', { validate: (v) => (v === 'bad' ? 'Not allowed' : null) }), { key: null, text: 'Not allowed' });
  assert.equal(validationText(validateValue(0, { number: true, min: 1 })), 'At least 1');
  assert.equal(validationText(validateValue('a', { minLength: 3 })), 'At least 3 characters');
  assert.equal(validationText(validateValue('', { required: true })), 'Required');
  assert.equal(validationText(null), null);
  setLocale('de');
  assert.equal(validationText(validateValue('', { required: true })), 'Pflichtfeld');
  setLocale('en');
});

test('filterOptions: all words, case, accents, hint and value count', () => {
  const o = [{ value: 'a1', label: 'Atlas', hint: 'rack A' }, { value: 'b2', label: 'Bastión', hint: 'rack B' }, { value: 'c3', label: 'Cedar' }];
  assert.equal(filterOptions(o, '').length, 3);
  assert.deepEqual(filterOptions(o, 'ATL').map((x) => x.value), ['a1']);
  assert.deepEqual(filterOptions(o, 'bastion').map((x) => x.value), ['b2']);        // accent-insensitive
  assert.deepEqual(filterOptions(o, 'rack b').map((x) => x.value), ['b2']);         // hint
  assert.deepEqual(filterOptions(o, 'c3').map((x) => x.value), ['c3']);             // value
  assert.deepEqual(filterOptions(o, 'zzz'), []);
});

test('day presets: today, 7d, 30d, month in a time zone; month and year boundaries', () => {
  const tz = 'Europe/Berlin';
  const now = Date.UTC(2026, 10, 9, 23, 30);      // 00:30 on 10 Nov in Berlin
  assert.equal(isoDay(now, tz), '2026-11-10');
  assert.equal(isoDay(now, 'UTC'), '2026-11-09');
  assert.deepEqual(rangeFromPreset('today', now, tz), { from: '2026-11-10', to: '2026-11-10' });
  assert.deepEqual(rangeFromPreset('7d', now, tz), { from: '2026-11-04', to: '2026-11-10' });
  assert.deepEqual(rangeFromPreset('30d', now, tz), { from: '2026-10-12', to: '2026-11-10' });
  assert.deepEqual(rangeFromPreset('month', now, tz), { from: '2026-11-01', to: '2026-11-10' });
  assert.equal(rangeFromPreset('nope', now, tz), null);
  assert.equal(addDays('2026-01-03', -5), '2025-12-29');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(presetOf({ from: '2026-11-04', to: '2026-11-10' }, now, tz), '7d');
  assert.equal(presetOf({ from: '2026-11-05', to: '2026-11-10' }, now, tz), null);
});

test('dayStart: start of a calendar day in a time zone, DST days', () => {
  assert.equal(dayStart('2026-11-10', 'UTC'), Date.UTC(2026, 10, 10));
  assert.equal(dayStart('2026-11-10', 'Europe/Berlin'), Date.UTC(2026, 10, 9, 23));       // CET = UTC+1
  assert.equal(dayStart('2026-07-01', 'Europe/Berlin'), Date.UTC(2026, 5, 30, 22));       // CEST = UTC+2
  assert.equal(dayStart('2026-03-29', 'Europe/Berlin'), Date.UTC(2026, 2, 28, 23));       // day of the spring change: starts in CET
  assert.equal(dayStart('2026-03-30', 'Europe/Berlin') - dayStart('2026-03-29', 'Europe/Berlin'), 23 * 3600000);   // a 23-hour day
});

test('imeComposing: Enter that commits an input method character is not a submit', () => {
  assert.equal(imeComposing({ isComposing: true, keyCode: 13 }), true);
  assert.equal(imeComposing({ isComposing: false, keyCode: 229 }), true, 'the keydown Chrome and Safari send around a composition');
  assert.equal(imeComposing({ isComposing: false, keyCode: 13 }), false);
  assert.equal(imeComposing({}), false);
});

test('toggle: false or a failed save puts the button back, anything else keeps the new state', async () => {
  assert.equal(toggleKept(undefined), true);
  assert.equal(toggleKept(true), true);
  assert.equal(toggleKept(false), false);
  assert.equal(await toggleKept(Promise.resolve()), true);
  assert.equal(await toggleKept(Promise.resolve(false)), false);
  assert.equal(await toggleKept(Promise.reject(new Error('save failed'))), false);
});

test('sliderStops: steps sorted and unique, min..max in step, at most SLIDER_STOPS_MAX stops, always two', () => {
  assert.deepEqual(sliderStops({ steps: [10, 0, 5, 5, 100] }), [0, 5, 10, 100]);
  assert.deepEqual(sliderStops({ min: 0, max: 10, step: 5 }), [0, 5, 10]);
  assert.deepEqual(sliderStops({ min: 0, max: 1, step: 0.25 }), [0, 0.25, 0.5, 0.75, 1]);
  assert.deepEqual(sliderStops({ min: 0, max: 7, step: 5 }), [0, 5, 7]);                       // the end is always a stop
  assert.ok(sliderStops({ min: 0, max: 100000, step: 1 }).length <= SLIDER_STOPS_MAX + 1);
  assert.equal(sliderStops({ steps: [3] }).length, 2);
});
test('stopIndex, rangeOfStops: nearest stop; a thumb at its end means no limit', () => {
  const s = [0, 1, 2, 5, 10, 20, 50];
  assert.equal(stopIndex(s, 4, 0), 3);
  assert.equal(stopIndex(s, null, 6), 6);
  assert.equal(stopIndex(s, 999, 0), 6);
  assert.deepEqual(rangeOfStops(s, 0, 6), {});
  assert.deepEqual(rangeOfStops(s, 2, 6), { min: 2 });
  assert.deepEqual(rangeOfStops(s, 0, 4), { max: 10 });
  assert.deepEqual(rangeOfStops(s, 3, 5), { min: 5, max: 20 });
});
test('grabThumb: outside the range the nearer end, inside the nearer thumb, both on one stop: the drag decides', () => {
  assert.equal(grabThumb(0, 2, 5), 'lo');
  assert.equal(grabThumb(7, 2, 5), 'hi');
  assert.equal(grabThumb(3, 2, 5), 'lo');
  assert.equal(grabThumb(4, 2, 5), 'hi');
  assert.equal(grabThumb(3, 3, 3), null);
});

test('rating (0.33): scale, value, pointer position, keys and the symbol of every star', () => {
  assert.deepEqual(ratingScale(), { max: 5, step: 0.5 });
  assert.deepEqual(ratingScale({ max: 10, step: 1 }), { max: 10, step: 1 });
  assert.deepEqual(ratingScale({ step: 0.25 }), { max: 5, step: 1 });   // only halves or wholes
  // value: snapped to the step, at most max; nothing or 0 = not rated
  assert.equal(ratingValue(3.5), 3.5);
  assert.equal(ratingValue(3.3), 3.5);
  assert.equal(ratingValue(3.2), 3);
  assert.equal(ratingValue(3.5, { step: 1 }), 4);
  assert.equal(ratingValue(7), 5);
  assert.equal(ratingValue('4'), 4);
  for (const v of [null, undefined, '', 0, -1, 0.2, NaN, 'x']) assert.equal(ratingValue(v), null, String(v));
  // pointer: five stars of 20 px = 100 px; the left half of a star is the half, the right half the whole star
  assert.equal(ratingAt(0, 100), 0.5);     // the very left edge rates one step, never 0
  assert.equal(ratingAt(9, 100), 0.5);
  assert.equal(ratingAt(11, 100), 1);
  assert.equal(ratingAt(45, 100), 2.5);
  assert.equal(ratingAt(50, 100), 2.5);
  assert.equal(ratingAt(51, 100), 3);
  assert.equal(ratingAt(100, 100), 5);
  assert.equal(ratingAt(140, 100), 5);     // dragged beyond the right end
  assert.equal(ratingAt(-30, 100), 0.5);   // and beyond the left one
  assert.equal(ratingAt(41, 100, { step: 1 }), 3);
  assert.equal(ratingAt(10, 0), 0.5);
  // keys
  assert.equal(ratingStep(3, 1), 3.5);
  assert.equal(ratingStep(3, -1), 2.5);
  assert.equal(ratingStep(5, 1), 5);
  assert.equal(ratingStep(0.5, -1), 0.5);  // down stops at one step: only Delete clears
  assert.equal(ratingStep(null, 1), 0.5);
  assert.equal(ratingStep(null, -1), null);
  assert.equal(ratingStep(3, 2), 4);       // PageUp: a whole star
  assert.equal(ratingStep(null, 2), 1);
  assert.equal(ratingStep(4, 1, { step: 1 }), 5);
  // symbols
  assert.deepEqual(ratingIcons(3.5), ['star-filled', 'star-filled', 'star-filled', 'star-half', 'star']);
  assert.deepEqual(ratingIcons(null), ['star', 'star', 'star', 'star', 'star']);
  assert.deepEqual(ratingIcons(5), Array(5).fill('star-filled'));
  assert.deepEqual(ratingIcons(2, { max: 3 }), ['star-filled', 'star-filled', 'star']);
});
