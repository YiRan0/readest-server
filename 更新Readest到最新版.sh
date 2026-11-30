#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"
REPO_DIR="$SCRIPT_DIR"
COMPOSE_FILE='docker/compose.yaml'
COMPOSE_LOCAL_FILE='docker/compose.local.yaml'
MIGRATIONS_DIR='docker/volumes/db/migrations'
CURRENT_BRANCH="$(git -C "$REPO_DIR" branch --show-current)"
TARGET_BRANCH="${1:-$CURRENT_BRANCH}"

if [[ ! -d "$REPO_DIR/.git" ]]; then
  echo "错误：未找到 git 仓库：$REPO_DIR"
  exit 1
fi

if [[ -z "$TARGET_BRANCH" ]]; then
  echo "错误：无法确定目标分支。请显式传入分支名，例如：$0 codex/server-client-split"
  exit 1
fi

echo "进入仓库：$REPO_DIR"
cd "$REPO_DIR"

echo "[1/8] git fetch origin"
git fetch origin

echo "[2/8] git switch main"
git switch main

echo "[3/8] git pull --ff-only origin main"
git pull --ff-only origin main

if [[ "$TARGET_BRANCH" == "main" ]]; then
  echo "[4/8] 目标分支是 main，跳过切换回本地功能分支"
  echo "[5/8] 目标分支是 main，跳过 rebase"
else
  echo "[4/8] git switch $TARGET_BRANCH"
  git switch "$TARGET_BRANCH"

  echo "[5/8] git rebase main"
  git rebase main
fi

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "错误：未找到 compose 文件：$REPO_DIR/$COMPOSE_FILE"
  exit 1
fi

compose_args=(-f "$COMPOSE_FILE")
if [[ -f "$COMPOSE_LOCAL_FILE" ]]; then
  compose_args+=(-f "$COMPOSE_LOCAL_FILE")
  echo "检测到本地覆盖文件：$COMPOSE_LOCAL_FILE"
fi

echo "[6/9] 校验 Docker Compose 配置"
docker compose "${compose_args[@]}" config --quiet

echo "[7/9] 确保 db/rest/kong 服务可用（用于执行迁移）"
docker compose "${compose_args[@]}" up -d db rest kong

if [[ -d "$MIGRATIONS_DIR" ]]; then
  setopt local_options null_glob
  migration_files=("$MIGRATIONS_DIR"/*.sql)
  if (( ${#migration_files[@]} > 0 )); then
    echo "[8/9] 执行数据库迁移（按文件名顺序）"
    for migration in "${migration_files[@]}"; do
      echo "  - 迁移：$migration"
      docker compose "${compose_args[@]}" exec -T db \
        psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < "$migration"
    done
  else
    echo "[8/9] 未发现迁移 SQL，跳过"
  fi
else
  echo "[8/9] 未找到迁移目录：$REPO_DIR/$MIGRATIONS_DIR，跳过"
fi

echo "[9/9] 刷新 PostgREST schema 缓存并重建 client"
docker compose "${compose_args[@]}" exec -T db \
  psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "NOTIFY pgrst, 'reload schema';"
docker compose "${compose_args[@]}" up -d --build client

echo "完成：Readest 已更新到最新版，并已自动重建并启动 client 容器。"
