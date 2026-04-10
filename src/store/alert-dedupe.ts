import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { BetEvent } from '../types.js';

type Shape = { updatedAt: number; sent: Record<string, number> }; // key -> unix seconds
const path = fileURLToPath(new URL('../../data/alerts_sent.json', import.meta.url));

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

function keyFor(e: BetEvent): string {
  if (e.txHash) return `tx:${e.txHash}`;
  return `k:${e.marketId}:${e.traderAddress}:${e.timestamp}:${e.outcome}:${Math.round(e.betVolumeUsd)}`;
}

async function load(): Promise<Shape> {
  try {
    const raw = await readFile(path, 'utf8');
    return JSON.parse(raw) as Shape;
  } catch {
    return { updatedAt: Date.now(), sent: {} };
  }
}

async function save(shape: Shape): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(shape, null, 2), 'utf8');
}

export async function shouldSendAlert(e: BetEvent, windowSeconds = 24 * 60 * 60): Promise<boolean> {
  const shape = await load();
  const now = nowUnix();
  const cutoff = now - windowSeconds;

  for (const [k, ts] of Object.entries(shape.sent)) {
    if (ts < cutoff) delete shape.sent[k];
  }

  const k = keyFor(e);
  const prev = shape.sent[k];
  if (typeof prev === 'number' && prev >= cutoff) return false;

  shape.sent[k] = now;
  shape.updatedAt = Date.now();
  await save(shape);
  return true;
}

