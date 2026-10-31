FROM node:22-alpine AS base

# --- Build stage ---
FROM base AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/shared-types/package.json ./packages/shared-types/

RUN npm ci

COPY packages/shared-types ./packages/shared-types
RUN npm run -w packages/shared-types build

COPY apps/api/tsconfig.json ./apps/api/
COPY apps/api/tsconfig.build.json ./apps/api/
COPY apps/api/prisma.config.ts ./apps/api/
COPY apps/api/prisma ./apps/api/prisma
RUN npm exec -w apps/api -- prisma generate --schema=/app/apps/api/prisma/schema.prisma

COPY apps/api/src ./apps/api/src
RUN npm run -w apps/api build

# --- Migrate stage (one-shot `prisma migrate deploy`) ---
FROM builder AS migrate

WORKDIR /app/apps/api

CMD ["npx", "prisma", "migrate", "deploy", "--schema=prisma/schema.prisma"]

# --- Production stage ---
FROM node:22-alpine AS production
WORKDIR /app

RUN addgroup -g 1001 -S appgroup && \
    adduser -S appuser -u 1001 -G appgroup

COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/shared-types/package.json ./packages/shared-types/

RUN npm ci --omit=dev

COPY --from=builder /app/packages/shared-types/dist ./packages/shared-types/dist
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma

RUN mkdir -p /app/apps/api/uploads && chown -R appuser:appgroup /app/apps/api/uploads

USER appuser

WORKDIR /app/apps/api
EXPOSE 3000

CMD ["node", "dist/src/main.js"]
