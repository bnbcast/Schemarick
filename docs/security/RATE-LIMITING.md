# Rate Limiting, Quotas & Fair Use

Covers hardening item **0979** (conditional: applies to hosted API/collab/share endpoints).

## Current state

Schemarick Studio is static and local-first. There are **no hosted API, collaboration, or share endpoints** that the project operates: share links are encoded client-side, and collaboration modules run locally. Nothing to rate-limit today.

## Policy for any future hosted endpoint

If a hosted service is added (sync, collaboration relay, share shortener, headless DRC API), it must implement:

1. **Identity** — per API key / account, falling back to per IP for anonymous calls.
2. **Token-bucket limits** with separate buckets per class:
   - read/status: 600 req/min
   - normal API: 120 req/min
   - expensive jobs (DRC/ERC/export/simulation): 10 req/min and a concurrency cap
   - auth/login: 10 req/min per IP + account lockout
3. **Quotas** per plan: daily/monthly requests, stored bytes, concurrent jobs, with a clear 429 body and `Retry-After` header.
4. **Fair use** against scraping/abuse: anomaly detection, block lists, and a contact path.
5. **Backpressure**: queue expensive jobs with a max depth and timeout; never let one tenant starve others.
6. **Observability**: metrics per bucket (allowed/throttled), alert when throttle rate > 5%.
7. **Privacy**: rate-limit keys are hashed; IPs are kept briefly and never joined with design content.

## Client-side note

The local app already bounds memory and loop counts (e.g. `LatencyTracker` ring caps, `AnomalyDetector` window caps). That is input hardening, not rate limiting.

## In-repo primitives (Domain 12)

`src/studio/collab-tools.ts` exports `SlidingWindowRateLimiter` (used by
`CollabSignalingGuard`, 60 messages / 10 s per peer by default) and
`RoomAccessControl` (Owner / Editor / Viewer, enforced by the guard when
supplied). These are the building blocks a future hosted endpoint must reuse;
they are not a substitute for server-side quotas.

## Status

Not implemented because no hosted endpoint exists. Revisit in the same release that introduces one.
