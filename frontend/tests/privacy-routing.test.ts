import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectSensitive, route } from '../src/privacy';

test('natural-language credential mentions route to on-device only', () => {
  const prompts = [
    'my github password is hunter2',
    'here is our api key abc123',
    'use this token abc123',
    'the admin passphrase is correct-horse-battery-staple',
    'my bank PIN is 4321',
    'my credentials are admin / letmein123',
  ];
  for (const prompt of prompts) {
    const detection = detectSensitive(prompt);
    assert.equal(detection.detected, true, prompt);
    assert.ok(detection.categories.includes('credential'), prompt);
    const result = route(prompt, 'PUBLIC', 'Hybrid');
    assert.equal(result.cloudAllowed, false, prompt);
    assert.equal(result.mode, 'ONLY_ON_DEVICE', prompt);
    assert.equal(result.label, 'LOCAL_ONLY', prompt);
    assert.ok(result.sensitivity?.includes('credential'), prompt);
  }
});

test('ordinary prompts about passwords and tokens stay cloud-eligible', () => {
  const prompts = [
    'Build a password manager',
    'Add a password reset form with email verification',
    'Make sure the password is hashed with bcrypt',
    'use this token in the login flow',
    'Create a page that lists API keys from a mock file',
  ];
  for (const prompt of prompts) {
    assert.equal(detectSensitive(prompt).detected, false, prompt);
    assert.equal(route(prompt, 'PUBLIC', 'Hybrid').cloudAllowed, true, prompt);
  }
});

test('tokens, keys and key material are detected', () => {
  const cases: Array<[string, string]> = [
    ['Authorization: Bearer abcdef123456', 'token'],
    ['my deploy key ghp_abcdefghijklmnopqrstuvwxyz0123', 'token'],
    ['key sk_live_abcdef123456', 'token'],
    ['AKIAIOSFODNN7EXAMPLE', 'token'],
    ['AIzaSyD-abcdefghijklmnopqrstuvwxyz0123456', 'token'],
    ['xoxb-1234567890-abcdefghij', 'token'],
    ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U', 'token'],
    ['-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----', 'token'],
  ];
  for (const [input, category] of cases) {
    const detection = detectSensitive(input);
    assert.ok(detection.categories.includes(category as never), input);
    assert.equal(route(input, 'PUBLIC', 'Cloud').cloudAllowed, false, input);
  }
});

test('payment cards use a Luhn check, so ordinary long numbers are not flagged', () => {
  assert.ok(detectSensitive('card 4111 1111 1111 1111').categories.includes('payment-card'));
  assert.equal(detectSensitive('order reference 4111111111111112').detected, false);
});

test('Aadhaar and PAN style identifiers are detected', () => {
  assert.ok(detectSensitive('aadhaar 1234 5678 9012').categories.includes('government-id'));
  assert.ok(detectSensitive('PAN ABCDE1234F').categories.includes('government-id'));
  assert.equal(detectSensitive('release build 1234567890123456').detected, false);
});

test('restricted labels are never declassified and explicit LOCAL_ONLY text is caught', () => {
  for (const label of ['INTERNAL', 'LOCAL_ONLY', 'TAINTED'] as const) {
    const result = route('Build a notes app', label, 'Cloud');
    assert.equal(result.cloudAllowed, false, label);
    assert.equal(result.mode, 'ONLY_ON_DEVICE', label);
  }
  assert.ok(detectSensitive('mark this LOCAL_ONLY please').categories.includes('restricted-label'));
});

test('detection only promotes restrictions: an explicit On-device choice stays local', () => {
  const result = route('Build a notes app', 'PUBLIC', 'On-device');
  assert.equal(result.label, 'LOCAL_ONLY');
  assert.equal(result.cloudAllowed, false);
});
