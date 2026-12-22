/**
 * Deterministic Dual-Engine A/B Experimentation System.
 *
 * Pure TypeScript (zero React, zero DOM). Runs two completely independent
 * headless `Engine` instances across identical seed(s), duration, and fault
 * schedules, producing exact reproducible deltas plus multi-seed statistical
 * summaries (mean + min/max range).
 */

import { Engine } from './engine';
import type { FailureCounts, FaultEvent, Topology } from './types';
import { evaluateSlo, type SloPreset } from './slo';
import {
  captureRun,
  diffRuns,
  type RunCapture,
  type RunDiffReport,
} from './chaosDiff';

export interface DualExperimentConfig {
  readonly id: string;
  readonly name: string;
  readonly baselineLabel: string;
  readonly candidateLabel: string;
  readonly baselineTopology: Topology;
  readonly candidateTopology: Topology;
  /** One or more deterministic PRNG seeds. Multiple seeds report spread. */
  readonly seeds: readonly number[];
  /** Simulated duration per seed run in milliseconds. */
  readonly durationMs: number;
  /** Fault schedule replayed identically on both engines. */
  readonly faults?: readonly FaultEvent[];
  readonly sloPreset: SloPreset;
}

export interface SeedRunPair {
  readonly seed: number;
  readonly baseline: RunCapture;
  readonly candidate: RunCapture;
  readonly diff: RunDiffReport;
  readonly baselineFailures: FailureCounts;
  readonly candidateFailures: FailureCounts;
  readonly baselineDropped: number;
  readonly candidateDropped: number;
}

export interface DualExperimentResult {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly durationMs: number;
  readonly seeds: readonly number[];
  readonly runs: readonly SeedRunPair[];
  /** Representative run (first seed) for quick headline readout. */
  readonly primary: SeedRunPair;
  /** Aggregated mean metrics across all seeds. */
  readonly meanBaselineGoodput: number;
  readonly meanCandidateGoodput: number;
  readonly meanBaselineP99: number;
  readonly meanCandidateP99: number;
  readonly meanBaselineErrPct: number;
  readonly meanCandidateErrPct: number;
  readonly p99SpreadMs: { readonly min: number; readonly max: number };
  readonly overallVerdict: RunDiffReport['overallVerdict'];
}

function cloneTopology(t: Topology, faults?: readonly FaultEvent[]): Topology {
  return {
    ...t,
    nodes: t.nodes.map((n) => ({ ...n, config: { ...n.config } })),
    edges: t.edges.map((e) => ({ ...e })),
    faults: faults ? faults.map((f) => ({ ...f })) : t.faults?.map((f) => ({ ...f })),
  };
}

function runHeadless(
  topology: Topology,
  seed: number,
  durationMs: number,
  faults?: readonly FaultEvent[],
) {
  const cloned = cloneTopology(topology, faults);
  const engine = new Engine(cloned, seed);
  const stepMs = 100;
  let elapsed = 0;
  while (elapsed < durationMs) {
    const dt = Math.min(stepMs, durationMs - elapsed);
    engine.advance(dt);
    elapsed += dt;
  }
  const snap = engine.snapshot();
  const dropped = Object.values(snap.failuresByReason).reduce((a, b) => a + b, 0);
  return {
    snapshot: {
      ...snap,
      history: snap.history.slice(),
      activeFailures: snap.activeFailures.slice(),
      failuresByReason: { ...snap.failuresByReason },
    },
    dropped,
  };
}

/**
 * Execute a deterministic dual-engine A/B experiment across one or more seeds.
 * Identical topologies + seeds always produce byte-identical outputs.
 */
export function runDualEngineExperiment(
  config: DualExperimentConfig,
): DualExperimentResult {
  const seeds = config.seeds.length > 0 ? config.seeds : [4242];
  const durationMs = Math.max(1000, Math.min(120_000, config.durationMs));
  const runs: SeedRunPair[] = [];

  for (const seed of seeds) {
    const baseOut = runHeadless(
      config.baselineTopology,
      seed,
      durationMs,
      config.faults,
    );
    const candOut = runHeadless(
      config.candidateTopology,
      seed,
      durationMs,
      config.faults,
    );

    const baseCap = captureRun(
      baseOut.snapshot,
      config.baselineLabel,
      config.sloPreset,
      `${config.id}-b-${seed}`,
    );
    const candCap = captureRun(
      candOut.snapshot,
      config.candidateLabel,
      config.sloPreset,
      `${config.id}-c-${seed}`,
    );

    // Ensure SLO burn rate reflects the full duration run.
    evaluateSlo(baseOut.snapshot, baseOut.snapshot.history, config.sloPreset);
    evaluateSlo(candOut.snapshot, candOut.snapshot.history, config.sloPreset);

    runs.push({
      seed,
      baseline: baseCap,
      candidate: candCap,
      diff: diffRuns(baseCap, candCap),
      baselineFailures: baseOut.snapshot.failuresByReason,
      candidateFailures: candOut.snapshot.failuresByReason,
      baselineDropped: baseOut.dropped,
      candidateDropped: candOut.dropped,
    });
  }

  const n = runs.length;
  const meanBaselineGoodput =
    runs.reduce((s, r) => s + r.baseline.goodputRps, 0) / n;
  const meanCandidateGoodput =
    runs.reduce((s, r) => s + r.candidate.goodputRps, 0) / n;
  const meanBaselineP99 = runs.reduce((s, r) => s + r.baseline.p99, 0) / n;
  const meanCandidateP99 = runs.reduce((s, r) => s + r.candidate.p99, 0) / n;
  const meanBaselineErrPct =
    (runs.reduce((s, r) => s + r.baseline.errorRate, 0) / n) * 100;
  const meanCandidateErrPct =
    (runs.reduce((s, r) => s + r.candidate.errorRate, 0) / n) * 100;

  const p99s = runs.map((r) => r.candidate.p99);
  const p99SpreadMs = { min: Math.min(...p99s), max: Math.max(...p99s) };

  const primary = runs[0]!;
  let verdictScore = 0;
  for (const r of runs) {
    if (r.diff.overallVerdict === 'improved') verdictScore += 1;
    if (r.diff.overallVerdict === 'regressed') verdictScore -= 1;
  }
  const overallVerdict: RunDiffReport['overallVerdict'] =
    verdictScore > 0 ? 'improved' : verdictScore < 0 ? 'regressed' : 'unchanged';

  return {
    id: config.id,
    name: config.name,
    createdAt: new Date().toISOString(),
    durationMs,
    seeds: [...seeds],
    runs,
    primary,
    meanBaselineGoodput,
    meanCandidateGoodput,
    meanBaselineP99,
    meanCandidateP99,
    meanBaselineErrPct,
    meanCandidateErrPct,
    p99SpreadMs,
    overallVerdict,
  };
}
