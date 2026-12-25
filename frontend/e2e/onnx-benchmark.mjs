// Real ONNX local inference benchmark in headless Chrome (Transformers.js +
// ONNX Runtime Web).
//
// Run: npm run build && ONNX_MODEL=<hf id> npm run test:onnx-benchmark
//
// Flow: open the Studio, pick the model in the Local ONNX models panel,
// download it through the app's own button, verify the cached files against
// the pinned SHA-256 hashes, then use On-device mode (the router picks the
// installed ONNX model) for held-out prompts: English, Malayalam, and an
// English prompt with the browser set offline. While each prompt runs the
// script samples the DOM for streamed text, and it records every network
// request so that no request can reach a cloud AI host.
//
// Results go to e2e/onnx-benchmark.json.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist/ is missing. Run "npm run build" first.'); process.exit(1); }

const MODEL_ID = process.env.ONNX_MODEL || 'onnx-community/Qwen2.5-0.5B-Instruct';
const PROMPTS = (process.env.ONNX_PROMPTS || 'en,ml,offline').split(',').map((item) => item.trim()).filter(Boolean);

const CHROME_CANDIDATES = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/local/bin/chromium'].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!executablePath) { console.error('No Chrome/Chromium binary found. Set CHROME_PATH.'); process.exit(1); }

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  let file = path.join(dist, decodeURIComponent(url.pathname));
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) file = path.join(dist, 'index.html');
  // COOP/COEP make SharedArrayBuffer available so ONNX Runtime can use WASM
  // threads; without them it runs single-threaded.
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
const browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 1800000, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const report = { startedAt: new Date().toISOString(), base, model: MODEL_ID, prompts: PROMPTS, results: [], ok: false };
const diagnostics = { console: [], pageErrors: [], failedRequests: [], crashed: false };
const requestedUrls = [];
let failures = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const CLOUD_AI_HOSTS = /(googleapis\.com|firebasevertexai|generativelanguage|firebaseio\.com|cloudfunctions\.net)/i;

