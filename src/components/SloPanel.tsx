import { memo, useCallback, useMemo, useState } from 'react';
import type { HistoryPoint, SimSnapshot } from '../sim/types';
import {
  evaluateSlo,
  formatAvailability,
  formatBurnRate,
  formatDuration,
  generatePostmortemMarkdown,
  SLO_PRESETS,
} from '../sim/slo';
import './SloPanel.css';

export interface SloPanelProps {
  snapshot: SimSnapshot;
  history: readonly HistoryPoint[];
  nameOf: (nodeId: string) => string;
}

const SEVERITY_LABEL: Record<string, string> = {
  sustainable: 'within budget',
  elevated: 'slow burn',
  critical: 'page threshold',
  exhausted: 'fast burn',
};

/**
 * Live SRE Error Budget Burn Rate panel and Markdown postmortem exporter.
 * Computes every figure strictly from measured simulation snapshots.
 */
export const SloPanel = memo(function SloPanel({
  snapshot,
  history,
  nameOf,
}: SloPanelProps) {
  const [presetId, setPresetId] = useState<string>(SLO_PRESETS[0]!.id);
  const [statusMsg, setStatusMsg] = useState<string>('');

  const preset = useMemo(
    () => SLO_PRESETS.find((p) => p.id === presetId) ?? SLO_PRESETS[0]!,
    [presetId],
  );

  const report = useMemo(
    () => evaluateSlo(snapshot, history, preset),
    [snapshot, history, preset],
  );

  const barPct = useMemo(() => {
    if (!report.measured || report.burnRate === null) return 0;
    // Scale bar so 14.4x (fast-burn threshold) fills 100% of the track.
    return Math.min(100, Math.max(0, (report.burnRate / 14.4) * 100));
  }, [report.measured, report.burnRate]);

  const handleExport = useCallback(() => {
    const md = generatePostmortemMarkdown({
      snapshot,
      history,
      slo: report,
      nameOf,
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `breakscale-postmortem-${Math.round(snapshot.system.timeMs / 1000)}s.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setStatusMsg('Postmortem downloaded.');
  }, [snapshot, history, report, nameOf]);

  const handleCopy = useCallback(async () => {
    const md = generatePostmortemMarkdown({
      snapshot,
      history,
      slo: report,
      nameOf,
    });
    try {
      await navigator.clipboard.writeText(md);
      setStatusMsg('Copied Markdown.');
    } catch {
      setStatusMsg('Clipboard unavailable.');
    }
  }, [snapshot, history, report, nameOf]);

  const readoutTone =
    report.measured && report.severity !== 'sustainable'
      ? `is-${report.severity}`
      : undefined;

  return (
    <section className="slo" aria-label="SLO error budget" data-chrome="">
      <header className="mx-head">
        <span className="label mx-eyebrow">SLO burn rate</span>
        <span className="mx-head-right">
          <span className="mx-readout-wrap">
            <span
              className={`num num-lg mx-readout slo-readout${readoutTone ? ` ${readoutTone}` : ''}`}
            >
              {report.measured ? formatBurnRate(report.burnRate) : 'n/a'}
            </span>
          </span>
        </span>
      </header>

      <div
        className="slo-targets"
        role="group"
        aria-label="Availability target"
      >
        {SLO_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`slo-chip${p.id === preset.id ? ' is-active' : ''}`}
            aria-pressed={p.id === preset.id}
            onClick={() => setPresetId(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="slo-bar-track" aria-hidden="true">
        <div
          className={`slo-bar-fill${readoutTone ? ` ${readoutTone}` : ''}`}
          style={{ width: `${barPct}%` }}
        />
      </div>

      <dl className="slo-grid">
        <div className="slo-stat">
          <dt>Availability</dt>
          <dd>{formatAvailability(report.availability)}</dd>
        </div>
        <div className="slo-stat">
          <dt>Status</dt>
          <dd className={readoutTone}>
            {report.measured ? SEVERITY_LABEL[report.severity] : 'waiting'}
          </dd>
        </div>
        <div className="slo-stat">
          <dt>Exhausts in</dt>
          <dd>
            {report.measured
              ? report.timeToExhaustionMs !== null
                ? formatDuration(report.timeToExhaustionMs)
                : '30d+'
              : 'n/a'}
          </dd>
        </div>
        <div className="slo-stat">
          <dt>{`p99 <= ${preset.latencyTargetMs}ms`}</dt>
          <dd className={report.latencyBreached ? 'is-breach' : undefined}>
            {report.measured && report.windowSamples > 0
              ? `${report.latencyBreachSamples}/${report.windowSamples} over`
              : 'n/a'}
          </dd>
        </div>
      </dl>

      <div className="slo-actions">
        <button
          type="button"
          className="btn slo-action-btn"
          disabled={!report.measured}
          onClick={handleExport}
        >
          Export postmortem
        </button>
        <button
          type="button"
          className="btn slo-action-btn"
          disabled={!report.measured}
          onClick={handleCopy}
        >
          Copy report
        </button>
        {statusMsg ? (
          <span className="slo-status" role="status" aria-live="polite">
            {statusMsg}
          </span>
        ) : null}
      </div>
    </section>
  );
});
