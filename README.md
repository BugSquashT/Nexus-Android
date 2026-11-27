# Nexus Android

Capacitor Android wrapper for the supplied Nexus Talk production web build.

- App name: Nexus
- Android application ID: `com.nexus.talk`
- Web assets: `www/`
- Recovered TypeScript references: `recovered-source/`

## Local build

Requires Node.js 22+, JDK 21, Android Studio, and Android SDK 36.

```bash
npm install
npx cap add android
npx cap sync android
cd android
./gradlew assembleDebug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

## Build without Android Studio

See [BUILD_APK_WITH_GITHUB.md](BUILD_APK_WITH_GITHUB.md). GitHub Actions creates an APK artifact on every push to `main` and on manual workflow dispatch.

## Scope

This wraps the supplied website build; it does not rewrite the app. Existing web functionality is retained as present in that build. This workflow does not add native background push notifications, voice/video calling, or email deep-link handling. Test the app on a physical device before sharing it.
