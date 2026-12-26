// Real HTTP integration test for the Rust backend API.
//
// Run by CI after `cargo build --manifest-path backend/Cargo.toml -p xfree-studio-api`:
//   node backend/scripts/http-integration.mjs
//
// It starts the compiled server on a free local port and drives it over HTTP:
// authentication (missing / wrong / current / rotated token), authorization
// (read-only tool allowed, unknown tool rejected), task round-trip, the
// experimental endpoints, the per-token rate limit, the audit log, and the
// fail-closed startup when no token is configured.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const binary = path.join(repoRoot, 'backend', 'target', 'debug', 'xfree-studio-api');
if (!fs.existsSync(binary)) {
  console.error(`Missing ${binary}. Build it first: cargo build --manifest-path backend/Cargo.toml -p xfree-studio-api`);
  process.exit(1);
}

const CURRENT_TOKEN = 'rc5-current-token-0123456789abcdef';
const PREVIOUS_TOKEN = 'rc5-previous-token-0123456789abcd';
const UNKNOWN_TOKEN = 'rc5-unknown-token-0123456789abcde';
const RATE_LIMIT_MAX = 120;

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer();
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); });
});

function startServer(port, env) {
  const child = spawn(binary, [], {
    env: { ...process.env, BIND_ADDR: `127.0.0.1:${port}`, CORS_ORIGIN: 'http://localhost:5173', RUST_LOG: 'info', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (chunk) => { log += chunk; });
  child.stderr.on('data', (chunk) => { log += chunk; });
  return { child, log: () => log, exited: new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal }))) };
}

