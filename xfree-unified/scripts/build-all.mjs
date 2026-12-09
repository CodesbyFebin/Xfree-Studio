#!/usr/bin/env node
/**
 * Reproducible unified build for xfree.in.
 *
 *   node scripts/build-all.mjs
 *
 * Builds the marketing site and the Studio, merges them into one deploy tree,
 * regenerates the sitemap with content-hash lastmod, writes the discovery files,
 * and audits the result. Exits non-zero on any failed gate, so a broken merge
 * cannot be deployed.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const MKT = path.join(root, 'www-marketing');
const APP = path.join(root, 'app');
const DIST = path.join(MKT, 'dist');
const SITE = 'https://xfree.in';
const HASHES = path.join(root, '.content-hashes.json');
const today = new Date().toISOString().slice(0, 10);

const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
const sha = (s) => createHash('sha256').update(s.replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 16);

async function walk(dir, out = []) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

const gate = [];
const fail = (name, detail) => { gate.push(`FAIL ${name}: ${detail}`); };
const pass = (name, detail = '') => { gate.push(`ok   ${name}${detail ? ': ' + detail : ''}`); };

// 1. build both applications
for (const [dir, label] of [[MKT, 'marketing'], [APP, 'studio']]) {
  {
    console.log(`installing ${label} dependencies…`);
    run('npm', ['ci', '--no-audit', '--no-fund'], dir);
  }
  console.log(`building ${label}…`);
  run('npm', ['run', 'build'], dir);
}

// 2. merge the Studio into /studio/
const studioOut = path.join(DIST, 'studio');
await fs.rm(studioOut, { recursive: true, force: true });
await fs.cp(path.join(APP, 'dist'), studioOut, { recursive: true });
for (const stray of ['sitemap.xml', 'robots.txt', 'llms.txt']) {
  await fs.rm(path.join(studioOut, stray), { force: true });
}

run(process.execPath, [path.join(root, 'scripts/check-studio-assets.mjs'), DIST], root);

// 3. content-hash lastmod: only pages whose text changed get a new date
const previous = JSON.parse(await fs.readFile(HASHES, 'utf8').catch(() => '{}'));
const pages = (await walk(DIST)).filter((f) => f.endsWith('index.html') && !f.includes('/studio/'));
const next = {};
const entries = [];
let changed = 0;

for (const file of pages.sort()) {
  const source = await fs.readFile(file, 'utf8');
  const html = source.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g,
    (_, open, json, close) => open + JSON.stringify(JSON.parse(json, (key, value) => {
      if (value?.['@type'] === 'Organization' || value?.['@id']?.endsWith('#organization')) return undefined;
      return Array.isArray(value) ? value.filter((item) => item !== undefined) : value;
    })).replaceAll('<', '\\u003c') + close);
  if (html !== source) await fs.writeFile(file, html);
  const route = '/' + path.relative(DIST, file).replace(/\\/g, '/').replace(/index\.html$/, '');
  const body = html.slice(html.indexOf('<body'));
  const hash = sha(html.match(/<title>([^<]*)<\/title>/)?.[1] + ' ' + body);
  next[route] = hash;
  const lastmod = previous[route] === hash ? (previous.__dates?.[route] ?? today) : today;
  if (previous[route] !== hash) changed += 1;
  entries.push({ route, hash, lastmod });
  next.__dates = { ...(next.__dates ?? {}), [route]: lastmod };
}

const indexable = [];
for (const e of entries) {
  const html = await fs.readFile(path.join(DIST, e.route, 'index.html'), 'utf8');
  if (html.includes('name="robots" content="noindex')) continue;
  indexable.push(e);
}

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...indexable.map((e) => `  <url><loc>${SITE}${e.route === '/' ? '/' : e.route}</loc><lastmod>${e.lastmod}</lastmod></url>`),
  '</urlset>', '',
].join('\n');
await fs.writeFile(path.join(DIST, 'sitemap.xml'), sitemap);

// 4. robots + Content-Signal
await fs.writeFile(path.join(DIST, 'robots.txt'),
`User-agent: *
Content-Signal: search=yes, ai-train=no
Allow: /

Sitemap: ${SITE}/sitemap.xml
`);

// 5. discovery files, generated from the same registry
const studioPages = (await walk(studioOut)).filter((f) => f.endsWith('index.html')).length;
await fs.writeFile(path.join(DIST, 'llms.txt'),
`# XFree Studio

> A browser workspace that turns a rough idea into a buildable first step: a written
> brief, an editable starter, and a visible record of whether inference ran on the
> device or in the cloud.

## Product

${indexable.filter((e) => e.route.startsWith('/docs/')).slice(0, 12).map((e) => `- ${SITE}${e.route}`).join('\n')}

## Application

- [Studio](${SITE}/studio/) — noindex; a tool, not a page
- [Source](https://github.com/CodesbyFebin/Xfree-Studio)

## Notes

- ${indexable.length} indexable pages; ${studioPages} application pages excluded from indexing.
- Cloud inference requires per-prompt consent; local mode sends nothing.
`);

await fs.writeFile(path.join(DIST, 'content-index.json'), JSON.stringify({
  site: SITE,
  generated: today,
  counts: { indexable: indexable.length, excluded: pages.length - indexable.length, studio: studioPages },
  pages: indexable.map((e) => ({ url: `${SITE}${e.route}`, lastmod: e.lastmod, hash: e.hash })),
}, null, 2) + '\n');

await fs.mkdir(path.join(DIST, '.well-known'), { recursive: true });
await fs.rm(path.join(DIST, '.well-known/security.txt'), { force: true }); // Await verified disclosure contact.

// 6. gates
const sitemapUrls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
if (new Set(sitemapUrls).size !== 106 || sitemapUrls.length !== 106 || pages.length !== 207 || studioPages !== 20) fail('inventory', 'expected 106 indexable, 207 marketing, 20 Studio');
let missingCount = 0;
for (const u of sitemapUrls) {
  const p = path.join(DIST, u.replace(SITE, '').replace(/\/$/, ''), 'index.html');
  if (!(await fs.stat(p).catch(() => null))) missingCount += 1;
}
missingCount === 0 ? pass('sitemap parity', `${sitemapUrls.length} URLs`) : fail('sitemap parity', `${missingCount} missing`);

const allHtml = (await walk(DIST)).filter((f) => f.endsWith('index.html'));
let escapes = 0;
for (const f of allHtml.filter((f) => f.includes('/studio/'))) {
  const html = await fs.readFile(f, 'utf8');
  for (const m of html.matchAll(/href="(\/[^"]*)"/g)) {
    if (!m[1].startsWith('/studio') && !m[1].startsWith('/assets') && !m[1].startsWith('/xfree_')) escapes += 1;
  }
}
escapes === 0 ? pass('studio links stay in /studio') : fail('studio links', `${escapes} escaping`);

let canonicalBad = 0;
for (const f of allHtml) {
  const html = await fs.readFile(f, 'utf8');
  const c = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
  const expected = SITE + '/' + path.relative(DIST, f).replace(/index\.html$/, '');
  if (c !== expected) canonicalBad += 1;
}
canonicalBad === 0 ? pass('canonical host', SITE) : fail('canonical host', `${canonicalBad} pages`);

(await fs.stat(path.join(DIST, '404.html')).catch(() => null)) ? pass('404 page present') : fail('404 page', 'missing');
sitemap.includes('<lastmod>') ? pass('sitemap lastmod', `${changed} page(s) changed this build`) : fail('sitemap lastmod', 'absent');

if (!gate.some((g) => g.startsWith('FAIL'))) {
  await fs.writeFile(HASHES + '.tmp', JSON.stringify(next, null, 2) + '\n');
  await fs.rename(HASHES + '.tmp', HASHES);
}

console.log('\n' + gate.join('\n'));
console.log(`\n${gate.some((g) => g.startsWith('FAIL')) ? 'BUILD FAILED' : 'BUILD OK'} — ${indexable.length} indexable, ${pages.length - indexable.length} excluded, ${studioPages} studio pages`);
process.exit(gate.some((g) => g.startsWith('FAIL')) ? 1 : 0);
