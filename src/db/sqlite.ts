import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import sqlite3 from 'sqlite3';
import { open, type Database } from 'sqlite';

export type Db = Database<sqlite3.Database, sqlite3.Statement>;

const dbPath = fileURLToPath(new URL('../../data/poly-sniper.db', import.meta.url));

let dbPromise: Promise<Db> | null = null;

export async function getDb(): Promise<Db> {
  if (!dbPromise) {
    dbPromise = (async () => {
      await mkdir(dirname(dbPath), { recursive: true });
      const db = await open({ filename: dbPath, driver: sqlite3.Database });
      await db.exec('PRAGMA journal_mode=WAL;');
      await db.exec('PRAGMA synchronous=NORMAL;');
      await db.exec('PRAGMA foreign_keys=ON;');
      await migrate(db);
      return db;
    })();
  }
  return dbPromise;
}

async function migrate(db: Db): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS insiders (
      wallet_address TEXT PRIMARY KEY,
      score REAL NOT NULL,
      last_seen_ts INTEGER NOT NULL,
      market_name TEXT NOT NULL,
      outcome TEXT NOT NULL,
      volume_usd REAL NOT NULL,
      tx_hash TEXT,
      nonce INTEGER NOT NULL,
      first_tx_ts INTEGER,
      usdc REAL,
      pol REAL,
      reasons_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alerts_sent (
      k TEXT PRIMARY KEY,
      sent_ts INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ma24h_samples (
      pool_id TEXT NOT NULL,
      ts INTEGER NOT NULL,
      volume_usd REAL NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ma24h_pool_ts ON ma24h_samples(pool_id, ts);
  `);
}

