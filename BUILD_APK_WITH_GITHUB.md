# Build the Nexus Android APK

This private repository builds a debug APK automatically on GitHub's hosted Android runner.

## Start a build

1. Open the **Actions** tab.
2. Select **Build Nexus Android APK**.
3. Select **Run workflow** and confirm the `main` branch.
4. Open the new run and wait for the **Build debug APK** job to finish.
5. Under **Artifacts**, download `Nexus-Android-debug-APK`.
6. Extract the downloaded ZIP and install `app-debug.apk` on your Android phone. Android may ask you to allow installs from the browser or file manager you used.

A push to `main` also starts a new build automatically.

## What this APK contains

The APK packages the supplied Nexus production web build inside Capacitor. It preserves the existing bundled interface and its Supabase-backed web behavior. It is a debug/testing APK, not a signed Play Store release.

## Current limitations

- Background Android push notifications are not configured. They require Firebase Cloud Messaging, native registration code, and a trusted server/Edge Function to send messages.
- Voice and video calling were not present in the supplied website bundle and are not added here.
- Email confirmation/deep links and native camera/file integrations need device testing and additional configuration.
- No Supabase service-role key should ever be added to this repository or app. Keep database access protected by Row Level Security.

The app id is `com.nexus.talk`. Keep it stable for future updates to this same Android app.
