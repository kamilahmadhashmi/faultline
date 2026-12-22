/**
 * Pure Service Level Objective (SLO) telemetry and postmortem report engine.
 *
 * Strictly zero React, zero DOM, and zero I/O. Every number returned here is
 * computed directly from measured `SimSnapshot` and `HistoryPoint` samples
 * produced by the discrete-event engine.
 */

import type {
  ActiveFailure,
  FailureCounts,
  HistoryPoint,
  NodeStats,
  SimSnapshot,
} from './types';

/** Rolling window used to express error-budget duration (30 days in ms). */
export const SLO_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** Curated availability target presets grounded in common SRE tiers. */
export interface SloPreset {
  readonly id: string;
  readonly label: string;
  /** Fraction of successful requests required, in (0, 1). */
  readonly availabilityTarget: number;
  /** Target p99 end-to-end latency in ms. */
  readonly latencyTargetMs: number;
}

export const SLO_PRESETS: readonly SloPreset[] = [
  {
    id: 'three-nines',
    label: '99.9%',
    availabilityTarget: 0.999,
    latencyTargetMs: 250,
  },
  {
    id: 'two-nines-five',
    label: '99.5%',
    availabilityTarget: 0.995,
    latencyTargetMs: 400,
  },
  {
    id: 'two-nines',
    label: '99.0%',
    availabilityTarget: 0.99,
    latencyTargetMs: 500,
  },
  {
    id: 'ninety-five',
    label: '95.0%',
    availabilityTarget: 0.95,
    latencyTargetMs: 1000,
  },
];

/**
 * Multi-window burn-rate severity tiers modelled after Google SRE workbook
 * alerting thresholds:
 * - `sustainable`: burn rate <= 1x (error budget lasts the full 30-day window)
 * - `elevated`: 1x < burn rate <= 6x (ticket-worthy slow burn)
 * - `critical`: 6x < burn rate <= 14.4x (page threshold: 5% of 30d budget in 6h)
 * - `exhausted`: burn rate > 14.4x (fast burn: 2% of 30d budget in 1h)
 */
export type BurnSeverity =
  | 'sustainable'
  | 'elevated'
  | 'critical'
  | 'exhausted';

export interface SloReport {
  readonly preset: SloPreset;
  /** Whether any traffic has been measured yet. */
  readonly measured: boolean;
  /** Measured availability fraction in [0, 1], computed as 1 - observedErrorRate. */
  readonly availability: number | null;
  /** Allowed error fraction (1 - availabilityTarget). */
  readonly errorBudgetFraction: number;
  /** Observed error fraction in [0, 1] from snapshot.system.errorRate. */
  readonly observedErrorRate: number;
  /**
   * Error budget burn rate = observedErrorRate / errorBudgetFraction.
   * 1.0x consumes exactly 100% of the 30-day budget over 30 days.
   */
  readonly burnRate: number | null;
  readonly severity: BurnSeverity;
  /**
   * Estimated time until a fresh 30-day error budget is fully consumed at the
   * current burn rate, in milliseconds. Null when burnRate <= 1 or unmeasured.
   */
  readonly timeToExhaustionMs: number | null;
  /** Lifetime error budget consumed fraction across observed totals, in [0, 1+]. */
  readonly lifetimeBudgetConsumed: number | null;
  /** Ratio of current p99 to latencyTargetMs. Null when unmeasured. */
  readonly latencyRatio: number | null;
  /** Whether current p99 exceeds preset.latencyTargetMs. */
  readonly latencyBreached: boolean;
  /** Count of samples in the trailing history window that breached p99 target. */
  readonly latencyBreachSamples: number;
  /** Total valid samples in the trailing history window. */
  readonly windowSamples: number;
}

/** Classify burn rate into SRE severity tiers. */
export function classifyBurnRate(burnRate: number): BurnSeverity {
  if (!Number.isFinite(burnRate) || burnRate <= 1) return 'sustainable';
  if (burnRate <= 6) return 'elevated';
  if (burnRate <= 14.4) return 'critical';
  return 'exhausted';
}

/**
 * Evaluate the current simulation snapshot against a given SLO preset.
 * Never fabricates numbers when no traffic has been observed.
 */
