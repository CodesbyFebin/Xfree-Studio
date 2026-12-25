import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createChromePromptSession,
  firebaseOnDeviceStatus,
  generateLocalBrief,
  pickLocalEngine,
  probeChromePromptApi,
} from '../src/localEngine';

function fakeScope(availability: string | (() => Promise<string>) | null, promptResult = 'Outcome: notes\nMVP: small') {
  const calls: Array<Record<string, unknown>> = [];
  const sessions = { destroyed: 0 };
  const LanguageModel = availability === null ? undefined : {
    availability: typeof availability === 'function' ? availability : async () => availability,
    create: async (options: Record<string, unknown>) => {
      calls.push(options);
      return {
        prompt: async () => promptResult,
        destroy: () => { sessions.destroyed += 1; },
      };
    },
  };
  return { scope: { LanguageModel }, calls, sessions };
}

test('the Prompt API probe reports each availability state', async () => {
  assert.equal((await probeChromePromptApi({})).state, 'unavailable');
  for (const state of ['available', 'downloadable', 'downloading', 'unavailable']) {
    assert.equal((await probeChromePromptApi(fakeScope(state).scope)).state, state);
  }
  assert.equal((await probeChromePromptApi(fakeScope(() => { throw new Error('boom'); }).scope)).state, 'unknown');
});

test('auto prefers the direct Prompt API and falls back to the Firebase on-device path', () => {
  const firebase = firebaseOnDeviceStatus();
  const chromeAvailable = { id: 'chrome-prompt-api' as const, state: 'available' as const, detail: '' };
  const chromeMissing = { id: 'chrome-prompt-api' as const, state: 'unavailable' as const, detail: '' };
  assert.equal(pickLocalEngine([chromeAvailable, firebase], 'auto'), 'chrome-prompt-api');
  assert.equal(pickLocalEngine([chromeMissing, firebase], 'auto'), 'firebase-on-device');
  assert.equal(pickLocalEngine([{ ...chromeAvailable, state: 'downloadable' }, firebase], 'auto'), 'chrome-prompt-api');
});

test('a specifically requested engine is returned only when it is usable', () => {
  const firebase = firebaseOnDeviceStatus();
  const chromeMissing = { id: 'chrome-prompt-api' as const, state: 'unavailable' as const, detail: '' };
  assert.equal(pickLocalEngine([chromeMissing, firebase], 'chrome-prompt-api'), null);
  assert.equal(pickLocalEngine([chromeMissing, firebase], 'firebase-on-device'), 'firebase-on-device');
});

test('a session declares the prompt language and the system prompt, then is destroyed', async () => {
  const { scope, calls, sessions } = fakeScope('available');
  const session = await createChromePromptSession({ languages: ['ml', 'en'], systemPrompt: 'Be brief.', scope });
  assert.equal((calls[0].expectedInputs as Array<{ languages: string[] }>)[0].languages[0], 'ml');
  assert.equal((calls[0].initialPrompts as Array<{ content: string }>)[0].content, 'Be brief.');
  await session.prompt('hello');
  session.destroy?.();
  assert.equal(sessions.destroyed, 1);
});

test('generateLocalBrief runs on-device, applies the language instruction and closes the session', async () => {
  const { scope, calls, sessions } = fakeScope('available');
  const result = await generateLocalBrief({ idea: 'A notes app', instruction: 'Write the entire response in Malayalam (ml).', languages: ['ml', 'en'], scope });
  assert.equal(result.engine, 'chrome-prompt-api');
  assert.match(result.text, /Outcome/);
  assert.equal(typeof result.latencyMs, 'number');
  assert.equal(sessions.destroyed, 1);
  const prompt = (calls[0].initialPrompts as Array<{ content: string }>)[0].content;
  assert.match(prompt, /Never claim you executed code/);
});

test('a missing Prompt API is reported as a blocked local engine, not a crash', async () => {
  await assert.rejects(() => generateLocalBrief({ idea: 'x', scope: {} }), /BLOCKED: the built-in LanguageModel/);
});

test('auto picks an installed ONNX model after the Prompt API and never a model that still needs downloading', () => {
  const firebase = firebaseOnDeviceStatus();
  const chromeMissing = { id: 'chrome-prompt-api' as const, state: 'unavailable' as const, detail: '' };
  const onnxInstalled = { id: 'onnx-wasm' as const, state: 'available' as const, detail: '' };
  const onnxDownloadable = { id: 'onnx-wasm' as const, state: 'downloadable' as const, detail: '' };
  const onnxWebgpu = { id: 'onnx-webgpu' as const, state: 'available' as const, detail: '' };
  assert.equal(pickLocalEngine([chromeMissing, onnxWebgpu, onnxInstalled, firebase], 'auto'), 'onnx-webgpu');
  assert.equal(pickLocalEngine([chromeMissing, { ...onnxWebgpu, state: 'unavailable' as const }, onnxInstalled, firebase], 'auto'), 'onnx-wasm');
  assert.equal(pickLocalEngine([chromeMissing, onnxDownloadable, firebase], 'auto'), 'firebase-on-device');
  assert.equal(pickLocalEngine([chromeMissing, onnxDownloadable, firebase], 'onnx-wasm'), null);
});

test('an installed ONNX model beats a Prompt API model that still needs a browser download', () => {
  const firebase = firebaseOnDeviceStatus();
  const chromeDownloadable = { id: 'chrome-prompt-api' as const, state: 'downloadable' as const, detail: '' };
  const onnxInstalled = { id: 'onnx-wasm' as const, state: 'available' as const, detail: '' };
  assert.equal(pickLocalEngine([chromeDownloadable, onnxInstalled, firebase], 'auto'), 'onnx-wasm');
  assert.equal(pickLocalEngine([{ ...chromeDownloadable, state: 'available' as const }, onnxInstalled, firebase], 'auto'), 'chrome-prompt-api');
});
