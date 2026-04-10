import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { BetEvent } from '../types.js';
import type { Ma24hProvider } from './ma24h.js';

type Sample = { ts: number; volumeUsd: number };
type Shape = { updatedAt: number; pools: Record<string, Sample[]> };

const path = fileURLToPath(new URL('../../data/ma24h.json', import.meta.url));

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

function prune(samples: Sample[], cutoff: number): Sample[] {
  return samples.filter((s) => s.ts >= cutoff);
}

export class FileMa24hProvider implements Ma24hProvider {
  private cache: Shape | null = null;

  constructor(
    private windowSeconds = 24 * 60 * 60,
    private fallbackMaUsd: number | null = 1000,
  ) {}

  private async load(): Promise<Shape> {
    if (this.cache) return this.cache;
    try {
      const raw = await readFile(path, 'utf8');
      this.cache = JSON.parse(raw) as Shape;
      return this.cache;
    } catch {
      this.cache = { updatedAt: Date.now(), pools: {} };
      return this.cache;
    }
  }

  private async save(shape: Shape): Promise<void> {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(shape, null, 2), 'utf8');
  }

  async ingest(events: BetEvent[]): Promise<void> {
    const shape = await this.load();
    const cutoff = nowUnix() - this.windowSeconds;

    for (const e of events) {
      const poolId = e.poolId ?? e.marketId;
      const arr = shape.pools[poolId] ?? [];
      arr.push({ ts: e.timestamp, volumeUsd: e.betVolumeUsd });
      shape.pools[poolId] = arr;
    }

    for (const [poolId, arr] of Object.entries(shape.pools)) {
      const next = prune(arr, cutoff).sort((a, b) => a.ts - b.ts);
      if (next.length === 0) delete shape.pools[poolId];
      else shape.pools[poolId] = next;
    }

    shape.updatedAt = Date.now();
    await this.save(shape);
  }

  async getMaUsd24h(poolId: string): Promise<number | null> {
    const shape = await this.load();
    const cutoff = nowUnix() - this.windowSeconds;
    const arr = prune(shape.pools[poolId] ?? [], cutoff);
    if (arr.length === 0) return this.fallbackMaUsd;
    const sum = arr.reduce((acc, s) => acc + s.volumeUsd, 0);
    return sum / arr.length;
  }
}

