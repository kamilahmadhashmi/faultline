// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { FaultlineApp } from './FaultlineApp';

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

function clickNav(label: string) {
  const btn = Array.from(container.querySelectorAll('nav button')).find((b) =>
    b.textContent?.includes(label),
  ) as HTMLButtonElement | undefined;
  expect(btn, `nav button "${label}"`).toBeTruthy();
  act(() => {
    btn?.click();
  });
}

describe('FaultlineApp', () => {
  it('renders FAULTLINE shell and navigates across all 8 engineering views', () => {
    act(() => {
      root.render(<FaultlineApp />);
    });

    expect(container.textContent).toContain('FAULTLINE');
    expect(container.textContent).toContain('Retry storm');
    expect(container.textContent).toContain('AUTHOR COMPONENT');
    expect(container.textContent).toContain('SLO BURN RATE');

    clickNav('Chaos Diff');
    expect(container.textContent).toContain('Same-seed A/B replay arena');

    clickNav('Auto-Break');
    expect(container.textContent).toContain('AUTOMATED FAULT DISCOVERY');

    clickNav('Correctness');
    expect(container.textContent).toContain('CORRECTNESS & LINEARIZABILITY');

    clickNav('Challenges');
    expect(container.textContent).toContain('CHALLENGES (19)');

    clickNav('Cloud Cost');
    expect(container.textContent).toContain('CLOUD ECONOMICS');

    clickNav('Playbooks');
    expect(container.textContent).toContain('Hypothesis-driven chaos experiments');

    clickNav('Blueprints');
    expect(container.textContent).toContain('SYSTEM BLUEPRINTS (24)');
  });

  it('injects a Slow 4x fault, enables Restore Component, and clears it cleanly', () => {
    act(() => {
      root.render(<FaultlineApp />);
    });

    const slowBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Slow 4x',
    ) as HTMLButtonElement | undefined;
    const restoreBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Restore Component',
    ) as HTMLButtonElement | undefined;

    expect(restoreBtn?.disabled).toBe(true);

    act(() => {
      slowBtn?.click();
    });

    expect(container.textContent).toContain('SLOW');
    expect(restoreBtn?.disabled).toBe(false);

    act(() => {
      restoreBtn?.click();
    });

    expect(restoreBtn?.disabled).toBe(true);
    expect(container.textContent).toContain('ONLINE');
  });
});
