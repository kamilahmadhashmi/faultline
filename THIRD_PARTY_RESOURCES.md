# THIRD_PARTY_RESOURCES.md — License & Dependency Audit

## Upstream Repository

- **Name:** [`workersio/breakscale`](https://github.com/workersio/breakscale)
- **Baseline Commit:** `bcb226d` (git tag `phoenix-baseline`)
- **License:** **MIT License** (copyright preserved verbatim in [`LICENSE`](LICENSE))
- **Redistribution Obligations:** Include the original copyright notice and MIT permission notice in all copies or substantial portions of the software. Explicitly distinguish upstream components from original additions.

## Runtime Dependencies (Zero New Dependencies Added by Phoenix)

| Package | Purpose | License |
|---|---|---|
| `react` / `react-dom` | UI rendering (v19.3) | MIT |
| `lucide` / `lucide-react` | Crisp monoline icons | ISC |
| `@vercel/analytics` / `@vercel/speed-insights` | Optional zero-config Vercel telemetry (no-op locally) | MPL-2.0 / MIT |

## Dev / Verification Dependencies

| Package | Purpose |
|---|---|
| `typescript` (~7.0.2) | Strict static type checking |
| `vite` (^8.4.1) | Fast ESM bundling & HMR |
| `vitest` (^5.1.2) + `jsdom` | Unit, component & WCAG contrast testing |
| `@playwright/test` | Visual regression / E2E testing |
| `oxlint` / `prettier` | Fast linting & code formatting |

## Font Assets

- **Caveat** (`public/fonts/Caveat/Caveat-latin.woff2`) — Self-hosted under **SIL Open Font License 1.1** (`OFL.txt` preserved in `public/fonts/Caveat/`).
