# The app as one image: web server, migrations and the first-admin seed.
# Build from the repository root:
#   docker build -f deploy/Dockerfile -t mario-app:<version> .
FROM node:24.14.0-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@10.24.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM base AS build
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY . .
# Placeholders for the build only; the real values arrive at run time.
RUN MANAGE_DATABASE_URL=postgres://build:build@localhost:5432/build \
  WORK_DATABASE_URL=postgres://build:build@localhost:5432/build \
  AUTH_JWT_SECRET=build-only-placeholder-not-a-secret \
  MARTIN_URL=http://localhost:3001 \
  pnpm build && rm -rf .next/cache

FROM base AS production-packages
RUN pnpm install --prod --frozen-lockfile --ignore-scripts

FROM node:24.14.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 UPLOAD_TEMP_DIR=/data/uploads
RUN mkdir -p /data/uploads && chown -R node:node /data
COPY --from=production-packages /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/src ./src
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/package.json /app/next.config.ts /app/tsconfig.json ./
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
