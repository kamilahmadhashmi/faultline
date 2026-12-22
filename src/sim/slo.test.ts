import { describe, expect, it } from 'vitest';
import {
  classifyBurnRate,
  evaluateSlo,
  formatAvailability,
  formatBurnRate,
  formatDuration,
  generatePostmortemMarkdown,
  SLO_PRESETS,
  SLO_WINDOW_MS,
} from './slo';
import type { HistoryPoint, SimSnapshot } from './types';

function makeSnapshot(overrides: Partial<SimSnapshot> = {}): SimSnapshot {
  return {
    system: {
      timeMs: 30_000,
      offeredRps: 100,
      goodputRps: 99,
      errorRate: 0.01,
      p50: 25,
      p95: 90,
      p99: 300,
      totalRequests: 3000,
      totalFailed: 30,
    },
    nodes: {
      api: {
        inFlight: 4,
        queued: 2,
        throughput: 99,
        arrivalRate: 100,
        utilization: 0.85,
        p50: 20,
        p95: 80,
        p99: 260,
        errorRate: 0.01,
        shedRate: 0,
        timeoutRate: 0.01,
        hitRate: 0,
        totalCompleted: 2970,
        totalFailed: 30,
      } as unknown as SimSnapshot['nodes'][string],
    },
    history: [],
    edgeFlow: {},
    edgeState: {},
    failuresByReason: {
      timeout: 20,
      shed: 10,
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
    },
    activeFailures: [],
    trace: {
      startMs: 29_500,
      totalMs: 310,
      ok: false,
      reason: 'timeout',
      hops: [
        { nodeId: 'api', depth: 1, queuedMs: 210, serviceMs: 100 },
      ],
    },
    ...overrides,
  };
}

describe('slo engine', () => {
  it('classifies Google SRE burn-rate thresholds accurately', () => {
    expect(classifyBurnRate(0)).toBe('sustainable');
    expect(classifyBurnRate(1)).toBe('sustainable');
    expect(classifyBurnRate(2.5)).toBe('elevated');
    expect(classifyBurnRate(6)).toBe('elevated');
    expect(classifyBurnRate(10)).toBe('critical');
    expect(classifyBurnRate(14.4)).toBe('critical');
    expect(classifyBurnRate(14.5)).toBe('exhausted');
  });

  it('returns unmeasured state when no traffic has flowed', () => {
    const empty = makeSnapshot({
      system: {
        timeMs: 0,
        offeredRps: 0,
        goodputRps: 0,
        errorRate: 0,
        p50: 0,
        p95: 0,
        p99: 0,
        totalRequests: 0,
        totalFailed: 0,
      },
    });
    const report = evaluateSlo(empty, [], SLO_PRESETS[0]!);
    expect(report.measured).toBe(false);
    expect(report.burnRate).toBeNull();
    expect(report.availability).toBeNull();
    expect(report.timeToExhaustionMs).toBeNull();
  });

  it('computes burn rate, exhaustion time, and latency breaches', () => {
    const threeNines = SLO_PRESETS[0]!; // 99.9%, budget = 0.001, p99 <= 250ms
    const snap = makeSnapshot(); // errorRate = 0.01 -> 10x burn rate
    const history: HistoryPoint[] = [
      { t: 1000, p50: 20, p95: 80, p99: 200, goodput: 99, offered: 100, errorRate: 0 },
      { t: 2000, p50: 30, p95: 120, p99: 320, goodput: 98, offered: 100, errorRate: 0.01 },
      { t: 3000, p50: 40, p95: 150, p99: 410, goodput: 97, offered: 100, errorRate: 0.02 },
    ];
    const report = evaluateSlo(snap, history, threeNines);

    expect(report.measured).toBe(true);
    expect(report.availability).toBeCloseTo(0.99, 6);
    expect(report.burnRate).toBeCloseTo(10, 6);
    expect(report.severity).toBe('critical');
    expect(report.timeToExhaustionMs).toBeCloseTo(SLO_WINDOW_MS / 10, 2);
    expect(report.latencyBreached).toBe(true);
    expect(report.latencyBreachSamples).toBe(2);
    expect(report.windowSamples).toBe(3);
  });

  it('formats durations, burn rates, and availability without bogus zeros', () => {
    expect(formatDuration(null)).toBe('n/a');
    expect(formatDuration(45_000)).toBe('45s');
    expect(formatDuration(5 * 60_000)).toBe('5.0m');
    expect(formatDuration(72 * 3600_000)).toBe('3d');
    expect(formatBurnRate(0)).toBe('0.0x');
    expect(formatBurnRate(0.04)).toBe('<0.1x');
    expect(formatBurnRate(14.4)).toBe('14.4x');
    expect(formatAvailability(0.9994)).toBe('99.940%');
    expect(formatAvailability(0.99)).toBe('99.00%');
  });

  it('generates factual Markdown postmortem without em dashes', () => {
    const snap = makeSnapshot();
    const report = evaluateSlo(snap, [], SLO_PRESETS[0]!);
    const md = generatePostmortemMarkdown({
      snapshot: snap,
      history: [],
      slo: report,
      nameOf: (id) => (id === 'api' ? 'API Gateway' : id),
      title: 'Test Outage Postmortem',
    });

    expect(md).toContain('# Test Outage Postmortem');
    expect(md).toContain('10.0x (critical)');
    expect(md).toContain('API Gateway');
    expect(md).toContain('`timeout`: 20');
    expect(md).toContain('210.0ms');
    expect(md).not.toContain('—');
  });
});
