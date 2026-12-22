import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Goal } from '../sim/challenge';
import type { FaultEvent, Topology } from '../sim/types';
import {
  DEFAULT_OPTIONS,
  singlePoints,
  toSchedule,
  type SearchProgress,
  type SearchResult,
} from '../sim/breakit';
import type { BreakJob, FromWorker, ToWorker } from '../breakitJob';
import { pumpJob } from '../breakitJob';

export interface AutoBreakLabProps {
  topology: Topology;
  blueprintName: string;
  onReplayFaults: (faults: readonly FaultEvent[], label: string) => void;
}

const GOAL_OPTIONS: readonly { label: string; goal: Goal }[] = [
  { label: 'p99 <= 250ms', goal: { metric: 'p99', max: 250 } },
  { label: 'p99 <= 500ms', goal: { metric: 'p99', max: 500 } },
  { label: 'Errors <= 1%', goal: { metric: 'errorRate', max: 1 } },
  { label: 'Errors <= 5%', goal: { metric: 'errorRate', max: 5 } },
];

/**
 * Automated Fault Discovery Lab driven by `src/breakit.worker.ts`.
 * Searches for minimal architecture-breaking fault schedules off the main thread.
 */
export const AutoBreakLab = memo(function AutoBreakLab({
  topology,
  blueprintName,
  onReplayFaults,
}: AutoBreakLabProps) {
  const [goalIdx, setGoalIdx] = useState(0);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<SearchProgress | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [modeNote, setModeNote] = useState<'worker' | 'fallback' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const workerRef = useRef<Worker | null>(null);
  const fallbackStopRef = useRef<(() => void) | null>(null);
  const jobIdRef = useRef(0);

  const spofs = useMemo(() => singlePoints(topology), [topology]);

  const stopSearch = useCallback(() => {
    if (workerRef.current) {
      const msg: ToWorker = { type: 'stop' };
      workerRef.current.postMessage(msg);
      workerRef.current.terminate();
      workerRef.current = null;
    }
    if (fallbackStopRef.current) {
      fallbackStopRef.current();
      fallbackStopRef.current = null;
    }
    setRunning(false);
  }, []);

  useEffect(() => () => stopSearch(), [stopSearch]);

  const startSearch = useCallback(() => {
    stopSearch();
    setErrorMsg('');
    setResult(null);
    setProgress(null);
    setRunning(true);

    const id = ++jobIdRef.current;
    const goal = GOAL_OPTIONS[goalIdx]!.goal;
    const job: BreakJob = {
      kind: 'search',
      design: structuredClone(topology),
      goal,
      opts: { ...DEFAULT_OPTIONS, budget: 18, maxFaults: 2 },
      remembered: [],
    };

    try {
      const worker = new Worker(
        new URL('../breakit.worker.ts', import.meta.url),
        { type: 'module' },
      );
      workerRef.current = worker;
      setModeNote('worker');

      worker.onmessage = (ev: MessageEvent<FromWorker>) => {
        const msg = ev.data;
        if (msg.id !== id) return;
        if (msg.type === 'progress') {
          setProgress(msg.progress);
        } else if (msg.type === 'done') {
          if (msg.result.kind === 'search') {
            setResult(msg.result.result);
          }
          setRunning(false);
          worker.terminate();
          workerRef.current = null;
        }
      };

      worker.onerror = (err) => {
        setErrorMsg(`Worker error: ${err.message || 'using main-thread fallback'}`);
        worker.terminate();
        workerRef.current = null;
        setModeNote('fallback');
        const ctrl = pumpJob(
          job,
          12,
          (p) => setProgress(p),
          (r) => {
            if (r.kind === 'search') setResult(r.result);
            setRunning(false);
            fallbackStopRef.current = null;
          },
          (fn) => window.setTimeout(fn, 0),
        );
        fallbackStopRef.current = ctrl.stop;
      };

      const startMsg: ToWorker = { type: 'start', id, job };
      worker.postMessage(startMsg);
    } catch {
      setModeNote('fallback');
      const ctrl = pumpJob(
        job,
        12,
        (p) => setProgress(p),
        (r) => {
          if (r.kind === 'search') setResult(r.result);
          setRunning(false);
          fallbackStopRef.current = null;
        },
        (fn) => window.setTimeout(fn, 0),
      );
      fallbackStopRef.current = ctrl.stop;
    }
  }, [goalIdx, stopSearch, topology]);

  const pct =
    progress && progress.budget > 0
      ? Math.min(100, Math.round((progress.tried / progress.budget) * 100))
      : 0;

  return (
    <div className="fl-subview">
      <header className="fl-subview-head">
        <div>
          <span className="fl-eyebrow">AUTOMATED FAULT DISCOVERY · BREAKIT WORKER</span>
          <h2 className="fl-subview-title">Search for minimal breaks on {blueprintName}</h2>
          <p className="fl-subview-desc">
            Runs deterministic fault-schedule searches off the main thread via Web Worker to isolate the smallest fault set that violates your target SLO.
          </p>
        </div>

        <div className="fl-chip-row">
          {GOAL_OPTIONS.map((opt, idx) => (
            <button
              key={opt.label}
              type="button"
              className={`fl-chip fl-tactile${goalIdx === idx ? ' is-active' : ''}`}
              aria-pressed={goalIdx === idx}
              onClick={() => setGoalIdx(idx)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </header>

      {spofs.length > 0 ? (
        <div className="fl-panel">
          <span className="fl-eyebrow">STRUCTURAL SINGLE POINTS OF FAILURE ({spofs.length})</span>
          <div className="fl-chip-row" style={{ marginTop: 8 }}>
            {spofs.map((spof, idx) => (
              <span key={idx} className="fl-badge is-bad">
                {`${spof.type}: ${spof.id}`}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="fl-btn-row" style={{ marginTop: 0 }}>
        <button
          type="button"
          className="fl-btn is-warn fl-tactile"
          disabled={running}
          onClick={startSearch}
        >
          {running ? 'Searching...' : 'Run Fault Search'}
        </button>
        <button
          type="button"
          className="fl-btn is-bad fl-tactile"
          disabled={!running}
          onClick={stopSearch}
        >
          Cancel
        </button>
        {modeNote ? (
          <span className="fl-mono fl-muted">
            {modeNote === 'worker' ? 'THREAD: DEDICATED WORKER' : 'THREAD: MAIN FALLBACK'}
          </span>
        ) : null}
      </div>

      {errorMsg ? (
        <p className="fl-bp-desc" style={{ color: 'var(--fl-warn)' }}>
          {errorMsg}
        </p>
      ) : null}

      {progress ? (
        <div className="fl-panel">
          <div className="fl-scope-head">
            <span className="fl-eyebrow">{`SEARCH PROGRESS (${progress.phase.toUpperCase()})`}</span>
            <span className="fl-mono fl-scope-val">
              {`${progress.tried} / ${progress.budget} schedules (${pct}%)`}
            </span>
          </div>
          <div className="fl-burn-track">
            <div
              className="fl-burn-fill"
              style={{ width: `${pct}%`, background: 'var(--fl-warn)' }}
            />
          </div>
        </div>
      ) : null}

      {result ? (
        <div className="fl-diff-results">
          {result.status === 'alreadyBroken' ? (
            <div className="fl-verdict-banner is-regressed">
              <span>
                Design already misses the selected goal with zero faults injected.
              </span>
              <strong className="fl-mono">ALREADY BROKEN</strong>
            </div>
          ) : result.status === 'broke' ? (
            <>
              <div className="fl-verdict-banner is-regressed">
                <span>
                  {`Minimal breaking schedule discovered (${result.attacks.length} fault${result.attacks.length > 1 ? 's' : ''}) after ${result.tried} tried + ${result.shrinkTried} shrink checks.`}
                </span>
                <strong className="fl-mono">VULNERABLE</strong>
              </div>

              <article className="fl-bp-card" style={{ width: '100%' }}>
                <div className="fl-bp-top">
                  <span className="fl-eyebrow">MINIMAL REPRODUCIBLE SCHEDULE</span>
                  <span className="fl-badge is-bad">
                    {result.minimal ? 'MINIMAL' : 'FOUND'}
                  </span>
                </div>
                <pre className="fl-bp-desc fl-mono" style={{ whiteSpace: 'pre-wrap' }}>
                  {toSchedule(result.attacks)
                    .map((f) =>
                      'nodeId' in f
                        ? `${f.action} ${f.nodeId}${f.action === 'inject' ? ` (${f.kind})` : ''} @${(f.atMs / 1000).toFixed(1)}s`
                        : `${f.action} ${f.edgeId} @${(f.atMs / 1000).toFixed(1)}s`,
                    )
                    .join('\n')}
                </pre>
                <button
                  type="button"
                  className="fl-btn is-warn fl-tactile"
                  onClick={() =>
                    onReplayFaults(
                      toSchedule(result.attacks),
                      `${blueprintName} [Auto-Break Replay]`,
                    )
                  }
                >
                  Replay on Stage
                </button>
              </article>
            </>
          ) : (
            <div className="fl-verdict-banner is-improved">
              <span>
                {`Architecture held across ${result.tried} tested schedules (stopped by ${result.stoppedBy}).`}
              </span>
              <strong className="fl-mono">HELD</strong>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
});
