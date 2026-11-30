# Self-Hosting with Docker/Podman with Compose

[简体中文部署说明](../README.zh-CN.md)

## Stack

| service         | Image                       | Description                                       |
| --------------- | --------------------------- | ------------------------------------------------- |
| **client**      | `ghcr.io/yiran0/readest-server` | Web reader and Readest API                                  |
| **db**          | `supabase/postgres`         | psql db with supabase extensions                  |
| **kong**        | `kong:2.8.1`                | api gateway routing requests to supabase services |
| **auth**        | `supabase/gotrue:v2.185.0`  | auth service (email, JWT)                         |
| **rest**        | `postgrest/postgrest:v14.3` | psql rest api                                     |
| **minio**       | `ghcr.io/coollabsio/minio`    | S3-compatible storage                                        |
| **minio-setup** | `ghcr.io/coollabsio/minio`    | Bucket setup using the bundled `mc`             |

### Exposed ports

| Port   | Service          |
| ------ | ---------------- |
| `13000` | readest single public endpoint |

Kong, MinIO, and Postgres stay inside the Compose network for normal client use.
MinIO object data is persisted on the host at `docker/volumes/minio`. Both storage services use the same digest-pinned Coollabs community image, which bundles both `minio` and `mc`. Set `MINIO_IMAGE` to override it with a compatible image containing both binaries.

---

## Running with Docker/Podman Compose

### 1. setup .env

```bash
cp docker/.env.example docker/.env
```

update `docker/.env`:

- update `POSTGRES_PASSWORD` to a strong password (32+ chars)
- update `JWT_SECRET` to a random secret (32+ chars)
- regenerate `ANON_KEY` and `SERVICE_ROLE_KEY` as HS256 JWTs signed with your `JWT_SECRET` (use a local signing tool; never paste deployment secrets into an online signer):
  - `ANON_KEY` payload: `{"role": "anon"}`
  - `SERVICE_ROLE_KEY` payload: `{"role": "service_role"}`
- set `MINIO_ROOT_PASSWORD` to a strong password
- keep `CLIENT_HTTP_PORT=13000`
- set `PUBLIC_BASE_URL` to your public HTTPS URL, for example `https://your-domain.example.com`
- keep `PUBLIC_STORAGE_USE_RELAY=true`

### 2. Start the Stack (pull prebuilt client image)

Set `READEST_IMAGE` in `docker/.env` to a version tag matching the Compose files you checked out. For testing the development image, use `:main` instead.

```env
READEST_IMAGE=ghcr.io/yiran0/readest-server:0.1.0
```

Run from the `docker/` directory:

```bash
cd docker
docker compose pull client
docker compose up -d
```

The image contains the Web reader and Readest API. Compose runs Supabase and
MinIO separately; keep deployment credentials in `docker/.env` and back up the
database and object storage before upgrading. Pin a version tag or an image
digest for production.
Without `READEST_IMAGE`, Compose falls back to the upstream Readest image.

### Publish and maintain images (maintainers)

1. Enable GitHub Actions in `YiRan0/readest-server`, then run **Publish Docker image** manually on `main` (`gh workflow run docker-image.yml --ref main`). The workflow uses `GITHUB_TOKEN` to publish Linux `amd64` and `arm64` under one manifest at `ghcr.io/yiran0/readest-server:main` and a `sha-<full-commit>` tag. It does not publish `latest`.
2. Open the resulting `readest-server` package's settings in GitHub and change visibility to **Public** for anonymous pulls. Repository visibility does not make a newly created container package public.
3. Check the manifest with `docker buildx imagetools inspect ghcr.io/yiran0/readest-server:main`. Deploy in a separate Docker environment, or override the fixed container/volume names and use fresh volumes and a separate bind-mount directory. Check the homepage and `/api/public/client-config`, then use a disposable account to verify sign-in, reading-progress sync across two clients, and book upload and download. Do not use production credentials or data.
4. Publish a GitHub Release with a SemVer tag such as `v0.1.0`. A stable release publishes `:0.1.0`, `:latest`, and the commit SHA tag. SemVer prereleases do not advance `latest`.

### Build locally instead of pulling

> **Prerequisites for local builds**: the `packages/foliate-js` and `packages/simplecc-wasm` git submodules must be initialized before building:
> ```bash
> git submodule update --init packages/foliate-js packages/simplecc-wasm
> ```
> In GitHub Codespaces this is done automatically via `.devcontainer/devcontainer.json`.

```bash
cd docker
docker compose -f compose.yaml -f compose.build.yaml up --build -d
```

### 3. Access

- Default local Readest app: `http://127.0.0.1:13000`
- Public Readest URL: `${PUBLIC_BASE_URL}`
- Client config discovery: `${PUBLIC_BASE_URL}/api/public/client-config`

### Hot Reload (development)

> **Prerequisites**: submodules must be initialized (see above).

to develop using the compose stack, use `compose.dev.yaml` which sets the build target to `development-stage` (Next.js dev server) and mounts your local repo for hot reload:

```bash
cd docker
docker compose -f compose.yaml -f compose.dev.yaml up --build -d
```

the first mount overlays your local repo into the container. the remaining anonymous volumes shadow the directories that were pre-built inside the image, so the container's installed deps and vendor assets are used instead of what's on your host.

### Stop the Stack

```bash
cd docker
docker compose down
```

To intentionally delete the named database volumes, use the following command. It does not delete the MinIO bind-mounted directory; back up data before either operation:

```bash
cd docker
docker compose down -v
```

---

## Building the Dockerfile standalone

```bash
docker build \
  --target production-stage \
  --build-arg NEXT_PUBLIC_APP_PLATFORM=web \
  -t readest-client \
  .
```

run the built image:

```bash
docker run -p 13000:3000 \
  -e SUPABASE_URL=http://host.docker.internal:8000 \
  -e PUBLIC_BASE_URL=https://your-domain.example.com \
  -e SUPABASE_PUBLIC_URL=https://your-domain.example.com/supabase \
  -e SUPABASE_ANON_KEY=<anon-key> \
  -e SUPABASE_ADMIN_KEY=<service-role-key> \
  -e API_BASE_URL=https://your-domain.example.com \
  -e NODE_BASE_URL=https://your-domain.example.com \
  -e OBJECT_STORAGE_TYPE=s3 \
  -e S3_ENDPOINT=http://host.docker.internal:9000 \
  -e S3_PUBLIC_ENDPOINT=http://host.docker.internal:9000 \
  -e STORAGE_USE_RELAY=true \
  -e S3_REGION=us-east-1 \
  -e S3_BUCKET_NAME=readest-files \
  -e S3_ACCESS_KEY_ID=<minio-user> \
  -e S3_SECRET_ACCESS_KEY=<minio-password> \
  -e STORAGE_FIXED_QUOTA=1073741824 \
  -e TRANSLATION_FIXED_QUOTA=50000 \
  readest-client
```

on Linux, some Docker setups do not resolve `host.docker.internal` by default.
in that case, either replace it with your host IP or run with:
`--add-host=host.docker.internal:host-gateway`.
