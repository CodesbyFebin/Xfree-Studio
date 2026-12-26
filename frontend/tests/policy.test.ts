import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLOSED_POLICY, DEFAULT_CLOUD_MODEL, POLICY_MAX_AGE_MS, evaluateCloudPolicy } from '../src/policy';

const now = 1_800_000_000_000;
const allowed = { cloud_ai_enabled: true, starter_generation_enabled: true, cloud_model: DEFAULT_CLOUD_MODEL };

test('policy starts closed until a fetch is confirmed', () => {
  const policy = evaluateCloudPolicy(null, null, now);
  assert.equal(policy.cloudAIEnabled, false);
  assert.equal(policy.source, 'closed');
  assert.equal(policy, CLOSED_POLICY);
  assert.equal(evaluateCloudPolicy(allowed, null, now).cloudAIEnabled, false);
});

test('a confirmed fetch with cloud_ai_enabled=true opens cloud AI', () => {
  const policy = evaluateCloudPolicy(allowed, now - 1000, now);
  assert.equal(policy.cloudAIEnabled, true);
  assert.equal(policy.source, 'remote');
  assert.equal(policy.confirmedAt, now - 1000);
  assert.equal(policy.cloudModel, DEFAULT_CLOUD_MODEL);
});

test('a confirmed fetch with cloud_ai_enabled=false keeps cloud AI closed', () => {
  const policy = evaluateCloudPolicy({ ...allowed, cloud_ai_enabled: false }, now - 1000, now);
  assert.equal(policy.cloudAIEnabled, false);
  assert.equal(policy.source, 'remote');
  assert.match(policy.reason, /paused/);
});

test('a stale confirmation closes cloud AI again', () => {
  const policy = evaluateCloudPolicy(allowed, now - POLICY_MAX_AGE_MS - 1, now);
  assert.equal(policy.cloudAIEnabled, false);
  assert.equal(policy.source, 'closed');
  assert.match(policy.reason, /stale/);
  assert.equal(evaluateCloudPolicy(allowed, now - POLICY_MAX_AGE_MS, now).cloudAIEnabled, true);
});

test('an unknown model name falls back to the allowlisted default', () => {
  const policy = evaluateCloudPolicy({ ...allowed, cloud_model: 'gemini-99-ultra' }, now, now);
  assert.equal(policy.cloudModel, DEFAULT_CLOUD_MODEL);
  assert.equal(evaluateCloudPolicy({ ...allowed, cloud_model: 'gemini-3.8-flash' }, now, now).cloudModel, 'gemini-3.8-flash');
});

test('starter generation follows the confirmed policy and defaults to enabled while closed', () => {
  assert.equal(CLOSED_POLICY.starterGenerationEnabled, true);
  assert.equal(evaluateCloudPolicy({ ...allowed, starter_generation_enabled: false }, now, now).starterGenerationEnabled, false);
});
