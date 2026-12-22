<div align="center">
  <img src="docs/assets/faultline-banner.svg" alt="FAULTLINE — Distributed Systems Fracture Lab" width="100%" />

  <br /><br />

  <p>
    <strong>See the exact moment a distributed system fractures.</strong><br />
    A browser-based chaos engineering, oscilloscope telemetry, Google SRE error-budget burn-rate, and deterministic A/B experimentation workbench powered by a discrete-event simulation kernel.
  </p>

  <p>
    <img src="https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 7.0" />
    <img src="https://img.shields.io/badge/React-19.3-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 19.3" />
    <img src="https://img.shields.io/badge/Vite-8.4-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 8.4" />
    <img src="https://img.shields.io/badge/Three.js-0.188-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js 0.188" />
    <img src="https://img.shields.io/badge/Tests-53%20Passing-22e3a1?style=flat-square" alt="53 Tests Passing" />
    <img src="https://img.shields.io/badge/License-MIT-a6b0c3?style=flat-square" alt="MIT License" />
  </p>

  <p>
    <a href="#visual-showcase">Showcase</a> ·
    <a href="#system-architecture">Architecture</a> ·
    <a href="#engineering-decisions--trade-offs">Trade-offs</a> ·
    <a href="#quickstart">Quickstart</a> ·
    <a href="#testing--verification">Verification</a> ·
    <a href="#licensing--upstream-attribution">Attribution</a>
  </p>
</div>

---

## Overview & Problem Statement

Static architecture diagrams hide how distributed systems actually fail. Saying *"add a cache"* or *"set a timeout"* does not show why p99 latency spikes hyperbolically above 80% utilization, how retry amplification collapses goodput to zero, or why an unindexed single point of failure masks itself under healthy averages.

**FAULTLINE** runs the experiment directly in the browser using a pure, seed-deterministic discrete-event simulation kernel (`src/sim/engine.ts`). Every latency percentile, queue depth, utilization ring, SLO burn rate, linearizability check, and A/B diff is computed from simulated request events — zero mocked metrics, zero backend required, and zero external CDN requests.

### Key Capabilities

- **8 Integrated Engineering Views** (keyboard shortcuts `1`–`8`, `Space` pause/resume, `Ctrl+K` quick blueprint launcher).
- **Interactive Authoring Canvas:** Freehand drag-to-reposition with 16px grid snapping and alignment crosshairs, pan/zoom/fit, click-to-wire mode (`WIRE`), Add/Duplicate/Delete components (`13` kinds), BFS Auto-Layout, and bounded Undo/Redo (`25` snapshots).
- **Complete Fault & Traffic Control:** All 7 kernel fault kinds (`crash`, `slow`, `errors`, `restart`, `pause`, `crash-instance`, `restore`), outgoing edge faults (`cut/restore`, `duplicate 25%`, `cut replies`), all 6 traffic patterns (`steady`, `ramp`, `spike`, `diurnal`, `bursty`, `herd`), editable seed, randomizer, and persisted seed history.
- **Deterministic Dual-Engine Chaos Diff:** Spawns two independent headless `Engine` instances across identical seeds (`1`, `3`, or `5` seed sweeps), duration, and workloads; persists results in `localStorage` and exports Markdown/JSON reports.
- **Google SRE SLO Burn-Rate & Postmortem Exporter:** Computes burn rate (`observedErrorRate / (1 - target)`), multi-window severity tiers, 30-day time-to-exhaustion, trailing p99 breaches, and factual `.md` incident postmortems.
- **Automated Fault Discovery (`Auto-Break`):** Runs `src/breakit.worker.ts` off the main thread (with main-thread `pumpJob` fallback) to identify structural SPOFs and minimal reproducible breaking schedules.
- **Correctness & Linearizability Inspector:** Runs `engine.startOpLog()` and verifies at-most-once charges, acknowledged-write durability, and read-your-writes consistency.
- **19 Engine-Verified Challenges & 6 Real-World Outage Replays:** Inline `Verify (Engine)` runs a 15s headless check against real SLO goals; outage replays overlay live timestamp-synced postmortem captions.
- **3-Cloud Compute Economics & Optional 3D Spatial View:** Compares AWS, GCP, and Azure on-demand compute estimates (`730 hrs/mo`) via lazy-loaded pricing sheets, plus an optional lazy-loaded Three.js WebGL 3D utilization-pillar stage.
- **Portability & Security:** Zero-server `AES-GCM-128` encrypted share links (`#fl=<iv>.<key>.<cipher>` fragment-only) and validated `.faultline.json` (plus `.breakscale` backward-compatible) import/export.

