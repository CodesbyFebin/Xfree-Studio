import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyAIError } from '../src/aiErrors';
import { assertCloudConsent, route } from '../src/privacy';
import { generateProject, previewHtml } from '../src/studio';

test('Hybrid remains on-device preferred even for multi-step prompts', () => {
  const result = route('Find and compare three ways to test this idea', 'PUBLIC', 'Hybrid');
  assert.equal(result.complexity, 'MULTI_STEP');
  assert.equal(result.mode, 'PREFER_ON_DEVICE');
});

test('cloud consent helper refuses Cloud mode without consent', () => {
  assert.throws(() => assertCloudConsent('Cloud', false), /CONSENT_REQUIRED/);
  assert.doesNotThrow(() => assertCloudConsent('Cloud', true));
  assert.doesNotThrow(() => assertCloudConsent('Hybrid', false));
});

test('sensitive input routes to on-device only even with cloud consent', () => {
  const result = route('password: x', 'PUBLIC', 'Cloud');
  assert.equal(result.cloudAllowed, false);
  assert.equal(result.mode, 'ONLY_ON_DEVICE');
  assert.doesNotThrow(() => assertCloudConsent('Cloud', true));
});

test('AI errors map to actionable, non-technical categories', () => {
  const cases = [
    ['CONSENT_REQUIRED', 'consent'],
    ['on-device model unsupported', 'unsupported'],
    ['App Check token failed', 'app_check'],
    ['403 PERMISSION_DENIED', 'permission'],
    ['429 RESOURCE_EXHAUSTED', 'quota'],
    ['Failed to fetch', 'network'],
    ['503 UNAVAILABLE', 'provider'],
    ['DEADLINE_EXCEEDED', 'timeout'],
    ['unexpected response', 'unknown'],
  ] as const;
  for (const [detail, category] of cases) {
    const result = classifyAIError(new Error(detail));
    assert.equal(result.category, category);
    assert.ok(result.message.length > 0);
    assert.equal(result.message.includes(detail), false);
  }
});

test('workspace preview inlines local files and denies external requests', () => {
  const project = generateProject('A tiny offline notes app');
  const html = previewHtml(project);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /<style>/);
  assert.match(html, /<script>/);
  assert.doesNotMatch(html, /href="style\.css"/);
  assert.doesNotMatch(html, /src="app\.js"/);
});
