import 'dotenv/config';
import cron from 'node-cron';

import { thresholds } from './config/thresholds.js';
import { fetchBetEvents, type FetcherState } from './pipeline/polymarket-fetcher.js';
import { scanWallet } from './pipeline/polygon-scanner.js';
import { appendDailyLog, logError, logInfo, logWarn } from './pipeline/logger.js';
import type { BetEvent } from './types.js';
import { detectInsiderBet } from './scoring/scoring-engine.js';
import { DbMa24hProvider } from './scoring/ma24h-db.js';
import { upsertInsiderDb } from './store/insiders.store.db.js';
import { sendInsiderAlert } from './alerts/telegram-alert.js';
import { shouldSendAlertDb } from './store/alert-dedupe.db.js';

const ma24h = DbMa24hProvider.fromEnv();

async function processEvent(e: BetEvent, getWallet: (addr: `0x${string}`) => Promise<ReturnType<typeof scanWallet>>) {
  const wallet = await getWallet(e.traderAddress);
  const detection = await detectInsiderBet(e, wallet, { ma24h });

  await appendDailyLog(
    `BetEvent market="${e.marketName}" outcome="${e.outcome}" volumeUsd=${e.betVolumeUsd.toFixed(2)} wallet=${wallet.address} nonce=${wallet.nonce} insider=${detection.isInsider} score=${detection.confidenceScore.toFixed(2)}`,
  );

  if (!detection.isInsider) return;

  await upsertInsiderDb({ bet: e, wallet, detection });

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) {
    logWarn('Telegram not configured (skip alert)', { hasBotToken: Boolean(botToken), hasChatId: Boolean(chatId) });
    return;
  }

  const okToSend = await shouldSendAlertDb(e);
  if (!okToSend) {
    logInfo('Telegram alert deduped (skip)', { wallet: wallet.address, marketId: e.marketId, txHash: e.txHash ?? null });
    return;
  }

  try {
    await sendInsiderAlert(
      { botToken, chatId },
      {
        marketName: e.marketName,
        outcome: e.outcome,
        volumeUsd: e.betVolumeUsd,
        walletAddress: wallet.address,
        score: detection.confidenceScore,
      },
    );
    logInfo('Telegram alert sent', { chatId, wallet: wallet.address, marketId: e.marketId });
  } catch (err) {
    logError('Telegram alert failed', { err: String(err), chatId, wallet: wallet.address, marketId: e.marketId });
  }
}

async function runOnce(state: FetcherState): Promise<FetcherState> {
  const { state: nextState, betEvents } = await fetchBetEvents(state);
  const walletCache = new Map<string, Promise<any>>();
  const getWallet = (addr: `0x${string}`) => {
    const k = addr.toLowerCase();
    const hit = walletCache.get(k);
    if (hit) return hit;
    const p = scanWallet(addr);
    walletCache.set(k, p);
    return p;
  };
  for (const e of betEvents) {
    try {
      await processEvent(e, getWallet);
    } catch (err) {
      logError('Failed processing event', { err: String(err), marketId: e.marketId, wallet: e.traderAddress });
    }
  }
  await ma24h.ingest(betEvents);
  return nextState;
}

async function main() {
  logInfo('Poly-sniper runner starting', {
    pollIntervalMinutes: thresholds.pollIntervalMinutes,
    volumeThresholdUsd: thresholds.volumeThresholdUsd,
    mockMode: process.env.MOCK_MODE === '1',
  });

  let state: FetcherState = { lastSeenTs: 0 };

  // Kick once on startup
  state = await runOnce(state);

  const schedule = `*/${thresholds.pollIntervalMinutes} * * * *`;
  cron.schedule(schedule, async () => {
    try {
      state = await runOnce(state);
    } catch (err) {
      logError('Poll cycle failed', { err: String(err) });
    }
  });

  await appendDailyLog('Runner initialized (cron scheduled).');
  logInfo('Cron scheduled', { schedule });
}

main().catch((err) => {
  logError('Fatal error', { err: String(err) });
  process.exitCode = 1;
});

