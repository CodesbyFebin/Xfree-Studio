// Production smoke test for a deployed Xfree Studio.
//
// Usage:
//   BASE_URL=https://xfree-studio.web.app node e2e/smoke.mjs
//
// It checks the live HTTP surface only: pages, the service worker and its
// precache list, the manifest, cache headers and basic security headers.
// It does not sign in, does not call any AI model and does not write anything.

const base = (process.env.BASE_URL || 'https://xfree-studio.web.app').replace(/\/+$/, '');
const results = [];
let failures = 0;

async function check(name, fn) {
  try {
    await fn();
    results.push(`PASS  ${name}`);
  } catch (error) {
    failures += 1;
    results.push(`FAIL  ${name}\n      ${error instanceof Error ? error.message : String(error)}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function get(path) {
  const response = await fetch(`${base}${path}`, { redirect: 'follow' });
  const text = await response.text();
  return { response, text, headers: response.headers };
}

await check('home page responds 200 with the app root', async () => {
  const { response, text, headers } = await get('/');
  assert(response.status === 200, `status ${response.status}`);
  assert(/text\/html/.test(headers.get('content-type') || ''), `content-type ${headers.get('content-type')}`);
  assert(text.includes('id="root"'), 'missing #root');
  assert((headers.get('x-content-type-options') || '').toLowerCase() === 'nosniff', 'missing X-Content-Type-Options: nosniff');
  assert(Boolean(headers.get('referrer-policy')), 'missing Referrer-Policy');
});

await check('/studio responds with the app shell', async () => {
  const { response, text } = await get('/studio');
  assert(response.status === 200, `status ${response.status}`);
  assert(text.includes('id="root"'), 'missing #root');
});

await check('manifest is served as a manifest and parses', async () => {
  const { response, text, headers } = await get('/manifest.webmanifest');
  assert(response.status === 200, `status ${response.status}`);
  assert(/manifest\+json|application\/json/.test(headers.get('content-type') || ''), `content-type ${headers.get('content-type')}`);
  const manifest = JSON.parse(text);
  assert(manifest.start_url === '/studio', `start_url ${manifest.start_url}`);
  assert(manifest.display === 'standalone', `display ${manifest.display}`);
  assert(Array.isArray(manifest.icons) && manifest.icons.length >= 3, 'icons missing');
});

let swBody = '';
await check('service worker is served uncached and is build-injected', async () => {
  const { response, text, headers } = await get('/sw.js');
  assert(response.status === 200, `status ${response.status}`);
  assert(/javascript/.test(headers.get('content-type') || ''), `content-type ${headers.get('content-type')}`);
  const cacheControl = (headers.get('cache-control') || '').toLowerCase();
  assert(cacheControl.includes('no-cache') || cacheControl.includes('no-store') || cacheControl.includes('max-age=0'), `cache-control ${cacheControl}`);
  assert(text.includes('xfree-studio-shell-'), 'cache prefix missing');
  assert(!text.includes('__XFREE_PRECACHE__') && !text.includes('__XFREE_BUILD_ID__'), 'placeholders were not injected');
  assert(/const BUILD_ID = '[0-9a-f]{12}';/.test(text), 'build id missing');
  swBody = text;
});

await check('every precached URL responds 200', async () => {
  const match = swBody.match(/const PRECACHE_URLS = (\[[\s\S]*?\]);/);
  assert(match, 'precache list not found in sw.js');
  const urls = JSON.parse(match[1]);
  assert(Array.isArray(urls) && urls.length > 0, 'precache list is empty');
  const failuresList = [];
  for (const url of urls) {
    const response = await fetch(`${base}${url}`, { redirect: 'follow' });
    if (response.status !== 200) failuresList.push(`${url} -> ${response.status}`);
  }
  assert(failuresList.length === 0, `non-200 precached URLs: ${failuresList.slice(0, 5).join(', ')}`);
});

await check('hashed assets are cached immutably', async () => {
  const match = swBody.match(/const PRECACHE_URLS = (\[[\s\S]*?\]);/);
  const urls = match ? JSON.parse(match[1]) : [];
  const asset = urls.find((url) => url.startsWith('/assets/'));
  assert(asset, 'no hashed asset in the precache list');
  const { headers } = await get(asset);
  const cacheControl = (headers.get('cache-control') || '').toLowerCase();
  assert(cacheControl.includes('immutable') && cacheControl.includes('max-age=31536000'), `cache-control ${cacheControl} for ${asset}`);
});

console.log(results.join('\n'));
console.log(`\n${base}: ${results.length - failures}/${results.length} smoke checks passed.`);
process.exit(failures ? 1 : 0);
