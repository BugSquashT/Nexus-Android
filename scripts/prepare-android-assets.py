#!/usr/bin/env python3
from pathlib import Path
import hashlib
import shutil
import xml.etree.ElementTree as ET

import cairosvg

ROOT = Path.cwd()
WEB = ROOT / "www"
ANDROID_MAIN = ROOT / "android/app/src/main"
RES = ANDROID_MAIN / "res"
SVG_PATH = WEB / "favicon.svg"
SOUND_PATH = WEB / "audio/anime-message.mp3"
EXPECTED_SOUND_SHA256 = "060318e99836f048bb4d2a48d3576a14ce06cb260256d2eb0ce2668517ef69a5"

if not SVG_PATH.is_file():
    raise SystemExit("Nexus favicon.svg is missing; refusing to use a generic launcher icon.")
if not SOUND_PATH.is_file():
    raise SystemExit("Nexus anime-message.mp3 is missing.")

svg = SVG_PATH.read_bytes()
sound = SOUND_PATH.read_bytes()
sound_hash = hashlib.sha256(sound).hexdigest()
if sound_hash != EXPECTED_SOUND_SHA256:
    raise SystemExit(f"Custom sound does not match original upload: {sound_hash}")

# Android launcher assets are rendered directly from the website's actual favicon,
# not from a reconstructed approximation or Capacitor's default Android artwork.
for density, pixels in [
    ("mdpi", 48),
    ("hdpi", 72),
    ("xhdpi", 96),
    ("xxhdpi", 144),
    ("xxxhdpi", 192),
]:
    folder = RES / f"mipmap-{density}"
    folder.mkdir(parents=True, exist_ok=True)
    for name in ("ic_launcher.png", "ic_launcher_round.png"):
        cairosvg.svg2png(bytestring=svg, write_to=str(folder / name),
                         output_width=pixels, output_height=pixels)

# Adaptive icon foreground: same Inter N, same purple, no background. The
# adaptive background uses the exact dark colour from the original favicon.
foreground_svg = b"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<text x="16" y="22" text-anchor="middle" font-family="Inter, system-ui"
font-size="18" font-weight="700" fill="#6366f1">N</text></svg>"""
foreground_png = RES / "drawable/ic_launcher_foreground.png"
foreground_png.parent.mkdir(parents=True, exist_ok=True)
cairosvg.svg2png(bytestring=foreground_svg, write_to=str(foreground_png),
                 output_width=432, output_height=432)

# Android 7/API 24 selects drawable-v24 ahead of drawable/, so replace that
# override too; otherwise the generated Capacitor foreground can win.
v24 = RES / "drawable-v24"
v24.mkdir(parents=True, exist_ok=True)
shutil.copy2(foreground_png, v24 / "ic_launcher_foreground.png")

# Notification small icon: monochrome N on transparent background.
white_svg = b"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<text x="16" y="22" text-anchor="middle" font-family="Inter, system-ui"
font-size="18" font-weight="700" fill="#ffffff">N</text></svg>"""
cairosvg.svg2png(bytestring=white_svg,
                 write_to=str(RES / "drawable/ic_stat_nexus.png"),
                 output_width=96, output_height=96)
cairosvg.svg2png(bytestring=foreground_svg,
                 write_to=str(RES / "drawable/nexus_splash_icon.png"),
                 output_width=432, output_height=432)

# Remove all generated XML icon overrides, including the drawable-v24
# Capacitor icon. The PNGs above are now the authoritative assets.
for folder in RES.glob("mipmap-*"):
    if not folder.is_dir():
        continue
    for name in ("ic_launcher.xml", "ic_launcher_round.xml"):
        candidate = folder / name
        if candidate.exists():
            candidate.unlink()

for folder in (RES / "drawable", RES / "drawable-v24"):
    for name in ("ic_launcher_foreground.xml", "ic_launcher_background.xml",
                 "$ic_launcher_foreground__0.xml"):
        candidate = folder / name
        if candidate.exists():
            candidate.unlink()

