export type Thresholds = {
  pollIntervalMinutes: number;
  volumeThresholdUsd: number;
  walletAgeDays: number;
  walletNonceMax: number;
  spikeMultiplier: number;
  usdcDustUsd: number;
};

function readNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export const thresholds: Thresholds = {
  pollIntervalMinutes: readNumber('POLL_INTERVAL_MINUTES', 10),
  volumeThresholdUsd: readNumber('VOLUME_THRESHOLD_USD', 10_000),
  walletAgeDays: readNumber('WALLET_AGE_DAYS', 7),
  walletNonceMax: readNumber('WALLET_NONCE_MAX', 10),
  spikeMultiplier: readNumber('SPIKE_MULTIPLIER', 3),
  usdcDustUsd: readNumber('USDC_DUST_USD', 5),
};

