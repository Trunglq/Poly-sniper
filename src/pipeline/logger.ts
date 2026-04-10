import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dailyLogPath = fileURLToPath(new URL('../../core/memory/daily_log.md', import.meta.url));

function isoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function appendDailyLog(line: string): Promise<void> {
  const date = isoDate();
  await mkdir(dirname(dailyLogPath), { recursive: true });

  const entry = `- ${line}\n`;
  const header = `\n## ${date}\n`;

  // naive append: if header missing, add it first (best-effort)
  // to avoid reading whole file, we always append; duplicates are acceptable in phase 1.
  await appendFile(dailyLogPath, header + entry, 'utf8');
}

export function logInfo(msg: string, extra?: Record<string, unknown>) {
  if (extra) console.log(`[info] ${msg}`, extra);
  else console.log(`[info] ${msg}`);
}

export function logWarn(msg: string, extra?: Record<string, unknown>) {
  if (extra) console.warn(`[warn] ${msg}`, extra);
  else console.warn(`[warn] ${msg}`);
}

export function logError(msg: string, extra?: Record<string, unknown>) {
  if (extra) console.error(`[error] ${msg}`, extra);
  else console.error(`[error] ${msg}`);
}

