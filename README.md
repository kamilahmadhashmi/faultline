<p align="center">
  <img src="public/faultline-logo.svg" alt="FAULTLINE" width="260" />
</p>

<h3 align="center">See the exact moment a distributed system fractures.</h3>

<p align="center">
  <strong>FAULTLINE</strong> is an independent dark-obsidian chaos engineering, real-time oscilloscope telemetry, Google SRE error-budget burn-rate, and deterministic run-diff workbench built directly atop the MIT-licensed discrete-event simulation kernel from <a href="https://github.com/workersio/breakscale">workersio/breakscale</a>.
</p>

<p align="center">
  <img src="docs/faultline-stage.png" alt="FAULTLINE live Stage view showing animated topology, Chaos Deck, Canvas oscilloscopes, Waterfall, and SLO Burn Rate" width="100%" />
</p>

<table>
  <tr>
    <td><img src="docs/faultline-playbooks.png" alt="FAULTLINE Fracture Playbooks view" width="100%" /></td>
    <td><img src="docs/faultline-mobile.png" alt="FAULTLINE responsive mobile 390x844 view" width="220" /></td>
  </tr>
</table>

---

## What Makes FAULTLINE Distinct

| Layer | FAULTLINE (New Product) | Upstream Baseline (`workersio/breakscale`) |
|---|---|---|
| **Identity & Aesthetic** | Matte carbon-obsidian instrument console (`#07080a` / `#0c0e12`), custom SVG seismic emblem, Space Grotesk + JetBrains Mono, signal hues reserved strictly for state (`#22e3a1`, `#ffaa1d`, `#ff415c`, `#38bdf8`). | Warm-paper textbook simulator. |
| **Frontend Architecture** | Clean, modular React 19 application under [`src/faultline/`](src/faultline/) connecting directly to `new Engine(topology, seed)` via 60 FPS rAF + 10 Hz snapshots. | Single monolithic `src/App.tsx` (255 KB). |
| **Live Topology Stage** | Interactive SVG stage with animated Bezier packet pulses scaled to live `edgeFlow`, utilization arcs, pulsing fault ripples, hover spotlighting, and click-to-sever links. | Classic paper diagram canvas. |
| **Telemetry Oscilloscope** | Dual DPR-scaled HTML5 `<canvas>` plots: `p50/p95/p99` latency with dashed SLO target horizon + Offered vs. Goodput curves. | Stacked SVG charts. |
| **Chaos Injection Deck** | Live one-click `Crash Node`, `Slow 4x`, `30% Errors`, `Restore`, and real-time sliders for `instances`, `capacity`, `serviceMs`, `timeoutMs`, `retries`, and `rps`. | Nested inspector controls. |
| **SLO Burn-Rate Ledger** | Google SRE multi-window burn-rate classification (`sustainable` / `elevated` / `critical` / `exhausted`), 30-day time-to-exhaustion, and `.md` postmortem export (`src/sim/slo.ts`). | Not included. |
| **Chaos Replay Diff Arena** | Freeze Baseline & Candidate snapshots, inspect exact metric deltas + SVG comparison bars, and export Markdown diff reports (`src/sim/chaosDiff.ts`). | Not included. |
| **Fracture Playbooks** | 6 hypothesis-driven SRE experiments with domain filters and real one-click `Launch Blueprint` engine loading (`src/sim/playbooks.ts`). | Not included. |

---

## Architecture

```mermaid
flowchart TB
  Kernel["Pure Discrete-Event Kernel\nsrc/sim/engine.ts (MIT upstream)"]
  SLO["src/sim/slo.ts\nBurn Rate + Postmortem"]
  Diff["src/sim/chaosDiff.ts\nBaseline vs Candidate"]
  PB["src/sim/playbooks.ts\nHypothesis Playbooks"]
  App["src/faultline/FaultlineApp.tsx\nrAF loop (60Hz) + Snapshot (10Hz)"]
  Stage["TopologyStage.tsx\nAnimated SVG + Packet Flow"]
  Scope["TelemetryScope.tsx\nDual Canvas Oscilloscope"]
  WF["TraceWaterfall.tsx\nQueue Wait vs Service"]
  Deck["ChaosDeck.tsx\nFaults + Tuning"]
  Arena["DiffArena.tsx\nDelta Ledger + SVG Bars"]

  Kernel --> App
  App --> Stage
  App --> Scope
  App --> WF
  App --> Deck
  App --> SLO
  App --> Diff
  App --> PB
  Diff --> Arena
```

---

## Quick Start

```bash
npm install
npm run dev        # http://127.0.0.1:5173/
npm run typecheck  # tsc -b --noEmit
npm run build      # production static build -> dist/
```

Keyboard shortcuts: `1` Stage · `2` Chaos Diff · `3` Playbooks · `4` Blueprints · `Space` Pause/Resume · `Ctrl+K` Quick Blueprint Launcher.

---

## Free-Tier Deployment

Static Vite SPA (`dist/`): deploys for **$0/month** on **Cloudflare Pages** (unlimited static bandwidth) or **Vercel Hobby** (100 GB egress/mo, non-commercial).

---

## Repository Layout (Recruiter Note)

- **`src/faultline/`** — **Active FAULTLINE application** (20+ modular TypeScript/React/CSS files, mounted by `src/main.tsx`).
- **`src/sim/`** — Pure zero-DOM discrete-event simulation kernel (upstream MIT) plus new FAULTLINE engines (`slo.ts`, `chaosDiff.ts`, `dualEngineDiff.ts`, `playbooks.ts`).
- **`src/App.tsx` & `src/components/`** — Legacy upstream Breakscale UI retained intact *exclusively* so upstream contrast/unit tests remain runnable; **excluded from FAULTLINE's Vite production bundle**.
- **`docs/audit/`** — 12-document engineering, security, accessibility, performance, and verification audit suite.

## Upstream Attribution & License

The discrete-event simulation kernel (`src/sim/engine.ts`, `heap.ts`, `fdlibm.ts`, `oplog.ts`, `behaviour-*.ts`, and `presets.ts`) originates from [`workersio/breakscale`](https://github.com/workersio/breakscale) under the **MIT License**, preserved verbatim in [`LICENSE`](LICENSE). All original **FAULTLINE** product design, brand assets, frontend application (`src/faultline/`), SLO engine, Chaos Replay Diff engine, and Playbooks are documented explicitly in [`ORIGINAL_CONTRIBUTIONS.md`](ORIGINAL_CONTRIBUTIONS.md).
