// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SloPanel } from './SloPanel';
import type { FailureCounts, HistoryPoint, SimSnapshot } from '../sim/types';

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

function makeSnapshot(errorRate: number, totalRequests = 1000): SimSnapshot {
  const hasTraffic = totalRequests > 0;
  return {
    system: {
      timeMs: hasTraffic ? 12_000 : 0,
      offeredRps: hasTraffic ? 100 : 0,
      goodputRps: hasTraffic ? 100 * (1 - errorRate) : 0,
      errorRate,
      p50: hasTraffic ? 20 : 0,
      p95: hasTraffic ? 90 : 0,
      p99: hasTraffic ? 310 : 0,
      totalRequests,
      totalFailed: Math.round(totalRequests * errorRate),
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

describe('SloPanel', () => {
  it('displays waiting state and disables export before traffic arrives', () => {
    act(() => {
      root.render(
        <SloPanel
          snapshot={makeSnapshot(0, 0)}
          history={[]}
          nameOf={(id) => id}
        />,
      );
    });

    expect(container.textContent).toContain('waiting');
    const exportBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Export postmortem',
    );
    expect(exportBtn?.disabled).toBe(true);
  });

  it('recomputes burn rate dynamically when user switches SLO target', () => {
    const history: HistoryPoint[] = [
      {
        t: 1000,
        p50: 20,
        p95: 80,
        p99: 310,
        goodput: 99,
        offered: 100,
        errorRate: 0.01,
      },
    ];

    act(() => {
      root.render(
        <SloPanel
          snapshot={makeSnapshot(0.01, 1000)}
          history={history}
          nameOf={(id) => id}
        />,
      );
    });

    // At 99.9% target (0.1% budget), 1% error rate = 10.0x burn rate.
    expect(container.textContent).toContain('10.0x');

    const btn99 = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === '99.0%',
    );
    expect(btn99).toBeTruthy();

    act(() => {
      btn99?.click();
    });

    // Switch to 99.0% target (1% budget), 1% error rate = 1.0x burn rate.
    expect(container.textContent).toContain('1.0x');
    expect(container.textContent).toContain('within budget');
  });
});
