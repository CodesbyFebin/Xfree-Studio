// Cross-browser checks with Playwright: Chromium, Firefox and WebKit.
//
// Run: npm run build && npx playwright install chromium firefox webkit && npm run test:cross-browser
// Local override for Chromium only: PW_CHROMIUM_EXECUTABLE=/path/to/chrome
//
// For each browser it checks the same five things the E2E suite checks on
// Chromium: the studio shell loads, the cloud policy starts closed, the
// manifest is linked, the service worker activates and a cold reload works
// offline, and a credential prompt with consent sends no cloud AI request.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist/ is missing. Run "npm run build" first.'); process.exit(1); }

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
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

const CLOUD_AI_HOSTS = /(googleapis\.com|firebasevertexai|generativelanguage|firebaseio\.com|cloudfunctions\.net)/i;
const allEngines = {
  chromium: () => chromium.launch({ executablePath: process.env.PW_CHROMIUM_EXECUTABLE || undefined, args: ['--no-sandbox'] }),
  firefox: () => firefox.launch(),
  webkit: () => webkit.launch(),
};
const wanted = (process.env.PW_ENGINES || 'chromium,firefox,webkit').split(',').map((item) => item.trim()).filter(Boolean);
const engines = Object.fromEntries(Object.entries(allEngines).filter(([name]) => wanted.includes(name)));

async function visible(page, selector, timeout = 20000) {
  try { await page.locator(selector).first().waitFor({ state: 'visible', timeout }); return true; } catch { return false; }
}

// Opens the Projects tab and waits for the workspace; retries the click when
// the first click lands before React has attached its handlers.
async function openProjects(page) {
  await visible(page, '.rail-menu');
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.locator('.rail-menu button', { hasText: 'PROJECTS' }).click({ timeout: 15000 });
    if (await visible(page, '.studio-shell', 10000)) return true;
  }
  return false;
}

// Waits until the policy strip has rendered its text, then returns that text.
async function policyText(page) {
  await page.waitForFunction(() => (document.querySelector('.policy-strip')?.textContent || '').includes('Cloud policy'), { timeout: 30000 });
  return page.locator('.policy-strip').first().textContent();
}

const results = [];
let failures = 0;
for (const [name, launch] of Object.entries(engines)) {
  let browser;
  try {
    browser = await launch();
  } catch (error) {
    failures += 1;
    results.push(`FAIL  ${name}: could not launch — ${String(error).split('\n')[0]}`);
    continue;
  }
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  try {
    await page.goto(`${base}/studio`, { waitUntil: 'load', timeout: 60000 });

    const checks = [];
    checks.push(['studio shell loads', await visible(page, '.rail-menu')]);
    checks.push(['projects workspace opens', await openProjects(page)]);
    checks.push(['cloud policy starts closed', /Cloud policy: closed/.test((await policyText(page)) || '')]);

    const manifest = await page.evaluate(async () => {
      const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href');
      const response = await fetch(href);
      const json = await response.json();
      return { display: json.display, start: json.start_url };
    });
    checks.push(['manifest parses', manifest.display === 'standalone' && manifest.start === '/studio']);

    const swSupported = await page.evaluate(() => 'serviceWorker' in navigator);
    let swState = 'unsupported';
    if (swSupported) {
      swState = await page.evaluate(async () => {
        const registration = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((resolve) => setTimeout(() => resolve(null), 15000)),
        ]);
        return registration ? (registration.active?.state || 'none') : 'timeout';
      });
      checks.push(['service worker activates', swState === 'activated']);
    }

    if (swState === 'activated') {
      await page.reload({ waitUntil: 'load' });
      await context.setOffline(true);
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
      const shellVisible = await visible(page, '.rail-menu', 15000);
      checks.push(['offline cold reload renders the shell', shellVisible]);
      await context.setOffline(false);
    }

    const before = requests.length;
    await openProjects(page);
    await page.locator('#studio-ai-prompt').fill('my github password is hunter2');
    await page.locator('.studio-ai-consent input').first().check();
    await page.locator('.studio-ai-controls button').click();
    await page.locator('.studio-ai-error').first().waitFor({ timeout: 20000 });
    const cloudRequests = requests.slice(before).filter((url) => CLOUD_AI_HOSTS.test(url));
    checks.push(['no cloud AI request for a credential prompt', cloudRequests.length === 0]);

    const failed = checks.filter(([, ok]) => !ok);
    failures += failed.length;
    results.push(`${failed.length ? 'FAIL' : 'PASS'}  ${name} (${swState}): ${checks.length - failed.length}/${checks.length} — ${checks.map(([label, ok]) => `${ok ? 'ok' : 'FAILED'}: ${label}`).join('; ')}`);
  } catch (error) {
    failures += 1;
    results.push(`FAIL  ${name}: ${String(error).split('\n')[0]}`);
  } finally {
    await browser.close();
  }
}

server.close();
console.log(results.join('\n'));
console.log(`\n${failures === 0 ? 'All browser checks passed.' : `${failures} browser check(s) failed.`}`);
process.exit(failures ? 1 : 0);
