import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Engine } from '../sim/engine';
import { defaultConfig, PRESETS, type Preset } from '../sim/presets';
import type {
  FailureKind,
  FaultEvent,
  NodeConfig,
  NodeKind,
  SimSnapshot,
  Topology,
} from '../sim/types';
import { evaluateSlo, formatBurnRate, SLO_PRESETS } from '../sim/slo';
import type { DualExperimentResult } from '../sim/dualEngineDiff';
import { buildDesignFile, parseDesignFile } from '../designFile';
import {
  createEncryptedShareUrl,
  decodeEncryptedShareHash,
} from './shareLocal';
import type { Caption } from '../sim/incidents';
import {
  loadPassedChallenges,
  loadSavedExperiments,
  loadSeedHistory,
  markChallengePassed,
  pushSeedHistory,
  saveExperiments,
} from './storage';
import { FaultlineLogo } from './FaultlineLogo';
import { TopologyStage } from './TopologyStage';
import { TelemetryScope } from './TelemetryScope';
import { TraceWaterfall } from './TraceWaterfall';
import { ChaosDeck } from './ChaosDeck';
import { SloLedger } from './SloLedger';
import { DiffArena } from './DiffArena';
import { PlaybookLab } from './PlaybookLab';
import { AutoBreakLab } from './AutoBreakLab';
import { ChallengesIncidentsLab } from './ChallengesIncidentsLab';
import { CorrectnessLab } from './CorrectnessLab';
import { EconomicsLab } from './EconomicsLab';
import './tokens.css';
import './Faultline.css';

const SpatialStage3D = lazy(() => import('./SpatialStage3D'));

type ViewMode =
  | 'stage'
  | 'diff'
  | 'autobreak'
  | 'correctness'
  | 'challenges'
  | 'economics'
  | 'playbooks'
  | 'blueprints';

const DEFAULT_PRESET =
  PRESETS.find((p) => p.id === 'retry-storm') ?? PRESETS[0]!;

function cloneTopology(t: Topology): Topology {
  return {
    ...t,
    nodes: t.nodes.map((n) => ({ ...n, config: { ...n.config } })),
    edges: t.edges.map((e) => ({ ...e })),
    faults: t.faults?.map((f) => ({ ...f })),
  };
}

function autoLayoutTopology(t: Topology): Topology {
  const depth = new Map<string, number>();
  const clients = t.nodes.filter((n) => n.kind === 'client');
  const queue = clients.length > 0 ? clients.map((n) => n.id) : [t.nodes[0]?.id ?? ''];
  for (const id of queue) depth.set(id, 0);

  let idx = 0;
  while (idx < queue.length) {
    const cur = queue[idx++]!;
    const d = depth.get(cur) ?? 0;
    for (const e of t.edges) {
      if (e.from === cur && !depth.has(e.to)) {
        depth.set(e.to, d + 1);
        queue.push(e.to);
      }
    }
  }
  const cols = new Map<number, typeof t.nodes>();
  for (const n of t.nodes) {
    const d = depth.get(n.id) ?? 0;
    const list = cols.get(d) ?? [];
    list.push(n);
    cols.set(d, list);
  }
  const nextNodes = t.nodes.map((n) => {
    const d = depth.get(n.id) ?? 0;
    const list = cols.get(d) ?? [];
    const row = list.indexOf(n);
    return {
      ...n,
      x: 80 + d * 240,
      y: 80 + row * 128,
    };
  });
  return { ...t, nodes: nextNodes };
}

const SPEED_OPTIONS = [0.5, 1, 2, 4] as const;

