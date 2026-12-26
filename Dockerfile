# Multi-stage hardened production Dockerfile (non-root node:22-alpine)
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    AUTO_UPDATE_FROM_GIT=false \
    AUTO_UPDATE_POLL_MINUTES=0 \
    AUTO_RESTART_ON_GIT_PUSH=false

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/dist-server ./dist-server
COPY --from=builder --chown=node:node /app/twa-manifest.json ./twa-manifest.json

RUN mkdir -p /app/db/receipts /app/backups && \
    chown -R node:node /app/db /app/backups && \
    chmod 700 /app/db /app/db/receipts /app/backups

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist-server/server.cjs"]
