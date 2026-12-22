import { memo, useCallback, useState } from 'react';
import {
  runDualEngineExperiment,
  type DualExperimentResult,
} from '../sim/dualEngineDiff';
import { formatDiffMarkdown } from '../sim/chaosDiff';
import type { SloPreset } from '../sim/slo';
import type { Topology } from '../sim/types';

export interface DiffArenaProps {
  topology: Topology;
  blueprintTitle: string;
  preset: SloPreset;
  seed: number;
  nameOf: (id: string) => string;
  experiments: readonly DualExperimentResult[];
  onSaveExperiment: (res: DualExperimentResult) => void;
}

/**
 * Deterministic Dual-Engine Chaos Diff Arena.
 * Runs two independent headless Engine instances under identical seeds,
 * duration, and traffic shapes, with persistent localStorage history.
 */
export const DiffArena = memo(function DiffArena({
  topology,
  blueprintTitle,
  preset,
  seed,
  nameOf,
  experiments,
  onSaveExperiment,
}: DiffArenaProps) {
  const [baselineTopo, setBaselineTopo] = useState<Topology | null>(null);
  const [durationSec, setDurationSec] = useState(15);
  const [seedCount, setSeedCount] = useState<1 | 3 | 5>(3);
  const [selectedId, setSelectedId] = useState<string | null>(
    experiments[0]?.id ?? null,
  );
  const [notice, setNotice] = useState('');

  const active =
    experiments.find((e) => e.id === selectedId) ?? experiments[0] ?? null;

  const pinBaseline = useCallback(() => {
    setBaselineTopo(structuredClone(topology));
    setNotice('Baseline topology pinned.');
  }, [topology]);

  const runComparison = useCallback(() => {
    const base = baselineTopo ?? structuredClone(topology);
    const seeds = Array.from({ length: seedCount }, (_, i) => seed + i * 17);
    const res = runDualEngineExperiment({
      id: `exp-${Date.now()}`,
      name: `${blueprintTitle} (${seeds.length} seed${seeds.length > 1 ? 's' : ''})`,
      baselineLabel: baselineTopo ? 'Pinned Baseline' : 'Current Baseline',
      candidateLabel: 'Live Candidate',
      baselineTopology: base,
      candidateTopology: structuredClone(topology),
      seeds,
      durationMs: durationSec * 1000,
      sloPreset: preset,
    });
    onSaveExperiment(res);
    setSelectedId(res.id);
    setNotice(`Completed ${seeds.length}-seed deterministic run.`);
  }, [
    baselineTopo,
    topology,
    seedCount,
    seed,
    blueprintTitle,
    durationSec,
    preset,
    onSaveExperiment,
  ]);

  const exportMd = useCallback(() => {
    if (!active) return;
    const md = formatDiffMarkdown(active.primary.diff, nameOf).replace(
      'FaultOps Chaos Diff Report',
      `FAULTLINE Dual-Engine Report (${active.seeds.length} seeds)`,
    );
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `faultline-dual-diff-${active.id}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setNotice('Markdown report exported.');
  }, [active, nameOf]);

  const exportJson = useCallback(() => {
    if (!active) return;
    const blob = new Blob([JSON.stringify(active, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `faultline-dual-diff-${active.id}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setNotice('JSON exported.');
  }, [active]);

  const maxLat = active
    ? Math.max(
        1,
        active.primary.baseline.p50,
        active.primary.baseline.p95,
        active.primary.baseline.p99,
        active.primary.candidate.p50,
        active.primary.candidate.p95,
        active.primary.candidate.p99,
      )
    : 1;

  return (
    <div className="fl-subview">
      <header className="fl-subview-head">
        <div>
          <span className="fl-eyebrow">DETERMINISTIC DUAL-ENGINE EXPERIMENTATION</span>
          <h2 className="fl-subview-title">Same-seed A/B replay arena</h2>
          <p className="fl-subview-desc">
            Runs two independent headless `Engine` instances across identical seeds, duration, and traffic shapes. Results persist automatically across reloads.
          </p>
        </div>
        {notice ? (
          <span className="fl-mono fl-notice" role="status" aria-live="polite">
            {notice}
          </span>
        ) : null}
      </header>

      <div className="fl-diff-cards">
        <div className="fl-diff-slot">
          <div className="fl-eyebrow">01 / BASELINE TOPOLOGY</div>
          <div className="fl-mono fl-diff-meta">
            {baselineTopo
              ? `Pinned (${baselineTopo.nodes.length} nodes, ${baselineTopo.edges.length} edges)`
              : 'Not pinned (defaults to current)'}
          </div>
          <button type="button" className="fl-btn fl-tactile" onClick={pinBaseline}>
            Pin Current as Baseline
          </button>
        </div>

        <div className="fl-diff-slot">
          <div className="fl-eyebrow">02 / EXPERIMENT SWEEP</div>
          <div className="fl-btn-row" style={{ marginTop: 0 }}>
            <select
              className="fl-btn"
              aria-label="Duration"
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
            >
              {[10, 15, 25, 40].map((s) => (
                <option key={s} value={s}>{`${s}s sim`}</option>
              ))}
            </select>
            <select
              className="fl-btn"
              aria-label="Seed count"
              value={seedCount}
              onChange={(e) => setSeedCount(Number(e.target.value) as 1 | 3 | 5)}
            >
              <option value={1}>1 seed</option>
              <option value={3}>3 seeds</option>
              <option value={5}>5 seeds</option>
            </select>
            <button type="button" className="fl-btn is-warn fl-tactile" onClick={runComparison}>
              Run Dual-Engine Diff
            </button>
          </div>
        </div>
      </div>

      {active ? (
        <div className="fl-diff-results">
          <div className={`fl-verdict-banner is-${active.overallVerdict}`}>
            <span>
              {`${active.name} · Mean p99 ${Math.round(active.meanBaselineP99)}ms -> ${Math.round(active.meanCandidateP99)}ms (spread ${Math.round(active.p99SpreadMs.min)}-${Math.round(active.p99SpreadMs.max)}ms)`}
            </span>
            <strong className="fl-mono">{active.overallVerdict.toUpperCase()}</strong>
          </div>

          <div className="fl-diff-split">
            <div className="fl-panel">
              <span className="fl-eyebrow">PRIMARY SEED #{active.primary.seed} PERCENTILES</span>
              <svg viewBox="0 0 420 120" width="100%" height="120" style={{ marginTop: 12 }}>
                {(['p50', 'p95', 'p99'] as const).map((k, i) => {
                  const y = 16 + i * 36;
                  const bW = Math.max(3, (active.primary.baseline[k] / maxLat) * 280);
                  const cW = Math.max(3, (active.primary.candidate[k] / maxLat) * 280);
                  const improved = active.primary.candidate[k] <= active.primary.baseline[k];
                  return (
                    <g key={k}>
                      <text x="0" y={y + 12} fontSize="11" fontFamily="var(--fl-mono)" fill="#7d879b">
                        {k}
                      </text>
                      <rect x="42" y={y} width={bW} height="9" rx="2" fill="#323a4b" />
                      <rect
                        x="42"
                        y={y + 12}
                        width={cW}
                        height="9"
                        rx="2"
                        fill={improved ? '#22e3a1' : '#ff415c'}
                      />
                      <text
                        x="334"
                        y={y + 16}
                        fontSize="10.5"
                        fontFamily="var(--fl-mono)"
                        fill="#f3f5f8"
                      >
                        {`${Math.round(active.primary.candidate[k])}ms`}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="fl-panel">
              <span className="fl-eyebrow">MULTI-SEED MEAN & DROPPED DELTA</span>
              <table className="fl-table">
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th className="r">Base</th>
                    <th className="r">Cand</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Mean Goodput</td>
                    <td className="r">{`${active.meanBaselineGoodput.toFixed(1)}/s`}</td>
                    <td className="r">{`${active.meanCandidateGoodput.toFixed(1)}/s`}</td>
                  </tr>
                  <tr>
                    <td>Mean p99</td>
                    <td className="r">{`${Math.round(active.meanBaselineP99)}ms`}</td>
                    <td className="r">{`${Math.round(active.meanCandidateP99)}ms`}</td>
                  </tr>
                  <tr>
                    <td>Mean Error %</td>
                    <td className="r">{`${active.meanBaselineErrPct.toFixed(2)}%`}</td>
                    <td className="r">{`${active.meanCandidateErrPct.toFixed(2)}%`}</td>
                  </tr>
                  <tr>
                    <td>Dropped (primary)</td>
                    <td className="r">{active.primary.baselineDropped}</td>
                    <td className="r">{active.primary.candidateDropped}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="fl-btn-row" style={{ marginTop: 0 }}>
            <button type="button" className="fl-btn fl-tactile" onClick={exportMd}>
              Export Markdown
            </button>
            <button type="button" className="fl-btn fl-tactile" onClick={exportJson}>
              Export JSON
            </button>
          </div>
        </div>
      ) : null}

      {experiments.length > 0 ? (
        <div className="fl-panel">
          <span className="fl-eyebrow">PERSISTED HISTORY ({experiments.length})</span>
          <div className="fl-chip-row" style={{ marginTop: 8 }}>
            {experiments.map((exp) => (
              <button
                key={exp.id}
                type="button"
                className={`fl-chip fl-tactile${active?.id === exp.id ? ' is-active' : ''}`}
                onClick={() => setSelectedId(exp.id)}
              >
                {`${exp.name} · ${exp.overallVerdict}`}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
});
