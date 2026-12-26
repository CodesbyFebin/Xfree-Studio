// Performance measurement of the built app in headless Chrome.
//
// Run: npm run build && npm run test:perf
// Measures, with a cold cache and no network throttling (localhost):
//   - bundle sizes (raw and gzip) of the JS/CSS in dist/assets
//   - navigation timing: TTFB, DOMContentLoaded, load
//   - First Contentful Paint and Largest Contentful Paint
//   - total transfer size of the initial page
// Writes e2e/perf-report.json. Numbers are localhost measurements of a
// synthetic build; they are not field data.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist/ is missing. Run "npm run build" first.'); process.exit(1); }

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

// Bundle sizes.
const assetsDir = path.join(dist, 'assets');
const bundles = fs.readdirSync(assetsDir).map((name) => {
  const buffer = fs.readFileSync(path.join(assetsDir, name));
  return { name, rawBytes: buffer.length, gzipBytes: zlib.gzipSync(buffer).length };
});
const totals = {
  jsRaw: bundles.filter((b) => b.name.endsWith('.js')).reduce((sum, b) => sum + b.rawBytes, 0),
  jsGzip: bundles.filter((b) => b.name.endsWith('.js')).reduce((sum, b) => sum + b.gzipBytes, 0),
  cssRaw: bundles.filter((b) => b.name.endsWith('.css')).reduce((sum, b) => sum + b.rawBytes, 0),
  cssGzip: bundles.filter((b) => b.name.endsWith('.css')).reduce((sum, b) => sum + b.gzipBytes, 0),
};

const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const pages = {};
try {
  for (const route of ['/', '/studio']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.setCacheEnabled(false);
    await page.goto(`${base}${route}`, { waitUntil: 'networkidle2', timeout: 60000 });
    const metrics = await page.evaluate(async () => {
      const lcp = await new Promise((resolve) => {
        let value = 0;
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) value = entry.startTime;
            resolve(value);
          }).observe({ type: 'largest-contentful-paint', buffered: true });
        } catch { resolve(0); }
        setTimeout(() => resolve(value), 1500);
      });
      const nav = performance.getEntriesByType('navigation')[0];
      const resources = performance.getEntriesByType('resource');
      const fcp = performance.getEntriesByName('first-contentful-paint')[0];
      const transfer = (nav ? nav.transferSize : 0) + resources.reduce((sum, entry) => sum + (entry.transferSize || 0), 0);
      return {
        ttfbMs: Math.round(nav ? nav.responseStart : 0),
        domContentLoadedMs: Math.round(nav ? nav.domContentLoadedEventEnd : 0),
        loadMs: Math.round(nav ? nav.loadEventEnd : 0),
        fcpMs: Math.round(fcp ? fcp.startTime : 0),
        lcpMs: Math.round(lcp),
        transferBytes: transfer,
        resourceCount: resources.length,
      };
    });
    pages[route] = metrics;
    console.log(`${route}: TTFB ${metrics.ttfbMs} ms · FCP ${metrics.fcpMs} ms · LCP ${metrics.lcpMs} ms · load ${metrics.loadMs} ms · ${(metrics.transferBytes / 1024).toFixed(0)} KB transferred (${metrics.resourceCount} requests)`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

const report = { measuredAt: new Date().toISOString(), base, bundles, totals, pages };
fs.writeFileSync(path.join(root, 'e2e', 'perf-report.json'), JSON.stringify(report, null, 2));
console.log(`\nJS ${(totals.jsRaw / 1024).toFixed(0)} KB raw / ${(totals.jsGzip / 1024).toFixed(0)} KB gzip · CSS ${(totals.cssRaw / 1024).toFixed(0)} KB raw / ${(totals.cssGzip / 1024).toFixed(0)} KB gzip`);
console.log('Report: e2e/perf-report.json');
