// Real ONNX local inference benchmark in headless Chrome (Transformers.js +
// ONNX Runtime Web, inference in a dedicated Web Worker).
//
// Run: npm run build && ONNX_MODEL=<hf id> npm run test:onnx-benchmark
//
// Flow: open the Studio, pick the model in the Local ONNX models panel,
// simulate an interrupted install (stale flag + corrupt cache entry) and check
// the startup cleanup, download the model through the app's own button
// (transactional install + integrity verification), damage one cached file and
// re-install to prove recovery, then run held-out prompts in On-device mode:
// English, Malayalam, and an English prompt with the browser offline. During
// each prompt the script samples the DOM for streamed text and measures the
// longest main-thread gap (the UI must stay responsive while the worker
// generates) and records every network request so no request can reach a
// cloud AI host.
//
// Results go to e2e/onnx-benchmark.json.

import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist/ is missing. Run "npm run build" first.'); process.exit(1); }

const MODEL_ID = process.env.ONNX_MODEL || 'onnx-community/Qwen2.5-0.5B-Instruct';
const PROMPTS = (process.env.ONNX_PROMPTS || 'en,ml,offline,restart').split(',').map((item) => item.trim()).filter(Boolean);

const CHROME_CANDIDATES = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/local/bin/chromium'].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!executablePath) { console.error('No Chrome/Chromium binary found. Set CHROME_PATH.'); process.exit(1); }

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  let file = path.join(dist, decodeURIComponent(url.pathname));
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) file = path.join(dist, 'index.html');
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'credentialless',
  });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

// Software WebGPU flags: on a runner without a GPU this may still expose an
// adapter (SwiftShader). If not, the router falls back to the WASM backend.
// A persistent profile directory is used so the browser can be restarted and
// the cached model + service worker must still work afterwards.
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xfree-onnx-profile-'));
const launchBrowser = () => puppeteer.launch({
  executablePath, headless: true, protocolTimeout: 1800000, userDataDir: profileDir,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
let browser = await launchBrowser();
const report = { startedAt: new Date().toISOString(), base, model: MODEL_ID, prompts: PROMPTS, results: [], ok: false };
const diagnostics = { console: [], pageErrors: [], failedRequests: [], crashed: false };
const requestedUrls = [];
let failures = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const CLOUD_AI_HOSTS = /(googleapis\.com|firebasevertexai|generativelanguage|firebaseio\.com|cloudfunctions\.net)/i;

async function openPanel(page) {
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('.rail-menu button')].find((element) => element.textContent?.trim() === 'PROJECTS');
    if (button instanceof HTMLElement) button.click();
  });
  await page.waitForSelector('.studio-shell', { timeout: 30000 });
  await page.evaluate(() => { document.querySelector('.onnx-panel summary')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await page.waitForSelector('.onnx-panel select', { timeout: 20000 });
  await page.select('.onnx-panel select', MODEL_ID);
}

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
  // Main-thread responsiveness probe: the longest gap between 100 ms ticks.
  await page.evaluate(() => {
    const gap = { max: 0, last: performance.now() };
    window.__gapProbe = gap;
    window.__gapTimer = setInterval(() => { const now = performance.now(); gap.max = Math.max(gap.max, now - gap.last); gap.last = now; }, 100);
  });
  await clickGenerate(page);
  const samples = [];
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
    clearInterval(window.__gapTimer);
    const response = document.querySelector('.studio-ai-response');
    const pre = response?.querySelector('pre')?.textContent || '';
    const trace = document.querySelector('.studio-ai-trace pre')?.textContent || '';
    let parsed = null;
    try { parsed = JSON.parse(trace); } catch { /* no trace text */ }
    const memory = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1024 / 1024) : null;
    return { text: pre, trace: parsed, memoryMb: memory, maxGapMs: Math.round(window.__gapProbe?.max || 0) };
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
    maxMainThreadGapMs: result.maxGapMs,
    characters: result.text.length,
    words: result.text.trim().split(/\s+/).filter(Boolean).length,
    malayalamCharacters: malayalamChars,
    hasHeadings: /Outcome/i.test(result.text) && /MVP/i.test(result.text),
    streamSamples: samples.length,
    memoryMb: result.memoryMb,
    cloudRequests: requestedUrls.slice(requestsBefore).filter((url) => CLOUD_AI_HOSTS.test(url)).length,
    sample: result.text.slice(0, 600),
  };
  report.results.push(entry);
  console.log(`PASS  ${label}: ${entry.latencyMs} ms total, first token ${entry.firstTokenMs ?? '—'} ms, ${entry.tokens ?? '—'} tokens, ${entry.tokensPerSecond ?? '—'} tok/s, device ${entry.device}, max main-thread gap ${entry.maxMainThreadGapMs} ms, stream samples ${entry.streamSamples}, malayalam chars ${entry.malayalamCharacters}`);
  if (entry.source !== 'on_device') throw new Error(`${label}: expected an on_device source, got ${entry.source}`);
  if (entry.characters < 40) throw new Error(`${label}: response too short (${entry.characters} chars)`);
  if (entry.cloudRequests > 0) throw new Error(`${label}: ${entry.cloudRequests} cloud AI request(s) during a local prompt`);
  return entry;
}