---

## Visual Showcase

> Screenshots captured directly from the live local production/dev server at `http://127.0.0.1:5173/` (`0` console errors, `0` external network requests).

| Live Stage (Healthy — `1440×960`) | Active `Slow 4x` Fault State (`1440×960`) |
| :---: | :---: |
| <img src="docs/assets/stage-desktop.png" alt="FAULTLINE Stage view with live Retry Storm topology, Chaos Deck, Canvas oscilloscopes, Request Waterfall, and SLO Burn Rate" width="100%" /> | <img src="docs/assets/stage-fault-slow.png" alt="FAULTLINE Stage view during active Slow 4x fault showing crimson SLOW badge, ripple ring, and enabled Restore button" width="100%" /> |
| Animated cubic-Bezier packet pulses, utilization arcs, dual HTML5 Canvas oscilloscopes, `queuedMs` vs `serviceMs` waterfall, and live SLO burn rate. | Live fault ripple, crimson `SLOW` indicator synchronized via immutable snapshot slicing, single-line oscilloscope header, and active `Restore Component` control. |

| Fracture Playbooks (`1440×960`) | Responsive Mobile (`390×844`) |
| :---: | :---: |
| <img src="docs/assets/playbooks.png" alt="FAULTLINE Fracture Playbooks view with domain filters and one-click blueprint launchers" width="100%" /> | <img src="docs/assets/stage-mobile.png" alt="FAULTLINE mobile 390x844 layout" width="240" /> |
| 6 hypothesis-driven chaos playbooks (`resilience`, `caching`, `scaling`, `data`) mapped to verified simulation presets. | Mobile-responsive layout verified at `390×844` with zero blank screens or console errors. |

---

## Workbench Views

| Key | View | Module | What It Does |
| :---: | :--- | :--- | :--- |
| `1` | **Stage** | `TopologyStage.tsx`, `SpatialStage3D.tsx`, `ChaosDeck.tsx`, `TelemetryScope.tsx`, `TraceWaterfall.tsx`, `SloLedger.tsx` | 2D authoring canvas (drag/snap/wire/pan/zoom/undo/redo/auto-layout), optional lazy 3D WebGL view, live fault injection, oscilloscopes, waterfall, SLO burn rate, `.breakscale` import/export, and AES-GCM `Share`. |
| `2` | **Chaos Diff** | `DiffArena.tsx`, `src/sim/dualEngineDiff.ts` | Dual headless engine A/B experimentation across `1/3/5` identical seeds with persisted `localStorage` history, SVG percentile shift bars, and MD/JSON export. |
| `3` | **Auto-Break** | `AutoBreakLab.tsx`, `src/breakit.worker.ts` | Off-main-thread automated fault-schedule discovery, structural SPOF list (`singlePoints`), live progress/cancel, and one-click `Replay on Stage`. |
| `4` | **Correctness** | `CorrectnessLab.tsx`, `src/sim/oplog.ts` | Instrumented `OpLog` audit verifying at-most-once charges, lost acknowledged writes, and read-your-writes consistency. |
| `5` | **Challenges** | `ChallengesIncidentsLab.tsx`, `src/sim/challenges.ts`, `src/sim/incidents.ts` | 19 reliability briefs with inline headless `Verify (Engine)` checking, plus 6 real-world outage replays with live postmortem timeline captions. |
| `6` | **Cloud Cost** | `EconomicsLab.tsx`, `src/content/vendors/*` | Side-by-side AWS, GCP, and Azure compute-only monthly/annual estimates (`730 hrs/mo`) with per-component SKU dropdowns. |
| `7` | **Playbooks** | `PlaybookLab.tsx`, `src/sim/playbooks.ts` | 6 domain-filterable SRE failure experiments with one-click live engine loading. |
| `8` | **Blueprints** | `PlaybookLab.tsx`, `src/sim/presets.ts` | Searchable catalog of 24 distributed-system blueprints (`Single server` through `Stripe`, `Discord`, `Uber`, `Netflix`, `WhatsApp`). |

