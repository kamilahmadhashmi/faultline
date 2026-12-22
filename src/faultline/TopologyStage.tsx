import { memo, useCallback, useMemo, useRef, useState } from 'react';
import type { SimSnapshot, Topology } from '../sim/types';

export interface TopologyStageProps {
  topology: Topology;
  snapshot: SimSnapshot;
  selectedNodeId: string | null;
  onSelectNode: (id: string) => void;
  onToggleEdgeCut: (edgeId: string, isCut: boolean) => void;
  onMoveNode?: (id: string, x: number, y: number) => void;
  onConnectEdge?: (fromId: string, toId: string) => void;
}

const NODE_W = 164;
const NODE_H = 82;
const SNAP = 16;

function edgeColor(
  state: string | undefined,
  errRate: number,
  util: number,
): string {
  if (state === 'cut' || state === 'blocked') return 'var(--fl-bad)';
  if (state === 'standby') return 'var(--fl-line-strong)';
  if (errRate >= 0.05) return 'var(--fl-bad)';
  if (errRate >= 0.005 || util >= 0.8) return 'var(--fl-warn)';
  return 'var(--fl-ok)';
}

function nodeAccent(
  isFaulted: boolean,
  errRate: number,
  util: number,
): string {
  if (isFaulted || errRate >= 0.05) return 'var(--fl-bad)';
  if (errRate >= 0.005 || util >= 0.78) return 'var(--fl-warn)';
  if (util > 0.01) return 'var(--fl-ok)';
  return 'var(--fl-line-strong)';
}

function snap(v: number): number {
  return Math.round(v / SNAP) * SNAP;
}

/**
 * Interactive seismic topology canvas with:
 * - Freehand drag-to-reposition (16px snap grid + live alignment crosshair)
 * - Pan & zoom (scroll wheel + drag empty canvas + Fit-to-View)
 * - Wire mode (click source -> click target to connect new edges)
 * - Animated Bezier packet pulses scaled to live `edgeFlow`
 * - Hover focus spotlight + pulsing crimson fault ripples
 */
