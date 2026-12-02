// Builds dist/chrome.zip and dist/firefox.zip (manifest.json at zip root).
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { buildManifest } from './manifest.mjs';

const root = new URL('..', import.meta.url).pathname;
const base = JSON.parse(readFileSync(`${root}src/manifest.json`, 'utf8'));
rmSync(`${root}dist`, { recursive: true, force: true });

for (const target of ['chrome', 'firefox']) {
  const dir = `${root}dist/${target}`;
  mkdirSync(dir, { recursive: true });
  cpSync(`${root}src`, dir, { recursive: true });
  writeFileSync(`${dir}/manifest.json`, JSON.stringify(buildManifest(base, target), null, 2) + '\n');
  execFileSync('zip', ['-qr', '-X', `../${target}.zip`, '.'], { cwd: dir });
  console.log(`dist/${target}.zip (v${base.version})`);
}
