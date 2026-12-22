import { memo, useState } from 'react';
import {
  TRAFFIC_PATTERNS,
  type ActiveFailure,
  type FailureKind,
  type NodeConfig,
  type NodeKind,
  type SimEdge,
  type SimNode,
  type SimSnapshot,
  type TrafficPattern,
} from '../sim/types';

export interface ChaosDeckProps {
  node: SimNode | null;
  allNodes: readonly SimNode[];
  edges: readonly SimEdge[];
  snapshot: SimSnapshot;
  activeFault: ActiveFailure | undefined;
  onInjectFault: (nodeId: string, kind: FailureKind) => void;
  onClearFault: (nodeId: string) => void;
  onUpdateConfig: (nodeId: string, patch: Partial<NodeConfig>) => void;
  onToggleEdgeCut: (edgeId: string, isCut: boolean) => void;
  onToggleEdgeDup: (edgeId: string, isDup: boolean) => void;
  onToggleReplyCut: (edgeId: string, isCut: boolean) => void;
  onAddNode: (kind: NodeKind) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onConnectEdge: (fromId: string, toId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
}

const ADD_KINDS: readonly NodeKind[] = [
  'service',
  'cache',
  'db',
  'lb',
  'queue',
  'worker',
  'ratelimiter',
  'breaker',
  'cdn',
  'replica',
  'shard',
  'bulkhead',
  'client',
];

/**
 * Full Chaos Injection Deck, Edge Fault Controls, Traffic Shape Selector,
 * and Accessible Topology Authoring Inspector.
 */
export const ChaosDeck = memo(function ChaosDeck({
  node,
  allNodes,
  edges,
  snapshot,
  activeFault,
  onInjectFault,
  onClearFault,
  onUpdateConfig,
  onToggleEdgeCut,
  onToggleEdgeDup,
  onToggleReplyCut,
  onAddNode,
  onDuplicateNode,
  onDeleteNode,
  onConnectEdge,
  onDeleteEdge,
}: ChaosDeckProps) {
  const [newKind, setNewKind] = useState<NodeKind>('cache');
  const [connectTarget, setConnectTarget] = useState('');

  const outgoing = node ? edges.filter((e) => e.from === node.id) : [];
  const dupSet = new Set((snapshot.duplicating ?? []).map((d) => d.edgeId));
  const replyCutSet = new Set((snapshot.repliesCut ?? []).map((r) => r.edgeId));

  return (
    <aside
      className="fl-inspector"
      aria-label={node ? `Inspector for ${node.label}` : 'Chaos Deck'}
    >
      {/* Accessible Add Component Bar */}
      <div className="fl-section" style={{ borderBottom: '1px solid var(--fl-line)', paddingBottom: 12 }}>
        <span className="fl-eyebrow">AUTHOR COMPONENT</span>
        <div style={{ display: 'flex', gap: 6 }}>
          <select
            className="fl-btn"
            style={{ flex: 1 }}
            aria-label="New component type"
            value={newKind}
            onChange={(e) => setNewKind(e.target.value as NodeKind)}
          >
            {ADD_KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="fl-btn is-ok fl-tactile"
            onClick={() => onAddNode(newKind)}
          >
            + Add
          </button>
        </div>
      </div>

      {!node ? (
        <p className="fl-muted-p">
          Select any node on the stage to tune parameters, inject faults, or manage connections.
        </p>
      ) : (
        <>
          <div className="fl-insp-head">
            <div>
              <div className="fl-eyebrow">{node.kind.toUpperCase()}</div>
              <h3 className="fl-insp-title">{node.label}</h3>
            </div>
            {activeFault ? (
              <span className="fl-badge is-bad">{activeFault.kind.toUpperCase()}</span>
            ) : (
              <span className="fl-badge is-ok">ONLINE</span>
            )}
          </div>

          <div className="fl-btn-row" style={{ marginTop: 0 }}>
            <button
              type="button"
              className="fl-btn fl-tactile"
              onClick={() => onDuplicateNode(node.id)}
            >
              Duplicate
            </button>
            <button
              type="button"
              className="fl-btn is-bad fl-tactile"
              disabled={allNodes.length <= 1}
              onClick={() => onDeleteNode(node.id)}
            >
              Delete
            </button>
          </div>

          <div className="fl-kpi-grid fl-mono">
            <div className="fl-kpi">
              <span>UTIL</span>
              <strong>{snapshot.nodes[node.id] ? `${(snapshot.nodes[node.id]!.utilization * 100).toFixed(1)}%` : 'n/a'}</strong>
            </div>
            <div className="fl-kpi">
              <span>QUEUED</span>
              <strong style={{ color: (snapshot.nodes[node.id]?.queued ?? 0) > 0 ? 'var(--fl-warn)' : undefined }}>
                {snapshot.nodes[node.id]?.queued ?? 0}
              </strong>
            </div>
            <div className="fl-kpi">
              <span>P99</span>
              <strong>{snapshot.nodes[node.id] ? `${Math.round(snapshot.nodes[node.id]!.p99)}ms` : 'n/a'}</strong>
            </div>
            <div className="fl-kpi">
              <span>ERR</span>
              <strong style={{ color: (snapshot.nodes[node.id]?.errorRate ?? 0) >= 0.01 ? 'var(--fl-bad)' : undefined }}>
                {snapshot.nodes[node.id] ? `${(snapshot.nodes[node.id]!.errorRate * 100).toFixed(1)}%` : 'n/a'}
              </strong>
            </div>
          </div>

          {/* All Supported Fault Types */}
          <div className="fl-section">
            <span className="fl-eyebrow">INJECT FAULT (ALL KERNEL KINDS)</span>
            <div className="fl-fault-btns">
              <button type="button" className="fl-btn is-bad fl-tactile" onClick={() => onInjectFault(node.id, 'crash')}>
                Crash
              </button>
              <button type="button" className="fl-btn is-warn fl-tactile" onClick={() => onInjectFault(node.id, 'slow')}>
                Slow 4x
              </button>
              <button type="button" className="fl-btn is-warn fl-tactile" onClick={() => onInjectFault(node.id, 'errors')}>
                30% Err
              </button>
              <button type="button" className="fl-btn is-warn fl-tactile" onClick={() => onInjectFault(node.id, 'restart')}>
                Restart
              </button>
              <button type="button" className="fl-btn is-warn fl-tactile" onClick={() => onInjectFault(node.id, 'pause')}>
                GC Pause
              </button>
              <button type="button" className="fl-btn is-bad fl-tactile" onClick={() => onInjectFault(node.id, 'crash-instance')}>
                Drop 1 Inst
              </button>
              <button
                type="button"
                className="fl-btn is-ok fl-tactile"
                style={{ gridColumn: '1 / -1' }}
                disabled={!activeFault}
                onClick={() => onClearFault(node.id)}
              >
                Restore Component
              </button>
            </div>
          </div>

          {/* Traffic Shape & Parameter Tuning */}
          <div className="fl-section">
            <span className="fl-eyebrow">TUNING</span>
            {node.kind === 'client' ? (
              <>
                <label className="fl-slider-field">
                  <span className="fl-mono">
                    <span>Traffic shape</span>
                  </span>
                  <select
                    className="fl-btn"
                    value={node.config.traffic ?? 'steady'}
                    onChange={(e) =>
                      onUpdateConfig(node.id, {
                        traffic: e.target.value as TrafficPattern,
                      })
                    }
                  >
                    {TRAFFIC_PATTERNS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fl-slider-field">
                  <span className="fl-mono">
                    <span>Offered load (RPS)</span>
                    <strong>{Math.round(node.config.rps ?? 0)}</strong>
                  </span>
                  <input
                    type="range"
                    min={5}
                    max={600}
                    step={5}
                    value={node.config.rps ?? 50}
                    onChange={(e) =>
                      onUpdateConfig(node.id, { rps: Number(e.target.value) })
                    }
                  />
                </label>
              </>
            ) : (
              <>
                <label className="fl-slider-field">
                  <span className="fl-mono">
                    <span>Instances</span>
                    <strong>{node.config.instances ?? 1}</strong>
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={12}
                    step={1}
                    value={node.config.instances ?? 1}
                    onChange={(e) =>
                      onUpdateConfig(node.id, { instances: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="fl-slider-field">
                  <span className="fl-mono">
                    <span>Slots / instance</span>
                    <strong>{node.config.capacity}</strong>
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={64}
                    step={1}
                    value={node.config.capacity}
                    onChange={(e) =>
                      onUpdateConfig(node.id, { capacity: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="fl-slider-field">
                  <span className="fl-mono">
                    <span>Service time (ms)</span>
                    <strong>{node.config.serviceMs}</strong>
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={200}
                    step={1}
                    value={node.config.serviceMs}
                    onChange={(e) =>
                      onUpdateConfig(node.id, { serviceMs: Number(e.target.value) })
                    }
                  />
                </label>
              </>
            )}

            <label className="fl-slider-field">
              <span className="fl-mono">
                <span>Timeout (ms)</span>
                <strong>{node.config.timeoutMs}</strong>
              </span>
              <input
                type="range"
                min={0}
                max={3000}
                step={50}
                value={node.config.timeoutMs}
                onChange={(e) =>
                  onUpdateConfig(node.id, { timeoutMs: Number(e.target.value) })
                }
              />
            </label>
            <label className="fl-slider-field">
              <span className="fl-mono">
                <span>Retries</span>
                <strong>{node.config.retries}</strong>
              </span>
              <input
                type="range"
                min={0}
                max={5}
                step={1}
                value={node.config.retries}
                onChange={(e) =>
                  onUpdateConfig(node.id, { retries: Number(e.target.value) })
                }
              />
            </label>
          </div>

          {/* Outgoing Connections & Edge Faults */}
          <div className="fl-section">
            <span className="fl-eyebrow">CONNECTIONS ({outgoing.length})</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <select
                className="fl-btn"
                style={{ flex: 1 }}
                aria-label="Connect to node"
                value={connectTarget}
                onChange={(e) => setConnectTarget(e.target.value)}
              >
                <option value="">Wire to...</option>
                {allNodes
                  .filter((n) => n.id !== node.id)
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.label}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                className="fl-btn is-ok fl-tactile"
                disabled={!connectTarget}
                onClick={() => {
                  onConnectEdge(node.id, connectTarget);
                  setConnectTarget('');
                }}
              >
                Wire
              </button>
            </div>

            {outgoing.map((e) => {
              const target = allNodes.find((n) => n.id === e.to);
              const isCut = snapshot.edgeState[e.id] === 'cut';
              const isDup = dupSet.has(e.id);
              const isReplyCut = replyCutSet.has(e.id);
              return (
                <div
                  key={e.id}
                  className="fl-kpi"
                  style={{ gap: 6 }}
                >
                  <span className="fl-mono" style={{ color: 'var(--fl-ink)' }}>
                    {`-> ${target?.label ?? e.to}`}
                  </span>
                  <div className="fl-btn-row" style={{ marginTop: 0 }}>
                    <button
                      type="button"
                      className={`fl-btn ${isCut ? 'is-ok' : 'is-bad'}`}
                      onClick={() => onToggleEdgeCut(e.id, isCut)}
                    >
                      {isCut ? 'Restore' : 'Cut'}
                    </button>
                    <button
                      type="button"
                      className={`fl-btn ${isDup ? 'is-warn' : ''}`}
                      onClick={() => onToggleEdgeDup(e.id, isDup)}
                    >
                      {isDup ? 'Stop Dup' : 'Dup 25%'}
                    </button>
                    <button
                      type="button"
                      className={`fl-btn ${isReplyCut ? 'is-bad' : ''}`}
                      onClick={() => onToggleReplyCut(e.id, isReplyCut)}
                    >
                      {isReplyCut ? 'Fix Reply' : 'Cut Reply'}
                    </button>
                    <button
                      type="button"
                      className="fl-btn"
                      onClick={() => onDeleteEdge(e.id)}
                    >
                      Rm
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </aside>
  );
});
