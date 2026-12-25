import assert from 'node:assert/strict';
import { test } from 'node:test';
import { route } from '../src/privacy';

test('credential markers deny cloud routing in every mode', () => {
  for (const input of ['Bearer example12345', 'refresh_token: example', 'client-secret=example', 'Authorization: example', 'ghp_example', 'sk_test_example']) {
    for (const mode of ['Hybrid', 'Cloud', 'On-device'] as const) {
      const result = route(input, 'PUBLIC', mode);
      assert.equal(result.cloudAllowed, false);
      assert.equal(result.mode, 'ONLY_ON_DEVICE');
    }
  }
});
test('ordinary public prompts retain hybrid routing', () => {
  assert.equal(route('Build a notes app', 'PUBLIC', 'Hybrid').mode, 'PREFER_ON_DEVICE');
});
test('explicit restricted labels cannot route to cloud', () => {
  for (const label of ['INTERNAL', 'LOCAL_ONLY', 'TAINTED'] as const) {
    assert.equal(route('Build a notes app', label, 'Hybrid').cloudAllowed, false);
  }
});
