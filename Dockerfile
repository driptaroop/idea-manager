# Minimal image for ticket 01; ticket 12 hardens it (healthcheck, multi-arch release).
FROM node:26-slim AS base
RUN npm install --global pnpm@12.29.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM base AS runtime
RUN pnpm install --frozen-lockfile --prod --filter "@idea-manager/server..."
COPY packages/shared/src packages/shared/src
COPY apps/server/src apps/server/src
COPY --from=build /app/apps/web/dist apps/web/dist
RUN mkdir /data && chown node:node /data
ENV IDEA_MANAGER_HOST=0.0.0.0 IDEA_MANAGER_PORT=8080 IDEA_MANAGER_DATA_DIR=/data
VOLUME /data
EXPOSE 8080
USER node
CMD ["node", "apps/server/src/main.ts"]
