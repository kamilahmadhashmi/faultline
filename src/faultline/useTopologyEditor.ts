import { useCallback, useState } from 'react';
import { defaultConfig } from '../sim/presets';
import type { NodeKind, Topology } from '../sim/types';

export function cloneTopology(t: Topology): Topology {
  return {
    ...t,
    nodes: t.nodes.map((n) => ({ ...n, config: { ...n.config } })),
    edges: t.edges.map((e) => ({ ...e })),
    faults: t.faults?.map((f) => ({ ...f })),
  };
}

export function autoLayoutTopology(t: Topology): Topology {
  const depth = new Map<string, number>();
  const clients = t.nodes.filter((n) => n.kind === 'client');
  const queue =
    clients.length > 0 ? clients.map((n) => n.id) : [t.nodes[0]?.id ?? ''];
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
    return { ...n, x: 80 + d * 240, y: 80 + row * 128 };
  });

  return { ...t, nodes: nextNodes };
}

/**
 * Clean state hook managing topology editing with bounded Undo/Redo history.
 */
export function useTopologyEditor(
  initial: Topology,
  onSyncEngine: (next: Topology) => void,
) {
  const [topology, setTopology] = useState<Topology>(() =>
    cloneTopology(initial),
  );
  const [undoStack, setUndoStack] = useState<Topology[]>([]);
  const [redoStack, setRedoStack] = useState<Topology[]>([]);

  const commit = useCallback(
    (mutator: (prev: Topology) => Topology) => {
      setTopology((prev) => {
        const next = mutator(cloneTopology(prev));
        setUndoStack((s) => [...s.slice(-24), cloneTopology(prev)]);
        setRedoStack([]);
        onSyncEngine(cloneTopology(next));
        return next;
      });
    },
    [onSyncEngine],
  );

  const resetTo = useCallback((next: Topology) => {
    setTopology(cloneTopology(next));
    setUndoStack([]);
    setRedoStack([]);
  }, []);

  const undo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const prev = stack[stack.length - 1]!;
      setRedoStack((r) => [...r, cloneTopology(topology)]);
      setTopology(prev);
      onSyncEngine(cloneTopology(prev));
      return stack.slice(0, -1);
    });
  }, [topology, onSyncEngine]);

  const redo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1]!;
      setUndoStack((u) => [...u, cloneTopology(topology)]);
      setTopology(next);
      onSyncEngine(cloneTopology(next));
      return stack.slice(0, -1);
    });
  }, [topology, onSyncEngine]);

  const addNode = useCallback(
    (kind: NodeKind): string => {
      const id = `${kind}-${Date.now().toString(36).slice(-4)}`;
      commit((t) => ({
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
      return id;
    },
    [commit],
  );

  const duplicateNode = useCallback(
    (nodeId: string): string | null => {
      const src = topology.nodes.find((n) => n.id === nodeId);
      if (!src) return null;
      const id = `${src.kind}-${Date.now().toString(36).slice(-4)}`;
      commit((t) => ({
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
      return id;
    },
    [topology.nodes, commit],
  );

  const deleteNode = useCallback(
    (nodeId: string) => {
      commit((t) => ({
        ...t,
        nodes: t.nodes.filter((n) => n.id !== nodeId),
        edges: t.edges.filter((e) => e.from !== nodeId && e.to !== nodeId),
      }));
    },
    [commit],
  );

  const moveNode = useCallback(
    (nodeId: string, x: number, y: number) => {
      commit((t) => ({
        ...t,
        nodes: t.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n)),
      }));
    },
    [commit],
  );

  const connectEdge = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      commit((t) => {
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
    [commit],
  );

  const deleteEdge = useCallback(
    (edgeId: string) => {
      commit((t) => ({
        ...t,
        edges: t.edges.filter((e) => e.id !== edgeId),
      }));
    },
    [commit],
  );

  const autoLayout = useCallback(() => {
    commit(autoLayoutTopology);
  }, [commit]);

  return {
    topology,
    setTopology,
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    commit,
    resetTo,
    undo,
    redo,
    addNode,
    duplicateNode,
    deleteNode,
    moveNode,
    connectEdge,
    deleteEdge,
    autoLayout,
  };
}
