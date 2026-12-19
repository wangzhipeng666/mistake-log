#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
npm run build
mkdir -p outputs
tar -czf outputs/mistake-log-node24.tar.gz dist/standalone dist/server-node
echo '已打包到 outputs/mistake-log-node24.tar.gz'
