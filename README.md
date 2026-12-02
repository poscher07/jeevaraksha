# Jeeva Raksha

Jeeva Raksha is an Expo/React Native safety coordination app for linemen and
power-house operators. It shares station requests and safety proof updates
through a Socket.IO backend.

## Run the Expo app

```sh
npm ci --legacy-peer-deps
npx expo start
```

Set `EXPO_PUBLIC_API_URL` to the backend origin before starting Expo to use a
different server. By default, the app connects to
`https://jeevaraksha-api.onrender.com`.

## Run the backend locally

```sh
cd backend
npm ci
npm start
```

The health endpoint is available at `http://localhost:3000/health`.

## Deploy the backend to Render

Create a Render Blueprint from this repository and use the root `render.yaml`.
It creates the `jeevaraksha-api` web service from the `backend` directory.
After deployment, set `EXPO_PUBLIC_API_URL` for the Expo build to the service's
HTTPS URL (without a trailing slash).

The current backend keeps records in process memory; a service restart loses
them. The numeric station code is not authentication, and the service does not
verify operator identity. Do not rely on this app/backend as an electrical
safety interlock or authorization system.

## Download a standalone Android APK

The **Standalone Android APK** GitHub Actions workflow runs for pull requests
and pushes to `main`, and can be started manually from the repository's
**Actions** tab. It builds a release APK and verifies that the JavaScript bundle
is embedded in the APK before uploading it.

Download `jeevaraksha-standalone-apk` from the completed workflow run's
**Artifacts** section. Artifacts are retained for 14 days.