---

## System Architecture

### Layer Boundaries

```mermaid
flowchart TB
  subgraph UI["Presentation Layer — src/faultline/ (React 19)"]
    App["FaultlineApp.tsx\n60 FPS rAF loop · 10 Hz snapshots"]
    Editor["useTopologyEditor.ts\nUndo/Redo · Auto-Layout · Mutations"]
    Stage["TopologyStage.tsx\n2D SVG + Snap/Wire/Pan/Zoom"]
    Stage3D["SpatialStage3D.tsx (lazy)\nThree.js WebGL Pillars"]
    Scope["TelemetryScope.tsx + TraceWaterfall.tsx\nDPR Canvas + Hop Breakdown"]
    Deck["ChaosDeck.tsx + SloLedger.tsx\n7 Faults · 6 Traffic Shapes · Postmortem"]
    Labs["DiffArena · AutoBreakLab · CorrectnessLab\nChallengesIncidentsLab · EconomicsLab"]
  end

  subgraph Worker["Background Thread"]
    BW["breakit.worker.ts\nFault Schedule Search"]
  end

  subgraph Sim["Pure Engine Layer — src/sim/ (zero React / DOM / I/O)"]
    Kernel["engine.ts + heap.ts + fdlibm.ts\n(MIT upstream discrete-event kernel)"]
    Verify["oplog.ts + breakit.ts + judge.ts\nLinearizability · SPOF · Scoring"]
    Ext["slo.ts · chaosDiff.ts · dualEngineDiff.ts · playbooks.ts\n(FAULTLINE pure analytics modules)"]
  end

  subgraph Data["Lazy Data & Local Persistence"]
    Vendors["src/content/vendors/{aws,gcp,azure}.ts"]
    Crypto["shareLocal.ts (Web Crypto AES-GCM)"]
    Store["storage.ts (localStorage)"]
  end

  App --> Editor
  App --> Stage
  App -.->|"dynamic import()"| Stage3D
  App --> Scope
  App --> Deck
  App --> Labs
  Labs <--> BW
  BW --> Verify
  App --> Kernel
  Labs --> Ext
  Labs --> Verify
  Labs -.->|"dynamic import()"| Vendors
  App --> Crypto
  App --> Store
```

### Simulation & State Data Flow

```mermaid
sequenceDiagram
  participant User
  participant App as FaultlineApp
  participant Engine as Engine (src/sim/engine.ts)
  participant UI as Stage / Scope / SloLedger

  User->>App: Adjust load / inject fault / drag node
  App->>Engine: updateNodeConfig() / injectFailure() / setTopology()
  loop Every animation frame (rAF)
    App->>Engine: advance(dt * speed)
  end
  loop Every 100ms (10 Hz throttle)
    App->>Engine: snapshot()
    Engine-->>App: SimSnapshot (mutated internal buffers)
    App->>App: Slice history[] & activeFailures[] (immutable refs)
    App->>UI: Re-render telemetry, canvas scopes & SLO burn rate
  end
```

---

## Engineering Decisions & Trade-offs

