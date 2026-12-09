/**
 * The Studio is served from https://xfree.in/studio/. Every internal link in the built
 * output must stay inside that base, or a click silently leaves the app for a marketing
 * path that does not exist.
 *
 * Runs after prerender, over dist/**\/*.html. Idempotent: anything already under
 * /studio, /assets or external is left alone.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const dist = path.join(process.cwd(), 'dist');
const KEEP = ['/studio', '/assets', '/xfree_'];
let rewritten = 0;
let files = 0;

async function walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { await walk(full); continue; }
    if (!entry.name.endsWith('.html')) continue;
    const before = await fs.readFile(full, 'utf8');
    const after = before.replace(/href="(\/[^"]*)"/g, (match, target) => {
      if (KEEP.some((prefix) => target === prefix || target.startsWith(prefix + '/') || target.startsWith(prefix))) return match;
      rewritten += 1;
      return `href="/studio${target}"`;
    });
    if (after !== before) { await fs.writeFile(full, after); files += 1; }
  }
}

await walk(dist);
console.log(`prefix-studio-links: ${rewritten} links across ${files} files`);