export function evaluateSlo(
  snapshot: SimSnapshot,
  history: readonly HistoryPoint[],
  preset: SloPreset,
): SloReport {
  const { system } = snapshot;
  const errorBudgetFraction = Math.max(1e-9, 1 - preset.availabilityTarget);
  const hasTraffic =
    system.totalRequests > 0 ||
    system.offeredRps > 0 ||
    system.goodputRps > 0 ||
    history.length > 0;

  if (!hasTraffic || !Number.isFinite(system.errorRate)) {
    return {
      preset,
      measured: false,
      availability: null,
      errorBudgetFraction,
      observedErrorRate: 0,
      burnRate: null,
      severity: 'sustainable',
      timeToExhaustionMs: null,
      lifetimeBudgetConsumed: null,
      latencyRatio: null,
      latencyBreached: false,
      latencyBreachSamples: 0,
      windowSamples: 0,
    };
  }

  const observedErrorRate = Math.min(1, Math.max(0, system.errorRate));
  const availability = 1 - observedErrorRate;
  const burnRate = observedErrorRate / errorBudgetFraction;
  const severity = classifyBurnRate(burnRate);

  const timeToExhaustionMs =
    burnRate > 1 && Number.isFinite(burnRate)
      ? SLO_WINDOW_MS / burnRate
      : null;

  const allowedLifetimeFailures =
    system.totalRequests > 0
      ? system.totalRequests * errorBudgetFraction
      : 0;
  const lifetimeBudgetConsumed =
    allowedLifetimeFailures > 0
      ? system.totalFailed / allowedLifetimeFailures
      : null;

  const validHistory = history.filter((pt) => Number.isFinite(pt.p99));
  let latencyBreachSamples = 0;
  for (const pt of validHistory) {
    if (pt.p99 > preset.latencyTargetMs) latencyBreachSamples += 1;
  }

  const hasLatency = Number.isFinite(system.p99) && system.p99 > 0;
  const latencyRatio = hasLatency ? system.p99 / preset.latencyTargetMs : null;
  const latencyBreached = hasLatency && system.p99 > preset.latencyTargetMs;

  return {
    preset,
    measured: true,
    availability,
    errorBudgetFraction,
    observedErrorRate,
    burnRate,
    severity,
    timeToExhaustionMs,
    lifetimeBudgetConsumed,
    latencyRatio,
    latencyBreached,
    latencyBreachSamples,
    windowSamples: validHistory.length,
  };
}

/** Human-readable duration formatter for time-to-exhaustion readouts. */
export function formatDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return 'n/a';
  const seconds = ms / 1000;
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s`;
  const minutes = seconds / 60;
  if (minutes < 60) return `${minutes < 10 ? minutes.toFixed(1) : Math.round(minutes)}m`;
  const hours = minutes / 60;
  if (hours < 48) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)}h`;
  const days = hours / 24;
  return `${Math.round(days)}d`;
}

/** Format a burn rate multiplier cleanly without trailing noise. */
export function formatBurnRate(rate: number | null): string {
  if (rate === null || !Number.isFinite(rate)) return 'n/a';
  if (rate === 0) return '0.0x';
  if (rate < 0.1) return '<0.1x';
  if (rate >= 100) return `${Math.round(rate)}x`;
  return `${rate.toFixed(1)}x`;
}

/** Format availability fraction with appropriate precision near 100%. */
export function formatAvailability(avail: number | null): string {
  if (avail === null || !Number.isFinite(avail)) return 'n/a';
  if (avail >= 1) return '100%';
  const pct = avail * 100;
  if (pct >= 99.9) return `${pct.toFixed(3)}%`;
  if (pct >= 99) return `${pct.toFixed(2)}%`;
  return `${pct.toFixed(1)}%`;
}

export interface PostmortemInput {
  readonly snapshot: SimSnapshot;
  readonly history: readonly HistoryPoint[];
  readonly slo: SloReport;
  readonly nameOf: (nodeId: string) => string;
  readonly title?: string;
}

function formatFailureRows(counts: FailureCounts): string {
  const entries = (Object.entries(counts) as [string, number][])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return '- None recorded.';
  return entries.map(([reason, count]) => `- \`${reason}\`: ${count}`).join('\n');
}

function formatActiveFaults(
  faults: readonly ActiveFailure[],
  nameOf: (id: string) => string,
): string {
  if (faults.length === 0) return '- None active.';
  return faults
    .map((f) => {
      const detail =
        f.factor !== undefined
          ? ` (slow ${f.factor}x)`
          : f.rate !== undefined
            ? ` (error rate ${(f.rate * 100).toFixed(1)}%)`
            : '';
      return `- **${nameOf(f.nodeId)}** \`${f.kind}\`${detail} since t=${Math.round(f.sinceMs)}ms`;
    })
    .join('\n');
}

