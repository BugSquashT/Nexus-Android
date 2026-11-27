import fs from 'node:fs/promises';
import path from 'node:path';

const site = new URL(process.env.NEXUS_SITE_URL || 'https://nexus-talk.netlify.app/');
const origin = site.origin;
const output = path.resolve('www');
const queue = [];
const queued = new Set();
const downloaded = new Set();
const requiredFailures = [];
const MAX_FILES = 250;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

function enqueue(raw, from, required = false) {
  try {
    const url = new URL(raw, from);
    if (url.origin !== origin || !/^https?:$/.test(url.protocol)) return;
    url.hash = '';
    // Ignore query strings: production assets are fingerprinted by their path.
    url.search = '';
    if (url.pathname === '/') url.pathname = '/index.html';
    const key = url.href;
    if (queued.has(key) || downloaded.has(key)) return;
    queued.add(key);
    queue.push({ url, required });
  } catch {}
}

function discover(text, type, from) {
  const refs = [];
  if (type === 'text/html') {
    for (const m of text.matchAll(/\b(?:src|href|poster)\s*=\s*["']([^"'#]+)["']/gi)) refs.push(m[1]);
  }
  if (type === 'text/css') {
    for (const m of text.matchAll(/url\(\s*["']?([^)"']+)["']?\s*\)/gi)) refs.push(m[1]);
    for (const m of text.matchAll(/@import\s+(?:url\()?\s*["']([^"']+)["']/gi)) refs.push(m[1]);
  }
  if (type.includes('javascript') || /\.m?js$/i.test(from.pathname)) {
    for (const re of [
      /\bfrom\s*["']([^"']+)["']/g,
      /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
      /\bnew\s+URL\(\s*["']([^"']+)["']/g,
      /["'`]((?:\.\.\/|\.\/|\/|assets\/)[^"'`\s?#]+\.(?:m?js|css|json|svg|png|jpe?g|webp|gif|mp3|wav|woff2?|ttf|otf))(?:\?[^"'`]*)?["'`]/gi
    ]) {
      for (const m of text.matchAll(re)) refs.push(m[1]);
    }
  }
  if (type.includes('json') && /registry\.json$/i.test(from.pathname)) {
    try {
      const json = JSON.parse(text);
      for (const item of json.items || []) {
        for (const file of item.files || []) {
          if (file.path) refs.push('/sakuga-vfx/' + file.path.replace(/^\/+/, ''));
        }
      }
    } catch {}
  }
  for (const ref of refs) {
    if (!ref || /^(?:data:|blob:|https?:|mailto:|tel:|#)/i.test(ref)) continue;
    enqueue(ref, from, /\.(?:m?js|css)$/i.test(ref));
  }
}

enqueue('/', site, true);
// Include runtime-loaded folders referenced through computed paths in the production bundle.
for (const p of [
  '/sakuga-vfx/registry.json',
  '/sakuga-vfx/core.js',
  '/sakuga-adapter/source-manifest.json',
  '/sakuga-adapter/gallery-bridge.js',
  '/sakuga-adapter/motion-prelude.js',
  '/sakuga-adapter/effects-desk.js',
  '/art/sakura-afterglow.svg',
  '/audio/anime-message.mp3'
]) enqueue(p, site, false);

await fs.rm(output, { recursive: true, force: true });
await fs.mkdir(output, { recursive: true });

while (queue.length) {
  if (downloaded.size >= MAX_FILES) throw new Error(`Stopped after ${MAX_FILES} files; refusing an unexpectedly large site mirror.`);
  const { url, required } = queue.shift();
  try {
    const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30000) });
    if (!response.ok) {
      if (required || /\.(?:m?js|css)$/i.test(url.pathname)) requiredFailures.push(`${response.status} ${url.pathname}`);
      continue;
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_FILE_BYTES) throw new Error(`Asset too large: ${url.pathname} (${bytes.length} bytes)`);
    const finalUrl = new URL(response.url);
    if (finalUrl.origin !== origin) continue;
    const rel = decodeURIComponent(finalUrl.pathname).replace(/^\/+/, '') || 'index.html';
    const target = path.resolve(output, rel);
    if (!target.startsWith(output + path.sep)) throw new Error(`Unsafe asset path: ${rel}`);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, bytes);
    downloaded.add(finalUrl.href);
    const type = (response.headers.get('content-type') || '').split(';')[0].toLowerCase();
    if (type.startsWith('text/') || type.includes('javascript') || type.includes('json') || /\.(?:html|js|mjs|css|json)$/i.test(rel)) {
      discover(bytes.toString('utf8'), type, finalUrl);
    }
  } catch (error) {
    requiredFailures.push(`${url.pathname}: ${error.message}`);
  }
}

if (requiredFailures.length) {
  throw new Error('Some required app files could not be downloaded:\n' + requiredFailures.join('\n'));
}
const files = [];
async function walk(dir) {
  for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) await walk(full);
    else files.push(full);
  }
}
await walk(output);
if (!files.some(f => path.basename(f) === 'index.html')) {
  throw new Error('The Nexus website root did not contain index.html.');
}
console.log(`Mirrored ${files.length} Nexus website files from ${origin} into www/.`);
