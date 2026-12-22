import { describe, expect, it } from 'vitest';
import {
  captureRun,
  diffRuns,
  formatDiffMarkdown,
} from './chaosDiff';
import { SLO_PRESETS } from './slo';
import type { FailureCounts, SimSnapshot } from './types';

function emptyFailures(): FailureCounts {
  return {
    timeout: 0,
    shed: 0,
    rejected: 0,
    error: 0,
    throttled: 0,
    deprioritized: 0,
    unauthorized: 0,
    'no-route': 0,
    'bulkhead-full': 0,
    'acquire-timeout': 0,
    'region-down': 0,
    'conn-refused': 0,
    crashed: 0,
    partitioned: 0,
    depth: 0,
  };
}

function makeSnapshot(
  goodputRps: number,
  errorRate: number,
  p99: number,
  util: number,
): SimSnapshot {
  return {
    system: {
      timeMs: 15_000,
      offeredRps: 100,
      goodputRps,
      errorRate,
      p50: p99 * 0.2,
      p95: p99 * 0.6,
      p99,
      totalRequests: 1500,
      totalFailed: Math.round(1500 * errorRate),
    },
    nodes: {
      db: {
        inFlight: 5,
        queued: errorRate > 0.05 ? 20 : 1,
        throughput: goodputRps,
        arrivalRate: 100,
        utilization: util,
        p50: p99 * 0.15,
        p95: p99 * 0.5,
        p99: p99 * 0.9,
        errorRate,
        shedRate: 0,
        timeoutRate: errorRate,
        hitRate: 0,
        totalCompleted: 1400,
        totalFailed: Math.round(1500 * errorRate),
      } as unknown as SimSnapshot['nodes'][string],
    },
    history: [],
    edgeFlow: {},
    edgeState: {},
    failuresByReason: emptyFailures(),
    activeFailures: [],
    trace: null,
  };
}

describe('chaosDiff engine', () => {
  it('detects a clear reliability improvement between baseline and candidate', () => {
    const preset = SLO_PRESETS[0]!; // 99.9%
    const baseline = captureRun(
      makeSnapshot(65, 0.35, 900, 0.99),
      'Before breaker',
      preset,
      'base-1',
    );
    const candidate = captureRun(
      makeSnapshot(99, 0.01, 140, 0.62),
      'With breaker',
      preset,
      'cand-1',
    );

    const report = diffRuns(baseline, candidate);
    expect(report.overallVerdict).toBe('improved');

    const goodput = report.metrics.find((m) => m.label === 'Goodput');
    expect(goodput?.verdict).toBe('improved');
    expect(goodput?.absolute).toBeCloseTo(34, 2);

    const p99 = report.metrics.find((m) => m.label === 'p99 latency');
    expect(p99?.verdict).toBe('improved');
    expect(p99?.absolute).toBeCloseTo(-760, 2);

    expect(report.nodeDiffs[0]?.nodeId).toBe('db');
    expect(report.nodeDiffs[0]?.utilDelta).toBeCloseTo(-0.37, 2);
  });

  it('exports clean Markdown diff report without em dashes', () => {
    const preset = SLO_PRESETS[0]!;
    const base = captureRun(makeSnapshot(95, 0.05, 420, 0.88), 'Base', preset);
    const cand = captureRun(makeSnapshot(55, 0.45, 1300, 0.99), 'Regression', preset);
    const report = diffRuns(base, cand);
    expect(report.overallVerdict).toBe('regressed');

    const md = formatDiffMarkdown(report, (id) => (id === 'db' ? 'Primary DB' : id));
    expect(md).toContain('# FaultOps Chaos Diff Report');
    expect(md).toContain('Primary DB');
    expect(md).toContain('regressed');
    expect(md).not.toContain('—');
  });
});
