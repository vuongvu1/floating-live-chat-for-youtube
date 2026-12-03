import { test } from 'node:test';
import assert from 'node:assert/strict';
await import('../src/settings.js');
const S = globalThis.YFCSettings;
const N = S.normalizeSettings;

test('garbage input yields defaults', () => {
  for (const raw of [undefined, null, 'garbage']) assert.deepEqual(N(raw), S.DEFAULTS);
});

test('defaults: 75% transparency, chat box layout, text shadow on', () => {
  assert.equal(S.DEFAULTS.opacity, 0.25); // shown as 75% transparency
  assert.equal(S.DEFAULTS.layout, 'chatbox');
  assert.equal(S.DEFAULTS.textShadow, true);
});

test('opacity is clamped to 0..1 and non-numbers fall back to the default', () => {
  assert.equal(N({ opacity: 0 }).opacity, 0);
  assert.equal(N({ opacity: -1 }).opacity, 0);
  assert.equal(N({ opacity: 3 }).opacity, 1);
  assert.equal(N({ opacity: NaN }).opacity, 0.25);
  assert.equal(N({ opacity: '0.7' }).opacity, 0.25);
});

test('layout accepts only known modes', () => {
  for (const l of S.LAYOUTS) assert.equal(N({ layout: l }).layout, l);
  assert.deepEqual(S.LAYOUTS, ['minimal', 'chatbox', 'full']);
  assert.equal(N({ layout: 'huge' }).layout, 'chatbox');
});

test('textShadow keeps booleans, anything else falls back to the default', () => {
  assert.equal(N({ textShadow: false }).textShadow, false);
  assert.equal(N({ textShadow: true }).textShadow, true);
  assert.equal(N({ textShadow: 1 }).textShadow, true);
});

test('valid fractional rect is kept', () => {
  const rect = { x: 0.5, y: 0.1, w: 0.2, h: 0.7 };
  assert.deepEqual(N({ rect }).rect, rect);
});

test('out-of-range or empty rect is dropped', () => {
  assert.equal(N({ rect: { x: 1.5, y: 0, w: 0.2, h: 0.5 } }).rect, null);
  assert.equal(N({ rect: { x: 0, y: 0, w: 0, h: 0.5 } }).rect, null);
});

test('wasFloating: new installs float, a saved dock choice is kept', () => {
  assert.equal(S.DEFAULTS.wasFloating, true);
  assert.equal(N({ wasFloating: false }).wasFloating, false);
  assert.equal(N({ wasFloating: 'yes' }).wasFloating, true);
});

test('fontSize and spacing are rounded, clamped to their ranges, and default otherwise', () => {
  assert.equal(S.DEFAULTS.fontSize, 13);
  assert.equal(S.DEFAULTS.spacing, 4);
  assert.equal(N({ fontSize: 15.6 }).fontSize, 16);
  assert.equal(N({ fontSize: 2 }).fontSize, S.RANGES.fontSize.min);
  assert.equal(N({ fontSize: 99 }).fontSize, S.RANGES.fontSize.max);
  assert.equal(N({ fontSize: '14' }).fontSize, 13);
  assert.equal(N({ spacing: -3 }).spacing, 0);
  assert.equal(N({ spacing: 40 }).spacing, S.RANGES.spacing.max);
  assert.equal(N({ spacing: NaN }).spacing, 4);
});

test('autoHideInput is off by default and only true when stored as true', () => {
  assert.equal(S.DEFAULTS.autoHideInput, false);
  assert.equal(N({ autoHideInput: true }).autoHideInput, true);
  assert.equal(N({ autoHideInput: 'yes' }).autoHideInput, false);
});