function attach(page) {
  page.on('console', (message) => { if (diagnostics.console.length < 80) diagnostics.console.push(`${message.type()}: ${message.text().slice(0, 300)}`); });
  page.on('pageerror', (error) => { if (diagnostics.pageErrors.length < 20) diagnostics.pageErrors.push(String(error).slice(0, 400)); });
  page.on('requestfailed', (request) => { if (diagnostics.failedRequests.length < 20) diagnostics.failedRequests.push(`${request.url().slice(0, 160)} ${request.failure()?.errorText || ''}`); });
  page.on('request', (request) => { requestedUrls.push(request.url()); });
  page.on('error', (error) => { diagnostics.crashed = true; diagnostics.pageErrors.push(`CRASH: ${String(error).slice(0, 400)}`); });
}

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  attach(page);

  await page.goto(`${base}/studio`, { waitUntil: 'networkidle2', timeout: 60000 });
  report.webgpuAdapter = await page.evaluate(async () => {
    try { return Boolean(await navigator.gpu?.requestAdapter?.()); } catch { return false; }
  });
  console.log(`webgpu adapter available: ${report.webgpuAdapter}`);

  await openPanel(page);

  // 1. Simulated interrupted install: a stale in-progress flag and a corrupt
  //    cached file. On the next load the app must clean both up.
  await page.evaluate(async (modelId) => {
    const cache = await caches.open('transformers-cache');
    await cache.put(`https://huggingface.co/${modelId}/resolve/0000/config.json`, new Response('corrupt-partial-file'));
    localStorage.setItem(`xfree-onnx:install:${modelId}`, JSON.stringify({ state: 'in-progress', at: Date.now() }));
  }, MODEL_ID);
  await page.reload({ waitUntil: 'networkidle2', timeout: 60000 });
  await openPanel(page);
  await page.waitForFunction(() => (document.querySelector('.onnx-panel')?.textContent || '').includes('Cleaned up'), { timeout: 30000 });
  const cleanup = await page.evaluate(async (modelId) => {
    const cache = await caches.open('transformers-cache');
    const keys = (await cache.keys()).filter((request) => request.url.includes(modelId));
    return { entriesLeft: keys.length, flag: localStorage.getItem(`xfree-onnx:install:${modelId}`), panel: document.querySelector('.onnx-panel')?.textContent?.slice(0, 200) || '' };
  }, MODEL_ID);
  report.interruptedInstallCleanup = cleanup;
  if (cleanup.entriesLeft !== 0 || cleanup.flag !== null) throw new Error(`interrupted-install cleanup failed: ${JSON.stringify(cleanup)}`);
  console.log('PASS  interrupted install cleanup: stale flag cleared and partial cache entry removed');

  // 2. Explicit download through the app's button: transactional install +
  //    integrity verification.
  const installStarted = Date.now();
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll('.onnx-panel button')].find((element) => (element.textContent || '').includes('Download model'));
    return Boolean(button && !button.disabled);
  }, { timeout: 30000 });
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('.onnx-panel button')].find((element) => (element.textContent || '').includes('Download model') && !element.disabled);
    if (button instanceof HTMLButtonElement) button.click();
  });
  await page.waitForFunction(
    () => {
      const text = document.querySelector('.onnx-panel')?.textContent || '';
      return text.includes('verified (') || text.includes('Model download failed') || text.includes('Integrity check failed');
    },
    { timeout: 1200000, polling: 2000 },
  );
  const panelText = await page.evaluate(() => document.querySelector('.onnx-panel')?.textContent || '');
  if (!panelText.includes('verified (')) throw new Error((panelText.match(/Model download failed[^.]*/) || ['download failed'])[0].slice(0, 400));
  report.installMs = Date.now() - installStarted;
  console.log(`PASS  model installed and integrity-verified in ${Math.round(report.installMs / 1000)} s`);

  // 3. Cache damage: delete one pinned file, reload, re-install (recovery).
  const damage = await page.evaluate(async (modelId) => {
    const cache = await caches.open('transformers-cache');
    const keys = (await cache.keys()).filter((request) => request.url.includes(modelId));
    // The cache can hold more than one entry for a file name (a pinned
    // resolve/<revision>/… copy and a resolve/main/… copy): delete them all.
    const victims = keys.filter((request) => request.url.endsWith('/config.json'));
    for (const victim of victims) await cache.delete(victim);
    const after = (await cache.keys()).filter((request) => request.url.includes(modelId));
    return { keysBefore: keys.length, deleted: victims.map((victim) => victim.url), keysAfter: after.length, stillHasConfig: after.some((request) => request.url.endsWith('/config.json')) };
  }, MODEL_ID);
  report.cacheDamage = damage;
  console.log(`cache damage: deleted ${damage.deleted.length} config.json entr${damage.deleted.length === 1 ? 'y' : 'ies'} (keys ${damage.keysBefore} -> ${damage.keysAfter})`);
  if (!damage.deleted.length) throw new Error('no cached config.json was found to delete');
  await page.reload({ waitUntil: 'networkidle2', timeout: 60000 });
  await openPanel(page);
  const damageReady = await page.waitForFunction(() => {
    const button = [...document.querySelectorAll('.onnx-panel button')].find((element) => (element.textContent || '').includes('Download model'));
    return Boolean(button && !button.disabled);
  }, { timeout: 30000 }).then(() => true).catch(() => false);
  const damaged = await page.evaluate(() => ({ panel: document.querySelector('.onnx-panel')?.textContent?.slice(0, 200) || '' }));
  if (!damageReady) throw new Error(`a damaged cache was still reported as installed: ${damaged.panel}`);
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('.onnx-panel button')].find((element) => (element.textContent || '').includes('Download model') && !element.disabled);
    if (button instanceof HTMLButtonElement) button.click();
  });
  await page.waitForFunction(
    () => {
      const text = document.querySelector('.onnx-panel')?.textContent || '';
      return text.includes('verified (') || text.includes('Model download failed') || text.includes('Integrity check failed');
    },
    { timeout: 600000, polling: 1000 },
  );
  const recovered = await page.evaluate(() => document.querySelector('.onnx-panel')?.textContent || '');
  if (!recovered.includes('verified (')) throw new Error('cache recovery failed: ' + recovered.slice(0, 200));
  report.cacheRecovery = true;
  console.log('PASS  damaged cache detected and recovered: missing file re-downloaded and integrity verified');

  // 4. On-device mode on the WASM CPU backend (a software WebGPU adapter on
  //    the runner is too slow for generation; the device select sets this).
  await page.select('.onnx-panel select[aria-label="ONNX device"]', 'wasm');
  report.promptDevice = 'wasm';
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

  if (PROMPTS.includes('restart')) {
    // Restart the browser with the same profile, go offline, and prove the
    // cached model still answers (service worker + Cache API persisted).
    await browser.close();
    browser = await launchBrowser();
    const restarted = await browser.newPage();
    await restarted.setViewport({ width: 1280, height: 900 });
    attach(restarted);
    await restarted.setOfflineMode(true);
    await restarted.goto(`${base}/studio`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await openPanel(restarted);
    await restarted.select('.studio-ai-controls select', 'On-device');
    await runPrompt(restarted, 'english prompt after a browser restart (offline, cached model)', 'Outline a tiny budget tracker with two categories.');
    report.restartOffline = true;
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
