# Nexus Android

Capacitor Android wrapper for the Nexus Talk website.

- App name: Nexus
- Android application ID: `com.nexus.talk`
- The Android workflow downloads the currently deployed production website from `https://nexus-talk.netlify.app/` into `www/` before building.

## Get the APK

Open **Actions → Build Nexus Android APK → Run workflow**. After the run succeeds, download the `Nexus-Android-debug-APK` artifact, unzip it, and install `app-debug.apk` on your Android phone. A push to `main` also starts a build.

## Build locally

Requires Node.js 22+, JDK 21, and Android SDK 36.

```bash
npm install
node scripts/fetch-production-site.mjs
npx cap add android
npx cap sync android
cd android
./gradlew assembleDebug
```

## Important limitations

This packages the existing website; it does not add capabilities that the website does not already implement. Background Android push notifications, voice/video calling, and authentication deep links need separate native/backend work and device testing. The workflow generates a debug APK for testing, not a Play Store release.

Never add Supabase service-role keys or other server secrets to this repository. Keep database access protected by Supabase Row Level Security.
