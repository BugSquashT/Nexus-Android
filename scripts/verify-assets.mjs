import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('www');
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else files.push(full);
  }
}
walk(root);
const relativeFiles = new Set(files.map(file => path.relative(root, file).replace(/\\/g, '/')));
const missing = [];
const checked = new Set();

function checkRef(source, ref) {
  if (!ref || /^(?:https?:|data:|blob:|mailto:|tel:|#|\/\/)/i.test(ref)) return;
  if (ref.includes('$') && ref.includes('{')) return;
  const clean = ref.split(/[?#]/)[0];
  if (!/\.(?:m?js|css|json|svg|png|jpe?g|webp|gif|mp3|wav|woff2?|ttf|otf|html)$/i.test(clean)) return;
  let target = clean.startsWith('/')
    ? clean.replace(/^\/+/, '')
    : path.posix.normalize(path.posix.join(path.posix.dirname(source), clean));
  if (target.startsWith('../') || checked.has(target)) return;
  checked.add(target);
  if (!relativeFiles.has(target)) missing.push(source + ' -> ' + ref + ' (expected ' + target + ')');
}

for (const file of files) {
  const source = path.relative(root, file).replace(/\\/g, '/');
  if (!/\.(?:html|js|mjs|css)$/i.test(source)) continue;
  const body = fs.readFileSync(file, 'utf8');
  if (/\.html$/i.test(source)) {
    for (const match of body.matchAll(/\b(?:src|href|poster)\s*=\s*["']([^"']+)["']/gi)) checkRef(source, match[1]);
  }
  if (/\.css$/i.test(source)) {
    for (const match of body.matchAll(/url\(\s*["']?([^)"']+)["']?\s*\)/gi)) checkRef(source, match[1]);
    for (const match of body.matchAll(/@import\s+(?:url\()?\s*["']([^"']+)["']/gi)) checkRef(source, match[1]);
  }
  if (/\.(?:js|mjs)$/i.test(source)) {
    for (const re of [
      /\bfrom\s*["']([^"']+)["']/g,
      /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
      /\bnew\s+URL\(\s*["']([^"']+)["']/g
    ]) for (const match of body.matchAll(re)) checkRef(source, match[1]);
  }
}
for (const required of [
  'index.html', 'favicon.svg', 'appearance-init.js', 'audio/anime-message.mp3',
  'assets/index-ctmwdhan.js', 'assets/index-cexijkkq.css', 'vendor/sakuga/button.js'
]) {
  if (!relativeFiles.has(required)) missing.push('required asset missing: ' + required);
}
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
if (/index-CTmwDHan\.js|index-CexiJKkq\.css/.test(html)) {
  missing.push('index.html still contains the old mixed-case JS/CSS URLs.');
}
if (missing.length) {
  console.error('Missing local Nexus assets:\n' + Array.from(new Set(missing)).join('\n'));
  process.exit(1);
}
console.log('Nexus asset verification passed: ' + files.length + ' files, ' + checked.size + ' local references checked.');
