# PERFORMANCE_REPORT.md — Measured Bundle & Runtime Metrics

- **Production Build Time:** `1.09s` (`tsc -b && vite build`).
- **Core App JS:** `338.15 kB` (`103.85 kB` gzip) — **71% smaller** than upstream Breakscale (`1,178.43 kB` / `355.80 kB` gzip).
- **Core CSS (incl. self-hosted font rules):** `70.05 kB` (`31.29 kB` gzip).
- **Lazy Chunks (loaded only on demand):**
  - `SpatialStage3D` (Three.js WebGL): `546.04 kB` (`135.13 kB` gzip) — 0 bytes on initial load.
  - `breakit.worker`: `204.59 kB` — dedicated off-main-thread Web Worker.
  - Cloud vendor SKU sheets: `aws` (`7.04 kB`), `azure` (`7.39 kB`), `gcp` (`8.17 kB`).
- **Simulation Loop Efficiency:** `requestAnimationFrame` drives `engine.advance()` outside React; UI state snapshots update throttled at **10 Hz**.
- **Gap Disclosed:** Standalone Lighthouse CLI JSON report was not executed in this environment.
