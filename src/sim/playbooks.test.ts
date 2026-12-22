import { describe, expect, it } from 'vitest';
import { FAILURE_PLAYBOOKS } from './playbooks';
import { PRESETS } from './presets';

describe('failure playbooks', () => {
  it('maps every playbook to an existing verified simulation preset', () => {
    const presetIds = new Set(PRESETS.map((p) => p.id));
    expect(FAILURE_PLAYBOOKS.length).toBeGreaterThanOrEqual(6);
    for (const pb of FAILURE_PLAYBOOKS) {
      expect(presetIds.has(pb.presetId), `missing preset ${pb.presetId}`).toBe(true);
      expect(pb.title.length).toBeGreaterThan(5);
      expect(pb.hypothesis).not.toContain('—');
      expect(pb.mechanism).not.toContain('—');
      expect(pb.experiment).not.toContain('—');
    }
  });
});