async function setPrompt(page, value) {
  await page.evaluate((text) => {
    const input = document.querySelector('#studio-ai-prompt');
    if (!(input instanceof HTMLTextAreaElement)) throw new Error('prompt input missing');
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

async function clickGenerate(page) {
  const clicked = await page.evaluate(() => {
    const button = [...document.querySelectorAll('.studio-ai-controls button')].find((element) => (element.textContent || '').includes('Generate project brief') && !element.disabled);
    if (button instanceof HTMLButtonElement) { button.click(); return true; }
    return false;
  });
  if (!clicked) throw new Error('generate button was disabled');
}

async function runPrompt(page, label, prompt, { timeout = 900000 } = {}) {
  await setPrompt(page, prompt);
  const requestsBefore = requestedUrls.length;
  const startedAt = Date.now();
  await clickGenerate(page);
  let samples = [];
  let lastLength = -1;
  let done = false;
  while (!done && Date.now() - startedAt < timeout) {
    await sleep(400);
    const state = await page.evaluate(() => ({
      text: document.querySelector('.studio-ai-response pre')?.textContent || '',
      button: document.querySelector('.studio-ai-controls button')?.textContent || '',
      error: document.querySelector('.studio-ai-error')?.textContent || '',
    })).catch(() => null);
    if (!state) continue;
    if (state.error) throw new Error(`${label}: ${state.error}`);
    if (state.text.length !== lastLength) { samples.push({ atMs: Date.now() - startedAt, chars: state.text.length }); lastLength = state.text.length; }
    const busy = state.button.includes('Asking') || state.button.includes('Generating');
    if (!busy && state.text.length > 0) done = true;
  }
  if (!done) throw new Error(`${label}: timed out after ${timeout} ms`);
  const result = await page.evaluate(() => {
    const response = document.querySelector('.studio-ai-response');
    const pre = response?.querySelector('pre')?.textContent || '';
    const meta = response?.querySelector('span')?.textContent || '';
    const trace = document.querySelector('.studio-ai-trace pre')?.textContent || '';
    let parsed = null;
    try { parsed = JSON.parse(trace); } catch { /* no trace text */ }
    const memory = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1024 / 1024) : null;
    return { text: pre, meta, trace: parsed, memoryMb: memory };
  });
  const malayalamChars = (result.text.match(/[\u0D00-\u0D7F]/g) || []).length;
  const entry = {
    label,
    prompt,
    language: result.trace?.language ?? null,
    source: result.trace?.source ?? null,
    device: result.trace?.metrics?.device ?? null,
    latencyMs: result.trace?.latencyMs ?? null,
    firstTokenMs: result.trace?.metrics?.firstTokenMs ?? null,
    tokens: result.trace?.metrics?.tokens ?? null,
    tokensPerSecond: result.trace?.metrics?.tokens && result.trace?.latencyMs ? Number((result.trace.metrics.tokens / (result.trace.latencyMs / 1000)).toFixed(2)) : null,
    wallMs: Date.now() - startedAt,
    characters: result.text.length,
    words: result.text.trim().split(/\s+/).filter(Boolean).length,
    malayalamCharacters: malayalamChars,
    hasHeadings: /Outcome/i.test(result.text) && /MVP/i.test(result.text),
    streamSamples: samples.length,
    streamedIncrementally: samples.length > 1,
    memoryMb: result.memoryMb,
    cloudRequests: requestedUrls.slice(requestsBefore).filter((url) => CLOUD_AI_HOSTS.test(url)).length,
    sample: result.text.slice(0, 600),
  };
  report.results.push(entry);
  console.log(`PASS  ${label}: ${entry.latencyMs} ms total, first token ${entry.firstTokenMs ?? '—'} ms, ${entry.tokens ?? '—'} tokens, ${entry.tokensPerSecond ?? '—'} tok/s, lang ${entry.language}, device ${entry.device}, malayalam chars ${entry.malayalamCharacters}, stream samples ${entry.streamSamples}`);
  if (entry.source !== 'on_device') throw new Error(`${label}: expected an on_device source, got ${entry.source}`);
  if (entry.characters < 40) throw new Error(`${label}: response too short (${entry.characters} chars)`);
  if (entry.cloudRequests > 0) throw new Error(`${label}: ${entry.cloudRequests} cloud AI request(s) during a local prompt`);
  return entry;
}

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  page.on('console', (message) => { if (diagnostics.console.length < 60) diagnostics.console.push(`${message.type()}: ${message.text().slice(0, 300)}`); });
  page.on('pageerror', (error) => { if (diagnostics.pageErrors.length < 20) diagnostics.pageErrors.push(String(error).slice(0, 400)); });
  page.on('requestfailed', (request) => { if (diagnostics.failedRequests.length < 20) diagnostics.failedRequests.push(`${request.url().slice(0, 160)} ${request.failure()?.errorText || ''}`); });
  page.on('request', (request) => { requestedUrls.push(request.url()); });
  page.on('error', (error) => { diagnostics.crashed = true; diagnostics.pageErrors.push(`CRASH: ${String(error).slice(0, 400)}`); });

  await page.goto(`${base}/studio`, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('.rail-menu button')].find((element) => element.textContent?.trim() === 'PROJECTS');
    if (button instanceof HTMLElement) button.click();
  });
  await page.waitForSelector('.studio-shell', { timeout: 20000 });

  // Open the ONNX panel, choose the model, download through the app's button.
  await page.evaluate(() => { document.querySelector('.onnx-panel summary')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await page.waitForSelector('.onnx-panel select', { timeout: 15000 });
  const chosen = await page.select('.onnx-panel select', MODEL_ID).catch(() => []);
  if (!chosen || !chosen.includes(MODEL_ID)) throw new Error(`model ${MODEL_ID} is not in the registry select`);

  const installStarted = Date.now();
  const clickedDownload = await page.evaluate(() => {
    const button = [...document.querySelectorAll('.onnx-panel button')].find((element) => (element.textContent || '').includes('Download model') && !element.disabled);
    if (button instanceof HTMLButtonElement) { button.click(); return true; }
    return false;
  });
  if (!clickedDownload) throw new Error('download button not available');
  await page.waitForFunction(
    () => {
      const text = document.querySelector('.onnx-panel')?.textContent || '';
      return text.includes('verified (') || text.includes('integrity check failed') || text.includes('Model download failed');
    },
    { timeout: 1200000, polling: 2000 },
  );
  const panelText = await page.evaluate(() => document.querySelector('.onnx-panel')?.textContent || '');
  if (panelText.includes('Model download failed')) throw new Error((panelText.match(/Model download failed[^.]*/) || ['download failed'])[0].slice(0, 400));
  if (panelText.includes('integrity check failed')) throw new Error('cached model files do not match the pinned hashes');
  report.installMs = Date.now() - installStarted;
  console.log(`PASS  model installed and integrity-verified in ${Math.round(report.installMs / 1000)} s`);

  // Interrupted-cache recovery: drop one cached file, reload, re-download.
  // Recorded separately: a failure here does not hide the inference results.
  try {
    const removed = await page.evaluate(async () => {
      const cache = await caches.open('transformers-cache');
      const keys = await cache.keys();
      const victim = keys.find((request) => request.url.endsWith('/config.json'));
      if (!victim) return false;
      await cache.delete(victim);
      return true;
    });
    if (removed) {
      await page.reload({ waitUntil: 'networkidle2', timeout: 60000 });
      await page.evaluate(() => {
        const button = [...document.querySelectorAll('.rail-menu button')].find((element) => element.textContent?.trim() === 'PROJECTS');
        if (button instanceof HTMLElement) button.click();
      });
      await page.waitForSelector('.studio-shell', { timeout: 20000 });
      await page.evaluate(() => { document.querySelector('.onnx-panel summary')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
      await page.waitForSelector('.onnx-panel select', { timeout: 15000 });
      await page.select('.onnx-panel select', MODEL_ID);
      await page.waitForFunction(
        () => {
          const button = [...document.querySelectorAll('.onnx-panel button')].find((element) => (element.textContent || '').includes('Download model'));
          return Boolean(button && !button.disabled);
        },
        { timeout: 30000 },
      );
      const clicked = await page.evaluate(() => {
        const button = [...document.querySelectorAll('.onnx-panel button')].find((element) => (element.textContent || '').includes('Download model') && !element.disabled);
        if (button instanceof HTMLButtonElement) { button.click(); return true; }
        return false;
      });
      if (!clicked) throw new Error('download button stayed disabled after the cache was damaged');
      await page.waitForFunction(
        () => {
          const text = document.querySelector('.onnx-panel')?.textContent || '';
          return text.includes('verified (') || text.includes('integrity check failed') || text.includes('Model download failed');
        },
        { timeout: 180000, polling: 1000 },
      );
      const recovered = await page.evaluate(() => document.querySelector('.onnx-panel')?.textContent || '');
      if (!recovered.includes('verified (')) throw new Error('cache recovery failed: ' + recovered.slice(0, 200));
      report.cacheRecovery = true;
      console.log('PASS  interrupted cache recovered: missing file re-downloaded and integrity verified');
    }
  } catch (error) {
    report.cacheRecovery = `error: ${error instanceof Error ? error.message : String(error)}`;
    console.log(`WARN  cache recovery check did not complete — ${report.cacheRecovery}`);
    // Reload a clean page so the inference part can continue.
    await page.reload({ waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('.rail-menu button')].find((element) => element.textContent?.trim() === 'PROJECTS');
      if (button instanceof HTMLElement) button.click();
    });
    await page.waitForSelector('.studio-shell', { timeout: 20000 });
  }

  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    if (!names.includes('transformers-cache')) return { cache: false, files: 0 };
    const cache = await caches.open('transformers-cache');
    return { cache: true, files: (await cache.keys()).length };
  });
  report.cache = cached;
  if (!cached.cache || cached.files < 3) throw new Error('model files are not in the transformers-cache');

  // On-device mode: the router selects the installed ONNX model.
  await page.select('.studio-ai-controls select', 'On-device');
  await page.evaluate(() => {
    const checkbox = document.querySelector('.studio-ai-consent input');
    if (checkbox instanceof HTMLInputElement && checkbox.checked) checkbox.click();
  });

  if (PROMPTS.includes('en')) await runPrompt(page, 'english held-out prompt', 'Design a small recipe-sharing app for a family with offline notes.');
  if (PROMPTS.includes('ml')) await runPrompt(page, 'malayalam held-out prompt', 'ഒരു ചെറിയ നോട്ട്സ് ആപ്പ് ഡിസൈൻ ചെയ്യുക — ടാഗുകളും ഓഫ്‌ലൈൻ തിരയലും വേണം.');
  if (PROMPTS.includes('offline')) {
    await page.setOfflineMode(true);
    await runPrompt(page, 'english prompt while offline (cached model)', 'Sketch a tiny habit tracker with streaks.');
    await page.setOfflineMode(false);
  }

  const malayalam = report.results.find((entry) => entry.language === 'ml');
  report.malayalamOutput = malayalam ? { characters: malayalam.malayalamCharacters, achieved: malayalam.malayalamCharacters > 50 } : null;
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

console.log(`\nONNX benchmark (${MODEL_ID}): ${report.ok ? 'passed' : 'failed'} · ${report.results.length} prompts · report e2e/onnx-benchmark.json`);
process.exit(failures ? 1 : 0);
