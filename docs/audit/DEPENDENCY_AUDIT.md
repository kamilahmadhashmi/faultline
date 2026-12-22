# DEPENDENCY_AUDIT.md — Runtime & Dev Dependencies

| Package | Category | Licence | Purpose |
|---|---|---|---|
| `react` / `react-dom` | Runtime | MIT | UI rendering (v19.3) |
| `three` | Runtime (lazy chunk) | MIT | Optional WebGL 3D spatial topology mode |
| `@fontsource/inter` | Runtime (bundled `.woff2`) | SIL OFL-1.1 | Self-hosted UI sans typography |
| `@fontsource/space-grotesk` | Runtime (bundled `.woff2`) | SIL OFL-1.1 | Self-hosted display headings |
| `@fontsource/jetbrains-mono` | Runtime (bundled `.woff2`) | SIL OFL-1.1 | Self-hosted tabular monospace readouts |
| `lucide` / `lucide-react` | Runtime (legacy tree) | ISC | Upstream icon set |
| `@vercel/analytics` / `speed-insights` | Runtime (unused in `main.tsx`) | MPL-2.0 / MIT | Removed from FAULTLINE entry point |

**Third-Party Runtime CDN Requests:** `0` (verified in browser network panel: `50` requests, `0` external origins).
