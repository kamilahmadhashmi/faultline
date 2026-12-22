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

export interface SloLedgerProps {
  snapshot: SimSnapshot;
  history: readonly HistoryPoint[];
  nameOf: (id: string) => string;
  presetId: string;
  onChangePresetId: (id: string) => void;
  blueprintTitle: string;
}

const SEV_COLOR: Record<string, string> = {
  sustainable: 'var(--fl-ok)',
  elevated: 'var(--fl-warn)',
  critical: 'var(--fl-warn)',
  exhausted: 'var(--fl-bad)',
};

const SEV_LABEL: Record<string, string> = {
  sustainable: 'NOMINAL',
  elevated: 'SLOW BURN',
  critical: 'PAGE 6X',
  exhausted: 'FAST BURN',
};

/**
 * Obsidian Google SRE Error-Budget Burn-Rate Panel & Postmortem Exporter.
 */
export const SloLedger = memo(function SloLedger({
  snapshot,
  history,
  nameOf,
  presetId,
  onChangePresetId,
  blueprintTitle,
}: SloLedgerProps) {
  const [notice, setNotice] = useState('');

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
    return Math.min(100, Math.max(0, (report.burnRate / 14.4) * 100));
  }, [report.measured, report.burnRate]);

  const exportMd = useCallback(() => {
    const md = generatePostmortemMarkdown({
      snapshot,
      history,
      slo: report,
      nameOf,
      title: `FAULTLINE Postmortem: ${blueprintTitle}`,
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `faultline-postmortem-${Math.round(snapshot.system.timeMs / 1000)}s.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setNotice('Exported .md');
  }, [snapshot, history, report, nameOf, blueprintTitle]);

  const copyMd = useCallback(async () => {
    const md = generatePostmortemMarkdown({
      snapshot,
      history,
      slo: report,
      nameOf,
      title: `FAULTLINE Postmortem: ${blueprintTitle}`,
    });
    try {
      await navigator.clipboard.writeText(md);
      setNotice('Copied');
    } catch {
      setNotice('Clipboard blocked');
    }
  }, [snapshot, history, report, nameOf, blueprintTitle]);

  const color = report.measured ? SEV_COLOR[report.severity] : 'var(--fl-ink-faint)';

  return (
    <section className="fl-panel fl-slo-panel" aria-label="SLO error budget">
      <header className="fl-scope-head">
        <span className="fl-eyebrow">SLO BURN RATE</span>
        <span className="fl-mono fl-slo-big" style={{ color }}>
          {report.measured ? formatBurnRate(report.burnRate) : 'n/a'}
        </span>
      </header>

      <div className="fl-chip-row" role="group" aria-label="SLO target">
        {SLO_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`fl-chip fl-tactile${p.id === preset.id ? ' is-active' : ''}`}
            aria-pressed={p.id === preset.id}
            onClick={() => onChangePresetId(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="fl-burn-track" aria-hidden="true">
        <div
          className="fl-burn-fill"
          style={{ width: `${barPct}%`, background: color }}
        />
      </div>

      <div className="fl-slo-stats fl-mono">
        <div>
          <span>AVAIL</span>
          <strong>{formatAvailability(report.availability)}</strong>
        </div>
        <div>
          <span>STATE</span>
          <strong style={{ color }}>
            {report.measured ? SEV_LABEL[report.severity] : 'WAIT'}
          </strong>
        </div>
        <div>
          <span>EXHAUSTS</span>
          <strong>
            {report.measured
              ? report.timeToExhaustionMs !== null
                ? formatDuration(report.timeToExhaustionMs)
                : '30d+'
              : 'n/a'}
          </strong>
        </div>
        <div>
          <span>{`P99>${preset.latencyTargetMs}`}</span>
          <strong style={{ color: report.latencyBreached ? 'var(--fl-warn)' : undefined }}>
            {report.measured && report.windowSamples > 0
              ? `${report.latencyBreachSamples}/${report.windowSamples}`
              : 'n/a'}
          </strong>
        </div>
      </div>

      <div className="fl-btn-row">
        <button
          type="button"
          className="fl-btn fl-tactile"
          disabled={!report.measured}
          onClick={exportMd}
        >
          Export Postmortem
        </button>
        <button
          type="button"
          className="fl-btn fl-tactile"
          disabled={!report.measured}
          onClick={copyMd}
        >
          Copy
        </button>
        {notice ? (
          <span className="fl-mono fl-notice" role="status" aria-live="polite">
            {notice}
          </span>
        ) : null}
      </div>
    </section>
  );
});
