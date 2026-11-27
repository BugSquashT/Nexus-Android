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
if (!files.some(f => path.basename(f) === 'index.html')) throw new Error('www/index.html is missing');
const missing = [];
for (const file of files.filter(f => /\.(?:html|js|css)$/i.test(f))) {
  const body = fs.readFileSync(file, 'utf8');
  for (const m of body.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)["'](\.\.?\/[^"']+\.m?js)["']/g)) {
    const resolved = path.resolve(path.dirname(file), m[1]);
    if (!resolved.startsWith(root + path.sep) || !fs.existsSync(resolved)) missing.push(path.relative(root, file) + ' -> ' + m[1]);
  }
}
if (missing.length) {
  console.error('Missing relative JavaScript chunks:', missing.join('\n'));
  process.exit(1);
}
console.log(`Nexus web bundle check passed (${files.length} files).`);
