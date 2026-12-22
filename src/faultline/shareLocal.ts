/**
 * Zero-server AES-GCM encrypted share-link encoder/decoder using Web Crypto.
 *
 * The ciphertext and IV sit in the URL hash fragment (`#fl=...`), and the
 * symmetric key sits beside them after a dot — never sent in HTTP requests
 * to any origin. Fully local, zero paid services, zero external backends.
 */

import type { Topology } from '../sim/types';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]!);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export interface SharedPayload {
  readonly v: 1;
  readonly name: string;
  readonly seed: number;
  readonly topology: Topology;
}

export async function createEncryptedShareUrl(
  payload: SharedPayload,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 128 },
    true,
    ['encrypt', 'decrypt'],
  );
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded),
  );
  const rawKey = new Uint8Array(await crypto.subtle.exportKey('raw', key));
  const hash = `#fl=${toBase64Url(iv)}.${toBase64Url(rawKey)}.${toBase64Url(cipher)}`;
  return `${window.location.origin}${window.location.pathname}${hash}`;
}

export async function decodeEncryptedShareHash(
  hash: string,
): Promise<SharedPayload | null> {
  if (!hash.startsWith('#fl=')) return null;
  const parts = hash.slice(4).split('.');
  if (parts.length !== 3) return null;
  const [ivB64, keyB64, dataB64] = parts;
  if (!ivB64 || !keyB64 || !dataB64) return null;

  try {
    const iv = fromBase64Url(ivB64);
    const rawKey = fromBase64Url(keyB64);
    const cipher = fromBase64Url(dataB64);
    const key = await crypto.subtle.importKey(
      'raw',
      rawKey.buffer.slice(rawKey.byteOffset, rawKey.byteOffset + rawKey.byteLength) as ArrayBuffer,
      { name: 'AES-GCM', length: 128 },
      false,
      ['decrypt'],
    );
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv.buffer.slice(iv.byteOffset, iv.byteOffset + iv.byteLength) as ArrayBuffer,
      },
      key,
      cipher.buffer.slice(cipher.byteOffset, cipher.byteOffset + cipher.byteLength) as ArrayBuffer,
    );
    const parsed = JSON.parse(new TextDecoder().decode(plain)) as SharedPayload;
    if (
      parsed.v !== 1 ||
      !parsed.topology ||
      !Array.isArray(parsed.topology.nodes) ||
      !Array.isArray(parsed.topology.edges)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
