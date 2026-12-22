// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TopologyStage } from './TopologyStage';
import { PRESETS } from '../sim/presets';
import type { FailureCounts, SimSnapshot } from '../sim/types';

function emptyFailures(): FailureCounts {
  return {
    timeout: 0,
    shed: 0,
    rejected: 0,
    error: 0,
    throttled: 0,
    deprioritized: 0,
    unauthorized: 0,
    'no-route': 0,
    'bulkhead-full': 0,
    'acquire-timeout': 0,
    'region-down': 0,
    'conn-refused': 0,
    crashed: 0,
    partitioned: 0,
    depth: 0,
  };
}

function makeSnap(): SimSnapshot {
  return {
    system: {
      timeMs: 5000,
      offeredRps: 50,
      goodputRps: 50,
      errorRate: 0,
      p50: 10,
      p95: 30,
      p99: 60,
      totalRequests: 250,
      totalFailed: 0,
    },
    nodes: {},
    history: [],
    edgeFlow: {},
    edgeState: {},
    failuresByReason: emptyFailures(),
    activeFailures: [],
    trace: null,
  };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe('TopologyStage authoring interactions', () => {
  it('supports WIRE mode connecting source node to target node', () => {
    const preset = PRESETS.find((p) => p.id === 'single-server')!;
    const onConnect = vi.fn();

    act(() => {
      root.render(
        <TopologyStage
          topology={preset.topology}
          snapshot={makeSnap()}
          selectedNodeId={null}
          onSelectNode={() => undefined}
          onToggleEdgeCut={() => undefined}
          onConnectEdge={onConnect}
        />,
      );
    });

    const wireBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'WIRE',
    ) as HTMLButtonElement;
    expect(wireBtn).toBeTruthy();

    act(() => {
      wireBtn.click();
    });
    expect(container.textContent).toContain('PICK SOURCE');

    const nodes = container.querySelectorAll('g.fl-node');
    expect(nodes.length).toBeGreaterThanOrEqual(2);

    act(() => {
      nodes[0]!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    });
    expect(container.textContent).toContain('PICK TARGET');

    act(() => {
      nodes[1]!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    });
    expect(onConnect).toHaveBeenCalledTimes(1);
    expect(onConnect).toHaveBeenCalledWith(
      preset.topology.nodes[0]!.id,
      preset.topology.nodes[1]!.id,
    );
  });

  it('invokes onMoveNode with snapped coordinates on drag sequence', () => {
    const preset = PRESETS.find((p) => p.id === 'single-server')!;
    const onMove = vi.fn();

    act(() => {
      root.render(
        <TopologyStage
          topology={preset.topology}
          snapshot={makeSnap()}
          selectedNodeId={null}
          onSelectNode={() => undefined}
          onToggleEdgeCut={() => undefined}
          onMoveNode={onMove}
        />,
      );
    });

    const svg = container.querySelector('svg.fl-stage-svg')!;
    const node = container.querySelectorAll('g.fl-node')[0]!;
    const orig = preset.topology.nodes[0]!;

    act(() => {
      node.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 }));
    });
    act(() => {
      svg.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 164, clientY: 148 }));
    });
    act(() => {
      svg.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 164, clientY: 148 }));
    });

    expect(onMove).toHaveBeenCalledTimes(1);
    const [id, x, y] = onMove.mock.calls[0]!;
    expect(id).toBe(orig.id);
    expect(x % 16).toBe(0);
    expect(y % 16).toBe(0);
  });
});
