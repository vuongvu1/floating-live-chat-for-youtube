import { test } from 'node:test';
import assert from 'node:assert/strict';
await import('../src/settings.js');
const S = globalThis.YFCSettings;
const N = S.normalizeSettings;

test('garbage input yields defaults', () => {
  for (const raw of [undefined, null, 'garbage']) assert.deepEqual(N(raw), S.DEFAULTS);
});

test('opacity is clamped to 0.2..1 and non-numbers fall back to 1', () => {
  assert.equal(N({ opacity: 0.05 }).opacity, 0.2);
  assert.equal(N({ opacity: 3 }).opacity, 1);
  assert.equal(N({ opacity: NaN }).opacity, 1);
  assert.equal(N({ opacity: '0.5' }).opacity, 1);
});

test('valid fractional rect is kept', () => {
  const rect = { x: 0.5, y: 0.1, w: 0.2, h: 0.7 };
  assert.deepEqual(N({ rect }).rect, rect);
});

test('out-of-range or empty rect is dropped', () => {
  assert.equal(N({ rect: { x: 1.5, y: 0, w: 0.2, h: 0.5 } }).rect, null);
  assert.equal(N({ rect: { x: 0, y: 0, w: 0, h: 0.5 } }).rect, null);
});

test('wasFloating only accepts true booleans', () => {
  assert.equal(N({ wasFloating: 'yes' }).wasFloating, false);
  assert.equal(N({ wasFloating: true }).wasFloating, true);
});
