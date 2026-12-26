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
//   6. a signed agent receipt verifies in Web Crypto and tampering is detected
//   7. the encrypted vault encrypts and restores projects without storing the passphrase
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
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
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

async function clickButtonByText(page, text) {
  const clicked = await page.evaluate((needle) => {
    const button = [...document.querySelectorAll('button')].find((element) => (element.textContent || '').includes(needle) && !element.disabled);
    if (button instanceof HTMLElement) { button.click(); return true; }
    return false;
  }, text);
  if (!clicked) throw new Error(`no enabled button containing "${text}"`);
}

async function waitForText(page, selector, pattern, timeout = 20000) {
  await page.waitForFunction(
    (sel, source) => new RegExp(source).test(document.querySelector(sel)?.textContent || ''),
    { timeout },
    selector, pattern,
  );
}

async function openStudio(page) {
  // The workspace lives in the Projects tab of the Studio shell. Retry the
  // click: it can land before React has attached its handlers.
  await page.waitForSelector('.rail-menu', { timeout: 20000 });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('.rail-menu button')].find((element) => element.textContent?.trim() === 'PROJECTS');
      if (button instanceof HTMLElement) button.click();
    });
    try {
      await page.waitForSelector('.studio-shell', { timeout: 10000 });
      return;
    } catch { /* try again */ }
  }
  throw new Error('workspace did not open after three clicks');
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

  await check('a signed agent receipt verifies in the browser and tampering is detected', async () => {
    const trustPage = await browser.newPage();
    await trustPage.setViewport({ width: 1280, height: 900 });
    await trustPage.goto(`${base}/studio`, { waitUntil: 'networkidle2', timeout: 60000 });
    await trustPage.evaluate(() => {
      const button = [...document.querySelectorAll('.rail-menu button')].find((element) => element.textContent?.trim() === 'KNOW YOUR AGENT');
      if (button instanceof HTMLElement) button.click();
    });
    await trustPage.waitForSelector('.trust-gate', { timeout: 20000 });
    await trustPage.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.includes('Issue signed receipt') && !b.disabled), { timeout: 20000 });
    await clickButtonByText(trustPage, 'Issue signed receipt');
    await trustPage.waitForSelector('.trust-receipt-json', { timeout: 15000 });
    await clickButtonByText(trustPage, 'Verify receipt');
    await waitForText(trustPage, '.trust-receipt-result', 'VALID');
    const checks = await trustPage.$eval('.trust-receipt-result', (element) => element.textContent || '');
    for (const name of ['schema', 'signature', 'issuer', 'policy', 'expiry', 'replay']) {
      if (!checks.includes(name)) throw new Error(`receipt check "${name}" missing from the result`);
    }
    await clickButtonByText(trustPage, 'Tamper & re-verify');
    await waitForText(trustPage, '.trust-receipt-result', 'INVALID');
    const tampered = await trustPage.$eval('.trust-receipt-result', (element) => element.textContent || '');
    if (!/FAIL\s*signature/i.test(tampered)) throw new Error('tampering was not reported as a signature failure');
    await trustPage.close();
  });

  await check('the encrypted vault encrypts and restores saved projects in the browser', async () => {
    const vaultPage = await browser.newPage();
    await vaultPage.setViewport({ width: 1280, height: 900 });
    await vaultPage.goto(`${base}/studio`, { waitUntil: 'networkidle2', timeout: 60000 });
    await openStudio(vaultPage);
    await clickButtonByText(vaultPage, 'Local template');
    await clickButtonByText(vaultPage, 'Save');
    await vaultPage.evaluate(() => { document.querySelector('.vault-panel summary')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await vaultPage.waitForSelector('.vault-panel input[aria-label="Vault passphrase"]', { timeout: 10000 });
    await vaultPage.type('.vault-panel input[aria-label="Vault passphrase"]', 'browser vault passphrase');
    await clickButtonByText(vaultPage, 'Encrypt saved projects');
    await waitForText(vaultPage, '.vault-message', 'Encrypted');
    const stored = await vaultPage.evaluate(() => localStorage.getItem('xfree-studio:vault:v1') || '');
    if (!stored.includes('xfree-vault/v1')) throw new Error('vault envelope was not stored');
    if (stored.includes('browser vault passphrase')) throw new Error('the passphrase was stored in localStorage');
    // The passphrase field is cleared after encrypting, so type it again to unlock.
    await vaultPage.type('.vault-panel input[aria-label="Vault passphrase"]', 'browser vault passphrase');
    await clickButtonByText(vaultPage, 'Unlock & restore');
    await waitForText(vaultPage, '.vault-message', 'Vault decrypted');
    await clickButtonByText(vaultPage, 'Delete vault');
    await vaultPage.close();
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
