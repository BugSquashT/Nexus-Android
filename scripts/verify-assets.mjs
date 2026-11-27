import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('www');
const files = [];
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full);
    else files.push(full);
  }
}
walk(root);
const relFiles = new Set(files.map(f => path.relative(root, f).replace(/\\/g, '/')));
const missing = [];
const checked = new Set();
const addRef = (source, raw) => {
  if (!raw || /^(?:https?:|data:|blob:|mailto:|tel:|#|\/\/)/i.test(raw) || /[\${}]/.test(raw)) return;
  const clean = raw.split(/[?#]/)[0];
  if (!/\.(?:m?js|css|json|svg|png|jpe?g|webp|gif|mp3|wav|woff2?|ttf|otf|html)$/i.test(clean)) return;
  let target;
  if (clean.startsWith('/')) target = clean.replace(/^\/+/, '');
  else target = path.posix.normalize(path.posix.join(path.posix.dirname(source), clean));
  if (target.startsWith('../')) return;
  if (checked.has(target)) return;
  checked.add(target);
  if (!relFiles.has(target)) missing.push(\`\${source} -> \${raw} (expected \${target})\`);
};

for (const file of files) {
  const source = path.relative(root, file).replace(/\\/g, '/');
  if (!/\.(?:html|js|mjs|css)$/i.test(source)) continue;
  const body = fs.readFileSync(file, 'utf8');
  if (/\.html$/i.test(source)) {
    for (const m of body.matchAll(/\b(?:src|href|poster)\s*=\s*["']([^"']+)["']/gi)) addRef(source, m[1]);
  }
  if (/\.css$/i.test(source)) {
    for (const m of body.matchAll(/url\(\s*["']?([^)"']+)["']?\s*\)/gi)) addRef(source, m[1]);
    for (const m of body.matchAll(/@import\s+(?:url\()?\s*["']([^"']+)["']/gi)) addRef(source, m[1]);
  }
  if (/\.(?:js|mjs)$/i.test(source)) {
    for (const re of [
      /\bfrom\s*["']([^"']+)["']/g,
      /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
      /\bnew\s+URL\(\s*["']([^"']+)["']/g
    ]) for (const m of body.matchAll(re)) addRef(source, m[1]);
  }
}

for (const required of ['index.html', 'appearance-init.js', 'favicon.svg', 'audio/anime-message.mp3',
  'assets/index-ctmwdhan.js', 'assets/index-cexijkkq.css', 'vendor/sakuga/button.js']) {
  if (!relFiles.has(required)) missing.push(\`required file is missing: \${required}\`);
}

if (missing.length) {
  console.error('Missing local website assets:\n' + [...new Set(missing)].join('\n'));
  process.exit(1);
}
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
if (/index-CTmwDHan\.js|index-CexiJKkq\.css/.test(html)) {
  throw new Error('index.html still contains mixed-case asset paths that fail on Android.');
}
console.log(\`Nexus web asset verification passed (\${files.length} files, \${checked.size} local references checked).\`);
