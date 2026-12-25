import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ONNX_MODELS, preferredOnnxDevice, resolveOnnxDevice } from '../src/onnxEngine';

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

test('resolveOnnxDevice asks for a real WebGPU adapter and falls back to WASM', async () => {
  const withAdapter = { WebAssembly: {}, navigator: { gpu: { requestAdapter: async () => ({}) } } };
  const noAdapter = { WebAssembly: {}, navigator: { gpu: { requestAdapter: async () => null } } };
  const throwingAdapter = { WebAssembly: {}, navigator: { gpu: { requestAdapter: async () => { throw new Error('no gpu'); } } } };
  const noGpu = { WebAssembly: {}, navigator: {} };
  const noWasm = { navigator: { gpu: { requestAdapter: async () => ({}) } } };
  assert.equal(await resolveOnnxDevice(withAdapter), 'webgpu');
  assert.equal(await resolveOnnxDevice(noAdapter), 'wasm');
  assert.equal(await resolveOnnxDevice(throwingAdapter), 'wasm');
  assert.equal(await resolveOnnxDevice(noGpu), 'wasm');
  assert.equal(await resolveOnnxDevice(noWasm), null);
});
