# PROJECT_MASTERY.md — FaultOps Complete Technical & Interview Guide

## 1. Architecture Walkthrough

```mermaid
flowchart TB
  subgraph Sim["Pure Simulation Layer (zero React / DOM / I/O)"]
    Engine["engine.ts\n(Discrete-Event Loop + Min-Heap)"]
    Res["behaviour-resilience.ts\n(Breakers, Bulkheads, Retries)"]
    Oplog["oplog.ts\n(Linearizability Checker)"]
    Fdlibm["fdlibm.ts\n(Deterministic Math)"]
    SLO["slo.ts [NEW]\n(Burn Rate + Postmortem)"]
    Diff["chaosDiff.ts [NEW]\n(Baseline vs Candidate Deltas)"]
    PB["playbooks.ts [NEW]\n(SRE Hypotheses)"]
  end

  subgraph Worker["Web Worker"]
    BW["breakit.worker.ts\n(Adversarial Fault Search)"]
  end

  subgraph UI["Presentation Layer (React 19 + OKLCH Tokens)"]
    App["App.tsx (Canvas + Controls)"]
    Metrics["Metrics.tsx (10Hz Strip)"]
    Bar["FaultOpsBar.tsx [NEW]"]
    SloUI["SloPanel.tsx [NEW]"]
    DiffUI["ChaosDiffDrawer.tsx [NEW]"]
    PBUI["PlaybooksDrawer.tsx [NEW]"]
  end

  Engine -->|"10Hz SimSnapshot"| Metrics
  Engine <--> BW
  Metrics --> Bar
  Metrics --> SloUI
  SloUI --> SLO
  Bar --> DiffUI
  Bar --> PBUI
  DiffUI --> Diff
  PBUI --> PB
```

### Key 20/80 Files
- **Core Simulation (Upstream):** `src/sim/engine.ts`, `src/sim/heap.ts`, `src/sim/fdlibm.ts`, `src/sim/oplog.ts`, `src/sim/breakit.ts`, `src/sim/behaviour-resilience.ts`
- **FaultOps Additions (Original):** `src/sim/slo.ts`, `src/sim/chaosDiff.ts`, `src/sim/playbooks.ts`, `src/phoenix/motion.ts`, `src/phoenix/motion.css`, `src/phoenix/FaultOpsBar.tsx`, `src/phoenix/ChaosDiffDrawer.tsx`, `src/phoenix/PlaybooksDrawer.tsx`, `src/components/SloPanel.tsx`

---

## 2. 55 Project-Specific Interview Questions & Answers

### Section A — Simulation Engine & Distributed Systems (1–15)
1. **Why use a discrete-event simulator with a min-heap instead of fixed `setInterval` ticks?** A min-heap jumps directly to the next event timestamp in O(log n), giving sub-millisecond fidelity, zero drift, and 100x+ simulated speedup.
2. **Why does the engine use a custom `fdlibm.ts`?** Native JS transcendental functions can vary slightly across runtimes/CPUs; deterministic floating-point math guarantees byte-identical replays for the same seed.
3. **How does the app stay at 60 FPS while running simulations?** The rAF loop advances the mutable engine ref outside React, while React snapshots update at 10Hz. Heavy fault-search runs inside `breakit.worker.ts`.
4. **Why separate `queuedMs` and `serviceMs` in `RequestTrace`?** Under load, `serviceMs` stays relatively flat while `queuedMs` grows hyperbolically. Separating them teaches *why* p99 exploded.
5. **What is Little's Law and how does it show up in FaultOps?** `L = lambda * W`. Average in-flight/queued requests equal arrival rate times mean latency.
6. **Why does latency spike sharply above ~80% utilization?** In queueing systems (M/M/1 intuition), wait time scales roughly with `rho / (1 - rho)`. Moving from 80% to 95% quadruples queue waiting time.
7. **How does a retry storm collapse goodput to zero?** If retries multiply offered load by k per hop across d synchronous hops, load scales roughly as k^d while callers time out and discard responses the DB already finished computing.
8. **What is the difference between a circuit breaker and a bulkhead?** A circuit breaker isolates failing *temporal* windows (fail fast when error rate spikes). A bulkhead isolates *capacity* (separate concurrency pools so one slow endpoint cannot starve others).
9. **How does `oplog.ts` verify linearizability?** It records invoke/response timestamps of concurrent operations and checks for a valid sequential linearization preserving real-time ordering.
10. **What is a thundering herd?** Many clients hitting a shared dependency simultaneously (e.g., cache expiry or simultaneous reconnect), overflowing queue capacity instantly.
11. **What is the difference between offered load and goodput?** Offered load is requests arriving per second; goodput is *successful* requests completing inside deadlines per second.
12. **How does tail amplification work in fan-out architectures?** If a request fans out to N services each with p99 failure probability p, the chance at least one is slow approaches `1 - (1 - p)^N`.
13. **What is backpressure?** Explicitly refusing or slowing upstream producers when downstream queues saturate, rather than buffering indefinitely until OOM or timeout collapse.
14. **Why model finite server slots instead of an infinite pool?** Real CPUs, threads, and DB connections are bounded; infinite slots hide queueing and deadlock cascades.
15. **What is a hot-shard problem?** Uneven key distribution drives one partition to 100% utilization while cluster-wide average looks healthy at 35%.

