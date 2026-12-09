import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../www-marketing/dist/', import.meta.url));
const { site, pages } = JSON.parse(await readFile(path.join(dist, 'content-index.json'), 'utf8'));
const host = new URL(site).hostname;
const key = process.env.XFREE_INDEXNOW_KEY;
if (!key || !/^[a-fA-F0-9-]{8,128}$/.test(key)) throw new Error('Set XFREE_INDEXNOW_KEY to the key assigned to this host');

const keyFile = key + '.txt';
const keyLocation = new URL(keyFile, site).href;
const [command, ...routes] = process.argv.slice(2);
if (command === 'stage' && routes.length === 0) {
  await writeFile(path.join(dist, keyFile), key + '\n');
  console.log('Staged the IndexNow ownership file at ' + keyLocation);
} else if (command === 'submit' && routes.length > 0) {
  const inventory = new Set(pages.map(({ url }) => url));
  const urlList = [...new Set(routes.map((route) => new URL(route, site).href))];
  if (urlList.some((url) => !inventory.has(url))) throw new Error('Submit only URLs in the built public index');
  const proof = await fetch(keyLocation, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!proof.ok || (await proof.text()).trim() !== key) throw new Error('The deployed ownership file did not verify');
  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ host, key, keyLocation, urlList }),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status !== 200 && response.status !== 202) throw new Error('IndexNow returned HTTP ' + response.status);
  console.log('IndexNow returned HTTP ' + response.status + ' for ' + urlList.length + ' URLs');
} else {
  throw new Error('Usage: node scripts/indexnow.mjs stage | submit /changed-route/');
}
