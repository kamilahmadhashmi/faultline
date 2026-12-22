# TRANSFORMATION_REPORT.md — FaultOps (Project Phoenix Reconstruction)

> **Baseline Reference:** Git tag `phoenix-baseline` (`bcb226d`, `workersio/breakscale`, MIT License).
> **Product Identity:** **FaultOps** — Deterministic Distributed Systems Chaos, SLO & Postmortem Engineering Workbench.

---

## 1. Reconstruction Matrix

| Component / Layer | Action | Rationale |
|---|---|---|
| `src/sim/engine.ts`, `heap.ts`, `fdlibm.ts`, `oplog.ts` | **RETAIN** | Mathematically sound discrete-event engine with deterministic cross-browser floating-point PRNG and linearizability checking. Untouched to guarantee byte-identical simulation determinism. |
| `src/index.css` OKLCH tokens & `theme.contrast.test.ts` | **RETAIN** | Numerically verified WCAG AA contrast across light and dark themes (38/38 automated contrast tests pass). |
| `src/sim/slo.ts` + `src/sim/slo.test.ts` | **INTRODUCE** | Pure Google SRE multi-window burn-rate telemetry engine (`sustainable` / `elevated` / `critical` / `exhausted`), 30-day time-to-exhaustion, trailing p99 breach ratio, and factual Markdown postmortem generator. |
| `src/sim/chaosDiff.ts` + `src/sim/chaosDiff.test.ts` | **INTRODUCE** | Pure Baseline vs. Candidate deterministic diff engine measuring exact deltas for Goodput, p50/p95/p99, Error Rate, SLO Burn Rate, and per-node utilisation/queue depth. |
| `src/sim/playbooks.ts` + `src/sim/playbooks.test.ts` | **INTRODUCE** | Hypothesis-driven SRE Failure Playbooks mapped and unit-tested against verified upstream preset IDs. |
| `src/phoenix/motion.ts` + `src/phoenix/motion.css` | **INTRODUCE** | Centralized motion tokens, crisp deceleration curves, tactile press depth (`scale(0.98)`), drawer entrance choreography, and strict `prefers-reduced-motion` collapse. |
| `src/phoenix/FaultOpsBar.tsx` + `ChaosDiffDrawer.tsx` + `PlaybooksDrawer.tsx` | **INTRODUCE** | Signature interactive experiences mounted inside `.mx` with full keyboard `Escape` dismissal, `[data-chrome]` gesture isolation, accessible live regions, and inline SVG delta bars. |
| `src/components/SloPanel.tsx` + `SloPanel.css` | **REFACTOR** | Rebound CSS strictly to verified `index.css` tokens (`--dur-fast`, `--border`, `--border-strong`, `--warn`, `--danger`, `--surface-2`), eliminating undefined token references. |
| `src/components/Metrics.tsx` | **REFACTOR** | Minimal surgical integration (+4 lines) mounting `<FaultOpsBar />` and `<SloPanel />` inside the auto-fitting metrics grid. |
| `index.html` & `src/main.tsx` | **REFACTOR** | Rebranded title to **FaultOps** and loaded centralized `src/phoenix/motion.css`. |
| `src/App.tsx` (255 KB) | **DEFERRED** | Flagged in `QUALITY_AUDIT.md` as the primary remaining architectural debt; full decomposition deferred to avoid regressing pointer-race invariants covered by 14 KB+ of upstream tests. |

---

## 2. Independent Engineering Contributions

1. **Google SRE Error-Budget Burn-Rate Engine (`src/sim/slo.ts`)** — Zero-DOM pure module returning `null` / `n/a` before traffic flows so no fabricated metrics are ever emitted.
2. **Deterministic Chaos Replay Diff (`src/sim/chaosDiff.ts`, `src/phoenix/ChaosDiffDrawer.tsx`)** — Freeze any live simulation snapshot as a Baseline, apply traffic/topology/fault changes, capture a Candidate snapshot, inspect exact deltas and SVG p50/p95/p99 comparison bars, and export Markdown reports.
3. **Failure Playbooks System (`src/sim/playbooks.ts`, `src/phoenix/PlaybooksDrawer.tsx`)** — 6 domain-filterable incident playbooks (`resilience`, `caching`, `scaling`, `data`) tied directly to real simulation presets.
4. **Centralized Motion & Tactile Interaction Layer (`src/phoenix/motion.ts`, `motion.css`)** — Unified durations, easing curves, pulse state indicator, drawer slides, button press physics, and reduced-motion compliance.
5. **Automated Test Suite Additions** — 100% pass across pure engine tests (`slo.test.ts`, `chaosDiff.test.ts`, `playbooks.test.ts`), React 19 jsdom component tests (`SloPanel.test.tsx`, `ChaosDiffDrawer.test.tsx`), and upstream `theme.contrast.test.ts` (38/38).

---

## 3. What Remains Incomplete / Future Scope

- Decomposing the 255 KB `src/App.tsx` into isolated state/hook slices.
- One-click **Load Preset** callback wiring from `PlaybooksDrawer` directly into `App.tsx` (currently displays the verified preset ID and experiment protocol cleanly).
- Full Playwright multi-viewport visual regression screenshot suite (not executed in this pass).
