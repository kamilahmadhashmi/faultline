/**
 * Safe localStorage persistence for FAULTLINE experiments, seed history,
 * and challenge completion progress. Gracefully handles private browsing
 * or quota errors without ever crashing the UI.
 */

import type { DualExperimentResult } from '../sim/dualEngineDiff';

const KEYS = {
  experiments: 'faultline:experiments:v1',
  seeds: 'faultline:seeds:v1',
  challenges: 'faultline:challenges:v1',
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked; fail gracefully in memory.
  }
}

export function loadSavedExperiments(): DualExperimentResult[] {
  const list = readJson<DualExperimentResult[]>(KEYS.experiments, []);
  return Array.isArray(list) ? list.slice(0, 20) : [];
}

export function saveExperiments(list: readonly DualExperimentResult[]): void {
  writeJson(KEYS.experiments, list.slice(0, 20));
}

export function loadSeedHistory(): number[] {
  const list = readJson<number[]>(KEYS.seeds, [4242]);
  return Array.isArray(list) && list.length > 0 ? list.slice(0, 12) : [4242];
}

export function pushSeedHistory(seed: number): number[] {
  const prev = loadSeedHistory().filter((s) => s !== seed);
  const next = [seed, ...prev].slice(0, 12);
  writeJson(KEYS.seeds, next);
  return next;
}

export function loadPassedChallenges(): string[] {
  const list = readJson<string[]>(KEYS.challenges, []);
  return Array.isArray(list) ? list : [];
}

export function markChallengePassed(challengeId: string): string[] {
  const prev = new Set(loadPassedChallenges());
  prev.add(challengeId);
  const next = [...prev];
  writeJson(KEYS.challenges, next);
  return next;
}
