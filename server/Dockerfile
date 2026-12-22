# ── Stage 1: Install dependencies ──────────────────────────────────────────
# Use Debian Slim instead of Alpine — Prisma 5.x requires OpenSSL 1.1 / 3.x
# libraries that are properly packaged only on glibc-based distros.
FROM node:20-slim AS deps
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

# Update npm to latest for security fixes
RUN npm install -g npm@11.10.1

COPY server/package.json server/package-lock.json* ./
RUN npm ci

# ── Stage 2: Build Agent Binaries (Go cross-compilation) ───────────────────
FROM golang:1.24-alpine AS agent-builder
WORKDIR /src

# Copy agent source from parent directory
# (docker-compose build context must be the repo root for this to work)
COPY agent/go.mod agent/go.sum* ./
RUN CGO_ENABLED=0 go mod download

COPY agent/ ./

# Ensure go.sum is up to date (in case source was modified)
RUN go mod tidy

# AGENT_VERSION is set by the workflow. Without it, the name follows from the
# sources, so that a changed agent is still recognised as a newer one.
ARG AGENT_VERSION=
RUN set -e; mkdir -p bin; \
    VERSION="${AGENT_VERSION:-src-$(find . -name '*.go' | sort | xargs cat | sha256sum | cut -c1-12)}"; \
    echo "$VERSION" > bin/VERSION; go env GOVERSION > bin/GOVERSION; \
    for target in linux/amd64 linux/arm64 windows/amd64 windows/arm64; do \
      os="${target%/*}"; arch="${target#*/}"; file="maintainer-agent-$os-$arch"; \
      if [ "$os" = windows ]; then file="$file.exe"; fi; \
      CGO_ENABLED=0 GOOS="$os" GOARCH="$arch" go build -trimpath -ldflags "-s -w -X main.Version=$VERSION" -o "bin/$file" .; \
    done

# ── Stage 3: Build Next.js app & generate Prisma client ────────────────────
FROM node:20-slim AS builder
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

# Suppress Next.js telemetry during build
ENV NEXT_TELEMETRY_DISABLED=1

# Provide a dummy DATABASE_URL so `next build` does not fail on env validation
# (the real URL is injected at runtime via docker-compose)
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build?schema=public"

# Shown in the web UI and compared with GitHub
ARG BUILD_SHA=
ENV BUILD_SHA=$BUILD_SHA

COPY --from=deps /app/node_modules ./node_modules
COPY server/ .

# prisma generate + next build (defined in package.json "build" script)
RUN npm run build

# ── Stage 4: Production runner ──────────────────────────────────────────────
FROM node:20-slim AS runner
WORKDIR /app

# openssl is needed at runtime by both Prisma and docker-entrypoint.sh
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000

# server.js loads the server bundle from the build output (.next/custom-server.js);
# node_modules provides its external packages. TypeScript sources and tsconfig
# remain for the ts-node fallback.
COPY --from=builder /app/node_modules   ./node_modules
COPY --from=builder /app/package.json   ./package.json
COPY --from=builder /app/package-lock.json ./package-lock.json

# Remove devDependencies from production image to reduce attack surface
# (prisma + typescript have been moved to dependencies since they're needed at runtime)
RUN npm prune --production && rm -rf /root/.npm
COPY --from=builder /app/.next          ./.next
COPY --from=builder /app/public         ./public
COPY --from=builder /app/prisma         ./prisma
COPY --from=builder /app/src            ./src
COPY --from=builder /app/server.js      ./server.js
COPY --from=builder /app/tsconfig.json  ./tsconfig.json
COPY --from=builder /app/next.config.js ./next.config.js


COPY --from=builder /app/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
COPY --from=builder /app/scripts/ ./scripts/
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# The entrypoint copies them to public/downloads
COPY --from=agent-builder /src/bin/ ./agents/
RUN node scripts/write-agent-manifest.mjs agents "$(cat agents/VERSION)" docker "$(cat agents/GOVERSION)"

EXPOSE 3000

ENTRYPOINT ["docker-entrypoint.sh"]
