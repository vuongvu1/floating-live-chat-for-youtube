// Per-browser manifest from the shared src/manifest.json.
const GECKO = { id: '{f7e6e6a3-c308-4bed-9330-87c74060289a}', strict_min_version: '115.0', data_collection_permissions: { required: ['none'] } };

export function buildManifest(base, target) {
  const m = structuredClone(base);
  delete m.browser_specific_settings;
  if (target === 'firefox') m.browser_specific_settings = { gecko: structuredClone(GECKO) };
  else if (target !== 'chrome') throw new Error(`unknown target: ${target}`);
  return m;
}
