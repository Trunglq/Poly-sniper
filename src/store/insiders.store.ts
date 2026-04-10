import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Address, BetEvent, InsiderDetection, WalletData } from '../types.js';

export type InsiderRecord = {
  walletAddress: Address;
  score: number;
  lastSeenTs: number;
  lastBet: {
    marketName: string;
    outcome: string;
    volumeUsd: number;
    txHash?: `0x${string}`;
  };
  walletSnapshot: {
    nonce: number;
    firstTxTimestamp: number | null;
    tokenBalances: WalletData['tokenBalances'];
  };
  reasons: string[];
};

type StoreShape = {
  updatedAt: number;
  insiders: InsiderRecord[];
};

const storePath = fileURLToPath(new URL('../../data/insiders.json', import.meta.url));

async function readStore(): Promise<StoreShape> {
  try {
    const raw = await readFile(storePath, 'utf8');
    return JSON.parse(raw) as StoreShape;
  } catch {
    return { updatedAt: Date.now(), insiders: [] };
  }
}

async function writeStore(store: StoreShape): Promise<void> {
  await mkdir(dirname(storePath), { recursive: true });
  await writeFile(storePath, JSON.stringify(store, null, 2), 'utf8');
}

export async function upsertInsider(params: {
  bet: BetEvent;
  wallet: WalletData;
  detection: InsiderDetection;
}): Promise<InsiderRecord> {
  const store = await readStore();
  const now = Math.floor(Date.now() / 1000);

  const rec: InsiderRecord = {
    walletAddress: params.wallet.address,
    score: params.detection.confidenceScore,
    lastSeenTs: now,
    lastBet: {
      marketName: params.bet.marketName,
      outcome: params.bet.outcome,
      volumeUsd: params.bet.betVolumeUsd,
      ...(params.bet.txHash ? { txHash: params.bet.txHash } : {}),
    },
    walletSnapshot: {
      nonce: params.wallet.nonce,
      firstTxTimestamp: params.wallet.firstTxTimestamp,
      tokenBalances: params.wallet.tokenBalances,
    },
    reasons: params.detection.reasons,
  };

  const idx = store.insiders.findIndex((x) => x.walletAddress.toLowerCase() === rec.walletAddress.toLowerCase());
  if (idx >= 0) store.insiders[idx] = rec;
  else store.insiders.push(rec);

  store.insiders.sort((a, b) => b.score - a.score || b.lastSeenTs - a.lastSeenTs);
  store.updatedAt = Date.now();
  await writeStore(store);
  return rec;
}

export async function listInsiders(limit = 50): Promise<StoreShape> {
  const store = await readStore();
  return { ...store, insiders: store.insiders.slice(0, limit) };
}

