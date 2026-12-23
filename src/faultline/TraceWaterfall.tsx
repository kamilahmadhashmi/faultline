import { memo } from 'react';
import type { RequestTrace } from '../sim/types';

export interface TraceWaterfallProps {
  trace: RequestTrace | null;
  nameOf: (id: string) => string;
}

/**
 * Sampled hop-by-hop request waterfall distinguishing Queue Wait (Amber)
 * from Compute Service Time (Cyan).
 */
export const TraceWaterfall = memo(function TraceWaterfall({
  trace,
  nameOf,
}: TraceWaterfallProps) {
  if (!trace || trace.hops.length === 0) {
    return (
      <section className="fl-panel">
        <header className="fl-scope-head">
          <span className="fl-eyebrow">REQUEST WATERFALL</span>
          <span className="fl-mono fl-muted">AWAITING SAMPLE</span>
        </header>
        <p className="fl-muted-p">
          Start traffic to capture live hop-by-hop queueing vs compute breakdowns.
        </p>
      </section>
    );
  }

  const maxTotal = Math.max(
    1,
    trace.totalMs,
    ...trace.hops.map((h) => h.queuedMs + h.serviceMs),
  );

  return (
    <section className="fl-panel">
      <header className="fl-scope-head">
        <span className="fl-eyebrow">REQUEST WATERFALL</span>
        <span
          className="fl-mono fl-scope-val"
          style={{ color: trace.ok ? 'var(--fl-ok)' : 'var(--fl-bad)' }}
        >
          {trace.hops.length} {trace.hops.length === 1 ? 'hop' : 'hops'} ·{' '}
          {trace.ok ? 'OK' : trace.reason ?? 'ERR'} · {trace.totalMs.toFixed(1)}ms
        </span>
      </header>

      <div className="fl-wf-list">
        {trace.hops.map((hop, idx) => {
          const qPct = Math.min(100, (hop.queuedMs / maxTotal) * 100);
          const sPct = Math.min(100 - qPct, (hop.serviceMs / maxTotal) * 100);
          return (
            <div key={`${hop.nodeId}-${idx}`} className="fl-wf-row">
              <span className="fl-wf-name">{nameOf(hop.nodeId)}</span>
              <div className="fl-wf-track" aria-hidden="true">
                <div
                  className="fl-wf-queue"
                  style={{ width: `${Math.max(qPct > 0 ? 1.5 : 0, qPct)}%` }}
                />
                <div
                  className="fl-wf-service"
                  style={{ width: `${Math.max(sPct > 0 ? 1.5 : 0, sPct)}%` }}
                />
              </div>
              <span className="fl-wf-nums fl-mono">
                <span style={{ color: 'var(--fl-warn)' }}>
                  {hop.queuedMs.toFixed(0)}
                </span>
                {' / '}
                <span style={{ color: 'var(--fl-cyan)' }}>
                  {hop.serviceMs.toFixed(0)}ms
                </span>
              </span>
            </div>
          );
        })}
      </div>

      <div className="fl-wf-legend fl-mono">
        <span><i className="fl-swatch is-warn" /> Queue wait (ms)</span>
        <span><i className="fl-swatch is-cyan" /> Service work (ms)</span>
      </div>
    </section>
  );
});
