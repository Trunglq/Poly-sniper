import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

type StoreShape = {
  updatedAt: number;
  sent: Record<string, number>; // key -> firstSeenTs (unix seconds)
};

const storePath = fileURLToPath(new URL('../../data/alerts_sent.json', import.meta.url));

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

async function readStore(): Promise<StoreShape> {
  try {
    const raw = await readFile(storePath, 'utf8');
    return JSON.parse(raw) as StoreShape;
  } catch {
    return { updatedAt: Date.now(), sent: {} };
  }
}

async function writeStore(store: StoreShape): Promise<void> {
  await mkdir(dirname(storePath), { recursive: true });
  await writeFile(storePath, JSON.stringify(store, null, 2), 'utf8');
}

export async function shouldSendAlert(key: string, ttlSeconds = 48 * 60 * 60): Promise<boolean> {
  const now = nowUnix();
  const store = await readStore();

  // prune
  const cut = now - ttlSeconds;
  for (const [k, ts] of Object.entries(store.sent)) {
    if (ts < cut) delete store.sent[k];
  }

  if (store.sent[key]) {
    store.updatedAt = Date.now();
    await writeStore(store);
    return false;
  }

  store.sent[key] = now;
  store.updatedAt = Date.now();
  await writeStore(store);
  return true;
}

