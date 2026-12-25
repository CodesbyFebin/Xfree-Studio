// Post-build step: turn the service-worker template that Vite copies out of
// public/sw.js into the real dist/sw.js.
//
// It fills in the two placeholders:
//   __XFREE_PRECACHE__  the list of built files the app shell needs offline
//   __XFREE_BUILD_ID__  a hash of every file in dist
//
// The build id is the cache version. Any change to any built file produces a
// new id, so the next deploy activates a new cache and the activate handler
// deletes the old one. Run after prerender-seo.mjs so the prerendered HTML
// pages are part of the precache list.

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const PRECACHE_PLACEHOLDER = '__XFREE_PRECACHE__';
export const BUILD_ID_PLACEHOLDER = '__XFREE_BUILD_ID__';

/** Files the app shell needs to open offline. Large media is left to the runtime cache. */
export function isPrecacheFile(relativePath) {
  const file = relativePath.split(path.sep).join('/');
  if (file === 'sw.js') return false;
  // ONNX Runtime WASM (up to 40 MB) is cached on first use by the runtime
  // cache instead of being downloaded for every visitor at install time.
  if (file.endsWith('.wasm')) return false;
  if (file.startsWith('ort/')) return false;
  if (file.endsWith('.html')) return true;
  if (file.startsWith('assets/')) return true;
  if (file.startsWith('icons/')) return true;
  return file === 'manifest.webmanifest';
}

/** Map a built file path to the URL the browser requests for it. */
export function toPrecacheUrl(relativePath) {
  const file = relativePath.split(path.sep).join('/');
  if (file === 'index.html') return '/';
  if (file.endsWith('/index.html')) return `/${file.slice(0, -'index.html'.length - 1)}`;
  return `/${file}`;
}

export function precacheUrlsFor(files) {
  const urls = new Set(['/', '/index.html']);
  for (const file of files) {
    if (isPrecacheFile(file)) urls.add(toPrecacheUrl(file));
  }
  return [...urls].sort();
}

export function computeBuildId(fileEntries) {
  const hash = crypto.createHash('sha256');
  for (const { relativePath, contents } of [...fileEntries].sort((a, b) => a.relativePath.localeCompare(b.relativePath))) {
    hash.update(relativePath);
    hash.update('\0');
    hash.update(contents);
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 12);
}

export function renderServiceWorker(template, { buildId, precacheUrls }) {
  if (!template.includes(PRECACHE_PLACEHOLDER)) throw new Error(`Service worker template is missing ${PRECACHE_PLACEHOLDER}`);
  if (!template.includes(BUILD_ID_PLACEHOLDER)) throw new Error(`Service worker template is missing ${BUILD_ID_PLACEHOLDER}`);
  return template
    .replace(BUILD_ID_PLACEHOLDER, buildId)
    .replace(PRECACHE_PLACEHOLDER, JSON.stringify(precacheUrls, null, 2));
}

async function walk(dir, base = dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full, base)));
    else files.push(path.relative(base, full));
  }
  return files;
}

async function main() {
  const root = process.cwd();
  const dist = path.join(root, 'dist');
  const swPath = path.join(dist, 'sw.js');
  const template = await fs.readFile(swPath, 'utf8');
  const relativePaths = (await walk(dist)).sort();
  const fileEntries = await Promise.all(
    relativePaths.map(async (relativePath) => ({ relativePath, contents: await fs.readFile(path.join(dist, relativePath)) })),
  );
  const buildId = computeBuildId(fileEntries);
  const precacheUrls = precacheUrlsFor(relativePaths);
  const output = renderServiceWorker(template, { buildId, precacheUrls });
  await fs.writeFile(swPath, output);
  console.log(`Service worker built: cache xfree-studio-shell-${buildId}, ${precacheUrls.length} precached URLs.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  await main();
}
