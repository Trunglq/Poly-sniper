import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { BetEvent } from '../types.js';

type VolumePoint = {
  ts: number; // unix seconds
  volumeUsd: number;
};

type StoreShape = {
  updatedAt: number;
  pools: Record<string, VolumePoint[]>;
};

const storePath = fileURLToPath(new URL('../../data/ma24h.json', import.meta.url));

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

function cutoffTs(now: number): number {
  return now - 24 * 60 * 60;
}

async function readStore(): Promise<StoreShape> {
  try {
    const raw = await readFile(storePath, 'utf8');
    return JSON.parse(raw) as StoreShape;
  } catch {
    return { updatedAt: Date.now(), pools: {} };
  }
}

async function writeStore(store: StoreShape): Promise<void> {
  await mkdir(dirname(storePath), { recursive: true });
  await writeFile(storePath, JSON.stringify(store, null, 2), 'utf8');
}

export async function getMaUsd24h(poolId: string, now = nowUnix()): Promise<number | null> {
  const store = await readStore();
  const points = store.pools[poolId] ?? [];
  const cut = cutoffTs(now);
  const kept = points.filter((p) => p.ts >= cut);
  if (kept.length === 0) return null;
  const avg = kept.reduce((s, p) => s + p.volumeUsd, 0) / kept.length;
  return Number.isFinite(avg) ? avg : null;
}

export async function recordBetEventForMa24h(e: BetEvent, now = nowUnix()): Promise<void> {
  const poolId = e.poolId ?? e.marketId;
  const store = await readStore();
  const cut = cutoffTs(now);
  const prev = store.pools[poolId] ?? [];
  const next = prev.filter((p) => p.ts >= cut);
  next.push({ ts: e.timestamp, volumeUsd: e.betVolumeUsd });
  store.pools[poolId] = next.sort((a, b) => a.ts - b.ts);
  store.updatedAt = Date.now();
  await writeStore(store);
}

