FROM node:22-alpine AS base

# Dependencias
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci

# Builder
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
RUN --mount=type=cache,target=/app/.next/cache \
    npm run build

# Runner de producción
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public

# Configuración de salida standalone de Next.js y documentación local
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/drizzle ./drizzle
COPY --from=builder --chown=nextjs:nodejs /app/landing ./landing
COPY --from=builder --chown=nextjs:nodejs /app/scripts/reset-admin-password.mjs ./scripts/reset-admin-password.mjs
COPY --from=builder --chown=nextjs:nodejs /app/README.md /app/README_ES.md /app/CHANGELOG.md /app/CHANGELOG_ES.md /app/DOCUMENTACION.md /app/DOCUMENTATION.md /app/SPONSORS.md /app/SPONSORS_ES.md /app/PRIVACY.md /app/PRIVACY_ES.md /app/SECURITY.md /app/SECURITY_ES.md /app/CONTRIBUTING.md /app/CONTRIBUTING_ES.md /app/SELF_HOSTING.md /app/SELF_HOSTING_ES.md ./

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
