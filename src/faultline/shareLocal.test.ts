import { describe, expect, it } from 'vitest';
import {
  createEncryptedShareUrl,
  decodeEncryptedShareHash,
} from './shareLocal';
import { PRESETS } from '../sim/presets';

describe('shareLocal AES-GCM encrypted links', () => {
  it('round-trips a topology payload and rejects tampered hashes', async () => {
    const preset = PRESETS[0]!;
    const prevWin = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      location: { origin: 'http://127.0.0.1:5173', pathname: '/' },
    };

    try {
      const url = await createEncryptedShareUrl({
        v: 1,
        name: preset.name,
        seed: 9001,
        topology: preset.topology,
      });
      const hash = url.slice(url.indexOf('#'));
      expect(hash.startsWith('#fl=')).toBe(true);

      const decoded = await decodeEncryptedShareHash(hash);
      expect(decoded).not.toBeNull();
      expect(decoded?.name).toBe(preset.name);
      expect(decoded?.seed).toBe(9001);
      expect(decoded?.topology.nodes.length).toBe(preset.topology.nodes.length);

      // Tamper with ciphertext -> GCM authentication tag must reject.
      const tampered = `${hash.slice(0, -4)}XXXX`;
      expect(await decodeEncryptedShareHash(tampered)).toBeNull();
      expect(await decodeEncryptedShareHash('#invalid')).toBeNull();
    } finally {
      (globalThis as { window?: unknown }).window = prevWin;
    }
  });

  it('rejects decrypted payloads that fail topology schema validation', async () => {
    const prevWin = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      location: { origin: 'http://127.0.0.1:5173', pathname: '/' },
    };

    try {
      const badTopology = {
        nodes: [],
        edges: [{ id: 'dangling', from: 'missing-a', to: 'missing-b' }],
      } as unknown as Parameters<typeof createEncryptedShareUrl>[0]['topology'];

      const url = await createEncryptedShareUrl({
        v: 1,
        name: 'Malformed',
        seed: 1,
        topology: badTopology,
      });
      const hash = url.slice(url.indexOf('#'));
      expect(await decodeEncryptedShareHash(hash)).toBeNull();
    } finally {
      (globalThis as { window?: unknown }).window = prevWin;
    }
  });
});
