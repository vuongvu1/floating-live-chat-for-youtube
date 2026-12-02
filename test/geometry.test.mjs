import { test } from 'node:test';
import assert from 'node:assert/strict';
await import('../src/geometry.js');
const G = globalThis.YFCGeometry;

test('defaultRect sits right, 360 wide, 70% tall, centered', () => {
  assert.deepEqual(G.defaultRect(1920, 1080), { x: 1536, y: 162, w: 360, h: 756 });
});

test('clampRect pulls an off-screen rect back inside', () => {
  assert.deepEqual(G.clampRect({ x: 1800, y: -50, w: 360, h: 600 }, 1920, 1080), { x: 1560, y: 0, w: 360, h: 600 });
});

test('clampRect enforces minimum size', () => {
  const r = G.clampRect({ x: 0, y: 0, w: 100, h: 100 }, 1920, 1080);
  assert.equal(r.w, 280);
  assert.equal(r.h, 240);
});

test('clampRect never exceeds the viewport', () => {
  assert.deepEqual(G.clampRect({ x: 0, y: 0, w: 2000, h: 2000 }, 1280, 720), { x: 0, y: 0, w: 1280, h: 720 });
});

test('fractions saved on a big screen restore inside a small screen', () => {
  const r = G.fromFractions(G.toFractions({ x: 2100, y: 100, w: 400, h: 1200 }, 2560, 1440), 1280, 720);
  assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1280 && r.y + r.h <= 720, JSON.stringify(r));
  assert.ok(r.w >= 280);
});

const start = { x: 1000, y: 100, w: 360, h: 600 };

test('resizeRect west edge stops at min width with right edge fixed', () => {
  assert.deepEqual(G.resizeRect(start, 'w', 500, 0), { x: 1080, y: 100, w: 280, h: 600 });
});

test('resizeRect south-east corner grows both dimensions', () => {
  assert.deepEqual(G.resizeRect(start, 'se', 40, 50), { x: 1000, y: 100, w: 400, h: 650 });
});

test('resizeRect north edge moves top up', () => {
  assert.deepEqual(G.resizeRect(start, 'n', 0, -20), { x: 1000, y: 80, w: 360, h: 620 });
});