function formatHotNodes(
  nodes: Record<string, NodeStats>,
  nameOf: (id: string) => string,
): string {
  const rows = Object.entries(nodes)
    .map(([id, stats]) => ({
      id,
      name: nameOf(id),
      stats,
    }))
    .sort(
      (a, b) =>
        b.stats.utilization - a.stats.utilization ||
        b.stats.queued - a.stats.queued,
    )
    .slice(0, 6);

  if (rows.length === 0) return '| None | - | - | - | - |';

  const header =
    '| Component | Util | Queued | p99 | Error Rate |\n|---|---:|---:|---:|---:|';
  const body = rows
    .map(
      ({ name, stats }) =>
        `| ${name} | ${(stats.utilization * 100).toFixed(1)}% | ${stats.queued} | ${stats.p99.toFixed(1)}ms | ${(stats.errorRate * 100).toFixed(2)}% |`,
    )
    .join('\n');
  return `${header}\n${body}`;
}

/**
 * Generate a factual Markdown incident postmortem report from a measured
 * simulation snapshot. Contains zero invented metrics or hardcoded guesses.
 */
export function generatePostmortemMarkdown(input: PostmortemInput): string {
  const { snapshot, slo, nameOf } = input;
  const { system, trace } = snapshot;
  const heading = input.title?.trim() || 'Breakscale Incident Postmortem';
  const tSec = (system.timeMs / 1000).toFixed(1);

  const traceSection = trace
    ? [
        `- Status: ${trace.ok ? 'OK' : `Failed (${trace.reason ?? 'unknown'})`}`,
        `- End-to-end latency: ${trace.totalMs.toFixed(1)}ms (start t=${Math.round(trace.startMs)}ms)`,
        '',
        '| Hop | Depth | Queued | Service |',
        '|---|---:|---:|---:|',
        ...trace.hops.map(
          (h) =>
            `| ${nameOf(h.nodeId)} | ${h.depth} | ${h.queuedMs.toFixed(1)}ms | ${h.serviceMs.toFixed(1)}ms |`,
        ),
      ].join('\n')
    : 'No completed request trace captured yet.';

  const exhaustLine =
    slo.timeToExhaustionMs !== null
      ? formatDuration(slo.timeToExhaustionMs)
      : 'Sustainable (burn rate at or below 1.0x)';

  return [
    `# ${heading}`,
    '',
    `Generated from measured discrete-event simulation telemetry at **t = ${tSec}s**.`,
    '',
    '## 1. SLO Impact Summary',
    '',
    '| Metric | Measured Value |',
    '|---|---:|',
    `| SLO Target | ${slo.preset.label} (p99 <= ${slo.preset.latencyTargetMs}ms) |`,
    `| Measured Availability | ${formatAvailability(slo.availability)} |`,
    `| Error Budget Burn Rate | ${formatBurnRate(slo.burnRate)} (${slo.severity}) |`,
    `| Time to Budget Exhaustion | ${exhaustLine} |`,
    `| Latency Target Breaches (window) | ${slo.latencyBreachSamples} / ${slo.windowSamples} samples |`,
    '',
    '## 2. System Telemetry',
    '',
    '| Metric | Value |',
    '|---|---:|',
    `| Offered Load | ${system.offeredRps.toFixed(1)} rps |`,
    `| Goodput | ${system.goodputRps.toFixed(1)} rps |`,
    `| Latency p50 / p95 / p99 | ${system.p50.toFixed(1)}ms / ${system.p95.toFixed(1)}ms / ${system.p99.toFixed(1)}ms |`,
    `| Total Requests | ${system.totalRequests} |`,
    `| Total Failed | ${system.totalFailed} |`,
    '',
    '## 3. Hottest Components (by Utilisation & Queue Depth)',
    '',
    formatHotNodes(snapshot.nodes, nameOf),
    '',
    '## 4. Failure Breakdown (Cumulative)',
    '',
    formatFailureRows(snapshot.failuresByReason),
    '',
    '## 5. Active Injected Faults',
    '',
    formatActiveFaults(snapshot.activeFailures, nameOf),
    '',
    '## 6. Sampled Request Trace (Queueing vs Service)',
    '',
    traceSection,
    '',
    '## 7. Follow-up Checklist',
    '',
    '- Identify whether p99 growth comes from `queuedMs` (saturation) or `serviceMs` (downstream slowdown).',
    '- Verify timeout and retry budgets prevent amplification under partial outage.',
    '- Re-run with the same topology and seed after mitigation to compare burn rate.',
    '',
    '_Report generated locally by Breakscale SRE Workbench._',
    '',
  ].join('\n');
}
