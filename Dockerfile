FROM oven/bun:1.4-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun --bun run build

FROM oven/bun:1.4-alpine AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production --ignore-scripts

FROM oven/bun:1.4-alpine
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=deps /app/node_modules node_modules
COPY --from=build /app/build build
COPY --from=build /app/server.js ./
COPY --from=build /app/src/lib/server/allow.ts /app/src/lib/server/create-auth.ts src/lib/server/
# Users and sessions live in data/radio.sqlite; docker-compose.yml mounts a volume here.
RUN mkdir data && chown bun:bun data
ENV NODE_ENV=production
USER bun
CMD ["bun", "server.js"]
