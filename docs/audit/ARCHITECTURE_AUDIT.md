# ARCHITECTURE_AUDIT.md — FAULTLINE System Architecture

## Layer Boundaries
- **`src/sim/` (Pure Simulation Kernel & Analytics):** Zero React, zero DOM, zero I/O. Houses upstream `engine.ts` (discrete-event min-heap loop), `fdlibm.ts`, `oplog.ts`, `breakit.ts`, `judge.ts`, `challenges.ts`, `incidents.ts`, and original FAULTLINE engines `slo.ts`, `chaosDiff.ts`, `dualEngineDiff.ts`, `playbooks.ts`.
- **`src/breakit.worker.ts`:** Off-main-thread fault-schedule discovery worker with graceful main-thread `pumpJob` fallback.
- **`src/faultline/` (Original Presentation Layer):** Completely modular React 19 UI wired directly to `new Engine(topology, seed)` via 60 FPS `requestAnimationFrame` + 10 Hz immutable snapshot updates.
- **`src/content/vendors/`:** Lazy-loaded AWS, GCP, and Azure compute pricing sheets (`730 hrs/mo`).

## Key Architectural Invariants
- Engine mutates reused internal buffers (`history`, `snapFailures`); `FaultlineApp.syncSnap()` slices arrays so `React.memo`/`useMemo` always observe fresh references.
- Zero runtime mutations to `src/sim/engine.ts` guarantee byte-identical determinism with upstream.
- `SpatialStage3D.tsx` is code-split via `React.lazy` and disposes all Three.js geometries, materials, and WebGL renderer on unmount.
