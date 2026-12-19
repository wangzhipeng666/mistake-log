#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
mkdir -p imports backups
case "${1:-}" in
  --migrate)
    test -s imports/notebook.mlog || { echo '缺少 imports/notebook.mlog，未启动空库。' >&2; exit 1; }
    ;;
  '') ;;
  *) echo '用法：sh deploy.sh [--migrate]' >&2; exit 1;;
esac
if [ ! -e .env ]; then
  key=$(openssl rand -hex 24)
  (set -C; printf 'NOTEBOOK_PASSWORD=%s\n' "$key" > .env)
  unset key
  echo '已生成本机登录密码，请在 .env 文件中查看。'
fi
docker compose build
if [ "${1:-}" = --migrate ]; then
  # Stream the file to the unprivileged container. Host backups stay owner-readable only.
  docker compose run --rm --no-deps -T notebook node selfhost/manage.mjs restore - < imports/notebook.mlog
  docker compose run --rm --no-deps -T notebook node selfhost/manage.mjs verify - < imports/notebook.mlog
  if ! grep -q '^REQUIRE_IMPORT=1$' .env; then
    printf '\nREQUIRE_IMPORT=1\n' >> .env
  fi
  export REQUIRE_IMPORT=1
fi
docker compose up -d --no-build --wait --wait-timeout 120
docker compose exec -T notebook node selfhost/manage.mjs verify
echo '检查完成，用户名 admin。服务端口可通过 docker compose ps 查看。'
