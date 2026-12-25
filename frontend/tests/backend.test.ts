import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BackendError,
  backendUrl,
  fetchBackendAgents,
  fetchBackendHealth,
  normalizeBaseUrl,
  runBackendTask,
} from '../src/backend';

function fakeFetch(status: number, body: unknown, seen: Array<{ url: string; init?: RequestInit }> = []) {
  return (async (url: string, init?: RequestInit) => {
    seen.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  }) as unknown as typeof fetch;
}

test('base URL normalisation keeps same-origin and strips trailing slashes', () => {
  assert.equal(normalizeBaseUrl(''), '');
  assert.equal(normalizeBaseUrl(' http://127.0.0.1:8080/ '), 'http://127.0.0.1:8080');
  assert.equal(backendUrl('', '/v1/agents'), '/v1/agents');
  assert.equal(backendUrl('http://127.0.0.1:8080/', 'v1/agents'), 'http://127.0.0.1:8080/v1/agents');
});

test('health is unauthenticated and agents sends the bearer token', async () => {
  const seen: Array<{ url: string; init?: RequestInit }> = [];
  const health = await fetchBackendHealth('', fakeFetch(200, { status: 'ok', service: 'xfree-studio-api', version: '0.1.0' }, seen));
  assert.equal(health.status, 'ok');
  assert.equal(seen[0].url, '/health');
  assert.equal(seen[0].init?.method, 'GET');
  assert.equal(seen[0].init?.headers, undefined, 'health must not send a token');

  const agents = await fetchBackendAgents({ baseUrl: 'http://127.0.0.1:8080', token: 't0ken' }, fakeFetch(200, { agents: [{ id: 'utility-agent', name: 'Utility Agent', skills: ['echo'] }] }, seen));
  assert.equal(agents[0].id, 'utility-agent');
  const headers = seen[1].init?.headers as Record<string, string>;
  assert.equal(headers.Authorization, 'Bearer t0ken');
  assert.equal(seen[1].url, 'http://127.0.0.1:8080/v1/agents');
});

test('a task request posts JSON with the token and parses the result', async () => {
  const seen: Array<{ url: string; init?: RequestInit }> = [];
  const task = await runBackendTask(
    { baseUrl: '', token: 'secret-token' },
    { input: 'one two three', tool: 'word_count' },
    fakeFetch(201, { id: 'abc', agent_id: 'utility-agent', tool: 'word_count', state: 'completed', input: 'one two three', output: '{"count":3}', error: null, created_at: 'now', updated_at: 'now' }, seen),
  );
  assert.equal(task.state, 'completed');
  assert.equal(task.output, '{"count":3}');
  const init = seen[0].init as RequestInit;
  assert.equal(init.method, 'POST');
  assert.equal((init.headers as Record<string, string>)['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(String(init.body)), { input: 'one two three', tool: 'word_count' });
});

test('401 and 403 responses become typed BackendError values', async () => {
  await assert.rejects(
    () => fetchBackendAgents({ baseUrl: '', token: 'wrong' }, fakeFetch(401, { error: 'invalid_token' })),
    (error: unknown) => error instanceof BackendError && error.status === 401 && error.code === 'invalid_token',
  );
  await assert.rejects(
    () => runBackendTask({ baseUrl: '', token: 't' }, { input: 'x', tool: 'delete_everything' }, fakeFetch(403, { error: 'permission_denied' })),
    (error: unknown) => error instanceof BackendError && error.status === 403 && error.code === 'permission_denied' && /denied/.test(error.message),
  );
});

test('an unreachable backend is reported as a typed error, not a crash', async () => {
  const failing = (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch;
  await assert.rejects(() => fetchBackendHealth('http://127.0.0.1:9', failing), (error: unknown) => error instanceof BackendError && error.code === 'unreachable');
});
