import type { BetEvent } from '../types.js';
import { getDb } from '../db/sqlite.js';
import type { Ma24hProvider } from './ma24h.js';

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

export class DbMa24hProvider implements Ma24hProvider {
  constructor(
    private windowSeconds = 24 * 60 * 60,
    private fallbackMaUsd: number | null = 1000,
  ) {}

  static fromEnv(): DbMa24hProvider {
    const w = Number(process.env.MA_WINDOW_SECONDS);
    const f = Number(process.env.MA_FALLBACK_USD);
    const windowSeconds = Number.isFinite(w) && w > 0 ? w : 24 * 60 * 60;
    const fallbackMaUsd = Number.isFinite(f) && f >= 0 ? f : 1000;
    return new DbMa24hProvider(windowSeconds, fallbackMaUsd);
  }

  async ingest(events: BetEvent[]): Promise<void> {
    if (events.length === 0) return;
    const db = await getDb();

    await db.exec('BEGIN');
    try {
      const stmt = await db.prepare(`INSERT INTO ma24h_samples(pool_id, ts, volume_usd) VALUES(?, ?, ?)`);
      try {
        for (const e of events) {
          const poolId = e.poolId ?? e.marketId;
          await stmt.run(poolId, e.timestamp, e.betVolumeUsd);
        }
      } finally {
        await stmt.finalize();
      }

      const cutoff = nowUnix() - this.windowSeconds;
      await db.run(`DELETE FROM ma24h_samples WHERE ts < ?`, [cutoff]);
      await db.exec('COMMIT');
    } catch (err) {
      await db.exec('ROLLBACK');
      throw err;
    }
  }

  async getMaUsd24h(poolId: string): Promise<number | null> {
    const db = await getDb();
    const cutoff = nowUnix() - this.windowSeconds;

    const row = await db.get<{ avg: number | null }>(
      `SELECT AVG(volume_usd) as avg FROM ma24h_samples WHERE pool_id = ? AND ts >= ?`,
      [poolId, cutoff],
    );
    if (!row || row.avg === null) return this.fallbackMaUsd;
    return row.avg;
  }
}

