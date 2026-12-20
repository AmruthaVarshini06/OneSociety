FROM node:22-bookworm-slim AS builder

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/server/package.json ./apps/server/package.json
COPY apps/mobile/package.json ./apps/mobile/package.json

RUN npm ci --workspace=apps/server --include-workspace-root=false --omit=dev --no-audit --no-fund \
    && mkdir -p /app/apps/server/node_modules

FROM node:22-bookworm-slim AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    fonts-noto-core \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/apps/server/public/proofs /app/apps/server/generated-statements \
    && chown -R node:node /app

WORKDIR /app

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/apps/server/package.json ./apps/server/package.json
COPY --from=builder --chown=node:node /app/apps/server/node_modules ./apps/server/node_modules

COPY --chown=node:node apps/server/src ./apps/server/src
COPY --chown=node:node apps/server/scripts ./apps/server/scripts
COPY --chown=node:node apps/server/public ./apps/server/public
COPY --chown=node:node apps/server/tests/data ./apps/server/tests/data
COPY --chown=node:node apps/mobile/src/i18n/locales ./apps/mobile/src/i18n/locales

USER node

WORKDIR /app/apps/server

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
