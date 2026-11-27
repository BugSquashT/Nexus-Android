import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const source = 'scripts/native-notifications.ts';
const output = 'www/nexus-native-notifications.js';
await fs.access('www/index.html');
execFileSync(process.execPath, [
  'node_modules/esbuild/bin/esbuild',
  source,
  '--bundle',
  '--platform=browser',
  '--format=iife',
  '--target=es2020',
  '--outfile=' + output
], { stdio: 'inherit' });

const htmlPath = 'www/index.html';
let html = await fs.readFile(htmlPath, 'utf8');
if (!html.includes('/nexus-native-notifications.js')) {
  const scriptTag = '    <script defer src="/nexus-native-notifications.js"></script>\n';
  if (!html.includes('</body>')) throw new Error('Could not inject native notification bridge: no closing body tag.');
  html = html.replace('</body>', scriptTag + '</body>');
}
const diagnostic = '<script>(function(){var root=document.getElementById("root");if(!root)return;var ready=false;var observer=new MutationObserver(function(){if(root.childNodes.length&&!ready){ready=true;console.info("NEXUS_WEB_ROOT_READY");observer.disconnect();}});observer.observe(root,{childList:true,subtree:true});window.addEventListener("error",function(e){console.error("NEXUS_WEB_ERROR",e.message,e.filename,e.lineno);});window.addEventListener("unhandledrejection",function(e){console.error("NEXUS_WEB_REJECTION",String(e.reason));});setTimeout(function(){if(!ready)console.error("NEXUS_WEB_ROOT_EMPTY_AFTER_15S");},15000);})();</script>\n';
if (!html.includes('NEXUS_WEB_ROOT_READY')) html = html.replace('</body>', diagnostic + '</body>');
await fs.writeFile(htmlPath, html);
console.log('Nexus native-notifications bridge and app-start diagnostics were injected.');
