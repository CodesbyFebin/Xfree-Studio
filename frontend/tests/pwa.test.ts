import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  BUILD_ID_PLACEHOLDER,
  PRECACHE_PLACEHOLDER,
  computeBuildId,
  isPrecacheFile,
  precacheUrlsFor,
  renderServiceWorker,
  toPrecacheUrl,
} from '../scripts/build-sw.mjs';

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(frontendDir, 'public');

test('manifest declares an installable standalone app with existing icons', async () => {
  const manifest = JSON.parse(await readFile(path.join(publicDir, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.short_name, 'XFree Studio');
  assert.equal(manifest.start_url, '/studio');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  assert.ok(sizes.includes('192x192'));
  assert.ok(sizes.includes('512x512'));
  assert.ok(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable'));
  for (const icon of manifest.icons as { src: string }[]) {
    assert.ok(existsSync(path.join(publicDir, icon.src)), `${icon.src} should exist in public/`);
  }
});

test('index.html links the manifest and an apple touch icon', async () => {
  const html = await readFile(path.join(frontendDir, 'index.html'), 'utf8');
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(html, /<link rel="apple-touch-icon"/);
});

test('service worker template keeps versioned caches and bypasses live APIs', async () => {
  const sw = await readFile(path.join(publicDir, 'sw.js'), 'utf8');
  assert.ok(sw.includes(PRECACHE_PLACEHOLDER), 'precache placeholder is present for the build step');
  assert.ok(sw.includes(BUILD_ID_PLACEHOLDER), 'build id placeholder is present for the build step');
  assert.match(sw, /const CACHE_NAME = `\$\{CACHE_PREFIX\}\$\{BUILD_ID\}`/);
  assert.match(sw, /keys\.filter\(\(key\) => key\.startsWith\(CACHE_PREFIX\) && key !== CACHE_NAME\)/);
  assert.match(sw, /if \(request\.method !== 'GET'\) return;/);
  assert.match(sw, /if \(url\.origin !== self\.location\.origin\) return;/);
  assert.match(sw, /if \(request\.headers\.has\('authorization'\)\) return;/);
  assert.match(sw, /NETWORK_ONLY_PREFIXES = \['\/v1\/', '\/api\/', '\/health'\]/);
  assert.match(sw, /data\.type === 'SKIP_WAITING'/);
  assert.match(sw, /request\.mode === 'navigate'/);
  assert.ok(sw.includes('APP_SHELL_URL'), 'navigation fallback serves the cached app shell');
});

test('precache list covers the app shell but not large media or the worker itself', () => {
  const files = [
    'index.html',
    'studio/index.html',
    'features/hybrid-ai/index.html',
    'assets/index-abc123.js',
    'assets/index-def456.css',
    'icons/icon-192.png',
    'manifest.webmanifest',
    'sw.js',
    'x-logo-cutout.png',
    'sitemap.xml',
    'assets/ort-wasm-simd-threaded.asyncify-X.wasm',
    'ort/ort-wasm-simd-threaded.wasm',
  ];
  const urls = precacheUrlsFor(files);
  for (const expected of ['/', '/index.html', '/studio', '/features/hybrid-ai', '/assets/index-abc123.js', '/assets/index-def456.css', '/icons/icon-192.png', '/manifest.webmanifest']) {
    assert.ok(urls.includes(expected), `${expected} should be precached`);
  }
  for (const excluded of ['/sw.js', '/x-logo-cutout.png', '/sitemap.xml', '/assets/ort-wasm-simd-threaded.asyncify-X.wasm', '/ort/ort-wasm-simd-threaded.wasm']) {
    assert.ok(!urls.includes(excluded), `${excluded} should not be precached`);
  }
  assert.equal(isPrecacheFile('sw.js'), false);
  assert.equal(toPrecacheUrl('index.html'), '/');
  assert.equal(toPrecacheUrl('guides/offline/index.html'), '/guides/offline');
  assert.equal(toPrecacheUrl('assets/index-abc123.js'), '/assets/index-abc123.js');
});

test('build id changes when any built file changes', () => {
  const a = computeBuildId([
    { relativePath: 'index.html', contents: Buffer.from('<html>a</html>') },
    { relativePath: 'assets/index-abc.js', contents: Buffer.from('console.log(1)') },
  ]);
  const same = computeBuildId([
    { relativePath: 'assets/index-abc.js', contents: Buffer.from('console.log(1)') },
    { relativePath: 'index.html', contents: Buffer.from('<html>a</html>') },
  ]);
  const changed = computeBuildId([
    { relativePath: 'index.html', contents: Buffer.from('<html>b</html>') },
    { relativePath: 'assets/index-abc.js', contents: Buffer.from('console.log(1)') },
  ]);
  assert.equal(a, same);
  assert.notEqual(a, changed);
  assert.match(a, /^[0-9a-f]{12}$/);
});

test('renderServiceWorker injects the precache list and build id', async () => {
  const template = await readFile(path.join(publicDir, 'sw.js'), 'utf8');
  const output = renderServiceWorker(template, { buildId: 'abc123def456', precacheUrls: ['/', '/index.html', '/assets/index-abc.js'] });
  assert.ok(!output.includes(PRECACHE_PLACEHOLDER));
  assert.ok(!output.includes(BUILD_ID_PLACEHOLDER));
  assert.ok(output.includes("const BUILD_ID = 'abc123def456';"));
  assert.match(output, /const PRECACHE_URLS = \[\s*"\/",\s*"\/index\.html",\s*"\/assets\/index-abc\.js"\s*\];/);
  assert.throws(() => renderServiceWorker('const x = 1;', { buildId: 'a', precacheUrls: [] }), /missing/);
});

test('built dist/sw.js is injected when a build exists', async (t) => {
  const distSw = path.join(frontendDir, 'dist', 'sw.js');
  if (!existsSync(distSw)) return t.skip('dist/sw.js not built in this checkout');
  const built = await readFile(distSw, 'utf8');
  assert.ok(!built.includes(PRECACHE_PLACEHOLDER));
  assert.ok(!built.includes(BUILD_ID_PLACEHOLDER));
  assert.match(built, /const BUILD_ID = '[0-9a-f]{12}';/);
});
