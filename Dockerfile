# Optional self-hosted image for on-prem / air-gapped installs (hardening 0928, 0929).
# Multi-stage: Node builds dist/, the runtime image only carries dist/ + the
# static server, runs as the unprivileged `node` user on port 8080.
#
# Base images are pinned by digest (the OCI image index for node:22-alpine,
# resolved from the Docker Hub tag API on 2026-12-21). Re-pin with:
#   docker buildx imagetools inspect node:22-alpine
#
# Build:  docker build -t schemarick .
# Run:    docker run --rm -p 8080:8080 --read-only --tmpfs /tmp \
#           --cap-drop=ALL --security-opt=no-new-privileges \
#           --pids-limit=128 --memory=512m schemarick
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Root-relative by default; pass --build-arg VITE_BASE=/subpath/ for a subpath.
ARG VITE_BASE=/
ENV VITE_BASE=${VITE_BASE}
RUN npm run build
# Hidden source maps stay out of the shipped image (deploy.yml archives them privately).
RUN find dist -name '*.map' -delete

FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS runtime
ENV NODE_ENV=production
ENV PORT=8080
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY scripts/serve-dist.ts ./scripts/serve-dist.ts
# Minimal runtime: the static server only needs `node`, so drop the package
# managers that ship with the node image (npm/npx/corepack/yarn).
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
      /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-v* \
    && node --version
# node:alpine ships an unprivileged `node` user (uid 1000); 8080 needs no root.
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--experimental-strip-types", "scripts/serve-dist.ts"]