| Decision | Why It Was Made | Trade-off |
| :--- | :--- | :--- |
| **Pure zero-DOM `src/sim/` modules** | Keeps `slo.ts`, `chaosDiff.ts`, `dualEngineDiff.ts`, and `engine.ts` fast to unit-test in Node and reusable inside Web Workers without browser coupling. | UI layer must clone reused mutable engine buffers (`history.slice()`, `activeFailures.slice()`) before calling `setState`. |
| **10 Hz React snapshot throttling** | Running `engine.advance()` on every `rAF` tick while updating React state at 10 Hz keeps animations smooth and prevents frame-dropping re-renders. | Readouts step every 100ms instead of 16ms (imperceptible for telemetry gauges). |
| **Self-hosted `@fontsource` WOFF2 fonts** | Eliminates all external Google Fonts CDN calls; core app works completely offline with zero third-party requests. | Slightly increases CSS asset count (`dist/assets/*.woff2`) bundled locally. |
| **Lazy-loaded `SpatialStage3D` (`React.lazy`)** | Keeps the 546 kB Three.js WebGL chunk completely off the initial page load until the user clicks `3D Spatial`. | Brief async chunk load on first toggle to 3D mode. |
| **URL-fragment `AES-GCM-128` share links** | Enables encrypted sharing with zero server infrastructure or paid storage; key stays inside `#fl=...` fragment and is never transmitted in HTTP requests. | Very large topologies produce longer URLs than short-link server IDs. |
| **Retaining upstream `src/App.tsx` on disk** | Keeps upstream contrast and unit tests runnable without breaking historical references while `src/main.tsx` mounts only `FaultlineApp`. | Larger repository tree on disk; zero impact on `dist/` production bundle. |

---

## Technology Stack & Measured Bundle Profile

| Layer | Technology | Measured Output (`dist/assets/`) |
| :--- | :--- | :--- |
| **UI & Language** | React `19.3.1`, TypeScript `~7.0.2` (strict) | `index-*.js`: `344.67 kB` (`106.22 kB` gz) · `react-*.js`: `217.86 kB` (`67.88 kB` gz) |
| **Bundler & CSS** | Vite `8.4.5`, custom obsidian CSS token system | `index-*.css`: `70.05 kB` (`31.29 kB` gz, includes self-hosted font rules) |
| **3D Spatial (lazy)** | Three.js `0.188.0` (WebGL) | `SpatialStage3D-*.js`: `546.19 kB` (`135.19 kB` gz — loaded only on toggle) |
| **Fault Discovery** | ES Module Web Worker (`src/breakit.worker.ts`) | `breakit.worker-*.js`: `204.59 kB` |
| **Cloud Pricing (lazy)** | Repository rate-sheet modules | `aws`: `7.04 kB` · `azure`: `7.39 kB` · `gcp`: `8.17 kB` |
| **Typography** | `@fontsource/{inter,space-grotesk,jetbrains-mono}` | Local `.woff2` assets (0 external font CDN requests) |
| **Quality & Testing** | Vitest `5.1.2`, `jsdom`, `oxlint` `1.96.0`, Playwright | `0` TS errors · `0` lint warnings · `53/53` targeted tests passing |

---

## Quickstart

### Prerequisites
- **Node.js** `22+` (or `20.19+` / `24+`) and **npm** `10+`

### Installation & Local Development

```bash
git clone https://github.com/kamilahmadhashmi/faultline.git
cd faultline
npm install
npm run dev        # Starts Vite dev server at http://127.0.0.1:5173/
```

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server with HMR. |
| `npm run typecheck` | Run strict TypeScript checking (`tsc -b --noEmit`). |
| `npm run lint` | Run `oxlint` across the codebase. |
| `npm run test` | Run Vitest unit & component tests (`vitest run`). |
| `npm run build` | Typecheck and produce optimized static build in `dist/`. |
| `npm run preview` | Serve the production `dist/` build locally. |
| `npm run test:visual` | Run Playwright visual tests (upstream config). |

### Environment Configuration

**No environment variables are required.** FAULTLINE runs 100% locally in the browser with no API keys, database connections, or external service tokens.

---

## Core Module API Reference

