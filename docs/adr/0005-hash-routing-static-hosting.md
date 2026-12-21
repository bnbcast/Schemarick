# ADR 0005: Hash Routing for Static Hosting

- **Status:** Accepted
- **Date:** 2026-12-20
- **Deciders:** Schemarick maintainers

## Context

The app must deploy to GitHub Pages and other dumb static hosts with no rewrite rules, and must work offline via a service worker.

## Decision

Use hash routing (`#/c/<slug>`, `#/studio`, …). Deep links are resolved on the client; the server only ever serves `index.html`.

## Consequences

### Positive

- No server configuration; works from any static host and from `dist/`.
- Deep links never 404.
- Offline navigation is trivial.

### Negative / trade-offs

- Fragments are not sent to the server, so crawlers collapse them to `/`; SEO needs prerendered path shells (`scripts/gen-path-shells.ts`).
- Analytics (if ever added) cannot see the hash server-side.
- Slightly unusual URLs for users.

### Follow-ups

- Keep the prerendered path-shell generator for catalog pages.
- Document the canonical URL policy (`scripts/apply-domain.ts`).

## Alternatives considered

| Alternative | Why not |
|---|---|
| History API + rewrites | GitHub Pages cannot rewrite arbitrary paths; breaks deep links |
| Multi-page build per route | Huge complexity and duplicated shell |
