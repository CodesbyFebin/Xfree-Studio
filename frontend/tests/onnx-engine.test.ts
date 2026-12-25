import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ONNX_MODELS, preferredOnnxDevice } from '../src/onnxEngine';

test('the model registry is explicit about the model, size and licence', () => {
  assert.ok(ONNX_MODELS.length >= 1);
  for (const model of ONNX_MODELS) {
    assert.match(model.id, /^[\w.-]+\/[\w.-]+$/);
    assert.ok(model.approxSizeMb > 50);
    assert.ok(model.license.length > 0);
    assert.ok(model.languages.length > 0);
  }
});

test('the ONNX device choice is WebGPU when exposed, else WASM, else unavailable', () => {
  assert.equal(preferredOnnxDevice({ wasm: true, webgpu: true, threads: false }), 'webgpu');
  assert.equal(preferredOnnxDevice({ wasm: true, webgpu: false, threads: false }), 'wasm');
  assert.equal(preferredOnnxDevice({ wasm: false, webgpu: true, threads: false }), null);
});
