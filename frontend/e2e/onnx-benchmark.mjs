// Real ONNX local inference benchmark in headless Chrome (Transformers.js +
// ONNX Runtime Web, WASM CPU backend on a runner without a GPU).
//
// Run: npm run build && npm run test:onnx-benchmark
//
// It downloads the model through the app's own "Download model" button, then
// uses the app's On-device mode (the inference router picks the installed ONNX
// model) for three held-out prompts: one English, one Malayalam, and one more
// English prompt with the browser set offline to prove the cached model runs
// without a network. Results are written to e2e/onnx-benchmark.json.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist/ is missing. Run "npm run build" first.'); process.exit(1); }

const CHROME_CANDIDATES = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/local/bin/chromium'].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!executablePath) { console.error('No Chrome/Chromium binary found. Set CHROME_PATH.'); process.exit(1); }

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  let file = path.join(dist, decodeURIComponent(url.pathname));
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) file = path.join(dist, 'index.html');
  // COOP/COEP make SharedArrayBuffer available so ONNX Runtime can use
  // multiple WASM threads; without them it runs single-threaded.
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'credentialless',
  });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

// WASM inference blocks the page's main thread for minutes on a CPU-only
// runner; raise the CDP protocol timeout so evaluations do not fail at 180 s.
const browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 1200000, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const report = { startedAt: new Date().toISOString(), base, results: [], ok: false };
const diagnostics = { console: [], pageErrors: [], failedRequests: [], crashed: false };
let failures = 0;

