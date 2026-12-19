ARG NODE_IMAGE=registry-1.docker.io/library/node:24-bookworm-slim
FROM ${NODE_IMAGE} AS builder
WORKDIR /build
COPY selfhost/dependencies/package*.json ./
RUN npm ci --no-audit --no-fund --include=optional --fetch-retries=2
COPY app ./app
COPY selfhost ./selfhost
COPY public ./public
COPY tsconfig.json ./
RUN node selfhost/build.mjs

FROM ${NODE_IMAGE}
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3080 DATA_DIR=/data
RUN mkdir -p /data && chown node:node /data
COPY --from=builder /build/dist/standalone ./dist/standalone
COPY --from=builder /build/dist/server-node ./selfhost
USER node
VOLUME ["/data"]
EXPOSE 3080
HEALTHCHECK --interval=15s --start-period=5s --timeout=4s --retries=3 CMD node -e "fetch('http://127.0.0.1:3080/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "selfhost/serve.mjs"]
