# syntax=docker/dockerfile:1

ARG NODE_IMAGE=node:24-alpine
ARG BUN_IMAGE=oven/bun:1-alpine

# deps: install once, shared by dev and build
FROM ${BUN_IMAGE} AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile

# dev: Node + tsx watch on mounted source (see compose.dev.yml)
FROM ${NODE_IMAGE} AS dev
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NODE_ENV=development HOST=0.0.0.0 PORT=8080
EXPOSE 8080
CMD ["node_modules/.bin/tsx", "watch", "src/cli.ts", "serve"]

# build: bundle the CLI + all deps into dist/cli.js
FROM deps AS build
COPY tsconfig.json tsup.config.ts ./
COPY src ./src
RUN bun run build

# prod: just Node + one bundled file
FROM ${NODE_IMAGE} AS prod
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DOCS_DIR=/app/docs
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["node", "--enable-source-maps", "dist/cli.js"]
CMD ["serve"]
