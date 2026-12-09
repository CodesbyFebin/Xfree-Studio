import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { load } from 'cheerio';
import TurndownService from 'turndown';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

const defaultRoot = fileURLToPath(new URL('../www-marketing/dist/', import.meta.url));
const root = path.resolve(process.env.XFREE_PUBLIC_DIR || defaultRoot);
const { site, pages } = JSON.parse(await readFile(path.join(root, 'content-index.json'), 'utf8'));
const { hosting } = JSON.parse(await readFile(new URL('../firebase.json', import.meta.url), 'utf8'));
const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' });
const publicPages = new Map(pages.map(({ url }) => {
  const { pathname } = new URL(url);
  const file = path.join(root, pathname, 'index.html');
  return [pathname, { url, file }];
}));

async function markdown({ file, url }) {
  const $ = load(await readFile(file, 'utf8'));
  const content = $('main').first();
  const fallback = content.length ? content : $('body');
  fallback.find('script, style, noscript, nav, footer').remove();
  fallback.find('a[href], img[src]').each((_, element) => {
    const attribute = element.name === 'a' ? 'href' : 'src';
    try {
      const target = new URL($(element).attr(attribute), url);
      if (['http:', 'https:', 'mailto:'].includes(target.protocol)) $(element).attr(attribute, target.href);
      else $(element).removeAttr(attribute);
    } catch {
      $(element).removeAttr(attribute);
    }
  });
  return turndown.turndown(fallback.html() ?? '').trim() + '\n';
}

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  if (req.path === '/studio' || req.path.startsWith('/studio/')) res.set('X-Robots-Tag', 'noindex, follow');
  next();
});

app.get('/healthz', (_, res) => res.json({ status: 'ok' }));
app.all('/mcp', (req, res, next) => {
  // Native MCP clients omit Origin. This public endpoint has no browser clients.
  if (req.headers.origin) return res.sendStatus(403);
  if (req.method !== 'POST') return res.set('Allow', 'POST').sendStatus(405);
  res.set('Cache-Control', 'no-store');
  next();
}, express.json({ limit: '64kb' }), async (req, res) => {
  const server = new McpServer({ name: 'xfree-public-docs', version: '1.0.0' });
  for (const entry of publicPages.values()) {
    const route = new URL(entry.url).pathname;
    if (!route.startsWith('/docs/')) continue;
    server.registerResource(route, entry.url, { mimeType: 'text/markdown' }, async (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'text/markdown', text: await markdown(entry) }],
    }));
  }
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => { void server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

for (const { source, destination, type } of hosting.redirects) {
  app.get(source, (_, res) => res.redirect(type, destination));
}

app.get(/.*/, async (req, res, next) => {
  if (!req.path.endsWith('/') && publicPages.has(req.path + '/')) {
    const query = req.url.slice(req.path.length);
    return res.redirect(301, req.path + '/' + query);
  }
  const entry = publicPages.get(req.path);
  if (!entry) return next();
  res.vary('Accept');
  const media = req.accepts(['text/html', 'text/markdown']);
  if (media === 'text/markdown') {
    return res.type('text/markdown').set('Link', `<${entry.url}>; rel="canonical"`).send(await markdown(entry));
  }
  if (media !== 'text/html') return res.sendStatus(406);
  return res.sendFile(entry.file);
});

app.use(express.static(root));
app.use((_, res) => res.status(404).sendFile(path.join(root, '404.html')));
app.listen(Number(process.env.PORT || 8080), process.env.XFREE_BIND || '0.0.0.0', () => {
  console.log(`Serving ${site} content`);
});
