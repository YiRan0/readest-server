# Readest Server 中文说明

[English](README.md) · [Docker 详细说明](docker/README.md) · [原生客户端构建](README.self-hosted-macos.md) · [版本发布](https://github.com/YiRan0/readest-server/releases)

Readest Server 是基于 [Readest](https://github.com/readest/readest) 的自托管版本。你可以用浏览器阅读，也可以用从本仓库构建的原生客户端连接自己的服务器，在设备间同步书库和阅读进度。发布的 Docker 镜像包含 **Web 阅读器和 Readest API**；Docker Compose 另外运行 Supabase（认证、数据库和数据 API）及 MinIO（文件存储）。Docker 镜像不包含桌面或手机客户端安装包。

## 快速部署

需要 Docker 和 Docker Compose v2。镜像支持 Linux `amd64` / `arm64`，无需登录 GHCR 即可拉取。建议让 Compose 文件和镜像使用同一个发布版本：

```bash
 git clone --branch v0.1.0 --depth 1 https://github.com/YiRan0/readest-server.git
 cd readest-server/docker
 cp .env.example .env
```

编辑 `docker/.env`（如果已在 `docker/` 目录，则编辑 `.env`）：

```dotenv
READEST_IMAGE=ghcr.io/yiran0/readest-server:0.1.0
CLIENT_HTTP_PORT=13000
PUBLIC_BASE_URL=http://127.0.0.1:13000
PUBLIC_STORAGE_USE_RELAY=true
```

- **部署前必改**：为 `POSTGRES_PASSWORD`、`JWT_SECRET`、`MINIO_ROOT_PASSWORD` 分别生成不同的随机值，例如分别执行 `openssl rand -hex 32`。使用同一个 `JWT_SECRET` 在本地签发 HS256 JWT，分别为 `ANON_KEY`（`role: anon`）和 `SERVICE_ROLE_KEY`（`role: service_role`）。不要把密钥提交到 Git，也不要粘贴到在线签名工具。
- **本机测试**：浏览器访问 `http://127.0.0.1:13000`。如果端口冲突，修改 `CLIENT_HTTP_PORT`，并同步修改本机测试用的 `PUBLIC_BASE_URL`。
- **跨设备访问**：把 `PUBLIC_BASE_URL` 改成你实际使用的 HTTPS 域名，反向代理到部署主机的 Compose 端口。参见 [Nginx 示例](docker/nginx.conf.example)。Compose 默认发布端口并不只绑定回环地址；仅用于本机或反向代理时，按需限制直接访问。

启动和检查：

```bash
docker compose pull client
docker compose up -d
docker compose ps
curl -fsS http://127.0.0.1:13000/api/public/client-config
```

当前命令假定你仍在 `docker/` 目录，并使用默认端口。配置接口应返回 `apiBaseUrl`、`supabaseUrl` 和 `supabaseAnonKey`。

## 连接原生客户端

用本仓库构建的客户端打开 **设置 → 集成 → Server Connection**，输入服务器地址，选择 **Test & Connect**，应用重载后重新登录。其他设备不能用 `127.0.0.1` 访问这台服务器，请填写设备可访问的 HTTPS 地址。

## 升级与备份

升级前先备份 PostgreSQL 和 MinIO 数据。将部署文件切换到对应发布版本，更新 `READEST_IMAGE`，按[英文部署文档](docker/README.md)和发布说明检查数据库迁移要求，再拉取镜像、重启 Compose。日常部署建议固定版本标签，而不是使用滚动的 `latest`。停止服务用 `docker compose down`；不要在保留数据的部署上加 `-v`，它会删除数据库卷。

遵循 [AGPL-3.0](LICENSE)。原项目见 [Readest](https://github.com/readest/readest)。
