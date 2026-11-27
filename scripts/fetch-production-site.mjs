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
const STATIC_FILE = /\.(?:m?js|css|json|svg|png|jpe?g|webp|gif|mp3|wav|woff2?|ttf|otf|html)$/i;
const STATIC_ROOTS = ['/assets/', '/audio/', '/art/', '/sakuga-adapter/', '/sakuga-vfx/', '/vendor/'];

function normalizePath(url) {
  if (url.pathname.startsWith('/assets/')) {
    const parts = url.pathname.split('/');
    parts[parts.length - 1] = parts.at(-1).toLowerCase();
    url.pathname = parts.join('/');
  }
  return url;
}

function enqueue(raw, from, required = false) {
  try {
    if (!raw || /[\${}]/.test(raw)) return;
    const url = normalizePath(new URL(raw, from));
    if (url.origin !== origin || !/^https?:$/.test(url.protocol)) return;
    if (url.pathname !== '/' && !STATIC_ROOTS.some(root => url.pathname.startsWith(root))) return;
    if (url.pathname !== '/' && !STATIC_FILE.test(url.pathname)) return;
    url.hash = '';
    url.search = '';
    if (url.pathname === '/') url.pathname = '/index.html';
    const key = url.href;
    if (queued.has(key) || downloaded.has(key)) return;
    queued.add(key);
    queue.push({ url, required });
  } catch {}
}

