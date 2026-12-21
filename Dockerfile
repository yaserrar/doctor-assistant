# syntax=docker/dockerfile:1
# One image for the web container and the one-off migrate / seed containers (docker-compose*.yml).
FROM node:24-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*

FROM base AS deps
COPY package.json package-lock.json ./
# postinstall runs prisma generate: it needs these files before the install
COPY prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
COPY --from=deps /app/src/generated ./src/generated
# Nothing connects during the build; real values come at runtime.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
ARG APP_URL=http://localhost:3000
ENV APP_URL=$APP_URL
RUN NODE_ENV=production npm run build

FROM base AS runtime
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
# node_modules keeps the dev tools (prisma CLI, tsx) for the migrate and seed containers
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Run Next directly (not through npm) so SIGTERM reaches the server
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "3000"]