| Module | Key Exports | Responsibility |
| :--- | :--- | :--- |
| [`src/sim/slo.ts`](src/sim/slo.ts) | `SLO_PRESETS`, `evaluateSlo()`, `classifyBurnRate()`, `generatePostmortemMarkdown()`, `formatBurnRate()`, `formatDuration()` | Google SRE error-budget burn-rate calculation (`observedErrorRate / (1 - availabilityTarget)`), severity classification (`sustainable`, `elevated`, `critical`, `exhausted`), and `.md` postmortem export. |
| [`src/sim/chaosDiff.ts`](src/sim/chaosDiff.ts) | `captureRun()`, `diffRuns()`, `formatDiffMarkdown()` | Immutable `RunCapture` snapshots and exact metric/node delta comparison. |
| [`src/sim/dualEngineDiff.ts`](src/sim/dualEngineDiff.ts) | `runDualEngineExperiment()` | Headless dual-engine A/B execution across `1/3/5` identical seeds with mean & p99 spread metrics. |
| [`src/sim/playbooks.ts`](src/sim/playbooks.ts) | `FAILURE_PLAYBOOKS` | 6 structured chaos experiment hypotheses mapped to verified preset IDs. |
| [`src/faultline/shareLocal.ts`](src/faultline/shareLocal.ts) | `createEncryptedShareUrl()`, `decodeEncryptedShareHash()` | Web Crypto `AES-GCM-128` URL-fragment encoder/decoder with tamper rejection. |
| [`src/faultline/useTopologyEditor.ts`](src/faultline/useTopologyEditor.ts) | `useTopologyEditor()`, `autoLayoutTopology()`, `cloneTopology()` | Bounded Undo/Redo history (`25` states), BFS layered auto-layout, and graph mutation helpers. |
| [`src/faultline/storage.ts`](src/faultline/storage.ts) | `loadSavedExperiments()`, `saveExperiments()`, `loadSeedHistory()`, `pushSeedHistory()`, `loadPassedChallenges()`, `markChallengePassed()` | Guarded `localStorage` persistence with graceful fallback when storage is unavailable or full. |

---

## Repository Structure

```text
faultline/
├── docs/
│   ├── assets/               # Custom SVG banner & verified localhost screenshots
│   └── audit/                # 12-document engineering, security, perf & test audit suite
├── public/
│   ├── favicon.svg           # Custom FAULTLINE seismic favicon
│   └── faultline-logo.svg    # Custom FAULTLINE emblem + wordmark
├── src/
│   ├── faultline/            # ACTIVE FAULTLINE application (mounted by src/main.tsx)
│   │   ├── FaultlineApp.tsx
│   │   ├── TopologyStage.tsx / TopologyStage.test.tsx
│   │   ├── SpatialStage3D.tsx (lazy Three.js WebGL)
│   │   ├── TelemetryScope.tsx / TraceWaterfall.tsx
│   │   ├── ChaosDeck.tsx / SloLedger.tsx
│   │   ├── DiffArena.tsx / AutoBreakLab.tsx / CorrectnessLab.tsx
│   │   ├── ChallengesIncidentsLab.tsx / EconomicsLab.tsx / PlaybookLab.tsx
│   │   ├── shareLocal.ts / shareLocal.test.ts
│   │   ├── useTopologyEditor.ts / storage.ts
│   │   └── tokens.css / Faultline.css
│   ├── sim/                  # Pure zero-DOM simulation kernel & analytics
│   │   ├── engine.ts, heap.ts, fdlibm.ts, oplog.ts, breakit.ts, judge.ts, ...
│   │   └── slo.ts, chaosDiff.ts, dualEngineDiff.ts, playbooks.ts (+ tests)
│   ├── content/vendors/      # Lazy-loaded AWS, GCP, Azure compute pricing sheets
│   ├── App.tsx & components/ # Legacy upstream UI (retained for legacy tests; excluded from dist/)
│   └── main.tsx              # Entry point (imports self-hosted fonts + FaultlineApp)
├── LICENSE                   # Original MIT License (preserved verbatim)
├── ORIGINAL_CONTRIBUTIONS.md # Explicit provenance & scope breakdown
├── PROJECT_MASTERY.md        # Architecture walkthrough & 55 interview Q&As
└── TRANSFORMATION_REPORT.md  # Reconstruction matrix & engineering rationale
```

---

## Testing & Verification

Latest verified local outputs:

