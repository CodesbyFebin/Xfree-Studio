// Accessibility audit with axe-core (WCAG 2.0/2.1/2.2 A + AA rules) against
// the built app in headless Chrome.
//
// Run: npm run build && npm run test:a11y
// Writes a JSON report to e2e/a11y-report.json and exits 1 when any
// serious or critical violation is found. Moderate and minor findings are
// reported but do not fail the run.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import axe from 'axe-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('dist/ is missing. Run "npm run build" first.');
  process.exit(1);
}

const CHROME_CANDIDATES = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/local/bin/chromium'].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!executablePath) { console.error('No Chrome/Chromium binary found. Set CHROME_PATH.'); process.exit(1); }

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

const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const report = [];
let blocking = 0;

async function audit(name, prepare) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${base}/studio`, { waitUntil: 'networkidle2', timeout: 60000 });
  if (prepare) await prepare(page);
  await page.evaluate(axe.source);
  const results = await page.evaluate(async () => {
    const outcome = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
    return outcome.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      nodes: violation.nodes.length,
      targets: violation.nodes.slice(0, 3).map((node) => node.target.join(' ')),
    }));
  });
  const serious = results.filter((violation) => violation.impact === 'serious' || violation.impact === 'critical');
  blocking += serious.length;
  report.push({ page: name, violations: results.length, serious: serious.length, details: results });
  console.log(`${serious.length ? 'FAIL' : 'PASS'}  ${name}: ${results.length} violation(s), ${serious.length} serious/critical`);
  for (const violation of results) console.log(`      [${violation.impact}] ${violation.id} ×${violation.nodes} — ${violation.help} (${violation.targets.join(' | ')})`);
  await page.close();
}

try {
  await audit('landing page', async (page) => {
    await page.goto(`${base}/`, { waitUntil: 'networkidle2', timeout: 60000 });
  });
  await audit('studio · command tab');
  await audit('studio · projects tab', async (page) => {
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('.rail-menu button')].find((element) => element.textContent?.trim() === 'PROJECTS');
      if (button instanceof HTMLElement) button.click();
    });
    await page.waitForSelector('.studio-shell', { timeout: 20000 });
  });
  await audit('studio · know your agent tab', async (page) => {
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('.rail-menu button')].find((element) => element.textContent?.trim() === 'KNOW YOUR AGENT');
      if (button instanceof HTMLElement) button.click();
    });
    await page.waitForSelector('.trust-gate', { timeout: 20000 });
  });
} finally {
  fs.writeFileSync(path.join(root, 'e2e', 'a11y-report.json'), JSON.stringify({ base, pages: report }, null, 2));
  await browser.close();
  server.close();
}

console.log(`\n${report.length} pages audited; ${blocking} serious/critical violation group(s). Report: e2e/a11y-report.json`);
process.exit(blocking ? 1 : 0);