### Section B — SLO Engine & Google SRE Theory (16–27)
16. **Write the exact error-budget burn-rate formula implemented in `src/sim/slo.ts`.** `burnRate = observedErrorRate / (1 - availabilityTarget)`.
17. **What does a 1.0x burn rate mean?** At that constant error rate, 100% of the 30-day error budget is exhausted in exactly 30 days.
18. **Why are 6x and 14.4x used as alert thresholds?** They come from the Google SRE Workbook: 14.4x burns 2% of a 30-day budget in 1 hour (fast burn page); 6x burns 5% in 6 hours (critical alert).
19. **At a 99.9% SLO, what burn rate does a 1% error rate produce?** `0.01 / 0.001 = 10.0x` (`critical` severity, exhausts a 30-day budget in 3 days).
20. **Why does `evaluateSlo()` return `burnRate: null` before traffic arrives?** Returning `0.0x` or `100%` before measuring any requests would be a fabricated metric. Null enforces honest empty states.
21. **Why is `timeToExhaustionMs` null when `burnRate <= 1`?** If you consume error budget slower than it replenishes over the 30-day window, the budget never exhausts in-window.
22. **How are trailing-window p99 breaches counted?** By iterating valid finite `HistoryPoint` entries and counting samples where `pt.p99 > preset.latencyTargetMs`.
23. **Why keep `src/sim/slo.ts` free of React and DOM imports?** Pure modules are trivial to unit-test in milliseconds, reusable in CLI/Node/MCP workers, and impossible to break with CSS/UI changes.
24. **What does the Markdown postmortem generator include?** Measured SLO impact, offered vs. goodput, p50/p95/p99, hottest components by util/queue, cumulative failure reasons, active injected faults, and a sampled hop-by-hop request trace.
25. **How do you prevent floating-point division by zero in `evaluateSlo()`?** Clamping `errorBudgetFraction = Math.max(1e-9, 1 - preset.availabilityTarget)` and guarding with `Number.isFinite()`.
26. **Why does `SloPanel` use a Calm Rule?** Always-red monitoring dashboards cause alert fatigue; neutral ink when sustainable makes `--warn` and `--danger` immediately noticeable.
27. **What does `formatDuration` return for 72 hours?** `'3d'` (switches units at 60s, 60m, and 48h boundaries for readability).

### Section C — Chaos Diff & Playbooks (28–37)
28. **What problem does Chaos Replay Diff solve?** Engineers need objective before/after evidence when applying a mitigation. Capturing immutable Baseline and Candidate frames quantifies exact deltas.
29. **Why is `RunCapture` immutable (`readonly`)?** Once frozen, subsequent ticks from the live mutable engine cannot mutate historical baseline numbers.
30. **How does `diffRuns()` classify overall verdict?** It scores the verdicts of Error Rate, p99 latency, and Goodput (+1 improved, -1 regressed) to emit `'improved' | 'regressed' | 'unchanged'`.
31. **Why use an epsilon tolerance (e.g., 0.5 rps, 3 ms) in `classifyDelta()`?** To prevent minor simulation jitter from noisily flipping verdicts between improved and regressed.
32. **How does `percent` handle a baseline of zero?** Returns `null` rather than `Infinity` or `NaN`.
33. **How are node diffs sorted?** By descending absolute `p99Delta`, breaking ties by descending absolute `utilDelta` so the biggest movers appear first.
34. **What happens if a node exists in Candidate but not Baseline?** Its baseline values are `null` and delta is `null` rather than falsely claiming `0% -> 60%`.
35. **How does `playbooks.test.ts` prevent broken links to presets?** It asserts every `FailurePlaybook.presetId` exists in `PRESETS` from `src/sim/presets.ts`.
36. **Why keep `ChaosDiffDrawer` SVG bars instead of adding Recharts/Chart.js?** Zero added bundle weight (~0 KB extra vs. 100+ KB chart library) and complete CSS-token control across light/dark themes.
37. **How could Chaos Diff be extended to Level 3?** Persist capture history in `localStorage` or IndexedDB and spin up a second headless `Engine` instance inside a Web Worker with identical seed for automated side-by-side execution.

