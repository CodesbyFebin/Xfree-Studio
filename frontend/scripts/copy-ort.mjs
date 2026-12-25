// Copies the ONNX Runtime Web WASM runtime from node_modules into dist/ort so
// the app serves it from its own origin (no CDN) and the service worker can
// cache it. Runs after vite build and before build-sw.mjs so the build id
// covers these files.
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const source = path.join(root, 'node_modules', 'onnxruntime-web', 'dist');
const target = path.join(root, 'dist', 'ort');
const files = [
  // Transformers.js v4 loads the asyncify build for text generation; the
  // jsep build backs WebGPU and the plain build is the generic fallback.
  'ort-wasm-simd-threaded.asyncify.mjs',
  'ort-wasm-simd-threaded.asyncify.wasm',
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
];

fs.mkdirSync(target, { recursive: true });
let bytes = 0;
for (const file of files) {
  const from = path.join(source, file);
  if (!fs.existsSync(from)) {
    console.warn(`copy-ort: ${file} not found in onnxruntime-web/dist (skipped)`);
    continue;
  }
  fs.copyFileSync(from, path.join(target, file));
  bytes += fs.statSync(from).size;
}
console.log(`Copied ONNX Runtime WASM files to dist/ort (${(bytes / 1024 / 1024).toFixed(1)} MB).`);
