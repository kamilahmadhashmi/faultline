# FEATURE_PARITY_MATRIX.md — FAULTLINE vs Upstream Breakscale

| Capability | Upstream `workersio/breakscale` | FAULTLINE (Current) | Evidence |
|---|:---:|:---:|---|
| Discrete-event simulation kernel | Yes | Yes (identical engine) | `src/sim/engine.ts` |
| 24 architecture blueprints | Yes | Yes (searchable + Ctrl+K) | `src/faultline/PlaybookLab.tsx` |
| Interactive authoring (add/dup/del/wire/undo/redo/layout) | Yes | Yes (accessible controls) | `src/faultline/ChaosDeck.tsx`, `FaultlineApp.tsx` |
| All 7 node fault kinds + 3 edge faults | Yes | Yes | `src/faultline/ChaosDeck.tsx` |
| All 6 traffic patterns + editable seed + history | Yes | Yes | `src/faultline/ChaosDeck.tsx`, `FaultlineApp.tsx` |
| Automated fault discovery (`breakit.worker.ts`) | Yes | Yes (worker + fallback + SPOF) | `src/faultline/AutoBreakLab.tsx` |
| 19 interactive engineering challenges | Yes | Yes (tier filter + search + solved tracking) | `src/faultline/ChallengesIncidentsLab.tsx` |
| 6 real-world outage replays | Yes | Yes (replay + postmortem dialog + links) | `src/faultline/ChallengesIncidentsLab.tsx` |
| `.breakscale` file import/export (validated) | Yes | Yes | `src/designFile.ts`, `FaultlineApp.tsx` |
| Correctness / OpLog inspector | Yes | Yes (charges, lost writes, stale reads) | `src/faultline/CorrectnessLab.tsx` |
| AWS / GCP / Azure cloud cost estimator | Yes | Yes (3-cloud comparison + SKU selectors) | `src/faultline/EconomicsLab.tsx` |
| Google SRE SLO burn-rate ledger + `.md` postmortem | No | **Yes (original)** | `src/sim/slo.ts`, `src/faultline/SloLedger.tsx` |
| Deterministic dual-engine multi-seed Chaos Diff | No | **Yes (original + persisted)** | `src/sim/dualEngineDiff.ts`, `src/faultline/DiffArena.tsx` |
| 6 Fracture Playbooks w/ 1-click launch | No | **Yes (original)** | `src/sim/playbooks.ts`, `src/faultline/PlaybookLab.tsx` |
| Lazy-loaded Three.js WebGL 3D spatial view | No | **Yes (original)** | `src/faultline/SpatialStage3D.tsx` |
| Zero third-party font requests | Partial (Caveat local) | **Yes (100% self-hosted)** | `@fontsource/*` in `src/main.tsx` |
