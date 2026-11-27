FROM node:22-alpine AS deps

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1

# Build-time placeholders only; they are not persisted in the runtime image.
RUN JWT_SECRET=build-only-placeholder \
    JWT_ISSUER=build-only-placeholder \
    SERVICE_API_KEY=build-only-placeholder \
    npm run build

FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup --system --gid 10001 anita \
    && adduser --system --uid 10001 --ingroup anita anita

COPY --from=builder --chown=anita:anita /app/.next/standalone ./
COPY --from=builder --chown=anita:anita /app/.next/static ./.next/static
RUN mkdir -p /app/.next/cache && chown -R anita:anita /app/.next

USER 10001:10001

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3000/login').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
