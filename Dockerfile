FROM oven/bun:1.4.4 AS build

WORKDIR /app

COPY package.json bun.lock ./
COPY packages/client/package.json packages/client/package.json
COPY packages/server/package.json packages/server/package.json
RUN bun install --frozen-lockfile

COPY packages ./packages
RUN bun run --cwd packages/client build

FROM oven/bun:1.4.4 AS runtime

WORKDIR /app
ENV NODE_ENV=production

COPY package.json bun.lock ./
COPY packages/client/package.json packages/client/package.json
COPY packages/server/package.json packages/server/package.json
RUN bun install --production --frozen-lockfile

COPY --from=build --chown=bun:bun /app/packages/server/index.ts ./packages/server/index.ts
COPY --from=build --chown=bun:bun /app/packages/server/src ./packages/server/src
COPY --from=build --chown=bun:bun /app/packages/client/dist ./packages/client/dist

USER bun
EXPOSE 3000
CMD ["bun", "run", "--cwd", "packages/server", "start"]
