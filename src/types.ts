export type Address = `0x${string}`;

export type BetEvent = {
  marketId: string;
  marketName: string;
  outcome: string;
  traderAddress: Address;
  betVolumeUsd: number;
  timestamp: number; // unix seconds
  txHash?: `0x${string}`;
  poolId?: string;
  eventSlug?: string;
};

export type TokenBalances = {
  usdc?: number;
  pol?: number;
};

export type WalletData = {
  address: Address;
  nonce: number;
  firstTxTimestamp: number | null; // unix seconds
  tokenBalances: TokenBalances;
};

export type InsiderDetection = {
  isInsider: boolean;
  confidenceScore: number; // 0..1
  reasons: string[];
};