export function FaultlineApp() {
  const [view, setView] = useState<ViewMode>('stage');
  const [spatial3d, setSpatial3d] = useState(false);
  const [title, setTitle] = useState(DEFAULT_PRESET.name);
  const [tagline, setTagline] = useState(DEFAULT_PRESET.tagline);
  const [presetId, setPresetId] = useState(DEFAULT_PRESET.id);
  const [topology, setTopology] = useState<Topology>(() =>
    cloneTopology(DEFAULT_PRESET.topology),
  );
  const [undoStack, setUndoStack] = useState<Topology[]>([]);
  const [redoStack, setRedoStack] = useState<Topology[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    () =>
      DEFAULT_PRESET.topology.nodes.find((n) => n.kind !== 'client')?.id ??
      DEFAULT_PRESET.topology.nodes[0]?.id ??
      null,
  );
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState<number>(1);
  const [loadScale, setLoadScale] = useState<number>(1);
  const [seed, setSeed] = useState<number>(() => loadSeedHistory()[0] ?? 4242);
  const [seedHistory, setSeedHistory] = useState<number[]>(() =>
    loadSeedHistory(),
  );
  const [sloPresetId, setSloPresetId] = useState<string>(SLO_PRESETS[0]!.id);
  const [experiments, setExperiments] = useState<DualExperimentResult[]>(() =>
    loadSavedExperiments(),
  );
  const [passedChallenges, setPassedChallenges] = useState<string[]>(() =>
    loadPassedChallenges(),
  );
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [ioStatus, setIoStatus] = useState('');
  const [incidentCaptions, setIncidentCaptions] = useState<readonly Caption[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const baseRpsRef = useRef<Map<string, number>>(
    new Map(
      DEFAULT_PRESET.topology.nodes
        .filter((n) => n.kind === 'client')
        .map((n) => [n.id, n.config.rps ?? 50]),
    ),
  );

  const [snapshot, setSnapshot] = useState<SimSnapshot>(() => {
    const tmp = new Engine(cloneTopology(DEFAULT_PRESET.topology), seed);
    const s = tmp.snapshot();
    return { ...s, history: s.history.slice(), activeFailures: s.activeFailures.slice() };
  });

  const lastTraceRef = useRef<{ timeMs: number; trace: SimSnapshot['trace'] }>({
    timeMs: -Infinity,
    trace: null,
  });

  const syncSnap = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const s = eng.snapshot();
    const prev = lastTraceRef.current;
    const simTime = s.system.timeMs;
    const elapsed = simTime - prev.timeMs;
    const isFirstOrReset = !s.trace || !prev.trace || simTime < prev.timeMs;
    const isLongerOrEqual =
      Boolean(s.trace && prev.trace) &&
      s.trace!.hops.length >= prev.trace!.hops.length;
    const isFaultTransition = Boolean(s.trace && !s.trace.ok);
    const shouldUpdateTrace =
      isFirstOrReset ||
      ((isLongerOrEqual || isFaultTransition) && elapsed >= 1000) ||
      elapsed >= 4000;
    const stableTrace = shouldUpdateTrace ? s.trace : prev.trace;
    if (shouldUpdateTrace) {
      lastTraceRef.current = { timeMs: simTime, trace: s.trace };
    }
    setSnapshot({
      ...s,
      trace: stableTrace,
      history: s.history.slice(),
      activeFailures: s.activeFailures.slice(),
    });
  }, []);

  const runningRef = useRef(running);
  const speedRef = useRef(speed);
  useEffect(() => {
    runningRef.current = running;
  }, [running]);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    if (engineRef.current === null) {
      engineRef.current = new Engine(cloneTopology(DEFAULT_PRESET.topology), seed);
    }
    let rafId = 0;
    let lastTs = performance.now();
    let lastSnapTs = lastTs;

    const tick = (now: number) => {
      const dt = Math.min(80, Math.max(0, now - lastTs));
      lastTs = now;
      if (runningRef.current && engineRef.current) {
        engineRef.current.advance(dt * speedRef.current);
      }
      if (now - lastSnapTs >= 100 && engineRef.current) {
        lastSnapTs = now;
        syncSnap();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [seed, syncSnap]);

  const applyTopology = useCallback(
    (next: Topology, nextTitle: string, nextTagline: string, nextPresetId = 'custom') => {
      const cloned = cloneTopology(next);
      baseRpsRef.current = new Map(
        cloned.nodes
          .filter((n) => n.kind === 'client')
          .map((n) => [n.id, n.config.rps ?? 50]),
      );
      engineRef.current = new Engine(cloneTopology(cloned), seed);
      setTopology(cloned);
      setTitle(nextTitle);
      setTagline(nextTagline);
      setPresetId(nextPresetId);
      setLoadScale(1);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedNodeId(
        cloned.nodes.find((n) => n.kind !== 'client')?.id ??
          cloned.nodes[0]?.id ??
          null,
      );
      syncSnap();
      setRunning(true);
      setView('stage');
      setCmdOpen(false);
    },
    [seed, syncSnap],
  );

  const commitTopologyEdit = useCallback(
    (mutator: (prev: Topology) => Topology) => {
      setTopology((prev) => {
        const next = mutator(cloneTopology(prev));
        setUndoStack((s) => [...s.slice(-24), cloneTopology(prev)]);
        setRedoStack([]);
        engineRef.current!.setTopology(cloneTopology(next));
        return next;
      });
      syncSnap();
    },
    [syncSnap],
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const prev = stack[stack.length - 1]!;
      setRedoStack((r) => [...r, cloneTopology(topology)]);
      setTopology(prev);
      engineRef.current!.setTopology(cloneTopology(prev));
      syncSnap();
      return stack.slice(0, -1);
    });
  }, [topology, syncSnap]);

  const handleRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1]!;
      setUndoStack((u) => [...u, cloneTopology(topology)]);
      setTopology(next);
      engineRef.current!.setTopology(cloneTopology(next));
      syncSnap();
      return stack.slice(0, -1);
    });
  }, [topology, syncSnap]);

  const loadPreset = useCallback(
    (next: Preset) => {
      setIncidentCaptions([]);
      applyTopology(next.topology, next.name, next.tagline, next.id);
    },
    [applyTopology],
  );

  const applySeed = useCallback(
    (nextSeed: number) => {
      const clean = Math.max(1, Math.floor(Math.abs(nextSeed) || 4242));
      setSeed(clean);
      setSeedHistory(pushSeedHistory(clean));
      engineRef.current = new Engine(cloneTopology(topology), clean);
      syncSnap();
    },
    [topology, syncSnap],
  );

  const handleLoadScale = useCallback(
    (scale: number) => {
      setLoadScale(scale);
      setTopology((prev) => {
        const nextNodes = prev.nodes.map((n) => {
          if (n.kind !== 'client') return n;
          const base = baseRpsRef.current.get(n.id) ?? n.config.rps ?? 50;
          const scaled = Math.max(1, Math.round(base * scale));
          engineRef.current!.updateNodeConfig(n.id, { rps: scaled });
          return { ...n, config: { ...n.config, rps: scaled } };
        });
        return { ...prev, nodes: nextNodes };
      });
    },
    [],
  );

  const handleInjectFault = useCallback(
    (nodeId: string, kind: FailureKind) => {
      if (engineRef.current === null) {
        engineRef.current = new Engine(cloneTopology(topology), seed);
      }
      const opts =
        kind === 'slow'
          ? { factor: 4 }
          : kind === 'errors'
            ? { rate: 0.3 }
            : kind === 'restart'
              ? { downMs: 3000 }
              : kind === 'pause'
                ? { pauseMs: 1500 }
                : {};
      engineRef.current.injectFailure(nodeId, kind, opts);
      syncSnap();
    },
    [seed, topology, syncSnap],
  );

  const handleClearFault = useCallback(
    (nodeId: string) => {
      engineRef.current!.clearFailure(nodeId);
      syncSnap();
    },
    [syncSnap],
  );

  const handleToggleEdgeCut = useCallback(
    (edgeId: string, isCut: boolean) => {
      if (isCut) engineRef.current!.restoreEdge(edgeId);
      else engineRef.current!.cutEdge(edgeId);
      syncSnap();
    },
    [syncSnap],
  );

  const handleToggleEdgeDup = useCallback(
    (edgeId: string, isDup: boolean) => {
      if (isDup) engineRef.current!.undupEdge(edgeId);
      else engineRef.current!.duplicateEdge(edgeId, 0.25);
      syncSnap();
    },
    [syncSnap],
  );

  const handleToggleReplyCut = useCallback(
    (edgeId: string, isCut: boolean) => {
      if (isCut) engineRef.current!.restoreReplies(edgeId);
      else engineRef.current!.cutReplies(edgeId);
      syncSnap();
    },
    [syncSnap],
  );

  const handleUpdateConfig = useCallback(
    (nodeId: string, patch: Partial<NodeConfig>) => {
      engineRef.current!.updateNodeConfig(nodeId, patch);
      if (patch.rps !== undefined) {
        baseRpsRef.current.set(nodeId, patch.rps / Math.max(0.1, loadScale));
      }
      setTopology((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === nodeId ? { ...n, config: { ...n.config, ...patch } } : n,
        ),
      }));
    },
    [loadScale],
  );

  const handleAddNode = useCallback(
    (kind: NodeKind) => {
      const id = `${kind}-${Date.now().toString(36).slice(-4)}`;
      commitTopologyEdit((t) => ({
        ...t,
        nodes: [
          ...t.nodes,
          {
            id,
            kind,
            label: `${kind.toUpperCase()} ${t.nodes.length + 1}`,
            x: 160 + (t.nodes.length % 4) * 180,
            y: 260,
            config: defaultConfig(kind),
          },
        ],
      }));
      setSelectedNodeId(id);
    },
    [commitTopologyEdit],
  );

  const handleDuplicateNode = useCallback(
    (nodeId: string) => {
      const src = topology.nodes.find((n) => n.id === nodeId);
      if (!src) return;
      const id = `${src.kind}-${Date.now().toString(36).slice(-4)}`;
      commitTopologyEdit((t) => ({
        ...t,
        nodes: [
          ...t.nodes,
          {
            ...src,
            id,
            label: `${src.label} Copy`,
            x: src.x + 40,
            y: src.y + 96,
            config: { ...src.config },
          },
        ],
      }));
      setSelectedNodeId(id);
    },
    [topology.nodes, commitTopologyEdit],
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      commitTopologyEdit((t) => ({
        ...t,
        nodes: t.nodes.filter((n) => n.id !== nodeId),
        edges: t.edges.filter((e) => e.from !== nodeId && e.to !== nodeId),
      }));
      setSelectedNodeId(null);
    },
    [commitTopologyEdit],
  );

  const handleConnectEdge = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      commitTopologyEdit((t) => {
        if (t.edges.some((e) => e.from === fromId && e.to === toId)) return t;
        return {
          ...t,
          edges: [
            ...t.edges,
            { id: `${fromId}->${toId}`, from: fromId, to: toId, weight: 1 },
          ],
        };
      });
    },
    [commitTopologyEdit],
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      commitTopologyEdit((t) => ({
        ...t,
        edges: t.edges.filter((e) => e.id !== edgeId),
      }));
    },
    [commitTopologyEdit],
  );

  // Load encrypted AES-GCM share link from URL hash on boot (never leaves browser).
  useEffect(() => {
    void decodeEncryptedShareHash(window.location.hash).then((shared) => {
      if (!shared) return;
      const cloned = cloneTopology(shared.topology);
      engineRef.current = new Engine(cloneTopology(cloned), shared.seed);
      setSeed(shared.seed);
      setTopology(cloned);
      setTitle(shared.name);
      setTagline('Loaded from encrypted local share link');
      setPresetId('shared');
      syncSnap();
      setIoStatus('Loaded encrypted link.');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleMoveNode = useCallback(
    (nodeId: string, x: number, y: number) => {
      commitTopologyEdit((t) => ({
        ...t,
        nodes: t.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n)),
      }));
    },
    [commitTopologyEdit],
  );

  const handleShareLink = useCallback(async () => {
    try {
      const url = await createEncryptedShareUrl({
        v: 1,
        name: title,
        seed,
        topology,
      });
      await navigator.clipboard.writeText(url);
      setIoStatus('Encrypted link copied.');
    } catch {
      setIoStatus('Clipboard unavailable.');
    }
  }, [title, seed, topology]);

  const handleExportDesign = useCallback(() => {
    const text = buildDesignFile(topology, title);
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.faultline.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setIoStatus('Exported .faultline.json');
  }, [topology, title]);

  const handleImportFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = parseDesignFile(text);
        if (!parsed.ok) {
          setIoStatus(`Import rejected: ${parsed.error}`);
          return;
        }
        applyTopology(
          parsed.topology,
          parsed.name ?? file.name.replace(/\.(breakscale|json)$/i, ''),
          'Imported architecture file',
        );
        setIoStatus('Imported cleanly.');
      } catch {
        setIoStatus('Could not read file.');
      }
    },
    [applyTopology],
  );

  const handleReplayFaults = useCallback(
    (faults: readonly FaultEvent[], label: string) => {
      applyTopology(
        { ...topology, faults: faults.map((f) => ({ ...f })) },
        label,
        'Replaying discovered breaking fault schedule',
      );
    },
    [topology, applyTopology],
  );

  const handleSaveExperiment = useCallback((res: DualExperimentResult) => {
    setExperiments((prev) => {
      const next = [res, ...prev].slice(0, 20);
      saveExperiments(next);
      return next;
    });
  }, []);

  const handleMarkPassed = useCallback((id: string) => {
    setPassedChallenges(markChallengePassed(id));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
        setCmdQuery('');
        return;
      }
      if (e.key === 'Escape' && cmdOpen) {
        setCmdOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '1') setView('stage');
      if (e.key === '2') setView('diff');
      if (e.key === '3') setView('autobreak');
      if (e.key === '4') setView('correctness');
      if (e.key === '5') setView('challenges');
      if (e.key === '6') setView('economics');
      if (e.key === '7') setView('playbooks');
      if (e.key === '8') setView('blueprints');
      if (e.key === ' ') {
        e.preventDefault();
        setRunning((r) => !r);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cmdOpen]);

  const nameOf = useMemo(() => {
    const m = new Map(topology.nodes.map((n) => [n.id, n.label]));
    return (id: string) => m.get(id) ?? id;
  }, [topology.nodes]);

  const selectedNode = useMemo(
    () => topology.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [topology.nodes, selectedNodeId],
  );

  const activeFault = useMemo(
    () => snapshot.activeFailures.find((f) => f.nodeId === selectedNodeId),
    [snapshot.activeFailures, selectedNodeId],
  );

  const sloPreset = useMemo(
    () => SLO_PRESETS.find((p) => p.id === sloPresetId) ?? SLO_PRESETS[0]!,
    [sloPresetId],
  );

  const slo = useMemo(
    () => evaluateSlo(snapshot, snapshot.history, sloPreset),
    [snapshot, sloPreset],
  );

  const cmdMatches = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    return PRESETS.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q),
    );
  }, [cmdQuery]);

  return (
    <div className="fl-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept=".breakscale,.json,application/json"
        style={{ display: 'none' }}
        onChange={(e) => {
          void handleImportFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Top Telemetry Bar */}
      <header className="fl-topbar">
        <FaultlineLogo />

        <div className="fl-top-readouts" aria-label="Live system readouts">
          <div className="fl-top-metric">
            <span>P99</span>
            <strong
              style={{
                color:
                  snapshot.system.p99 > sloPreset.latencyTargetMs
                    ? 'var(--fl-warn)'
                    : 'var(--fl-ink)',
              }}
            >
              {snapshot.system.totalRequests > 0
                ? `${Math.round(snapshot.system.p99)}ms`
                : 'n/a'}
            </strong>
          </div>
          <div className="fl-top-metric">
            <span>GOODPUT</span>
            <strong style={{ color: 'var(--fl-ok)' }}>
              {`${snapshot.system.goodputRps.toFixed(1)}/s`}
            </strong>
          </div>
          <div className="fl-top-metric">
            <span>ERR</span>
            <strong
              style={{
                color:
                  snapshot.system.errorRate >= 0.05
                    ? 'var(--fl-bad)'
                    : snapshot.system.errorRate >= 0.005
                      ? 'var(--fl-warn)'
                      : 'var(--fl-ink)',
              }}
            >
              {`${(snapshot.system.errorRate * 100).toFixed(1)}%`}
            </strong>
          </div>
          <div className="fl-top-metric">
            <span>BURN</span>
            <strong>{slo.measured ? formatBurnRate(slo.burnRate) : 'n/a'}</strong>
          </div>
        </div>

        <div className="fl-transport">
          <button
            type="button"
            className={`fl-btn fl-tactile${running ? ' is-ok' : ' is-warn'}`}
            onClick={() => setRunning((r) => !r)}
          >
            {running ? 'Pause' : 'Resume'}
          </button>
          <select
            className="fl-btn"
            aria-label="Simulation speed"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          >
            {SPEED_OPTIONS.map((s) => (
              <option key={s} value={s}>{`${s}x`}</option>
            ))}
          </select>
          <button
            type="button"
            className="fl-btn fl-tactile"
            onClick={() => {
              engineRef.current!.reset();
              syncSnap();
            }}
          >
            Reset
          </button>
          <button
            type="button"
            className="fl-btn fl-tactile"
            onClick={() => {
              setCmdOpen(true);
              setCmdQuery('');
            }}
          >
            Ctrl+K
          </button>
        </div>
      </header>

      {/* Left Rail Navigation */}
      <nav className="fl-rail" aria-label="Primary views">
        <div className="fl-nav-group">
          {(
            [
              ['stage', 'Stage', '1'],
              ['diff', 'Chaos Diff', '2'],
              ['autobreak', 'Auto-Break', '3'],
              ['correctness', 'Correctness', '4'],
              ['challenges', 'Challenges', '5'],
              ['economics', 'Cloud Cost', '6'],
              ['playbooks', 'Playbooks', '7'],
              ['blueprints', 'Blueprints', '8'],
            ] as const
          ).map(([id, label, key]) => (
            <button
              key={id}
              type="button"
              className={`fl-nav-btn fl-tactile${view === id ? ' is-active' : ''}`}
              aria-current={view === id ? 'page' : undefined}
              onClick={() => setView(id)}
            >
              <span>{label}</span>
              <span className="fl-nav-key">{key}</span>
            </button>
          ))}
        </div>

        <div className="fl-rail-foot">
          <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginBottom: 6 }}>
            <input
              type="number"
              className="fl-btn"
              style={{ width: 72, padding: '2px 5px' }}
              aria-label="Simulation seed"
              value={seed}
              onChange={(e) => applySeed(Number(e.target.value))}
            />
            <button
              type="button"
              className="fl-btn"
              style={{ padding: '2px 6px' }}
              title="Randomize seed"
              onClick={() => applySeed(Math.floor(Math.random() * 99999) + 1)}
            >
              Rnd
            </button>
          </div>
          <div>{`HISTORY: ${seedHistory.slice(0, 3).join(', ')}`}</div>
          <div>{`T+${(snapshot.system.timeMs / 1000).toFixed(1)}s`}</div>
          <div style={{ marginTop: 6 }}>FAULTLINE · MIT</div>
        </div>
      </nav>

      {/* Main Workspace */}
      <main className="fl-main" key={view}>
        {view === 'stage' ? (
          <div className="fl-stage-grid">
            <section className="fl-hero-strip">
              <div className="fl-hero-copy">
                <h1 className="fl-hero-title">{title}</h1>
                <p className="fl-hero-sub">{tagline}</p>
              </div>

              <div className="fl-btn-row" style={{ marginTop: 0 }}>
                <button
                  type="button"
                  className="fl-btn fl-tactile"
                  disabled={undoStack.length === 0}
                  onClick={handleUndo}
                >
                  Undo
                </button>
                <button
                  type="button"
                  className="fl-btn fl-tactile"
                  disabled={redoStack.length === 0}
                  onClick={handleRedo}
                >
                  Redo
                </button>
                <button
                  type="button"
                  className="fl-btn fl-tactile"
                  onClick={() => commitTopologyEdit(autoLayoutTopology)}
                >
                  Auto-Layout
                </button>
                <button
                  type="button"
                  className={`fl-btn fl-tactile${spatial3d ? ' is-warn' : ''}`}
                  onClick={() => setSpatial3d((s) => !s)}
                >
                  {spatial3d ? '2D Stage' : '3D Spatial'}
                </button>
                <button
                  type="button"
                  className="fl-btn fl-tactile"
                  onClick={handleExportDesign}
                >
                  Export
                </button>
                <button
                  type="button"
                  className="fl-btn fl-tactile"
                  onClick={() => void handleShareLink()}
                >
                  Share
                </button>
                <button
                  type="button"
                  className="fl-btn fl-tactile"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Import
                </button>
                <label className="fl-load-control">
                  <span className="fl-eyebrow">LOAD</span>
                  <input
                    type="range"
                    min={0.2}
                    max={4}
                    step={0.1}
                    value={loadScale}
                    onChange={(e) => handleLoadScale(Number(e.target.value))}
                  />
                  <strong
                    className="fl-mono"
                    style={{
                      color: loadScale >= 2 ? 'var(--fl-warn)' : 'var(--fl-ink)',
                    }}
                  >
                    {`${loadScale.toFixed(1)}x`}
                  </strong>
                </label>
                {ioStatus ? (
                  <span className="fl-mono fl-notice">{ioStatus}</span>
                ) : null}
              </div>
            </section>

            {incidentCaptions.length > 0 ? (
              <div
                className="fl-panel"
                style={{
                  position: 'absolute',
                  bottom: 14,
                  left: 14,
                  right: 14,
                  maxWidth: 680,
                  zIndex: 8,
                  border: '1px solid var(--fl-warn)',
                }}
              >
                <span className="fl-eyebrow" style={{ color: 'var(--fl-warn)' }}>
                  {`OUTAGE TIMELINE · T+${(snapshot.system.timeMs / 1000).toFixed(1)}s`}
                </span>
                <p className="fl-bp-desc" style={{ color: 'var(--fl-ink)' }}>
                  {[...incidentCaptions]
                    .reverse()
                    .find((c) => c.atMs <= snapshot.system.timeMs)?.text ??
                    incidentCaptions[0]?.text}
                </p>
              </div>
            ) : null}

            {spatial3d ? (
              <Suspense
                fallback={
                  <div className="fl-stage-wrap" style={{ alignItems: 'center', justifyContent: 'center' }}>
                    <span className="fl-mono fl-muted">Loading WebGL 3D Renderer...</span>
                  </div>
                }
              >
                <SpatialStage3D topology={topology} snapshot={snapshot} />
              </Suspense>
            ) : (
              <TopologyStage
                topology={topology}
                snapshot={snapshot}
                selectedNodeId={selectedNodeId}
                onSelectNode={setSelectedNodeId}
                onToggleEdgeCut={handleToggleEdgeCut}
                onMoveNode={handleMoveNode}
                onConnectEdge={handleConnectEdge}
              />
            )}

            <ChaosDeck
              node={selectedNode}
              allNodes={topology.nodes}
              edges={topology.edges}
              snapshot={snapshot}
              activeFault={activeFault}
              onInjectFault={handleInjectFault}
              onClearFault={handleClearFault}
              onUpdateConfig={handleUpdateConfig}
              onToggleEdgeCut={handleToggleEdgeCut}
              onToggleEdgeDup={handleToggleEdgeDup}
              onToggleReplyCut={handleToggleReplyCut}
              onAddNode={handleAddNode}
              onDuplicateNode={handleDuplicateNode}
              onDeleteNode={handleDeleteNode}
              onConnectEdge={handleConnectEdge}
              onDeleteEdge={handleDeleteEdge}
            />

            <div className="fl-dock">
              <TelemetryScope
                history={snapshot.history}
                latencyTargetMs={sloPreset.latencyTargetMs}
              />
              <TraceWaterfall trace={snapshot.trace} nameOf={nameOf} />
              <SloLedger
                snapshot={snapshot}
                history={snapshot.history}
                nameOf={nameOf}
                presetId={sloPresetId}
                onChangePresetId={setSloPresetId}
                blueprintTitle={title}
              />
            </div>
          </div>
        ) : null}

        {view === 'diff' ? (
          <DiffArena
            topology={topology}
            blueprintTitle={title}
            preset={sloPreset}
            seed={seed}
            nameOf={nameOf}
            experiments={experiments}
            onSaveExperiment={handleSaveExperiment}
          />
        ) : null}

        {view === 'autobreak' ? (
          <AutoBreakLab
            topology={topology}
            blueprintName={title}
            onReplayFaults={handleReplayFaults}
          />
        ) : null}

        {view === 'correctness' ? (
          <CorrectnessLab
            topology={topology}
            blueprintName={title}
            seed={seed}
          />
        ) : null}

        {view === 'challenges' ? (
          <ChallengesIncidentsLab
            passedIds={passedChallenges}
            onLoadTopology={(topo, t, tag, captions) => {
              setIncidentCaptions(captions ?? []);
              applyTopology(topo, t, tag);
            }}
            onMarkPassed={handleMarkPassed}
          />
        ) : null}

        {view === 'economics' ? (
          <EconomicsLab topology={topology} blueprintName={title} />
        ) : null}

        {view === 'playbooks' ? (
          <PlaybookLab
            mode="playbooks"
            activePresetId={presetId}
            onLoadPreset={loadPreset}
          />
        ) : null}

        {view === 'blueprints' ? (
          <PlaybookLab
            mode="blueprints"
            activePresetId={presetId}
            onLoadPreset={loadPreset}
          />
        ) : null}
      </main>

      {cmdOpen ? (
        <div
          className="fl-cmd-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Quick blueprint launcher"
          onClick={() => setCmdOpen(false)}
        >
          <div className="fl-cmd-box" onClick={(e) => e.stopPropagation()}>
            <input
              type="search"
              autoFocus
              className="fl-cmd-input"
              placeholder="Jump to blueprint (e.g. Retry Storm, Stripe, Uber)..."
              value={cmdQuery}
              onChange={(e) => setCmdQuery(e.target.value)}
            />
            <div className="fl-cmd-list">
              {cmdMatches.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="fl-cmd-item"
                  onClick={() => loadPreset(p)}
                >
                  <span>{p.name}</span>
                  <span className="fl-mono fl-muted">
                    {`${p.topology.nodes.length}n`}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