# Adaptive icons for Android 8+.
adaptive_dir = RES / "mipmap-anydpi-v26"
adaptive_dir.mkdir(parents=True, exist_ok=True)
adaptive = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/nexus_icon_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
"""
(adaptive_dir / "ic_launcher.xml").write_text(adaptive, encoding="utf-8")
(adaptive_dir / "ic_launcher_round.xml").write_text(adaptive, encoding="utf-8")

values = RES / "values"
values.mkdir(parents=True, exist_ok=True)
(values / "nexus_brand.xml").write_text("""<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="nexus_icon_background">#1a1a1f</color>
    <color name="nexus_notification_color">#6366f1</color>
    <color name="nexus_splash_background">#090a10</color>
</resources>
""", encoding="utf-8")

# Place the exact original MP3 in Android raw resources. Its hash is logged
# and later checked again inside the compiled APK.
raw = RES / "raw"
raw.mkdir(parents=True, exist_ok=True)
(raw / "anime_message.mp3").write_bytes(sound)
assert hashlib.sha256((raw / "anime_message.mp3").read_bytes()).hexdigest() == EXPECTED_SOUND_SHA256

# Ensure Android 13+ notification permission is requested by the app at runtime.
manifest_path = ANDROID_MAIN / "AndroidManifest.xml"
# Android's manifest merger expects the standard android: prefix to stay
# bound to the Android XML namespace when ElementTree rewrites the file.
ET.register_namespace("android", "http://schemas.android.com/apk/res/android")
tree = ET.parse(manifest_path)
manifest = tree.getroot()
android_ns = "{http://schemas.android.com/apk/res/android}"
for permission in ("android.permission.POST_NOTIFICATIONS", "android.permission.VIBRATE"):
    if not any(node.tag == "uses-permission" and node.attrib.get(android_ns + "name") == permission
               for node in manifest.findall("uses-permission")):
        ET.SubElement(manifest, "uses-permission", {android_ns + "name": permission})

app = manifest.find("application")
if app is None:
    raise SystemExit("Android manifest has no application element.")
app.set(android_ns + "label", "Nexus")
app.set(android_ns + "icon", "@mipmap/ic_launcher")
app.set(android_ns + "roundIcon", "@mipmap/ic_launcher_round")

def add_meta(name, value):
    for node in app.findall("meta-data"):
        if node.attrib.get(android_ns + "name") == name:
            node.set(android_ns + "resource" if value.startswith("@") else android_ns + "value", value)
            return
    attr = android_ns + ("resource" if value.startswith("@") else "value")
    ET.SubElement(app, "meta-data", {android_ns + "name": name, attr: value})

add_meta("com.google.firebase.messaging.default_notification_channel_id", "nexus_chat_messages_v2")
add_meta("com.google.firebase.messaging.default_notification_icon", "@drawable/ic_stat_nexus")
add_meta("com.google.firebase.messaging.default_notification_color", "@color/nexus_notification_color")
tree.write(manifest_path, encoding="utf-8", xml_declaration=True)

# Use the Nexus mark on the Android 12+ splash screen where the plugin theme
# exposes the AndroidX splash screen attributes.
for style_path in RES.glob("values*/styles.xml"):
    text = style_path.read_text(encoding="utf-8")
    text = text.replace(
        '<item name="windowSplashScreenBackground">#FFFFFF</item>',
        '<item name="windowSplashScreenBackground">@color/nexus_splash_background</item>'
    )
    text = text.replace(
        '<item name="windowSplashScreenAnimatedIcon">@drawable/splash</item>',
        '<item name="windowSplashScreenAnimatedIcon">@drawable/nexus_splash_icon</item>'
    )
    style_path.write_text(text, encoding="utf-8")

print("Nexus Android branding applied from original favicon.svg.")
print("Original anime-message.mp3 preserved byte-for-byte:", sound_hash)
print("Launcher variants generated for mdpi, hdpi, xhdpi, xxhdpi and xxxhdpi.")
