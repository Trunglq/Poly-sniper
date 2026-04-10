import type { BetEvent } from '../types.js';
import { getDb } from '../db/sqlite.js';

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

function keyFor(e: BetEvent): string {
  if (e.txHash) return `tx:${e.txHash}`;
  return `k:${e.marketId}:${e.traderAddress}:${e.timestamp}:${e.outcome}:${Math.round(e.betVolumeUsd)}`;
}

export async function shouldSendAlertDb(e: BetEvent, windowSeconds = 24 * 60 * 60): Promise<boolean> {
  const db = await getDb();
  const now = nowUnix();
  const cutoff = now - windowSeconds;

  await db.run(`DELETE FROM alerts_sent WHERE sent_ts < ?`, [cutoff]);

  const k = keyFor(e);
  const row = await db.get<{ sent_ts: number }>(`SELECT sent_ts FROM alerts_sent WHERE k = ?`, [k]);
  if (row && row.sent_ts >= cutoff) return false;

  await db.run(`INSERT OR REPLACE INTO alerts_sent(k, sent_ts) VALUES(?, ?)`, [k, now]);
  return true;
}

