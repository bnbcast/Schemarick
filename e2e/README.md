# E2E, offline, accessibility and visual regression suite

Playwright covers hardening items 0855-0857, 0869, 0881 and 0888.

```bash
cd e2e
npm ci
npx playwright install chromium   # or firefox / webkit
npm test                          # all projects
npm run test:visual               # screenshot comparison (Chromium)
npm run update:snapshots           # regenerate baselines on a consistent runner
```

- `tests/studio-flow.spec.ts` - create workspace, place parts, wire, simulate, route PCB, DRC, export Gerber ZIP (0855).
- `tests/offline.spec.ts` - cold boot and editing with the network disabled after the service worker installs (0869); talks to the production preview on port 4173.
- `tests/a11y.spec.ts` - axe-core WCAG A/AA scans and keyboard-only navigation (0881).
- `tests/visual.spec.ts` - Breadboard, Schematic, PCB, 3D viewer and key modal screenshots (0857).

Traces, screenshots and video are retained on failure (`playwright.config.ts`) and uploaded by
`.github/workflows/e2e.yml` (0888). The suite runs on Chromium, Firefox and WebKit (0856).

Visual baselines are intentionally not generated on a developer laptop: run
`npm run update:snapshots` on the CI runner (or a machine matching its fonts/GPU stack) and commit
`tests/__screenshots__/`.
