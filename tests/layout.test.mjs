/**
 * Offline production-layout smoke test. Build exactly the artifact Pages serves,
 * resolve runtime imports/assets and check that the current app—not the legacy
 * interface—is the only public entry point.
 */
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
execFileSync(process.execPath, [path.join(root, 'scripts/build.mjs')], { stdio: 'inherit' });
const dist = path.join(root, 'dist');
const read = name => readFileSync(path.join(dist, name), 'utf8');
const localPath = (base, url) => path.resolve(base, url.split(/[?#]/)[0]);
function check(base, url) {
  const resolved = localPath(base, url);
  assert.ok(resolved.startsWith(dist + path.sep), 'Asset outside build: ' + url);
  assert.ok(existsSync(resolved), 'Missing production asset: ' + url);
}
function walk(folder) {
  return readdirSync(folder).flatMap(name => {
    const p = path.join(folder, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

for (const page of ['index.html', 'inventory.html']) {
  const html = read(page);
  for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (!/^(https?:|#)/.test(url)) check(dist, url);
  }
  assert.doesNotMatch(html, /legacy\//);
}
const html = read('inventory.html');
const ui = read('src/arsenal/inventory-ui.mjs');
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
for (const [, id] of ui.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.has(id), 'Missing HTML control: ' + id);

for (const file of walk(path.join(dist, 'src')).filter(p => p.endsWith('.mjs'))) {
  execFileSync(process.execPath, ['--check', file]);
  const source = readFileSync(file, 'utf8');
  for (const [, url] of source.matchAll(/from\s*['"](\.[^'"]+)['"]/g)) check(path.dirname(file), url);
  // fetch() is resolved relative to the inventory document, not the module.
  for (const [, url] of source.matchAll(/fetch\(['"](\.[^'"]+)['"]/g)) check(dist, url);
}

const owned = JSON.parse(read('data/owned-index.json'));
const shiny = JSON.parse(read('data/shiny-index.json'));
const catalog = JSON.parse(read('data/data.json'));
assert.equal(owned.version, shiny.version);
assert.equal(catalog.availabilitySchema, 2);
assert.ok(shiny.ids.length > 0);
assert.equal(shiny.ids.length, new Set(shiny.ids).size);
assert.ok(shiny.ids.every(id => owned.weapons[id]));
for (const name of ['legacy', 'tests', 'scripts', 'docs', '.github', 'package.json']) assert.ok(!existsSync(path.join(dist, name)));
assert.ok(existsSync(path.join(dist, '.nojekyll')));
assert.match(read('src/home.mjs'), /inventory\.html/);
assert.match(read('src/account/bungie-account.mjs'), /Make-Your-Roll\/inventory\.html/);
console.log('PASS: built HTML, local asset/import paths, DOM IDs, data integrity, stable OAuth route, and production-only artifact.');
