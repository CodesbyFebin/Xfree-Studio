// Browser end-to-end checks for the built app (frontend/dist).
//
// Run: npm run build && npm run test:e2e
// Uses a local Chrome/Chromium through puppeteer-core. Set CHROME_PATH to
// point at a specific browser binary.
//
// What it checks:
//   1. the service worker activates and precaches a versioned shell cache
//   2. a cold reload of /studio works offline (app shell + offline banner)
//   3. a new build id shows the update banner and swaps the cache
//   4. the Remote Config cloud policy starts closed when no policy is confirmed
//   5. a prompt containing a credential, with cloud consent on, produces no
//      network request to any cloud AI host
//
// Check 5 proves "no request left the browser" in this build (no Firebase
// config, fail-closed policy). The routing decision itself is unit-tested in
// tests/privacy-routing.test.ts.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

if (!fs.existsSync(path.join(dist, 'sw.js'))) {
  console.error('dist/ is missing. Run "npm run build" first.');
  process.exit(1);
}

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/local/bin/chromium',
].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!executablePath) {
  console.error('No Chrome/Chromium binary found. Set CHROME_PATH.');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.txt': 'text/plain', '.xml': 'application/xml',
};
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  let file = path.join(dist, decodeURIComponent(url.pathname));
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) file = path.join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS  ${name}`);
  } catch (error) {
    results.push({ name, ok: false });
    console.log(`FAIL  ${name}\n      ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function openStudio(page) {
  // The workspace lives in the Projects tab of the Studio shell.
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('.rail-menu button')].find((element) => element.textContent?.trim() === 'PROJECTS');
    if (button instanceof HTMLElement) button.click();
  });
  await page.waitForSelector('.studio-shell', { timeout: 20000 });
}

const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const swPath = path.join(dist, 'sw.js');
const originalSw = fs.readFileSync(swPath, 'utf8');
const CLOUD_AI_HOSTS = /(googleapis\.com|firebasevertexai|generativelanguage|firebaseio\.com|cloudfunctions\.net)/i;

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const requestedUrls = [];
  page.on('request', (request) => requestedUrls.push(request.url()));
  await page.goto(`${base}/studio`, { waitUntil: 'networkidle2', timeout: 60000 });
  await openStudio(page);

  await check('service worker activates and precaches a versioned shell cache', async () => {
    const state = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      let entries = 0;
      for (const key of keys) entries += (await (await caches.open(key)).keys()).length;
      return { active: registration.active?.state, keys, entries };
    });
    if (state.active !== 'activated') throw new Error(`worker state ${state.active}`);
    if (!state.keys.some((key) => /^xfree-studio-shell-[0-9a-f]{12}$/.test(key))) throw new Error(`unexpected caches ${state.keys.join(',')}`);
    if (state.entries < 30) throw new Error(`only ${state.entries} precached entries`);
  });

  await check('cloud policy starts closed without a confirmed Remote Config fetch', async () => {
    const text = await page.$eval('.policy-strip', (element) => element.textContent || '');
    if (!/Cloud policy: closed/.test(text)) throw new Error(`policy strip said: ${text}`);
    const retry = await page.$('.policy-strip button');
    if (!retry) throw new Error('retry-policy control is missing');
  });

  await check('a credential prompt with cloud consent sends no request to a cloud AI host', async () => {
    const before = requestedUrls.length;
    await page.type('#studio-ai-prompt', 'my github password is hunter2');
    const consent = await page.$('.studio-ai-consent input');
    if (!consent) throw new Error('cloud consent checkbox not found');
    await consent.click();
    const mode = await page.$('.studio-ai-controls select');
    if (!mode) throw new Error('inference mode select not found');
    await mode.select('Hybrid');
    await page.click('.studio-ai-controls button');
    await page.waitForSelector('.studio-ai-error', { timeout: 20000 });
    const trace = await page.$('.studio-ai-trace');
    if (trace) throw new Error('a routing trace was shown, so a model response was produced');
    const cloudRequests = requestedUrls.slice(before).filter((url) => CLOUD_AI_HOSTS.test(url));
    if (cloudRequests.length) throw new Error(`unexpected cloud request: ${cloudRequests.join(', ')}`);
  });

  await check('a cold reload of /studio works offline', async () => {
    await page.setOfflineMode(true);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
    await openStudio(page);
    const banner = await page.$('.pwa-offline');
    if (!banner) throw new Error('offline banner not shown');
    await page.setOfflineMode(false);
  });

  await check('a new build id shows the update banner and swaps the cache', async () => {
    const before = await page.evaluate(() => caches.keys());
    fs.writeFileSync(swPath, originalSw.replace(/const BUILD_ID = '[0-9a-f]{12}';/, "const BUILD_ID = 'feedfacecafe';"));
    await page.reload({ waitUntil: 'networkidle2', timeout: 30000 });
    await page.waitForSelector('.pwa-update', { timeout: 20000 });
    const reloaded = page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }).catch(() => null);
    await page.click('.pwa-update button');
    await reloaded;
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const after = await page.evaluate(() => caches.keys());
    if (after.includes('xfree-studio-shell-feedfacecafe') === false) throw new Error(`new cache missing: ${after.join(',')}`);
    if (after.some((key) => before.includes(key))) throw new Error(`old cache still present: ${after.join(',')}`);
  });

  await check('the manifest is linked and parses', async () => {
    const manifest = await page.evaluate(async () => {
      const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href');
      const response = await fetch(href);
      const json = await response.json();
      return { href, display: json.display, icons: json.icons?.length ?? 0, start: json.start_url };
    });
    if (manifest.display !== 'standalone' || manifest.icons < 3 || manifest.start !== '/studio') throw new Error(JSON.stringify(manifest));
  });
} finally {
  fs.writeFileSync(swPath, originalSw);
  await browser.close();
  server.close();
}

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} E2E checks passed.`);
process.exit(failed.length ? 1 : 0);