async function waitForHealth(base, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${base}/health`);
      if (response.ok) return response;
    } catch { /* not listening yet */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('server did not answer /health in time');
}

const results = [];
async function check(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`PASS  ${name}`); }
  catch (error) { results.push({ name, ok: false }); console.log(`FAIL  ${name}\n      ${error instanceof Error ? error.message : String(error)}`); }
}

// --- 1. Fail-closed startup without a token --------------------------------------
await check('server refuses to start without XFREE_API_TOKEN', async () => {
  const port = await freePort();
  const server = startServer(port, { XFREE_API_TOKEN: '', XFREE_API_TOKEN_PREVIOUS: '' });
  const result = await Promise.race([
    server.exited,
    new Promise((resolve) => setTimeout(() => resolve({ code: 'timeout' }), 10000)),
  ]);
  if (result.code === 'timeout') { server.child.kill('SIGKILL'); throw new Error('server started without a token'); }
  assert.equal(result.code, 1);
  assert.match(server.log(), /XFREE_API_TOKEN must be set/);
});

// --- 2. Start the server with current + previous tokens ---------------------------
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const server = startServer(port, { XFREE_API_TOKEN: CURRENT_TOKEN, XFREE_API_TOKEN_PREVIOUS: PREVIOUS_TOKEN });
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const jsonHeaders = (token) => ({ ...auth(token), 'Content-Type': 'application/json' });

try {
  await waitForHealth(base);

  await check('GET /health is open and reports the service', async () => {
    const response = await fetch(`${base}/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'xfree-studio-api');
  });

  await check('a protected route rejects a missing or unknown token', async () => {
    const missing = await fetch(`${base}/v1/agents`);
    assert.equal(missing.status, 401);
    assert.equal((await missing.json()).error, 'unauthorized');
    const wrong = await fetch(`${base}/v1/agents`, { headers: auth(UNKNOWN_TOKEN) });
    assert.equal(wrong.status, 401);
    assert.equal((await wrong.json()).error, 'invalid_token');
    const malformed = await fetch(`${base}/v1/agents`, { headers: { Authorization: `Basic ${CURRENT_TOKEN}` } });
    assert.equal(malformed.status, 401);
  });

  await check('the current token and the rotated previous token are both accepted', async () => {
    for (const token of [CURRENT_TOKEN, PREVIOUS_TOKEN]) {
      const response = await fetch(`${base}/v1/agents`, { headers: auth(token) });
      assert.equal(response.status, 200, `token ${token.slice(0, 12)}…`);
      const body = await response.json();
      assert.equal(body.agents[0].id, 'utility-agent');
    }
  });

  let taskId = '';
  await check('POST /v1/tasks runs a read-only tool and returns a completed task', async () => {
    const response = await fetch(`${base}/v1/tasks`, {
      method: 'POST',
      headers: jsonHeaders(CURRENT_TOKEN),
      body: JSON.stringify({ input: 'one two three four', tool: 'word_count' }),
    });
    assert.equal(response.status, 201);
    const task = await response.json();
    assert.equal(task.state, 'completed');
    assert.equal(task.tool, 'word_count');
    assert.equal(JSON.parse(task.output).count, 4);
    taskId = task.id;
  });

  await check('GET /v1/tasks/{id} returns the task and 404 for an unknown id', async () => {
    const found = await fetch(`${base}/v1/tasks/${taskId}`, { headers: auth(CURRENT_TOKEN) });
    assert.equal(found.status, 200);
    assert.equal((await found.json()).id, taskId);
    const missing = await fetch(`${base}/v1/tasks/00000000-0000-0000-0000-000000000000`, { headers: auth(CURRENT_TOKEN) });
    assert.equal(missing.status, 404);
  });

  await check('an unknown tool is rejected and an unknown agent is rejected', async () => {
    const unknownTool = await fetch(`${base}/v1/tasks`, {
      method: 'POST', headers: jsonHeaders(CURRENT_TOKEN), body: JSON.stringify({ input: 'x', tool: 'delete_everything' }),
    });
    assert.equal(unknownTool.status, 404);
    assert.equal((await unknownTool.json()).error, 'unknown_tool');
    const unknownAgent = await fetch(`${base}/v1/tasks`, {
      method: 'POST', headers: jsonHeaders(CURRENT_TOKEN), body: JSON.stringify({ input: 'x', tool: 'echo', agent_id: 'other-agent' }),
    });
    assert.equal(unknownAgent.status, 400);
  });

  await check('experimental MCP requires the token and a2a answers 501', async () => {
    const rpc = { jsonrpc: '2.0', id: 1, method: 'ping' };
    const unauthenticated = await fetch(`${base}/experimental/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rpc) });
    assert.equal(unauthenticated.status, 401);
    const authenticated = await fetch(`${base}/experimental/mcp`, { method: 'POST', headers: jsonHeaders(CURRENT_TOKEN), body: JSON.stringify(rpc) });
    assert.equal(authenticated.status, 200);
    assert.deepEqual((await authenticated.json()).result, {});
    const a2a = await fetch(`${base}/experimental/a2a`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(a2a.status, 501);
  });

  await check('the per-token rate limit answers 429 with Retry-After after the 120-request budget', async () => {
    // The previous token was already used once above, so count what it gets
    // before the first 429 instead of assuming a fresh 120.
    let allowed = 0;
    let limited = null;
    for (let i = 0; i < RATE_LIMIT_MAX + 10; i += 1) {
      const response = await fetch(`${base}/v1/agents`, { headers: auth(PREVIOUS_TOKEN) });
      if (response.status === 200) { allowed += 1; continue; }
      limited = response;
      break;
    }
    assert.ok(limited, 'the rate limit never triggered');
    assert.equal(limited.status, 429);
    assert.equal((await limited.json()).error, 'rate_limited');
    assert.equal(limited.headers.get('retry-after'), '60');
    assert.ok(allowed >= RATE_LIMIT_MAX - 2 && allowed <= RATE_LIMIT_MAX, `allowed ${allowed} requests before the limit`);
    // The other token has its own budget.
    const other = await fetch(`${base}/v1/agents`, { headers: auth(CURRENT_TOKEN) });
    assert.equal(other.status, 200);
  });

  await check('the audit log records requests without the raw token', async () => {
    const log = server.log().replace(/\u001b\[[0-9;]*m/g, '');
    assert.match(log, /api request/);
    assert.match(log, /token_id="?[0-9a-f]{16}"?/);
    assert.match(log, /path=\/v1\/agents/);
    assert.equal(log.includes(CURRENT_TOKEN), false, 'the current token appears in the log');
    assert.equal(log.includes(PREVIOUS_TOKEN), false, 'the previous token appears in the log');
  });
} finally {
  server.child.kill('SIGTERM');
  await Promise.race([server.exited, new Promise((resolve) => setTimeout(resolve, 3000))]);
  server.child.kill('SIGKILL');
}

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} HTTP integration checks passed.`);
process.exit(failed.length ? 1 : 0);