export const TopologyStage = memo(function TopologyStage({
  topology,
  snapshot,
  selectedNodeId,
  onSelectNode,
  onToggleEdgeCut,
  onMoveNode,
  onConnectEdge,
}: TopologyStageProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [wireMode, setWireMode] = useState(false);
  const [wireSource, setWireSource] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    curX: number;
    curY: number;
  } | null>(null);
  const panRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const nodeMap = useMemo(
    () => new Map(topology.nodes.map((n) => [n.id, n])),
    [topology.nodes],
  );

  const bounds = useMemo(() => {
    if (topology.nodes.length === 0) {
      return { minX: 0, minY: 0, width: 900, height: 420 };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of topology.nodes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + NODE_W);
      maxY = Math.max(maxY, n.y + NODE_H);
    }
    const padX = 80;
    const padY = 72;
    return {
      minX: minX - padX,
      minY: minY - padY,
      width: Math.max(540, maxX - minX + padX * 2),
      height: Math.max(300, maxY - minY + padY * 2),
    };
  }, [topology.nodes]);

  const toSvgScale = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return 1;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return 1;
    const sx = (bounds.width / zoom) / rect.width;
    const sy = (bounds.height / zoom) / rect.height;
    return Math.max(sx, sy);
  }, [bounds.width, bounds.height, zoom]);

  const faultMap = useMemo(
    () => new Map(snapshot.activeFailures.map((f) => [f.nodeId, f])),
    [snapshot.activeFailures],
  );

  const connectedToHover = useMemo(() => {
    if (!hoveredId) return null;
    const set = new Set<string>([hoveredId]);
    for (const e of topology.edges) {
      if (e.from === hoveredId) set.add(e.to);
      if (e.to === hoveredId) set.add(e.from);
    }
    return set;
  }, [hoveredId, topology.edges]);

  const onNodePointerDown = useCallback(
    (e: React.PointerEvent, id: string) => {
      e.stopPropagation();
      if (wireMode) {
        if (!wireSource) {
          setWireSource(id);
        } else if (wireSource !== id) {
          onConnectEdge?.(wireSource, id);
          setWireSource(null);
          setWireMode(false);
        } else {
          setWireSource(null);
        }
        return;
      }
      onSelectNode(id);
      const n = nodeMap.get(id);
      if (!n || !onMoveNode) return;
      try {
        (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      } catch {
        // Synthesized or released pointers can throw NotFoundError.
      }
      setDragState({
        id,
        startX: e.clientX,
        startY: e.clientY,
        origX: n.x,
        origY: n.y,
        curX: n.x,
        curY: n.y,
      });
    },
    [wireMode, wireSource, onConnectEdge, onSelectNode, nodeMap, onMoveNode],
  );

  const onSvgPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (wireMode) {
        setWireSource(null);
        return;
      }
      panRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
    },
    [wireMode, pan.x, pan.y],
  );

  const onSvgPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const k = toSvgScale();
      if (dragState) {
        const curX = snap(dragState.origX + (e.clientX - dragState.startX) * k);
        const curY = snap(dragState.origY + (e.clientY - dragState.startY) * k);
        setDragState((d) => (d ? { ...d, curX, curY } : null));
        return;
      }
      if (panRef.current) {
        const p = panRef.current;
        setPan({
          x: p.origX - (e.clientX - p.startX) * k,
          y: p.origY - (e.clientY - p.startY) * k,
        });
      }
    },
    [dragState, toSvgScale],
  );

  const onSvgPointerUp = useCallback(() => {
    if (dragState && (dragState.curX !== dragState.origX || dragState.curY !== dragState.origY)) {
      onMoveNode?.(dragState.id, dragState.curX, dragState.curY);
    }
    setDragState(null);
    panRef.current = null;
  }, [dragState, onMoveNode]);

  const vw = bounds.width / zoom;
  const vh = bounds.height / zoom;
  const vx = bounds.minX + (bounds.width - vw) / 2 + pan.x;
  const vy = bounds.minY + (bounds.height - vh) / 2 + pan.y;

  const nodePos = (id: string) => {
    if (dragState && dragState.id === id) {
      return { x: dragState.curX, y: dragState.curY };
    }
    const n = nodeMap.get(id);
    return { x: n?.x ?? 0, y: n?.y ?? 0 };
  };

  return (
    <div className="fl-stage-wrap">
      <div className="fl-stage-legend fl-mono">
        <span className="fl-leg-item">
          <i className="fl-dot is-ok" /> NOMINAL
        </span>
        <span className="fl-leg-item">
          <i className="fl-dot is-warn" /> SATURATING
        </span>
        <span className="fl-leg-item">
          <i className="fl-dot is-bad" /> FRACTURE
        </span>
        <div
          className="fl-leg-hint"
          style={{ display: 'flex', gap: 4, pointerEvents: 'auto' }}
        >
          {onConnectEdge ? (
            <button
              type="button"
              className={`fl-chip fl-tactile${wireMode ? ' is-active' : ''}`}
              onClick={() => {
                setWireMode((w) => !w);
                setWireSource(null);
              }}
            >
              {wireMode ? (wireSource ? 'PICK TARGET' : 'PICK SOURCE') : 'WIRE'}
            </button>
          ) : null}
          <button
            type="button"
            className="fl-chip fl-tactile"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))}
          >
            -
          </button>
          <button
            type="button"
            className="fl-chip fl-tactile"
            aria-label="Fit view"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
          >
            FIT
          </button>
          <button
            type="button"
            className="fl-chip fl-tactile"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(2.4, z + 0.15))}
          >
            +
          </button>
        </div>
      </div>

      <svg
        ref={svgRef}
        className="fl-stage-svg"
        viewBox={`${vx} ${vy} ${vw} ${vh}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Interactive distributed system topology"
        style={{ cursor: wireMode ? 'crosshair' : dragState ? 'grabbing' : 'grab' }}
        onPointerDown={onSvgPointerDown}
        onPointerMove={onSvgPointerMove}
        onPointerUp={onSvgPointerUp}
        onPointerLeave={onSvgPointerUp}
        onWheel={(e) => {
          setZoom((z) =>
            Math.max(0.5, Math.min(2.4, z + (e.deltaY < 0 ? 0.1 : -0.1))),
          );
        }}
      >
        <defs>
          <pattern id="fl-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1" fill="#1e242f" />
          </pattern>
        </defs>

        <rect
          x={vx - 800}
          y={vy - 800}
          width={vw + 1600}
          height={vh + 1600}
          fill="url(#fl-grid)"
        />

        {/* Alignment snap guides while dragging */}
        {dragState ? (
          <g stroke="#38bdf8" strokeOpacity="0.35" strokeDasharray="4 4" strokeWidth="1">
            <line x1={dragState.curX + NODE_W / 2} y1={vy - 400} x2={dragState.curX + NODE_W / 2} y2={vy + vh + 400} />
            <line x1={vx - 400} y1={dragState.curY + NODE_H / 2} x2={vx + vw + 400} y2={dragState.curY + NODE_H / 2} />
          </g>
        ) : null}

        {/* Edges */}
        {topology.edges.map((edge) => {
          const src = nodePos(edge.from);
          const dst = nodePos(edge.to);
          const x1 = src.x + NODE_W;
          const y1 = src.y + NODE_H / 2;
          const x2 = dst.x;
          const y2 = dst.y + NODE_H / 2;
          const dx = Math.max(48, Math.abs(x2 - x1) * 0.45);
          const pathD = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2;

          const flow = snapshot.edgeFlow[edge.id] ?? 0;
          const state = snapshot.edgeState[edge.id];
          const isCut = state === 'cut';
          const dstStats = snapshot.nodes[edge.to];
          const stroke = edgeColor(
            state,
            dstStats?.errorRate ?? 0,
            dstStats?.utilization ?? 0,
          );
          const dimmed =
            hoveredId !== null && edge.from !== hoveredId && edge.to !== hoveredId;
          const speed = Math.max(0.45, Math.min(2.6, 1.8 - flow / 180));

          return (
            <g
              key={edge.id}
              style={{
                opacity: dimmed ? 0.2 : 1,
                transition: 'opacity 160ms ease',
              }}
            >
              <path
                d={pathD}
                fill="none"
                stroke={stroke}
                strokeOpacity={isCut ? 0.85 : 0.35}
                strokeWidth={isCut ? 2 : 1.75}
                strokeDasharray={isCut ? '6 6' : undefined}
              />
              {!isCut && flow > 0.2 ? (
                <>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={1.6}
                    strokeDasharray="6 30"
                    style={{ animation: `fl-packet-flow ${speed}s linear infinite` }}
                  />
                  <circle r="3.4" fill={stroke}>
                    <animateMotion dur={`${speed}s`} repeatCount="indefinite" path={pathD} />
                  </circle>
                </>
              ) : null}

              <g
                transform={`translate(${midX}, ${midY})`}
                className="fl-edge-pill"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleEdgeCut(edge.id, isCut);
                }}
              >
                <rect
                  x="-28"
                  y="-11"
                  width="56"
                  height="22"
                  rx="11"
                  fill="#0c0e12"
                  stroke={isCut ? '#ff415c' : '#2a3140'}
                  strokeWidth="1"
                />
                <text
                  x="0"
                  y="3.5"
                  textAnchor="middle"
                  fontSize="9.5"
                  fontFamily="var(--fl-mono)"
                  fontWeight="600"
                  fill={isCut ? '#ff415c' : '#a6b0c3'}
                >
                  {isCut ? 'CUT' : `${Math.round(flow)}/s`}
                </text>
              </g>
            </g>
          );
        })}

        {/* Nodes */}
        {topology.nodes.map((node) => {
          const pos = nodePos(node.id);
          const stats = snapshot.nodes[node.id];
          const fault = faultMap.get(node.id);
          const util = Math.min(1, Math.max(0, stats?.utilization ?? 0));
          const errRate = stats?.errorRate ?? 0;
          const queued = stats?.queued ?? 0;
          const p99 = stats?.p99 ?? 0;
          const accent =
            wireSource === node.id
              ? 'var(--fl-cyan)'
              : nodeAccent(Boolean(fault), errRate, util);
          const selected = selectedNodeId === node.id || wireSource === node.id;
          const dimmed =
            connectedToHover !== null && !connectedToHover.has(node.id);
          const arcRadius = 11;
          const arcCirc = 2 * Math.PI * arcRadius;
          const arcDash = arcCirc * util;

          return (
            <g
              key={node.id}
              transform={`translate(${pos.x}, ${pos.y})`}
              className="fl-node"
              style={{
                opacity: dimmed ? 0.25 : 1,
                transition: dragState?.id === node.id ? 'none' : 'opacity 160ms ease',
                cursor: wireMode ? 'crosshair' : dragState?.id === node.id ? 'grabbing' : 'grab',
              }}
              onPointerDown={(e) => onNodePointerDown(e, node.id)}
              onMouseEnter={() => setHoveredId(node.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              {fault ? (
                <rect
                  x="-4"
                  y="-4"
                  width={NODE_W + 8}
                  height={NODE_H + 8}
                  rx="13"
                  fill="none"
                  stroke="#ff415c"
                  strokeWidth="1.5"
                  style={{
                    transformOrigin: `${NODE_W / 2}px ${NODE_H / 2}px`,
                    animation: 'fl-fault-ripple 1.6s ease-out infinite',
                  }}
                />
              ) : null}

              <rect
                width={NODE_W}
                height={NODE_H}
                rx="10"
                fill={selected ? '#171b23' : '#101319'}
                stroke={selected ? accent : fault ? '#ff415c' : '#262d3b'}
                strokeWidth={selected || fault ? 1.8 : 1.1}
              />

              <rect x="12" y="10" width="28" height="2.5" rx="1.5" fill={accent} />

              <text
                x="12"
                y="26"
                fontSize="9"
                fontFamily="var(--fl-mono)"
                fontWeight="600"
                letterSpacing="0.08em"
                fill="#7d879b"
              >
                {node.kind.toUpperCase()}
              </text>

              {fault ? (
                <g transform={`translate(${NODE_W - 56}, 12)`}>
                  <rect width="44" height="16" rx="4" fill="#ff415c22" stroke="#ff415c" strokeWidth="0.9" />
                  <text
                    x="22"
                    y="11"
                    textAnchor="middle"
                    fontSize="8.5"
                    fontFamily="var(--fl-mono)"
                    fontWeight="700"
                    fill="#ff415c"
                  >
                    {fault.kind.slice(0, 5).toUpperCase()}
                  </text>
                </g>
              ) : null}

              {!fault && node.kind !== 'client' ? (
                <g transform={`translate(${NODE_W - 24}, 28)`}>
                  <circle r={arcRadius} fill="none" stroke="#1f2532" strokeWidth="2.5" />
                  <circle
                    r={arcRadius}
                    fill="none"
                    stroke={accent}
                    strokeWidth="2.5"
                    strokeDasharray={`${arcDash} ${arcCirc}`}
                    strokeLinecap="round"
                    transform="rotate(-90)"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fontSize="7.5"
                    fontFamily="var(--fl-mono)"
                    fontWeight="600"
                    fill="#f3f5f8"
                  >
                    {`${Math.round(util * 100)}`}
                  </text>
                </g>
              ) : null}

              <text
                x="12"
                y="47"
                fontSize="12.5"
                fontFamily="var(--fl-display)"
                fontWeight="600"
                fill="#f3f5f8"
              >
                {node.label.length > 16 ? `${node.label.slice(0, 15)}…` : node.label}
              </text>

              <text x="12" y="68" fontSize="10" fontFamily="var(--fl-mono)" fill="#a6b0c3">
                {node.kind === 'client'
                  ? `${Math.round(node.config.rps ?? 0)} rps`
                  : `p99 ${Math.round(p99)}ms`}
              </text>
              <text
                x={NODE_W - 12}
                y="68"
                textAnchor="end"
                fontSize="10"
                fontFamily="var(--fl-mono)"
                fill={queued > 0 ? '#ffaa1d' : '#7d879b'}
              >
                {node.kind === 'client'
                  ? `${(errRate * 100).toFixed(1)}% err`
                  : `q:${queued}`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
});
