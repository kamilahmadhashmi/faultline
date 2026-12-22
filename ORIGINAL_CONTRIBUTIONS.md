# ORIGINAL_CONTRIBUTIONS.md — FAULTLINE Provenance & Scope

## Upstream Foundation (Preserved with Full Attribution)
- **Source:** [`workersio/breakscale`](https://github.com/workersio/breakscale) (MIT License, baseline commit `bcb226d`, tagged `phoenix-baseline`).
- **Retained Kernel:** `src/sim/engine.ts`, `src/sim/heap.ts`, `src/sim/fdlibm.ts`, `src/sim/oplog.ts`, `src/sim/behaviour-*.ts`, `src/sim/presets.ts`, `src/sim/types.ts`.
- **Why retained:** Mathematically sound, deterministic discrete-event simulation engine with zero React/DOM dependencies.

## Independently Designed & Implemented Additions

1. **Brand Identity & Original Visual Assets**
   - `public/favicon.svg` and `public/faultline-logo.svg` (custom seismic-fracture SVG emblem).
   - `src/faultline/FaultlineLogo.tsx` (animated SVG stroke-dashoffset boot trace).
   - `index.html` and `package.json` complete first-party rebrand to **FAULTLINE**.
   - `src/faultline/tokens.css` (matte carbon-obsidian telemetry palette, Space Grotesk + JetBrains Mono typography, centralized motion keyframes, `prefers-reduced-motion`).

2. **Brand-New Presentation Architecture (`src/faultline/`)**
   - `FaultlineApp.tsx` — Unified application shell wired straight to `new Engine(topology, seed)` with 60 FPS rAF loop, 10 Hz snapshots, keyboard navigation (`1–8`, `Space`, `Ctrl+K`), and live Load Multiplier slider (`0.2x–4.0x`).
   - `TopologyStage.tsx` — Interactive live SVG topology canvas with animated cubic-Bezier packet pulses (`<animateMotion>`), utilization arcs, fault ripple animations, drag/snap/wire authoring, pan/zoom/fit, and click-to-sever/restore links.
   - `SpatialStage3D.tsx` — Optional lazy-loaded Three.js WebGL 3D utilization-pillar stage.
   - `TelemetryScope.tsx` — Dual DPR-scaled HTML5 `<canvas>` oscilloscopes (`p50/p95/p99` latency w/ dashed SLO horizon + Offered vs. Goodput).
   - `TraceWaterfall.tsx` — Sampled hop-by-hop request waterfall separating `queuedMs` (Amber) vs `serviceMs` (Cyan).
   - `ChaosDeck.tsx` — Live fault injection (all 7 kernel fault kinds), traffic patterns, and real-time node parameter tuning sliders.
   - `SloLedger.tsx` — Dark-instrument SLO burn-rate console with `.md` postmortem export and clipboard copy.
   - `DiffArena.tsx` — Full-viewport Chaos Replay Diff arena with dual-engine multi-seed runs, persisted history, animated SVG percentile shift bars, and Markdown/JSON export.
   - `AutoBreakLab.tsx` — Off-main-thread automated fault-schedule discovery (`src/breakit.worker.ts`) and SPOF replay.
   - `CorrectnessLab.tsx` — Instrumented `OpLog` linearizability & durability inspector.
   - `ChallengesIncidentsLab.tsx` — 19 reliability challenges with inline headless `Verify (Engine)` checks and 6 real-world outage replays.
   - `EconomicsLab.tsx` — Side-by-side AWS, GCP, and Azure compute-only monthly/annual estimates via lazy-loaded pricing sheets.
   - `PlaybookLab.tsx` — Filterable Fracture Playbooks and 24 Blueprints gallery with real one-click Engine loading.
   - `useTopologyEditor.ts`, `storage.ts`, `shareLocal.ts` — Bounded undo/redo + BFS auto-layout, guarded `localStorage` persistence, and zero-server `#fl=` `AES-GCM-128` capability share links.
   - `Faultline.css` — Full responsive desktop/tablet/mobile instrument stylesheet.

3. **Pure Zero-DOM Engineering Engines (`src/sim/`)**
   - `src/sim/slo.ts` + `src/sim/slo.test.ts` (Google SRE burn-rate engine & postmortem Markdown generator).
   - `src/sim/chaosDiff.ts` + `src/sim/chaosDiff.test.ts` (Immutable `RunCapture` & exact delta diff engine).
   - `src/sim/dualEngineDiff.ts` + `src/sim/dualEngineDiff.test.ts` (Deterministic dual-engine multi-seed A/B experimentation).
   - `src/sim/playbooks.ts` + `src/sim/playbooks.test.ts` (6 SRE failure playbooks validated against real preset IDs).

4. **Tests**
   - `src/faultline/FaultlineApp.test.tsx` (React 19 `jsdom` smoke & navigation test).
   - `src/faultline/TopologyStage.test.tsx` (SVG topology authoring & rendering tests).
   - `src/faultline/shareLocal.test.ts` (AES-GCM round-trip, tamper rejection & topology schema validation tests).
