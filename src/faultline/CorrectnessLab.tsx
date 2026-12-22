import { memo, useCallback, useState } from 'react';
import { Engine } from '../sim/engine';
import {
  checkAtMostOnce,
  checkLostAckedWrites,
  checkReadYourWrites,
  type AtMostOnceResult,
  type LostWritesResult,
  type ReadYourWritesResult,
} from '../sim/oplog';
import type { Topology } from '../sim/types';

export interface CorrectnessLabProps {
  topology: Topology;
  blueprintName: string;
  seed: number;
}

interface AuditSnapshot {
  seed: number;
  durationMs: number;
  totalOps: number;
  charges: AtMostOnceResult;
  lost: LostWritesResult;
  stale: ReadYourWritesResult;
}

/**
 * Correctness & Linearizability Inspector powered by `src/sim/oplog.ts`.
 * Runs an instrumented headless simulation recording every charge, buffer,
 * and read/write access to detect double charges, lost writes, and stale reads.
 */
export const CorrectnessLab = memo(function CorrectnessLab({
  topology,
  blueprintName,
  seed,
}: CorrectnessLabProps) {
  const [durationSec, setDurationSec] = useState(20);
  const [audit, setAudit] = useState<AuditSnapshot | null>(null);

  const runAudit = useCallback(() => {
    const cloned = structuredClone(topology);
    const engine = new Engine(cloned, seed);
    engine.startOpLog({ follow: 'none' });
    const durationMs = durationSec * 1000;
    for (let t = 0; t < durationMs; t += 100) {
      engine.advance(100);
    }
    const log = engine.readOpLog();
    if (!log) return;

    setAudit({
      seed,
      durationMs,
      totalOps: log.invokeMs.length,
      charges: checkAtMostOnce(log, 0, durationMs),
      lost: checkLostAckedWrites(log, 0, durationMs),
      stale: checkReadYourWrites(log, 0, durationMs),
    });
  }, [topology, seed, durationSec]);

  return (
    <div className="fl-subview">
      <header className="fl-subview-head">
        <div>
          <span className="fl-eyebrow">CORRECTNESS & LINEARIZABILITY · OPLOG.TS</span>
          <h2 className="fl-subview-title">Audit {blueprintName} for invariant violations</h2>
          <p className="fl-subview-desc">
            Records real operation histories using `engine.startOpLog()` and verifies at-most-once charging, acknowledged-write durability, and read-your-writes consistency.
          </p>
        </div>

        <div className="fl-btn-row" style={{ marginTop: 0 }}>
          <label className="fl-load-control">
            <span className="fl-eyebrow">WINDOW</span>
            <select
              className="fl-btn"
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
            >
              {[10, 20, 35, 60].map((s) => (
                <option key={s} value={s}>{`${s}s`}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="fl-btn is-warn fl-tactile"
            onClick={runAudit}
          >
            Run OpLog Audit
          </button>
        </div>
      </header>

      {!audit ? (
        <div className="fl-panel">
          <p className="fl-muted-p">
            Click <strong>Run OpLog Audit</strong> to execute an instrumented {durationSec}s run at seed #{seed} and inspect real consistency checks across every component.
          </p>
        </div>
      ) : (
        <div className="fl-card-grid">
          <article className={`fl-bp-card${audit.charges.violations.length > 0 ? '' : ' is-active'}`}>
            <div className="fl-bp-top">
              <span className="fl-eyebrow">AT-MOST-ONCE CHARGES</span>
              <span className={`fl-badge ${audit.charges.violations.length > 0 ? 'is-bad' : 'is-ok'}`}>
                {audit.charges.violations.length > 0
                  ? `${audit.charges.violations.length} DOUBLE`
                  : 'PASS'}
              </span>
            </div>
            <h3 className="fl-bp-title fl-mono">
              {`${audit.charges.violations.length} violations`}
            </h3>
            <p className="fl-bp-desc">
              Checked {audit.charges.checked} payment-tagged requests across {audit.totalOps} total operations (seed #{audit.seed}).
            </p>
          </article>

          <article className={`fl-bp-card${audit.lost.violations.length > 0 ? '' : ' is-active'}`}>
            <div className="fl-bp-top">
              <span className="fl-eyebrow">LOST ACKED WRITES</span>
              <span className={`fl-badge ${audit.lost.violations.length > 0 ? 'is-bad' : 'is-ok'}`}>
                {audit.lost.violations.length > 0
                  ? `${audit.lost.violations.length} LOST`
                  : 'PASS'}
              </span>
            </div>
            <h3 className="fl-bp-title fl-mono">
              {`${audit.lost.violations.length} lost writes`}
            </h3>
            <p className="fl-bp-desc">
              {`Checked ${audit.lost.checked} acknowledged writes (${audit.lost.pending} still buffered at window end).`}
            </p>
          </article>

          <article className={`fl-bp-card${audit.stale.violations.length > 0 ? '' : ' is-active'}`}>
            <div className="fl-bp-top">
              <span className="fl-eyebrow">READ-YOUR-WRITES</span>
              <span className={`fl-badge ${audit.stale.violations.length > 0 ? 'is-bad' : 'is-ok'}`}>
                {audit.stale.violations.length > 0
                  ? `${audit.stale.violations.length} STALE`
                  : 'PASS'}
              </span>
            </div>
            <h3 className="fl-bp-title fl-mono">
              {`${audit.stale.violations.length} stale reads`}
            </h3>
            <p className="fl-bp-desc">
              {`Checked ${audit.stale.checked} client read operations issued after confirmed writes.`}
            </p>
          </article>
        </div>
      )}
    </div>
  );
});
