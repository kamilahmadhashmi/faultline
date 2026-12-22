import { describe, expect, it } from 'vitest';
import { runDualEngineExperiment } from './dualEngineDiff';
import { PRESETS } from './presets';
import { SLO_PRESETS } from './slo';

describe('dualEngineDiff determinism', () => {
  it('produces identical results across repeated runs with identical seed and topology', () => {
    const preset = PRESETS.find((p) => p.id === 'single-server')!;
    const cfg = {
      id: 'det-check',
      name: 'Determinism check',
      baselineLabel: 'Baseline',
      candidateLabel: 'Candidate',
      baselineTopology: preset.topology,
      candidateTopology: preset.topology,
      seeds: [4242, 7777],
      durationMs: 4000,
      sloPreset: SLO_PRESETS[0]!,
    };

    const runA = runDualEngineExperiment(cfg);
    const runB = runDualEngineExperiment(cfg);

    expect(runA.meanBaselineGoodput).toBe(runB.meanBaselineGoodput);
    expect(runA.meanCandidateP99).toBe(runB.meanCandidateP99);
    expect(runA.overallVerdict).toBe('unchanged');
    expect(runA.runs.length).toBe(2);
    expect(runA.primary.baseline.totalRequests).toBe(
      runB.primary.baseline.totalRequests,
    );
  });

  it('detects real improvement when scaling DB capacity on candidate topology', () => {
    const preset = PRESETS.find((p) => p.id === 'retry-storm')!;
    const base = structuredClone(preset.topology);
    const cand = structuredClone(preset.topology);
    for (const n of base.nodes) {
      if (n.kind === 'client') n.config.rps = 180;
    }
    for (const n of cand.nodes) {
      if (n.kind === 'client') n.config.rps = 180;
      if (n.kind === 'db') {
        n.config.instances = 4;
        n.config.capacity = 32;
      }
    }

    const res = runDualEngineExperiment({
      id: 'scale-db',
      name: 'Scale DB under 180 rps',
      baselineLabel: '1x DB',
      candidateLabel: '4x DB',
      baselineTopology: base,
      candidateTopology: cand,
      seeds: [4242],
      durationMs: 5000,
      sloPreset: SLO_PRESETS[0]!,
    });

    expect(res.meanCandidateP99).toBeLessThan(res.meanBaselineP99);
    expect(res.meanCandidateGoodput).toBeGreaterThanOrEqual(
      res.meanBaselineGoodput,
    );
  });
});
