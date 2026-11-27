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
const EXTENSIONS = /\.(?:m?js|css|json|svg|png|jpe?g|webp|gif|mp3|wav|woff2?|ttf|otf|html)$/i;
const ROOT_ASSETS = new Set(['/favicon.svg', '/appearance-init.js']);
const STATIC_ROOTS = ['/assets/', '/audio/', '/art/', '/sakuga-adapter/', '/sakuga-vfx/', '/vendor/'];

function isLocalReference(value) {
  return value.startsWith('/') || value.startsWith('./') || value.startsWith('../') ||
    value.startsWith('assets/') || value.startsWith('audio/') || value.startsWith('art/') ||
    value.startsWith('sakuga-adapter/') || value.startsWith('sakuga-vfx/') || value.startsWith('vendor/');
}

function normalizeUrl(url) {
  if (url.pathname.startsWith('/assets/')) {
    const parts = url.pathname.split('/');
    parts[parts.length - 1] = parts[parts.length - 1].toLowerCase();
    url.pathname = parts.join('/');
  }
  return url;
}

function enqueue(raw, from, required) {
  try {
    if (!raw || !isLocalReference(raw)) return;
    if (raw.includes('$') && raw.includes('{')) return;
    const url = normalizeUrl(new URL(raw, from));
    if (url.origin !== origin || !/^https?:$/.test(url.protocol)) return;
    const allowedRoot = url.pathname === '/' || ROOT_ASSETS.has(url.pathname) ||
      STATIC_ROOTS.some(root => url.pathname.startsWith(root));
    if (!allowedRoot) return;
    if (url.pathname !== '/' && !EXTENSIONS.test(url.pathname)) return;
    url.hash = '';
    url.search = '';
    if (url.pathname === '/') url.pathname = '/index.html';
    if (url.pathname.startsWith('/assets/')) {
      const parts = url.pathname.split('/');
      parts[parts.length - 1] = parts[parts.length - 1].toLowerCase();
      url.pathname = parts.join('/');
    }
    const key = url.href;
    if (queued.has(key) || downloaded.has(key)) return;
    queued.add(key);
    queue.push({ url, required: !!required });
  } catch {}
}

