#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
mkdir -p backups
file="backups/notebook-$(date -u +%Y%m%d-%H%M%S)-$$.mlog"
docker compose exec -T notebook node selfhost/manage.mjs backup - > "$file.part"
docker compose exec -T notebook node selfhost/manage.mjs verify - < "$file.part"
mv "$file.part" "$file"
printf '已导出并核对 %s\n' "$file"
