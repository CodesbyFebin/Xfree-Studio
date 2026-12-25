import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTEXT_TOKEN_BUDGET, maxNewTokensFor, modelEligibility, preferredOnnxDevice, resolveOnnxDevice, stripReasoning } from '../src/onnxEngine';
import { DEFAULT_ONNX_MODEL, ONNX_MODELS, modelSpec, preferredInstalledModel } from '../src/onnxModels';

test('every registry model is pinned to a revision with hashed files and a licence', () => {
  assert.ok(ONNX_MODELS.length >= 1);
  for (const model of ONNX_MODELS) {
    assert.match(model.id, /^[\w.-]+\/[\w.-]+$/);
    assert.match(model.revision, /^[0-9a-f]{40}$/, `${model.id} revision`);
    assert.ok(model.approxSizeMb > 50);
    assert.ok(model.license.length > 0);
    assert.ok(model.files.some((file) => file.path.endsWith('.onnx')), `${model.id} weights`);
    for (const file of model.files) {
      assert.match(file.sha256, /^[0-9a-f]{64}$/, `${model.id} ${file.path} sha256`);
      assert.ok(file.size > 0);
    }
  }
  assert.ok(modelSpec(DEFAULT_ONNX_MODEL));
  assert.equal(modelSpec('not/a-model'), undefined);
});

test('the largest installed model is preferred, with the baseline as fallback', () => {
  const ids = ONNX_MODELS.map((model) => model.id);
  const largest = [...ONNX_MODELS].sort((a, b) => b.approxSizeMb - a.approxSizeMb)[0];
  assert.equal(preferredInstalledModel([ids[0]])?.id, ids[0]);
  if (ids.length > 1) assert.equal(preferredInstalledModel([...ids].reverse())?.id, largest.id);
  assert.equal(preferredInstalledModel([]), null);
});

test('hardware eligibility blocks a WebGPU-only model on the WASM backend', () => {
  const gpuOnly = ONNX_MODELS.find((model) => model.requirements?.requiresWebGpu);
  assert.ok(gpuOnly, 'a model with a WebGPU requirement exists in the registry');
  const blocked = modelEligibility(gpuOnly, 'wasm', 8);
  assert.equal(blocked.eligible, false);
  assert.match(blocked.reason || '', /WebGPU/);
  assert.equal(modelEligibility(gpuOnly, 'webgpu', 8).eligible, true);
  assert.equal(modelEligibility(gpuOnly, 'webgpu', 4).eligible, false, 'too little memory');
  const baseline = modelSpec(DEFAULT_ONNX_MODEL)!;
  assert.equal(modelEligibility(baseline, 'wasm', null).eligible, true);
  assert.equal(modelEligibility(baseline, null, null).eligible, false, 'no WebAssembly');
});

test('reasoning blocks are stripped and reasoning-only answers are rejected', () => {
  assert.equal(stripReasoning('<think>hidden chain</think>\n\n**Outcome:** notes app'), '**Outcome:** notes app');
  assert.equal(stripReasoning('Answer first <think>x</think> then more'), 'Answer first  then more');
  assert.equal(stripReasoning('<think>never closed because tokens ran out'), '');
  assert.equal(stripReasoning('plain answer'), 'plain answer');
});

test('the ONNX device choice is WebGPU when exposed, else WASM, else unavailable', () => {
  assert.equal(preferredOnnxDevice({ wasm: true, webgpu: true, threads: false, memoryGb: 8 }), 'webgpu');
  assert.equal(preferredOnnxDevice({ wasm: true, webgpu: false, threads: false, memoryGb: 8 }), 'wasm');
  assert.equal(preferredOnnxDevice({ wasm: false, webgpu: true, threads: false, memoryGb: 8 }), null);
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

test('the token budget is larger on WebGPU than on the CPU backend and the context budget is bounded', () => {
  assert.ok(maxNewTokensFor('webgpu') > maxNewTokensFor('wasm'));
  assert.ok(CONTEXT_TOKEN_BUDGET > 1000 && CONTEXT_TOKEN_BUDGET < 8192);
});