function normalizeReferences(text) {
  // Vite generated chunk names in this export use lowercase on disk but
  // mixed case in HTML/ES module specifiers. Android's WebView is case-sensitive.
  return text.replace(/(["'])([^"']+\.(?:m?js|css|json|svg|png|jpe?g|webp|gif|mp3|wav|woff2?|ttf|otf|html))(["'])/gi,
    function (_match, open, ref, close) {
      if (!isLocalReference(ref)) return open + ref + close;
      if (ref.includes('$') && ref.includes('{')) return open + ref + close;
      const parts = ref.split('/');
      parts[parts.length - 1] = parts[parts.length - 1].toLowerCase();
      return open + parts.join('/') + close;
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
    const patterns = [
      /\bfrom\s*["']([^"']+)["']/g,
      /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
      /\bnew\s+URL\(\s*["']([^"']+)["']/g,
      /["']((?:\.{1,2}\/|\/|assets\/|audio\/|art\/|sakuga-adapter\/|sakuga-vfx\/|vendor\/)[^"'\s?#]+\.(?:m?js|css|json|svg|png|jpe?g|webp|gif|mp3|wav|woff2?|ttf|otf|html))["']/gi
    ];
    for (const re of patterns) {
      for (const m of text.matchAll(re)) refs.push(m[1]);
    }
  }
  if (type.includes('json')) {
    try {
      const json = JSON.parse(text);
      const collect = function (value) {
        if (typeof value === 'string' && EXTENSIONS.test(value.split(/[?#]/)[0])) refs.push(value);
        else if (Array.isArray(value)) value.forEach(collect);
        else if (value && typeof value === 'object') Object.values(value).forEach(collect);
      };
      collect(json);
      if (Array.isArray(json.items)) {
        for (const item of json.items) {
          for (const file of item.files || []) {
            if (file.path && !file.path.startsWith('~')) refs.push('/sakuga-vfx/' + file.path.replace(/^\/+/, ''));
          }
        }
      }
    } catch {}
  }
  for (const ref of refs) enqueue(ref, from, /\.(?:m?js|css)$/i.test(ref));
}

enqueue('/', site, true);
enqueue('/favicon.svg', site, true);
enqueue('/appearance-init.js', site, true);
const seeds = [
  '/assets/index-ctmwdhan.js', '/assets/index-cexijkkq.css',
  '/assets/applayout-bocxczcx.js', '/assets/applayout-cmxtwbuk.css',
  '/assets/authpage-c7kcbnko.js', '/assets/channelpage-csh3rpol.js',
  '/assets/dmhomeview-bfrbpg0b.js', '/assets/dmpage-ae6xc5vj.js',
  '/assets/friendspage-dg62hgy1.js', '/assets/friendspage-cruqa-jj.css',
  '/assets/invitepage-bq-eqtox.js', '/assets/messageinput-bxmpqcat.js',
  '/assets/messageinput-b9nsjpj7.css', '/assets/sakugapage-c62hyluo.js',
  '/assets/sakugapage-udycn6af.css', '/assets/settingspage-b9oy0lhs.js',
  '/assets/loader-circle-bpirwxb4.js', '/assets/server.service-csmwzrsk.js',
  '/assets/types-jpb1siag.js', '/audio/anime-message.mp3',
  '/art/sakura-afterglow.svg', '/sakuga-adapter/source-manifest.json',
  '/sakuga-adapter/gallery-bridge.js', '/sakuga-adapter/motion-prelude.js',
  '/sakuga-adapter/effects-desk.js', '/sakuga-vfx/registry.json',
  '/sakuga-vfx/core.js', '/sakuga-vfx/button/button.js',
  '/sakuga-vfx/checkbox/checkbox.js', '/sakuga-vfx/input/input.js',
  '/sakuga-vfx/progress/progress.js', '/sakuga-vfx/radio/radio.js',
  '/sakuga-vfx/rating/rating.js', '/sakuga-vfx/slider/slider.js',
  '/sakuga-vfx/tabs/tabs.js', '/sakuga-vfx/toggle/toggle.js',
  '/sakuga-vfx/tooltip/tooltip.js', '/sakuga-vfx/toast/toast.js',
  '/sakuga-vfx/toggle/frames.webp', '/vendor/sakuga/button.js'
];
for (const value of seeds) enqueue(value, site, /\.(?:m?js|css)$/.test(value) || value === '/audio/anime-message.mp3');

await fs.rm(output, { recursive: true, force: true });
await fs.mkdir(output, { recursive: true });

while (queue.length) {
  if (downloaded.size >= MAX_FILES) throw new Error('Stopped after ' + MAX_FILES + ' files; refusing an unexpectedly large site mirror.');
  const item = queue.shift();
  const url = item.url;
  try {
    const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30000) });
    if (!response.ok) {
      if (item.required) requiredFailures.push(response.status + ' ' + url.pathname);
      continue;
    }
    let bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_FILE_BYTES) throw new Error('Asset too large: ' + url.pathname + ' (' + bytes.length + ' bytes)');
    const finalUrl = normalizeUrl(new URL(response.url));
    if (finalUrl.origin !== origin) continue;
    const rel = decodeURIComponent(finalUrl.pathname).replace(/^\/+/, '') || 'index.html';
    const target = path.resolve(output, rel);
    if (!target.startsWith(output + path.sep)) throw new Error('Unsafe asset path: ' + rel);
    const type = (response.headers.get('content-type') || '').split(';')[0].toLowerCase();
    // Never decode/re-encode binary assets. In particular, preserve the user's MP3 byte-for-byte.
    const isTextAsset = type.startsWith('text/') || type.includes('javascript') || type.includes('json') ||
      /\.(?:html|js|mjs|css|json|svg)$/i.test(rel);
    if (isTextAsset) {
      bytes = Buffer.from(normalizeReferences(bytes.toString('utf8')), 'utf8');
    }
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, bytes);
    downloaded.add(finalUrl.href);
    if (type.startsWith('text/') || type.includes('javascript') || type.includes('json') || /\.(?:html|js|mjs|css|json)$/i.test(rel)) {
      discover(bytes.toString('utf8'), type, finalUrl);
    }
  } catch (error) {
    if (item.required) requiredFailures.push(url.pathname + ': ' + error.message);
  }
}

if (requiredFailures.length) {
  throw new Error('Required app files could not be downloaded:\n' + requiredFailures.join('\n'));
}
const files = [];
async function walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else files.push(full);
  }
}
await walk(output);
const relFiles = new Set(files.map(file => path.relative(output, file).replace(/\\/g, '/')));
for (const required of [
  'index.html', 'favicon.svg', 'appearance-init.js', 'audio/anime-message.mp3',
  'assets/index-ctmwdhan.js', 'assets/index-cexijkkq.css'
]) {
  if (!relFiles.has(required)) requiredFailures.push('Missing required file: ' + required);
}
if (requiredFailures.length) throw new Error(requiredFailures.join('\n'));

// Verify this is the exact anime-message.mp3 from the original Nexus ZIP.
const soundBytes = await fs.readFile(path.join(output, 'audio', 'anime-message.mp3'));
const soundHash = (await import('node:crypto')).createHash('sha256').update(soundBytes).digest('hex');
const expectedSoundHash = '060318e99836f048bb4d2a48d3576a14ce06cb260256d2eb0ce2668517ef69a5';
if (soundHash !== expectedSoundHash) {
  throw new Error('anime-message.mp3 does not match the original uploaded sound. Expected ' + expectedSoundHash + ', got ' + soundHash);
}
console.log('Verified original anime-message.mp3 byte-for-byte: ' + soundHash);
console.log('Mirrored ' + files.length + ' Nexus website files with Android-safe lowercase asset references.');
