# Optional self-hosted image for on-prem / air-gapped installs (hardening 0928).
# Multi-stage: Node builds dist/, the runtime image only carries dist/ + the
# static server, runs as the unprivileged `node` user on port 8080.
#
# Base images are pinned to exact tags, not digests: a digest could not be
# verified from this environment. Replace `node:22-alpine` with
# `node:22-alpine@sha256:<verified digest>` for fully reproducible builds.
#
# Build:  docker build -t schemarick .
# Run:    docker run --rm -p 8080:8080 schemarick
FROM node:22-alpine AS build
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

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
ENV PORT=8080
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY scripts/serve-dist.mjs ./scripts/serve-dist.mjs
# node:alpine ships an unprivileged `node` user (uid 1000); 8080 needs no root.
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "scripts/serve-dist.mjs"]
