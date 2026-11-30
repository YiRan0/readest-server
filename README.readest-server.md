# Readest Server / Client Split

[简体中文](README.zh-CN.md)

Self-hosted Readest with a web reader and standalone clients that can connect to your own server. See [Docker setup](docker/README.md) for generating deployment credentials and [client build notes](README.self-hosted-macos.md) for native builds.

## Public endpoints

- Default local Compose endpoint: `http://127.0.0.1:13000`
- Public client URL: `https://readest.example.com`
- Client config: `https://readest.example.com/api/public/client-config`
- Supabase proxy: `https://readest.example.com/supabase`

The public URL is expected to reverse proxy to local `127.0.0.1:13000`.

## Docker setup

To use the distributed image, see the [prebuilt image instructions](docker/README.md#2-start-the-stack-pull-prebuilt-client-image).

Copy `docker/.env.example` to `docker/.env` and generate your own credentials before starting. Set these values for your deployment:

```env
CLIENT_HTTP_PORT=13000

PUBLIC_BASE_URL=https://readest.example.com
PUBLIC_STORAGE_USE_RELAY=true
```

To build the image from source instead, [initialize the required submodules](docker/README.md#build-locally-instead-of-pulling), then run:

```bash
cd docker
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

## Client connection flow

Standalone clients start offline by default. Local books and local reading still work.

To enable login, sync, upload, download, sharing, and Send to Readest:

1. Open `Settings -> Integrations -> Server Connection`.
2. Enter `https://readest.example.com`.
3. Click `Test & Connect`.
4. The app clears the old local auth session, reloads, and asks you to sign in again.

## Smoke checks

```bash
curl https://readest.example.com/api/public/client-config
```

Expected discovery shape:

```json
{
  "apiBaseUrl": "https://readest.example.com",
  "supabaseUrl": "https://readest.example.com/supabase",
  "supabaseAnonKey": "..."
}
```
