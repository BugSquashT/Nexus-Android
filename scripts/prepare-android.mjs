import fs from 'node:fs/promises';
import path from 'node:path';

const appMain = 'android/app/src/main';
const res = path.join(appMain, 'res');
const raw = path.join(res, 'raw');
await fs.mkdir(raw, { recursive: true });

const sourceSound = 'www/audio/anime-message.mp3';
const destinationSound = path.join(raw, 'anime_message.mp3');
await fs.copyFile(sourceSound, destinationSound);
const soundStats = await fs.stat(destinationSound);
if (soundStats.size < 1000) throw new Error('The original Nexus notification sound was not copied correctly.');

const nPath = 'M10.3267,22H13.0688V15.9795C13.0688,15.2061 12.9897,13.7998 12.8931,12.2178C13.7017,13.8525 14.1851,14.8105 14.9146,15.9883L18.6763,22H21.6733V8.9043H18.9312V15.1885C18.9312,16.0498 19.0015,17.4561 19.0981,18.7393C18.5269,17.377 17.9731,16.3838 17.4546,15.5313L13.3149,8.9043H10.3267Z';
const xmlVector = function (width, height, color, includeBackground) {
  const background = includeBackground
    ? '<path android:fillColor="#1A1A1F" android:pathData="M8,0H24A8,8 0,0 1 32,8V24A8,8 0,0 1 24,32H8A8,8 0,0 1 0,24V8A8,8 0,0 1 8,0Z" />'
    : '';
  return '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n' +
    '    android:width="' + width + '" android:height="' + height + '"\n' +
    '    android:viewportWidth="32" android:viewportHeight="32">\n' +
    '    ' + background + '\n' +
    '    <path android:fillColor="' + color + '" android:pathData="' + nPath + '" />\n' +
    '</vector>\n';
};

await fs.mkdir(path.join(res, 'drawable'), { recursive: true });
await fs.mkdir(path.join(res, 'mipmap-anydpi'), { recursive: true });
await fs.mkdir(path.join(res, 'mipmap-anydpi-v26'), { recursive: true });
await fs.mkdir(path.join(res, 'values'), { recursive: true });

await fs.writeFile(path.join(res, 'values', 'nexus_brand.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n' +
  '    <color name="nexus_icon_background">#1A1A1F</color>\n' +
  '    <color name="nexus_notification_color">#6366F1</color>\n' +
  '    <color name="nexus_splash_background">#090A10</color>\n' +
  '</resources>\n');

await fs.writeFile(path.join(res, 'drawable', 'ic_launcher_foreground.xml'),
  xmlVector('108dp', '108dp', '#6366F1', false));
await fs.writeFile(path.join(res, 'drawable', 'ic_stat_nexus.xml'),
  xmlVector('24dp', '24dp', '#FFFFFFFF', false));
await fs.writeFile(path.join(res, 'drawable', 'nexus_splash_icon.xml'),
  xmlVector('160dp', '160dp', '#6366F1', false));

const nonAdaptiveIcon = xmlVector('48dp', '48dp', '#6366F1', true);
await fs.writeFile(path.join(res, 'mipmap-anydpi', 'ic_launcher.xml'), nonAdaptiveIcon);
await fs.writeFile(path.join(res, 'mipmap-anydpi', 'ic_launcher_round.xml'), nonAdaptiveIcon);

const adaptiveIcon =
  '<?xml version="1.0" encoding="utf-8"?>\n' +
  '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n' +
  '    <background android:drawable="@color/nexus_icon_background" />\n' +
  '    <foreground android:drawable="@drawable/ic_launcher_foreground" />\n' +
  '</adaptive-icon>\n';
await fs.writeFile(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher.xml'), adaptiveIcon);
await fs.writeFile(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), adaptiveIcon);

for (const entry of await fs.readdir(res, { withFileTypes: true })) {
  if (!entry.isDirectory() || !entry.name.startsWith('mipmap-') || entry.name.includes('anydpi')) continue;
  const dir = path.join(res, entry.name);
  for (const iconName of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png', 'ic_launcher_background.png']) {
    await fs.rm(path.join(dir, iconName), { force: true });
  }
}

const manifestPath = path.join(appMain, 'AndroidManifest.xml');
let manifest = await fs.readFile(manifestPath, 'utf8');
if (!manifest.includes('android.permission.POST_NOTIFICATIONS')) {
  manifest = manifest.replace(/(<manifest\b[^>]*>)/, '$1\n    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />');
}
if (!manifest.includes('android.permission.VIBRATE')) {
  manifest = manifest.replace(/(<manifest\b[^>]*>)/, '$1\n    <uses-permission android:name="android.permission.VIBRATE" />');
}
const applicationMatch = manifest.match(/<application\b[^>]*>/);
if (!applicationMatch) throw new Error('AndroidManifest.xml does not contain an application element.');
let applicationTag = applicationMatch[0];
for (const pair of [
  ['android:label', 'Nexus'],
  ['android:icon', '@mipmap/ic_launcher'],
  ['android:roundIcon', '@mipmap/ic_launcher_round']
]) {
  const attributeRegex = new RegExp(pair[0] + '="[^"]*"');
  if (attributeRegex.test(applicationTag)) applicationTag = applicationTag.replace(attributeRegex, pair[0] + '="' + pair[1] + '"');
  else applicationTag = applicationTag.replace(/>$/, ' ' + pair[0] + '="' + pair[1] + '">');
}
manifest = manifest.replace(applicationMatch[0], applicationTag);
await fs.writeFile(manifestPath, manifest);

const styleFiles = [];
async function findStyles(directory) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await findStyles(file);
    else if (entry.name === 'styles.xml') styleFiles.push(file);
  }
}
await findStyles(res);
for (const file of styleFiles) {
  let content = await fs.readFile(file, 'utf8');
  content = content.replace(/<item name="windowSplashScreenBackground">[^<]+<\/item>/g,
    '<item name="windowSplashScreenBackground">@color/nexus_splash_background</item>');
  content = content.replace(/<item name="windowSplashScreenAnimatedIcon">[^<]+<\/item>/g,
    '<item name="windowSplashScreenAnimatedIcon">@drawable/nexus_splash_icon</item>');
  await fs.writeFile(file, content);
}

console.log('Nexus Android branding and exact custom MP3 notification resource are installed.');
