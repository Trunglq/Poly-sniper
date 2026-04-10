import type { BetEvent, InsiderDetection, WalletData } from '../types.js';
import { thresholds } from '../config/thresholds.js';
import type { Ma24hProvider } from './ma24h.js';

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

function daysToSeconds(days: number): number {
  return Math.round(days * 24 * 60 * 60);
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

export type DetectOptions = {
  ma24h?: Ma24hProvider;
};

export async function detectInsiderBet(
  betData: BetEvent,
  walletData: WalletData,
  opts: DetectOptions = {},
): Promise<InsiderDetection> {
  const reasons: string[] = [];
  const now = nowUnix();
  const relaxRules = process.env.RELAX_RULES === '1';

  const ageOk =
    walletData.firstTxTimestamp !== null &&
    now - walletData.firstTxTimestamp < daysToSeconds(thresholds.walletAgeDays) &&
    walletData.nonce < thresholds.walletNonceMax;
  if (ageOk) reasons.push('new_wallet');
  else reasons.push('not_new_wallet');

  const usdc = walletData.tokenBalances.usdc;
  const focusOk = typeof usdc === 'number' && usdc <= thresholds.usdcDustUsd;
  if (focusOk) reasons.push('laser_focused');
  else reasons.push(typeof usdc === 'number' ? 'not_focused' : 'focus_unknown');

  const poolId = betData.poolId ?? betData.marketId;
  const maProvider = opts.ma24h;
  const ma = maProvider ? await maProvider.getMaUsd24h(poolId) : null;
  const spikeOk = typeof ma === 'number' && ma > 0 && betData.betVolumeUsd > thresholds.spikeMultiplier * ma;
  if (spikeOk) reasons.push('spike_volume');
  else reasons.push(typeof ma === 'number' ? 'not_spike' : 'ma_unknown');

  const satisfied = [ageOk, focusOk, spikeOk].filter(Boolean).length;
  const confidenceScore = clamp01(satisfied / 3);
  const isInsider = relaxRules ? ageOk && spikeOk : ageOk && focusOk && spikeOk;
  if (relaxRules) reasons.push('relax_rules');

  return { isInsider, confidenceScore, reasons };
}

