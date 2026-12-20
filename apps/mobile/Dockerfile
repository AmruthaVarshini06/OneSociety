FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    git \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/apps/mobile/node_modules /app/apps/mobile/.expo \
    && chown -R node:node /app

USER node

WORKDIR /app

COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node apps/server/package.json ./apps/server/package.json
COPY --chown=node:node apps/mobile/package.json ./apps/mobile/package.json

RUN npm ci --workspace=apps/mobile --include-workspace-root=false --no-audit --no-fund

COPY --chown=node:node apps/mobile/index.js ./apps/mobile/index.js
COPY --chown=node:node apps/mobile/app.json ./apps/mobile/app.json
COPY --chown=node:node apps/mobile/babel.config.js ./apps/mobile/babel.config.js
COPY --chown=node:node apps/mobile/metro.config.js ./apps/mobile/metro.config.js
COPY --chown=node:node apps/mobile/app ./apps/mobile/app
COPY --chown=node:node apps/mobile/assets ./apps/mobile/assets
COPY --chown=node:node apps/mobile/src ./apps/mobile/src

WORKDIR /app/apps/mobile

EXPOSE 8081 19000 19001

HEALTHCHECK --interval=20s --timeout=10s --start-period=30s --retries=5 \
    CMD node -e "fetch('http://127.0.0.1:8081/status').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["sh", "-c", "if [ -n \"$HOST_EXPO_API_URL\" ] && [ -z \"$EXPO_PUBLIC_API_URL\" ]; then export EXPO_PUBLIC_API_URL=\"$HOST_EXPO_API_URL\"; fi; if [ -n \"$HOST_EXPO_SOCKET_URL\" ] && [ -z \"$EXPO_PUBLIC_SOCKET_URL\" ]; then export EXPO_PUBLIC_SOCKET_URL=\"$HOST_EXPO_SOCKET_URL\"; fi; if [ -n \"$HOST_PACKAGER_HOSTNAME\" ]; then export REACT_NATIVE_PACKAGER_HOSTNAME=\"$HOST_PACKAGER_HOSTNAME\"; fi; if [ -z \"$REACT_NATIVE_PACKAGER_HOSTNAME\" ] && [ -n \"$EXPO_PUBLIC_API_URL\" ]; then DERIVED_HOST=$(printf '%s' \"$EXPO_PUBLIC_API_URL\" | sed -E 's#^https?://([^:/]+).*#\\1#'); if [ -n \"$DERIVED_HOST\" ] && [ \"$DERIVED_HOST\" != \"localhost\" ] && [ \"$DERIVED_HOST\" != \"127.0.0.1\" ]; then export REACT_NATIVE_PACKAGER_HOSTNAME=\"$DERIVED_HOST\"; fi; fi; if [ -z \"$REACT_NATIVE_PACKAGER_HOSTNAME\" ]; then unset REACT_NATIVE_PACKAGER_HOSTNAME; fi; (until node -e \"fetch('http://127.0.0.1:8081/status').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\" 2>/dev/null; do sleep 2; done; sleep 2; echo ''; echo '========================================'; echo '  OneSociety Web App : http://localhost:8081'; echo '  Backend Health     : http://localhost:3000/health'; echo '  (Ctrl + Click the link to open in browser)'; echo '========================================'; echo '') & exec npx expo start --host \"${EXPO_HOST_MODE:-lan}\" --port 8081"]
