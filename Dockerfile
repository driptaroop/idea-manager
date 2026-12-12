# Idea Manager: one process serving the API and the web app, data in a SQLite file under /data.

FROM node:26-alpine AS pnpm
RUN npm install --global pnpm@12.29.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

# Production dependencies of the server (and the shared package) only.
FROM pnpm AS deps
RUN pnpm install --frozen-lockfile --prod --filter "@idea-manager/server..."

# The web app, built with the full toolchain.
FROM pnpm AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# Runtime: Node, the server's production dependencies and source, and the built web app. No pnpm, no dev tools.
FROM node:26-alpine AS runtime
ENV NODE_ENV=production \
    IDEA_MANAGER_HOST=0.0.0.0 \
    IDEA_MANAGER_PORT=8080 \
    IDEA_MANAGER_DATA_DIR=/data
WORKDIR /app
# pnpm's node_modules use relative links inside /app, so copying the tree keeps them working.
COPY --from=deps /app ./
COPY packages/shared/src packages/shared/src
COPY apps/server/src apps/server/src
COPY --from=build /app/apps/web/dist apps/web/dist
COPY LICENSE ./
RUN mkdir /data && chown node:node /data
VOLUME /data
EXPOSE 8080
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.IDEA_MANAGER_PORT}/api/v1/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "apps/server/src/main.ts"]
