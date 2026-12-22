/**
 * Deterministic Chaos Replay Diff engine.
 *
 * Pure TypeScript module (zero React, zero DOM, zero I/O). Captures a compact
 * immutable measurement frame from any `SimSnapshot` and compares a Candidate
 * run against a Baseline run using exact arithmetic deltas.
 */

import type { SimSnapshot } from './types';
import { evaluateSlo, type SloPreset } from './slo';

/** Frozen telemetry capture used as either Baseline or Candidate in a diff. */
export interface RunCapture {
  readonly id: string;
  readonly label: string;
  readonly capturedAtMs: number;
  readonly offeredRps: number;
  readonly goodputRps: number;
  readonly errorRate: number;
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
  readonly totalRequests: number;
  readonly totalFailed: number;
  readonly burnRate: number | null;
  readonly availability: number | null;
  readonly nodeCount: number;
  readonly activeFaultCount: number;
  readonly hotNodes: readonly HotNodeCapture[];
}

export interface HotNodeCapture {
  readonly nodeId: string;
  readonly utilization: number;
  readonly queued: number;
  readonly p99: number;
  readonly errorRate: number;
}

/** Freeze a live simulation snapshot into an immutable RunCapture. */
export function captureRun(
  snapshot: SimSnapshot,
  label: string,
  preset: SloPreset,
  id = `run-${Math.round(snapshot.system.timeMs)}`,
): RunCapture {
  const slo = evaluateSlo(snapshot, snapshot.history, preset);
  const { system } = snapshot;

  const hotNodes: HotNodeCapture[] = Object.entries(snapshot.nodes)
    .map(([nodeId, n]) => ({
      nodeId,
      utilization: n.utilization,
      queued: n.queued,
      p99: n.p99,
      errorRate: n.errorRate,
    }))
    .sort((a, b) => b.utilization - a.utilization || b.queued - a.queued)
    .slice(0, 8);

  return {
    id,
    label: label.trim() || 'Untitled run',
    capturedAtMs: system.timeMs,
    offeredRps: system.offeredRps,
    goodputRps: system.goodputRps,
    errorRate: system.errorRate,
    p50: system.p50,
    p95: system.p95,
    p99: system.p99,
    totalRequests: system.totalRequests,
    totalFailed: system.totalFailed,
    burnRate: slo.burnRate,
    availability: slo.availability,
    nodeCount: Object.keys(snapshot.nodes).length,
    activeFaultCount: snapshot.activeFailures.length,
    hotNodes,
  };
}

export type DeltaVerdict = 'improved' | 'regressed' | 'unchanged';

export interface MetricDelta {
  readonly label: string;
  readonly baseline: number;
  readonly candidate: number;
  /** candidate - baseline */
  readonly absolute: number;
  /** ((candidate - baseline) / baseline) * 100, null when baseline is 0 */
  readonly percent: number | null;
  readonly verdict: DeltaVerdict;
  readonly unit: string;
}

export interface NodeDiffRow {
  readonly nodeId: string;
  readonly baselineUtil: number | null;
  readonly candidateUtil: number | null;
  readonly utilDelta: number | null;
  readonly baselineP99: number | null;
  readonly candidateP99: number | null;
  readonly p99Delta: number | null;
  readonly baselineQueued: number | null;
  readonly candidateQueued: number | null;
  readonly queueDelta: number | null;
}

export interface RunDiffReport {
  readonly baseline: RunCapture;
  readonly candidate: RunCapture;
  readonly overallVerdict: DeltaVerdict;
  readonly metrics: readonly MetricDelta[];
  readonly nodeDiffs: readonly NodeDiffRow[];
  readonly summary: string;
}

function classifyDelta(
  absolute: number,
  higherIsBetter: boolean,
  epsilon: number,
): DeltaVerdict {
  if (!Number.isFinite(absolute) || Math.abs(absolute) <= epsilon) {
    return 'unchanged';
  }
  const improved = higherIsBetter ? absolute > 0 : absolute < 0;
  return improved ? 'improved' : 'regressed';
}

function makeDelta(
  label: string,
  baseline: number,
  candidate: number,
  higherIsBetter: boolean,
  unit: string,
  epsilon = 0.001,
): MetricDelta {
  const absolute = candidate - baseline;
  const percent =
    baseline !== 0 && Number.isFinite(baseline)
      ? (absolute / Math.abs(baseline)) * 100
      : null;
  return {
    label,
    baseline,
    candidate,
    absolute,
    percent,
    verdict: classifyDelta(absolute, higherIsBetter, epsilon),
    unit,
  };
}

/**
 * Compare a Candidate run against a Baseline run and produce a structured,
 * zero-hallucination diff report across system and per-node metrics.
 */
