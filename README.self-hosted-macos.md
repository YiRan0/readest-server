# Self-hosted Readest App Export Notes

This branch targets local test builds first. Signed release builds need the usual platform
certificates, profiles, and store credentials.

## Server target

- Default local Compose endpoint: `http://127.0.0.1:13000`
- Public endpoint used by clients: `https://readest.example.com`

Start the server:

```bash
cd docker
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

Connect a standalone app:

1. Open `Settings -> Integrations -> Server Connection`.
2. Enter `https://readest.example.com`.
3. Click `Test & Connect`.
4. Sign in again after the reload.

## Build prerequisites

```bash
git submodule update --init packages/foliate-js packages/simplecc-wasm
pnpm install
pnpm --filter @readest/readest-app ensure-vendors
```

## macOS local test build

```bash
cd /path/to/readest-server
pnpm --filter @readest/readest-app build
pnpm --filter @readest/readest-app tauri build --target aarch64-apple-darwin --bundles app
```

Put exported archives outside the repo or under an ignored directory such as `exported/`.

## Windows

Build Windows installers on a Windows machine or CI runner:

```bash
pnpm --filter @readest/readest-app build-win-x64
pnpm --filter @readest/readest-app build-win-arm64
```

## Android

Android test builds require Android SDK/NDK and Tauri Android setup:

```bash
pnpm --filter @readest/readest-app tauri android build
```

For Play Store release builds, configure the keystore and use the existing release script.

## iOS

iOS builds require Xcode plus Apple signing assets:

```bash
pnpm --filter @readest/readest-app build-ios
```

Use App Store/TestFlight export only after provisioning profiles and certificates are ready.
