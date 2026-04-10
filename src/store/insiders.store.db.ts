import type { BetEvent, InsiderDetection, WalletData } from '../types.js';
import { getDb } from '../db/sqlite.js';

export type InsiderRecord = {
  walletAddress: `0x${string}`;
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

export async function upsertInsiderDb(params: {
  bet: BetEvent;
  wallet: WalletData;
  detection: InsiderDetection;
}): Promise<InsiderRecord> {
  const db = await getDb();
  const now = Math.floor(Date.now() / 1000);

  const reasonsJson = JSON.stringify(params.detection.reasons);
  const usdc = params.wallet.tokenBalances.usdc ?? null;
  const pol = params.wallet.tokenBalances.pol ?? null;
  const firstTxTs = params.wallet.firstTxTimestamp ?? null;
  const txHash = params.bet.txHash ?? null;

  await db.run(
    `
      INSERT INTO insiders (
        wallet_address, score, last_seen_ts,
        market_name, outcome, volume_usd, tx_hash,
        nonce, first_tx_ts, usdc, pol, reasons_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(wallet_address) DO UPDATE SET
        score=excluded.score,
        last_seen_ts=excluded.last_seen_ts,
        market_name=excluded.market_name,
        outcome=excluded.outcome,
        volume_usd=excluded.volume_usd,
        tx_hash=excluded.tx_hash,
        nonce=excluded.nonce,
        first_tx_ts=excluded.first_tx_ts,
        usdc=excluded.usdc,
        pol=excluded.pol,
        reasons_json=excluded.reasons_json
    `,
    [
      params.wallet.address,
      params.detection.confidenceScore,
      now,
      params.bet.marketName,
      params.bet.outcome,
      params.bet.betVolumeUsd,
      txHash,
      params.wallet.nonce,
      firstTxTs,
      usdc,
      pol,
      reasonsJson,
    ],
  );

  return {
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
}

export async function listInsidersDb(limit = 50): Promise<{ updatedAt: number; insiders: InsiderRecord[] }> {
  const db = await getDb();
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
  }[]>(
    `
      SELECT *
      FROM insiders
      ORDER BY score DESC, last_seen_ts DESC
      LIMIT ?
    `,
    [limit],
  );

  const insiders: InsiderRecord[] = rows.map((r) => ({
    walletAddress: r.wallet_address as `0x${string}`,
    score: r.score,
    lastSeenTs: r.last_seen_ts,
    lastBet: {
      marketName: r.market_name,
      outcome: r.outcome,
      volumeUsd: r.volume_usd,
      ...(r.tx_hash ? { txHash: r.tx_hash as `0x${string}` } : {}),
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

  return { updatedAt: Date.now(), insiders };
}