| Check | Command | Observed Result |
| :--- | :--- | :--- |
| **Lint** | `npx oxlint src/faultline src/sim/slo.ts src/sim/chaosDiff.ts src/sim/dualEngineDiff.ts src/sim/playbooks.ts` | **PASS** — `0 warnings, 0 errors` (24 files, 116 rules, `93ms`) |
| **Typecheck** | `npm run typecheck` (`tsc -b --noEmit`) | **PASS** — `0 errors` |
| **Unit, Integration & Contrast** | `npx vitest run src/faultline/FaultlineApp.test.tsx src/faultline/TopologyStage.test.tsx src/faultline/shareLocal.test.ts src/sim/dualEngineDiff.test.ts src/sim/slo.test.ts src/sim/chaosDiff.test.ts src/sim/playbooks.test.ts src/theme.contrast.test.ts` | **PASS** — `8/8 files`, **`53/53 tests`** (incl. `38/38` WCAG AA checks) |
| **Production Build** | `npm run build` (`tsc -b && vite build`) | **PASS** — built cleanly in `1.03s` (`2301` modules) |
| **Live Browser Audit** | `http://127.0.0.1:5173/` (`1440×960` & `390×844`) | **PASS** — `0` console errors, `50` requests, **`0` external origins** |

---

## Security Considerations

- **Server-Blind Share Links:** `src/faultline/shareLocal.ts` generates a fresh random 96-bit IV and 128-bit `AES-GCM` key per URL. Ciphertext, IV, and key remain strictly inside the `#fl=` URL fragment (never sent to servers in HTTP requests). Anyone with the full link can decrypt it; tampered payloads fail GCM authentication and decoded topologies pass `isTopology()` plus `sanitizeAnnotations()` / `sanitizeFaults()` / `sanitizeSeed()` validation before loading.
- **File Import Validation:** `.breakscale` / `.json` uploads pass through `parseDesignFile()` schema validation (`src/designFile.ts`) before replacing live topology state.
- **No Raw HTML Injection:** Zero `dangerouslySetInnerHTML` or `innerHTML` calls in `src/faultline/`.
- **Zero Secrets:** Pure client-side SPA with zero API keys, tokens, or privileged credentials.

---

## Deployment

Deploy the static `dist/` output for **$0/month** on either **Cloudflare Pages** (recommended: unlimited static bandwidth, 500 builds/month) or **Vercel Hobby** (100 GB/month egress, non-commercial).

- **Framework Preset:** `Vite`
- **Build Command:** `npm run build` (pre-configured in `vercel.json`)
- **Output Directory:** `dist`
- **Environment Variables:** None required

---

## Known Limitations

- **Client-side only:** No server-side persistence, user accounts, or multi-user real-time collaboration.
- **Compute-only cloud pricing:** AWS, GCP, and Azure estimates (`730 hrs/mo`) reflect repository SKU sheets and exclude storage, egress, backups, support plans, reserved discounts, and free tiers.
- **Challenge judge scope:** The inline `Verify (Engine)` check evaluates the challenge's starting topology over a settled 15s run against `p99` and `errorRate` goals; full multi-seed shortcut prevention lives in upstream `src/sim/judge.ts`.
- **Audit CLI tools:** Standalone Lighthouse CLI and `axe-core` JSON dumps were not executed in this environment; browser checks covered console errors, network origins, live workflows, and desktop/mobile viewports.

---

## Roadmap

- Wire `Verify (Engine)` in `ChallengesIncidentsLab` to evaluate the user's edited Stage topology directly against the full upstream `src/sim/judge.ts` rubric.
- Add automated Playwright E2E scripts covering drag/wire authoring, Dual-Engine Diff persistence across reloads, and `.breakscale` import round-trips.
- Add a multi-view `SpatialStage3D` edge-flow particle mode and optional keyboard-accessible node positioning nudges.

---

## Licensing & Upstream Attribution

- **License:** [MIT License](LICENSE) (original `Copyright (c) 2026 Breakscale contributors` notice preserved verbatim).
- **Upstream Foundation:** Built on top of [`workersio/breakscale`](https://github.com/workersio/breakscale) (MIT License), retaining the deterministic discrete-event simulation kernel (`src/sim/engine.ts`, `heap.ts`, `fdlibm.ts`, `oplog.ts`, `behaviour-*.ts`, `presets.ts`, `types.ts`, and verification utilities).
- **FAULTLINE Additions:** See [`ORIGINAL_CONTRIBUTIONS.md`](ORIGINAL_CONTRIBUTIONS.md) for the explicit provenance breakdown of the `src/faultline/` application, custom visual assets, and pure analytics modules (`slo.ts`, `chaosDiff.ts`, `dualEngineDiff.ts`, `playbooks.ts`).

