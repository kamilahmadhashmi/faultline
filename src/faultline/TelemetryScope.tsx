import { memo, useEffect, useRef } from 'react';
import type { HistoryPoint } from '../sim/types';

export interface TelemetryScopeProps {
  history: readonly HistoryPoint[];
  latencyTargetMs: number;
  height?: number;
}

/**
 * Dual-trace real-time HTML5 Canvas oscilloscope.
 * Left plot: p50 / p95 / p99 latency with SLO target horizon.
 * Right plot: Offered load vs Goodput area curve.
 */
export const TelemetryScope = memo(function TelemetryScope({
  history,
  latencyTargetMs,
  height = 148,
}: TelemetryScopeProps) {
  const latRef = useRef<HTMLCanvasElement | null>(null);
  const tputRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const drawLatency = () => {
      const canvas = latRef.current;
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(dpr, dpr);

      const W = rect.width;
      const H = height;
      const padL = 38;
      const padR = 10;
      const padT = 12;
      const padB = 20;
      const pw = W - padL - padR;
      const ph = H - padT - padB;

      ctx.clearRect(0, 0, W, H);

      const pts = history.slice(-120);
      let maxV = Math.max(latencyTargetMs * 1.15, 60);
      for (const p of pts) {
        if (p.p99 > maxV) maxV = p.p99 * 1.1;
      }

      // Grid lines
      ctx.strokeStyle = '#1b202b';
      ctx.lineWidth = 1;
      ctx.fillStyle = '#7d879b';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      for (let i = 0; i <= 3; i++) {
        const y = padT + (ph * i) / 3;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(W - padR, y);
        ctx.stroke();
        const val = Math.round(maxV * (1 - i / 3));
        ctx.fillText(`${val}`, padL - 6, y + 3);
      }

      // SLO target horizon line
      const sloY = padT + ph * (1 - latencyTargetMs / maxV);
      if (sloY >= padT && sloY <= H - padB) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(255, 65, 92, 0.55)';
        ctx.beginPath();
        ctx.moveTo(padL, sloY);
        ctx.lineTo(W - padR, sloY);
        ctx.stroke();
        ctx.restore();
      }

      if (pts.length < 2) return;

      const plotSeries = (
        key: 'p50' | 'p95' | 'p99',
        color: string,
        width: number,
        fill?: string,
      ) => {
        ctx.beginPath();
        pts.forEach((p, idx) => {
          const x = padL + (idx / Math.max(1, pts.length - 1)) * pw;
          const y = padT + ph * (1 - Math.min(maxV, p[key]) / maxV);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();

        if (fill) {
          ctx.lineTo(padL + pw, padT + ph);
          ctx.lineTo(padL, padT + ph);
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
        }
      };

      plotSeries('p50', '#7d879b', 1.2);
      plotSeries('p95', '#38bdf8', 1.4);
      plotSeries('p99', '#ffaa1d', 2, 'rgba(255, 170, 29, 0.08)');
    };

    const drawThroughput = () => {
      const canvas = tputRef.current;
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(dpr, dpr);

      const W = rect.width;
      const H = height;
      const padL = 38;
      const padR = 10;
      const padT = 12;
      const padB = 20;
      const pw = W - padL - padR;
      const ph = H - padT - padB;

      ctx.clearRect(0, 0, W, H);

      const pts = history.slice(-120);
      let maxV = 60;
      for (const p of pts) {
        maxV = Math.max(maxV, p.offered * 1.15, p.goodput * 1.15);
      }

      ctx.strokeStyle = '#1b202b';
      ctx.lineWidth = 1;
      ctx.fillStyle = '#7d879b';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      for (let i = 0; i <= 3; i++) {
        const y = padT + (ph * i) / 3;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(W - padR, y);
        ctx.stroke();
        const val = Math.round(maxV * (1 - i / 3));
        ctx.fillText(`${val}`, padL - 6, y + 3);
      }

      if (pts.length < 2) return;

      // Goodput filled mint
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const x = padL + (idx / Math.max(1, pts.length - 1)) * pw;
        const y = padT + ph * (1 - Math.min(maxV, p.goodput) / maxV);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#22e3a1';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.lineTo(padL + pw, padT + ph);
      ctx.lineTo(padL, padT + ph);
      ctx.closePath();
      ctx.fillStyle = 'rgba(34, 227, 161, 0.1)';
      ctx.fill();

      // Offered dashed line
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const x = padL + (idx / Math.max(1, pts.length - 1)) * pw;
        const y = padT + ph * (1 - Math.min(maxV, p.offered) / maxV);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#a6b0c3';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    };

    drawLatency();
    drawThroughput();
  }, [history, latencyTargetMs, height]);

  const latest = history.length > 0 ? history[history.length - 1] : null;

  return (
    <div className="fl-scope-pair">
      <section className="fl-scope-card">
        <header className="fl-scope-head">
          <span className="fl-eyebrow">LATENCY (MS)</span>
          <span className="fl-mono fl-scope-val">
            <span style={{ color: 'var(--fl-warn)' }}>
              p99 {latest ? `${Math.round(latest.p99)}` : 'n/a'}
            </span>
            <span className="fl-sep">/</span>
            <span style={{ color: 'var(--fl-cyan)' }}>
              p95 {latest ? `${Math.round(latest.p95)}` : 'n/a'}
            </span>
          </span>
        </header>
        <canvas ref={latRef} style={{ width: '100%', height }} />
      </section>

      <section className="fl-scope-card">
        <header className="fl-scope-head">
          <span className="fl-eyebrow">THROUGHPUT (RPS)</span>
          <span className="fl-mono fl-scope-val">
            <span style={{ color: 'var(--fl-ok)' }}>
              {latest ? `${latest.goodput.toFixed(1)}` : 'n/a'}
            </span>
            <span className="fl-sep">/</span>
            <span style={{ color: 'var(--fl-ink-dim)' }}>
              {latest ? `${latest.offered.toFixed(1)}` : 'n/a'}
            </span>
          </span>
        </header>
        <canvas ref={tputRef} style={{ width: '100%', height }} />
      </section>
    </div>
  );
});
