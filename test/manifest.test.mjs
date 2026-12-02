import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildManifest } from '../scripts/manifest.mjs';

const base = JSON.parse(readFileSync(new URL('../src/manifest.json', import.meta.url)));
const snapshot = structuredClone(base);

test('firefox build adds the fixed gecko id', () => {
  assert.deepEqual(buildManifest(base, 'firefox').browser_specific_settings, {
    gecko: {
      id: '{f7e6e6a3-c308-4bed-9330-87c74060289a}',
      strict_min_version: '115.0',
      data_collection_permissions: { required: ['none'] },
    },
  });
});

test('chrome build has no browser_specific_settings', () => {
  assert.equal('browser_specific_settings' in buildManifest(base, 'chrome'), false);
});

test('both builds keep version and request only storage, no hosts, no background', () => {
  for (const target of ['chrome', 'firefox']) {
    const m = buildManifest(base, target);
    assert.equal(m.version, base.version);
    assert.deepEqual(m.permissions, ['storage']);
    assert.equal('host_permissions' in m, false);
    assert.equal('background' in m, false);
  }
});

test('buildManifest does not mutate its input', () => {
  buildManifest(base, 'firefox');
  buildManifest(base, 'chrome');
  assert.deepEqual(base, snapshot);
});
