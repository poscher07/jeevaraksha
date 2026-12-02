# Jeeva Raksha

Jeeva Raksha is an Expo/React Native safety coordination app for linemen and
power-house operators.

## Run locally

```sh
npm ci
npx expo start
```

## Download an Android APK from GitHub Actions

The **Android APK** workflow runs for pull requests and pushes to `main`. It can
also be started manually from the repository's **Actions** tab using
**Android APK** → **Run workflow**.

When the workflow finishes, open its run, scroll to **Artifacts**, and download
`jeevaraksha-debug-apk`. The artifact contains an installable debug APK and is
kept for 14 days. The workflow builds a debug app; it is intended for testing,
not Play Store distribution.