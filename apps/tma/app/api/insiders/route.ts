import { resolve } from 'node:path';

import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import { NextResponse } from 'next/server';

function getDbPath(): string {
  // Next runtime cwd should be the tma workspace; resolve to repo root data/
  // Allow override for deploys.
  return process.env.POLY_SNIPER_DB_PATH ?? resolve(process.cwd(), '../../data/poly-sniper.db');
}

export async function GET() {
  try {
    const db = await open({ filename: getDbPath(), driver: sqlite3.Database });
    const rows = await db.all<{
      wallet_address: string;
      score: number;
      last_seen_ts: number;
      market_name: string;
      outcome: string;
      volume_usd: number;
      tx_hash: string | null;
      nonce: number;
      first_tx_ts: number | null;
      usdc: number | null;
      pol: number | null;
      reasons_json: string;
    }[]>(`
      SELECT *
      FROM insiders
      ORDER BY score DESC, last_seen_ts DESC
      LIMIT 50
    `);

    const insiders = rows.map((r) => ({
      walletAddress: r.wallet_address,
      score: r.score,
      lastSeenTs: r.last_seen_ts,
      lastBet: {
        marketName: r.market_name,
        outcome: r.outcome,
        volumeUsd: r.volume_usd,
        ...(r.tx_hash ? { txHash: r.tx_hash } : {}),
      },
      walletSnapshot: {
        nonce: r.nonce,
        firstTxTimestamp: r.first_tx_ts,
        tokenBalances: {
          ...(typeof r.usdc === 'number' ? { usdc: r.usdc } : {}),
          ...(typeof r.pol === 'number' ? { pol: r.pol } : {}),
        },
      },
      reasons: JSON.parse(r.reasons_json) as string[],
    }));

    await db.close();
    return NextResponse.json({ updatedAt: Date.now(), insiders }, { headers: { 'cache-control': 'no-store' } });
  } catch {
    return NextResponse.json({ updatedAt: Date.now(), insiders: [] }, { headers: { 'cache-control': 'no-store' } });
  }
}

