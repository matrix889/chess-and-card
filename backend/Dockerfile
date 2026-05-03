# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY drizzle.config.ts ./
COPY drizzle ./drizzle
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4100
ENV DATABASE_URL=file:/app/data/app.sqlite

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev

COPY drizzle.config.ts ./
COPY drizzle ./drizzle
COPY --from=builder /app/dist ./dist

VOLUME ["/app/data"]
EXPOSE 4100
CMD ["sh", "-c", "npx drizzle-kit migrate && node dist/server.js"]