### Section D — Frontend, CSS Tokens, Motion & Accessibility (38–48)
38. **Why do all CSS files reference `index.css` tokens instead of hex values?** Guarantees both light and dark themes automatically pass `src/theme.contrast.test.ts` (38/38 WCAG AA assertions).
39. **What is the `[data-chrome]` attribute used for?** Breakscale's canvas pointer layer routes drags/clicks via `.cv-surface`; any floating UI element must carry `data-chrome` so pointer events are not swallowed or hijacked.
40. **Why use `tabular-nums` on every numeric readout?** Digits occupy identical horizontal width, preventing layout jitter as live telemetry updates at 10Hz.
41. **How does `src/phoenix/motion.css` respect accessibility?** `@media (prefers-reduced-motion: reduce)` collapses transitions, transforms, and animations immediately.
42. **Why use `role="dialog"` and `aria-modal="true"` on drawers?** Announces modal context to screen readers and pairs with the `Escape` key handler for keyboard-only users.
43. **Why use `aria-live="polite"` on export status messages?** Announces "Postmortem downloaded." or "Diff Markdown downloaded." to assistive tech without interrupting ongoing speech.
44. **What bug did we catch in `SloPanel.css` during Phase 1?** Initial draft referenced `--t-fast` and `--line-2` (undefined); rebound strictly to real tokens `--dur-fast`, `--border`, and `--border-strong`.
45. **How does `SloPanel.test.tsx` test React 19 components without `@testing-library/react`?** Using `// @vitest-environment jsdom`, `IS_REACT_ACT_ENVIRONMENT = true`, `createRoot`, and `act` directly—matching upstream repo conventions with zero extra deps.
46. **Why use `React.memo` on `SloPanel`, `FaultOpsBar`, `ChaosDiffDrawer`, and `PlaybooksDrawer`?** Prevents unnecessary sub-tree re-renders during unrelated canvas/inspector updates.
47. **How does the drawer remain responsive on mobile screens?** Width is `min(560px, 100vw)` and `.fx-capture-row` collapses from 2 columns to 1 below `600px`.
48. **What was the root cause of the one initial failure in `SloPanel.test.tsx`?** The test mock kept `offeredRps: 100` while setting `totalRequests: 0`, so `evaluateSlo()` correctly detected live traffic and displayed `0.0x / within budget`. Fixing the mock to zero traffic verified the true waiting state.

### Section E — Architecture, Security, Deployment & Authorship (49–55)
49. **How can FaultOps deploy for $0/month?** Pure static SPA built by Vite (`dist/`). Deploys free to **Cloudflare Pages** (unlimited static bandwidth) or **Vercel Hobby** (100 GB/mo non-commercial).
50. **What security risks exist in a client-side simulator?** Malicious imported JSON topologies (validated via bounds checks), clipboard permission failures (caught gracefully in `try/catch`), and XSS if raw strings were injected via `innerHTML` (prevented by React auto-escaping).
51. **Why create the `phoenix-baseline` git tag before reconstructing?** Provides an instant, lossless rollback point to upstream commit `bcb226d`.
52. **What is the biggest remaining technical debt in the repo?** `src/App.tsx` is 255 KB, coupling canvas orchestration, keyboard shortcuts, and chrome. Decomposing it carefully while keeping `App.pointerRaces.test.tsx` green is the top future refactor.
53. **Why did we NOT modify `src/sim/engine.ts`?** Preserving the upstream engine untouched protects determinism guarantees and minimizes merge conflicts when pulling upstream fixes.
54. **What are our license obligations when publishing this derivative on GitHub?** Keep the original MIT `LICENSE` file and copyright notice intact, credit `workersio/breakscale` clearly in `README.md`, and explicitly distinguish upstream vs. original work.
55. **How would you pitch this project in 30 seconds to a recruiter?** *"FaultOps extends the open-source MIT Breakscale discrete-event engine with a zero-dependency Google SRE error-budget burn-rate analyzer, a deterministic Chaos Replay Diff drawer with SVG latency deltas and Markdown export, and hypothesis-driven failure playbooks. Every number is measured directly from simulated requests, all new engines are unit-tested, and WCAG AA contrast is verified across 38 automated tests."*
