# Build and download the Nexus APK

1. Open the repository's **Actions** tab.
2. Select **Build Nexus Android APK**.
3. Press **Run workflow** and confirm branch `main`.
4. Open the new run. Wait for the job to finish with a green check.
5. Under **Artifacts**, download `Nexus-Android-debug-APK`.
6. Open the ZIP in Android Files, extract `app-debug.apk`, and tap it to install. Android may ask you to allow installs from the browser or file manager.

The workflow downloads your currently deployed Nexus website from Netlify, wraps it with Capacitor, and compiles a debug APK using GitHub's hosted Android runner. A push to `main` also starts a new build.

## Notes

- This is a debug/testing APK, not a signed Play Store release.
- Your website must remain publicly accessible at `https://nexus-talk.netlify.app/` while the workflow runs.
- Existing website functionality is packaged as-is. Background push notifications, voice/video calling, and proper Android email deep links are not added by this wrapper.
- Do not add Supabase service-role keys or server secrets to the repository.