// Netlify's deployed JavaScript chunks use mixed-case import strings while
// the published file names are lowercase. Android's packaged WebView is
// case-sensitive, so normalize local file basenames in HTML/JS/CSS before
// packaging the site.
function normalizeAssetReferences(text) {
  return text.replace(/(["'\u0060])((?:\.{1,2}\/|\/)?(?:assets|audio|art|sakuga-adapter|sakuga-vfx|vendor)\/[^"'\u0060?#]+?\.(?:m?js|css|json|svg|png|jpe?g|webp|gif|mp3|wav|woff2?|ttf|otf|html))(\?[^"'\u0060]*)?(["'\u0060])/gi,
    (_match, quote, ref, query = '', end = quote) => {
      const parts = ref.split('/');
      parts[parts.length - 1] = parts.at(-1).toLowerCase();
      return quote + parts.join('/') + query + end;
    });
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
      /["'\u0060]((?:\.{1,2}\/|\/|assets\/|audio\/|art\/|sakuga-adapter\/|sakuga-vfx\/|vendor\/)[^"'\u0060\s?#]+\.(?:m?js|css|json|svg|png|jpe?g|webp|gif|mp3|wav|woff2?|ttf|otf|html))(?:\?[^"'\u0060]*)?["'\u0060]/gi
    ]) {
      for (const m of text.matchAll(re)) refs.push(m[1]);
    }
  }
  if (type.includes('json')) {
    try {
      const json = JSON.parse(text);
      const collect = value => {
        if (typeof value === 'string' && STATIC_FILE.test(value.split(/[?#]/)[0])) refs.push(value);
        else if (Array.isArray(value)) value.forEach(collect);
        else if (value && typeof value === 'object') Object.values(value).forEach(collect);
      };
      collect(json);
      if (Array.isArray(json.items)) {
        for (const item of json.items) for (const file of item.files || []) {
          if (file.path && !file.path.startsWith('~')) refs.push('/sakuga-vfx/' + file.path.replace(/^\/+/, ''));
        }
      }
    } catch {}
  }
  for (const ref of refs) enqueue(ref, from, /\.(?:m?js|css)$/i.test(ref));
}

enqueue('/', site, true);

// Explicit runtime assets from the Nexus deployment archive. This prevents
// computed imports used by the animation/effects page from being missed by
// static import discovery.
for (const p of [
  '/assets/index-ctmwdhan.js',
  '/assets/index-cexijkkq.css',
  '/assets/applayout-bocxczcx.js',
  '/assets/applayout-cmxtwbuk.css',
  '/assets/authpage-c7kcbnko.js',
  '/assets/channelpage-csh3rpol.js',
  '/assets/dmhomeview-bfrbpg0b.js',
  '/assets/dmpage-ae6xc5vj.js',
  '/assets/friendspage-dg62hgy1.js',
  '/assets/friendspage-cruqa-jj.css',
  '/assets/invitepage-bq-eqtox.js',
  '/assets/messageinput-bxmpqcat.js',
  '/assets/messageinput-b9nsjpj7.css',
  '/assets/sakugapage-c62hyluo.js',
  '/assets/sakugapage-udycn6af.css',
  '/assets/settingspage-b9oy0lhs.js',
  '/assets/loader-circle-bpirwxb4.js',
  '/assets/server.service-csmwzrsk.js',
  '/assets/types-jpb1siag.js',
  '/audio/anime-message.mp3',
  '/art/sakura-afterglow.svg',
  '/sakuga-adapter/gallery-bridge.js',
  '/sakuga-adapter/effects-desk.js',
  '/sakuga-adapter/motion-prelude.js',
  '/sakuga-adapter/source-manifest.json',
  '/sakuga-vfx/core.js',
  '/sakuga-vfx/registry.json',
  '/sakuga-vfx/button/button.js',
  '/sakuga-vfx/checkbox/checkbox.js',
  '/sakuga-vfx/input/input.js',
  '/sakuga-vfx/radio/radio.js',
  '/sakuga-vfx/progress/progress.js',
  '/sakuga-vfx/rating/rating.js',
  '/sakuga-vfx/slider/slider.js',
  '/sakuga-vfx/tabs/tabs.js',
  '/sakuga-vfx/toggle/toggle.js',
  '/sakuga-vfx/tooltip/tooltip.js',
  '/sakuga-vfx/toast/toast.js',
  '/sakuga-vfx/toggle/frames.webp',
  '/sakuga-vfx/art/words/don.webp',
  '/sakuga-vfx/art/words/gogo.webp',
  '/sakuga-vfx/art/words/kachi.webp',
  '/sakuga-vfx/art/words/pon.webp',
  '/sakuga-vfx/art/words/shu.webp',
  '/sakuga-vfx/art/words/zuza.webp',
  '/vendor/sakuga/button.js'
]) enqueue(p, site, /\.(?:m?js|css)$/.test(p) || p === '/audio/anime-message.mp3');

await fs.rm(output, { recursive: true, force: true });
await fs.mkdir(output, { recursive: true });

while (queue.length) {
  if (downloaded.size >= MAX_FILES) throw new Error(\`Stopped after \${MAX_FILES} files; refusing an unexpectedly large site mirror.\`);
  const { url, required } = queue.shift();
  try {
    const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30000) });
    if (!response.ok) {
      if (required) requiredFailures.push(\`\${response.status} \${url.pathname}\`);
      continue;
    }
    let bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_FILE_BYTES) throw new Error(\`Asset too large: \${url.pathname} (\${bytes.length} bytes)\`);
    const finalUrl = normalizePath(new URL(response.url));
    if (finalUrl.origin !== origin) continue;
    const rel = decodeURIComponent(finalUrl.pathname).replace(/^\/+/, '') || 'index.html';
    const target = path.resolve(output, rel);
    if (!target.startsWith(output + path.sep)) throw new Error(\`Unsafe asset path: \${rel}\`);
    const type = (response.headers.get('content-type') || '').split(';')[0].toLowerCase();
    if (type.startsWith('text/') || type.includes('javascript') || type.includes('json') || STATIC_FILE.test(rel)) {
      const normalized = normalizeAssetReferences(bytes.toString('utf8'));
      bytes = Buffer.from(normalized, 'utf8');
    }
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, bytes);
    downloaded.add(finalUrl.href);
    if (type.startsWith('text/') || type.includes('javascript') || type.includes('json') || /\.(?:html|js|mjs|css|json)$/i.test(rel)) {
      discover(bytes.toString('utf8'), type, finalUrl);
    }
  } catch (error) {
    if (required) requiredFailures.push(\`\${url.pathname}: \${error.message}\`);
  }
}

if (requiredFailures.length) {
  throw new Error('Required app files could not be downloaded:\n' + requiredFailures.join('\n'));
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
if (!files.some(f => path.basename(f) === 'index.html')) throw new Error('The Nexus website root did not contain index.html.');
if (!files.some(f => f.endsWith('/assets/index-ctmwdhan.js'))) throw new Error('The main Nexus JavaScript bundle is missing.');
if (!files.some(f => f.endsWith('/assets/index-cexijkkq.css'))) throw new Error('The main Nexus stylesheet is missing.');
if (!files.some(f => f.endsWith('/audio/anime-message.mp3'))) throw new Error('The custom Nexus message sound is missing.');
console.log(\`Mirrored \${files.length} Nexus website files. Case-sensitive local asset paths have been normalized for Android.\`);