export function diffRuns(
  baseline: RunCapture,
  candidate: RunCapture,
): RunDiffReport {
  const metrics: MetricDelta[] = [
    makeDelta('Goodput', baseline.goodputRps, candidate.goodputRps, true, 'rps', 0.5),
    makeDelta('p50 latency', baseline.p50, candidate.p50, false, 'ms', 1),
    makeDelta('p95 latency', baseline.p95, candidate.p95, false, 'ms', 2),
    makeDelta('p99 latency', baseline.p99, candidate.p99, false, 'ms', 3),
    makeDelta(
      'Error rate',
      baseline.errorRate * 100,
      candidate.errorRate * 100,
      false,
      '%',
      0.05,
    ),
    makeDelta(
      'SLO burn rate',
      baseline.burnRate ?? 0,
      candidate.burnRate ?? 0,
      false,
      'x',
      0.1,
    ),
  ];

  // Combine node IDs from both captures.
  const baseMap = new Map(baseline.hotNodes.map((n) => [n.nodeId, n]));
  const candMap = new Map(candidate.hotNodes.map((n) => [n.nodeId, n]));
  const allIds = new Set([...baseMap.keys(), ...candMap.keys()]);

  const nodeDiffs: NodeDiffRow[] = [];
  for (const nodeId of allIds) {
    const b = baseMap.get(nodeId);
    const c = candMap.get(nodeId);
    nodeDiffs.push({
      nodeId,
      baselineUtil: b ? b.utilization : null,
      candidateUtil: c ? c.utilization : null,
      utilDelta: b && c ? c.utilization - b.utilization : null,
      baselineP99: b ? b.p99 : null,
      candidateP99: c ? c.p99 : null,
      p99Delta: b && c ? c.p99 - b.p99 : null,
      baselineQueued: b ? b.queued : null,
      candidateQueued: c ? c.queued : null,
      queueDelta: b && c ? c.queued - b.queued : null,
    });
  }

  nodeDiffs.sort(
    (a, b) =>
      Math.abs(b.p99Delta ?? 0) - Math.abs(a.p99Delta ?? 0) ||
      Math.abs(b.utilDelta ?? 0) - Math.abs(a.utilDelta ?? 0),
  );

  // Overall verdict prioritises error rate and p99 latency.
  const errVerdict = metrics[4]!.verdict;
  const p99Verdict = metrics[3]!.verdict;
  const goodputVerdict = metrics[0]!.verdict;

  let score = 0;
  for (const v of [errVerdict, p99Verdict, goodputVerdict]) {
    if (v === 'improved') score += 1;
    if (v === 'regressed') score -= 1;
  }

  const overallVerdict: DeltaVerdict =
    score > 0 ? 'improved' : score < 0 ? 'regressed' : 'unchanged';

  const summary =
    overallVerdict === 'improved'
      ? `Candidate improved reliability vs "${baseline.label}".`
      : overallVerdict === 'regressed'
        ? `Candidate regressed reliability vs "${baseline.label}".`
        : `Candidate performs similarly to "${baseline.label}".`;

  return {
    baseline,
    candidate,
    overallVerdict,
    metrics,
    nodeDiffs,
    summary,
  };
}

/** Export a Chaos Replay Diff report as clean Markdown for PRs or interviews. */
export function formatDiffMarkdown(
  report: RunDiffReport,
  nameOf: (id: string) => string,
): string {
  const rows = report.metrics
    .map((m) => {
      const sign = m.absolute > 0 ? '+' : '';
      const pct = m.percent !== null ? ` (${sign}${m.percent.toFixed(1)}%)` : '';
      return `| ${m.label} | ${m.baseline.toFixed(2)}${m.unit} | ${m.candidate.toFixed(2)}${m.unit} | ${sign}${m.absolute.toFixed(2)}${m.unit}${pct} | ${m.verdict} |`;
    })
    .join('\n');

  const nodeRows = report.nodeDiffs
    .slice(0, 6)
    .map((n) => {
      const bU = n.baselineUtil !== null ? `${(n.baselineUtil * 100).toFixed(1)}%` : 'n/a';
      const cU = n.candidateUtil !== null ? `${(n.candidateUtil * 100).toFixed(1)}%` : 'n/a';
      const dP = n.p99Delta !== null ? `${n.p99Delta > 0 ? '+' : ''}${n.p99Delta.toFixed(1)}ms` : 'n/a';
      return `| ${nameOf(n.nodeId)} | ${bU} | ${cU} | ${dP} |`;
    })
    .join('\n');

  return [
    `# FaultOps Chaos Diff Report`,
    '',
    `- **Baseline:** ${report.baseline.label} (t=${(report.baseline.capturedAtMs / 1000).toFixed(1)}s)`,
    `- **Candidate:** ${report.candidate.label} (t=${(report.candidate.capturedAtMs / 1000).toFixed(1)}s)`,
    `- **Verdict:** ${report.overallVerdict} (${report.summary})`,
    '',
    '| Metric | Baseline | Candidate | Delta | Verdict |',
    '|---|---:|---:|---:|---|',
    rows,
    '',
    '## Component Impact',
    '',
    '| Component | Base Util | Cand Util | p99 Delta |',
    '|---|---:|---:|---:|',
    nodeRows || '| None | n/a | n/a | n/a |',
    '',
    '_Generated deterministically by FaultOps Chaos Diff Engine._',
    '',
  ].join('\n');
}
