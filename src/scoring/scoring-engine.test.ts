import { describe, expect, it } from 'vitest';
import type { BetEvent, WalletData } from '../types.js';
import { detectInsiderBet } from './scoring-engine.js';
import { MockMa24hProvider } from './ma24h.js';

function bet(overrides: Partial<BetEvent> = {}): BetEvent {
  return {
    marketId: 'm1',
    marketName: 'Test',
    outcome: 'YES',
    traderAddress: '0x1111111111111111111111111111111111111111',
    betVolumeUsd: 10_000,
    timestamp: Math.floor(Date.now() / 1000),
    poolId: 'p1',
    ...overrides,
  };
}

function wallet(overrides: Partial<WalletData> = {}): WalletData {
  const now = Math.floor(Date.now() / 1000);
  return {
    address: '0x1111111111111111111111111111111111111111',
    nonce: 1,
    firstTxTimestamp: now - 60 * 60,
    tokenBalances: { usdc: 0.1, pol: 1 },
    ...overrides,
  };
}

describe('detectInsiderBet', () => {
  it('flags insider when all three criteria pass', async () => {
    const res = await detectInsiderBet(bet({ betVolumeUsd: 4000 }), wallet(), {
      ma24h: new MockMa24hProvider(1000),
    });
    expect(res.isInsider).toBe(true);
    expect(res.confidenceScore).toBeCloseTo(1);
  });

  it('fails if wallet is not new (age)', async () => {
    const now = Math.floor(Date.now() / 1000);
    const res = await detectInsiderBet(bet({ betVolumeUsd: 4000 }), wallet({ nonce: 99, firstTxTimestamp: now - 60 * 60 * 24 * 100 }), {
      ma24h: new MockMa24hProvider(1000),
    });
    expect(res.isInsider).toBe(false);
    expect(res.confidenceScore).toBeLessThan(1);
  });

  it('fails if not laser focused (USDC not near zero)', async () => {
    const res = await detectInsiderBet(bet({ betVolumeUsd: 4000 }), wallet({ tokenBalances: { usdc: 500 } }), {
      ma24h: new MockMa24hProvider(1000),
    });
    expect(res.isInsider).toBe(false);
  });

  it('fails if spike volume not met', async () => {
    const res = await detectInsiderBet(bet({ betVolumeUsd: 2500 }), wallet(), {
      ma24h: new MockMa24hProvider(1000),
    });
    expect(res.isInsider).toBe(false);
  });

  it('handles unknown MA provider by not passing spike criterion', async () => {
    const res = await detectInsiderBet(bet({ betVolumeUsd: 999999 }), wallet());
    expect(res.isInsider).toBe(false);
    expect(res.reasons).toContain('ma_unknown');
  });

  it('handles missing USDC balance as focus_unknown', async () => {
    const res = await detectInsiderBet(bet({ betVolumeUsd: 4000 }), wallet({ tokenBalances: { pol: 2 } as any }), {
      ma24h: new MockMa24hProvider(1000),
    });
    expect(res.isInsider).toBe(false);
    expect(res.reasons).toContain('focus_unknown');
  });
});

