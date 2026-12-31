FROM oven/bun:1.4.4

WORKDIR /app
ENV NODE_ENV=production

COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

COPY index.ts ./index.ts
COPY src ./src

USER bun
EXPOSE 3000
CMD ["bun", "run", "index.ts"]