async function runPrompt(page, label, prompt, { timeout = 600000 } = {}) {
  const before = await page.evaluate(() => document.querySelector('.studio-ai-response')?.textContent || '');
  await page.evaluate((value) => {
    const input = document.querySelector('#studio-ai-prompt');
    if (!(input instanceof HTMLTextAreaElement)) throw new Error('prompt input missing');
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, prompt);
  const clicked = await page.evaluate(() => {
    const button = document.querySelector('.studio-ai-controls button');
    if (button instanceof HTMLButtonElement && !button.disabled) { button.click(); return true; }
    return false;
  });
  if (!clicked) throw new Error('generate button was disabled');
  await page.waitForFunction(
    (previous) => {
      const node = document.querySelector('.studio-ai-response');
      return node && node.textContent !== previous && !document.querySelector('.studio-ai-controls button')?.textContent?.includes('Asking');
    },
    { timeout },
    before,
  );
  const result = await page.evaluate(() => {
    const response = document.querySelector('.studio-ai-response');
    const pre = response?.querySelector('pre')?.textContent || '';
    const meta = response?.querySelector('span')?.textContent || '';
    const trace = document.querySelector('.studio-ai-trace pre')?.textContent || '';
    let parsed = null;
    try { parsed = JSON.parse(trace); } catch { /* no trace text */ }
    return { text: pre, meta, trace: parsed };
  });
  const entry = {
    label,
    prompt,
    meta: result.meta,
    latencyMs: result.trace?.latencyMs ?? null,
    language: result.trace?.language ?? null,
    source: result.trace?.source ?? null,
    characters: result.text.length,
    words: result.text.trim().split(/\s+/).filter(Boolean).length,
    sample: result.text.slice(0, 400),
  };
  report.results.push(entry);
  console.log(`PASS  ${label}: ${entry.latencyMs} ms · language=${entry.language} · source=${entry.source} · ${entry.words} words`);
  if (entry.characters < 40) throw new Error(`${label}: response is too short (${entry.characters} chars)`);
  if (entry.source !== 'on_device') throw new Error(`${label}: expected an on_device source, got ${entry.source}`);
  return entry;
}

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  page.on('console', (message) => { if (diagnostics.console.length < 60) diagnostics.console.push(`${message.type()}: ${message.text().slice(0, 300)}`); });
  page.on('pageerror', (error) => { if (diagnostics.pageErrors.length < 20) diagnostics.pageErrors.push(String(error).slice(0, 400)); });
  page.on('requestfailed', (request) => { if (diagnostics.failedRequests.length < 20) diagnostics.failedRequests.push(`${request.url().slice(0, 160)} ${request.failure()?.errorText || ''}`); });
  page.on('error', (error) => { diagnostics.crashed = true; diagnostics.pageErrors.push(`CRASH: ${String(error).slice(0, 400)}`); });
  await page.goto(`${base}/studio`, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('.rail-menu button')].find((element) => element.textContent?.trim() === 'PROJECTS');
    if (button instanceof HTMLElement) button.click();
  });
  await page.waitForSelector('.studio-shell', { timeout: 20000 });

  // Open the ONNX panel and download the model through the app's own button.
  await page.evaluate(() => { document.querySelector('.onnx-panel summary')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await page.waitForSelector('.onnx-panel button', { timeout: 15000 });
  const downloadStarted = Date.now();
  const clickedDownload = await page.evaluate(() => {
    const button = [...document.querySelectorAll('.onnx-panel button')].find((element) => (element.textContent || '').includes('Download model') && !element.disabled);
    if (button instanceof HTMLButtonElement) { button.click(); return true; }
    return false;
  });
  if (!clickedDownload) throw new Error('download button not available');
  await page.waitForFunction(
    () => {
      const text = document.querySelector('.onnx-panel')?.textContent || '';
      return text.includes('Model installed') || text.includes('Model download failed');
    },
    { timeout: 900000, polling: 2000 },
  );
  const panelText = await page.evaluate(() => document.querySelector('.onnx-panel')?.textContent || '');
  if (panelText.includes('Model download failed')) {
    throw new Error((panelText.match(/Model download failed[^.]*/) || ['Model download failed'])[0].slice(0, 400));
  }
  report.installMs = Date.now() - downloadStarted;
  console.log(`PASS  model downloaded and installed in ${Math.round(report.installMs / 1000)} s`);

  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    if (!names.includes('transformers-cache')) return { cache: false, files: 0 };
    const cache = await caches.open('transformers-cache');
    return { cache: true, files: (await cache.keys()).length };
  });
  report.cache = cached;
  if (!cached.cache || cached.files < 3) throw new Error('model files are not in the transformers-cache');
  console.log(`PASS  model cached on the device (${cached.files} files in transformers-cache)`);

  // On-device mode: the router selects the installed ONNX model.
  await page.select('.studio-ai-controls select', 'On-device');
  await page.evaluate(() => {
    const checkbox = document.querySelector('.studio-ai-consent input');
    if (checkbox instanceof HTMLInputElement && checkbox.checked) checkbox.click();
  });

  await runPrompt(page, 'english held-out prompt', 'Design a small recipe-sharing app for a family with offline notes.');
  await runPrompt(page, 'malayalam held-out prompt', 'ഒരു ചെറിയ നോട്ട്സ് ആപ്പ് ഡിസൈൻ ചെയ്യുക — ടാഗുകളും ഓഫ്‌ലൈൻ തിരയലും വേണം.');

  await page.setOfflineMode(true);
  await runPrompt(page, 'english prompt while offline (cached model)', 'Sketch a tiny habit tracker with streaks.');
  await page.setOfflineMode(false);

  report.ok = true;
} catch (error) {
  failures += 1;
  report.error = error instanceof Error ? error.message : String(error);
  console.log(`FAIL  ${report.error}`);
} finally {
  report.finishedAt = new Date().toISOString();
  report.diagnostics = diagnostics;
  fs.writeFileSync(path.join(root, 'e2e', 'onnx-benchmark.json'), JSON.stringify(report, null, 2));
  if (!report.ok) {
    console.log('page errors:', diagnostics.pageErrors.slice(0, 5).join(' | ') || '(none)');
    console.log('failed requests:', diagnostics.failedRequests.slice(0, 5).join(' | ') || '(none)');
    console.log('console tail:', diagnostics.console.slice(-8).join(' | ') || '(none)');
  }
  await browser.close();
  server.close();
}

console.log(`\nONNX benchmark: ${report.ok ? 'passed' : 'failed'} · ${report.results.length} prompts · report e2e/onnx-benchmark.json`);
process.exit(failures ? 1 : 0);
