FROM node:22-alpine AS base

# --- Build stage ---
FROM base AS builder
WORKDIR /app

ARG API_URL
ENV API_URL=${API_URL}

COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/
COPY packages/shared-types/package.json ./packages/shared-types/

RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace=apps/web --workspace=packages/shared-types --include-workspace-root=false

COPY packages/shared-types ./packages/shared-types
RUN npm run -w packages/shared-types build

COPY apps/web ./apps/web
RUN npm run -w apps/web build

# --- Production stage ---
FROM node:22-alpine AS production
WORKDIR /app

RUN addgroup -g 1001 -S appgroup && \
    adduser -S appuser -u 1001 -G appgroup

COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /app/apps/web/public ./apps/web/public

ARG API_URL
ENV API_URL=${API_URL}

RUN chown -R appuser:appgroup /app

USER appuser

EXPOSE 3001

ENV PORT=3001
ENV HOSTNAME="0.0.0.0"

CMD ["node", "apps/web/server.js"]
