# Breakscale SRE Workbench — Architecture & Original Contributions

> **Upstream Attribution:** Built on top of [`workersio/breakscale`](https://github.com/workersio/breakscale) (MIT License, original copyright preserved in `LICENSE`). All discrete-event simulation engine internals, canvas interaction, presets, and base design system originate upstream.

## Original Level 2 Engineering Additions

This derivative adds an SRE-grade observability and incident-response layer computed strictly from measured simulation snapshots:

1. **Pure SLO Telemetry Engine ([`src/sim/slo.ts`](../src/sim/slo.ts))**
   - Zero React, DOM, or I/O dependencies.
   - Implements Google SRE multi-window burn-rate classification (`sustainable`, `elevated`, `critical`, `exhausted`) across four target tiers (`99.9%`, `99.5%`, `99.0%`, `95.0%`).
   - Computes exact error-budget burn rate:

     $$\text{burnRate} = \frac{\text{observedErrorRate}}{1 - \text{availabilityTarget}}$$

   - Calculates time-to-exhaustion against a 30-day rolling error budget window (`null` when sustainable or unmeasured so no fabricated numbers are shown).
   - Tracks trailing-window p99 latency target breach ratios.
2. **Markdown Incident Postmortem Generator (`generatePostmortemMarkdown` in `src/sim/slo.ts`)**
   - Generates factual `.md` incident reports containing measured SLO impact, offered load vs. goodput, hottest components by utilisation and queue depth, cumulative failure counts by reason, active injected faults, and a sampled request trace (`queuedMs` vs. `serviceMs`).
3. **Warm-Paper SRE Control Panel ([`src/components/SloPanel.tsx`](../src/components/SloPanel.tsx), [`src/components/SloPanel.css`](../src/components/SloPanel.css))**
   - Integrated into the auto-fitting `.mx` metrics strip in `src/components/Metrics.tsx`.
   - Uses exclusively existing OKLCH design tokens, six-step type scale, tabular mono figures, `[data-chrome]` gesture isolation, and `prefers-reduced-motion`.
   - Follows Breakscale's **Calm Rule**: neutral ink while sustainable, surfacing `--warn` and `--danger` only during active error-budget or latency breaches.
4. **Automated Test Coverage**
   - Pure unit tests: `src/sim/slo.test.ts` (burn-rate thresholds, unmeasured guards, duration/availability formatting, Markdown postmortem output).
   - Component tests: `src/components/SloPanel.test.tsx` (jsdom render, waiting/disabled state, dynamic target switching).

## Data Flow

```mermaid
flowchart LR
  Engine["Discrete-Event Engine\n(src/sim/engine.ts)"] -->|"SimSnapshot + HistoryPoint[] (10Hz)"| Metrics["Metrics Strip\n(src/components/Metrics.tsx)"]
  Metrics --> SloPanel["SloPanel\n(src/components/SloPanel.tsx)"]
  SloPanel --> SloEngine["evaluateSlo()\n(src/sim/slo.ts)"]
  SloEngine -->|"SloReport (burnRate, severity, TTE)"| SloPanel
  SloPanel -->|"Export / Copy"| Postmortem["generatePostmortemMarkdown()\n(.md download / clipboard)"]
```

## Engineering Trade-offs

- **Zero modification to `src/sim/engine.ts`:** Keeps upstream determinism byte-identical and preserves clean upgrade/rebase paths.
- **No fabricated numbers:** Before traffic flows, availability, burn rate, and exhaustion render `n/a` and export buttons stay disabled.
- **Calm visual hierarchy:** Avoids noisy always-red dashboards; color appears exclusively as an actionable signal.
