import type { BetEvent } from '../types.js';
import { thresholds } from '../config/thresholds.js';
import { PolymarketGammaAdapter } from '../adapters/polymarket-gamma.js';
import { logInfo, logWarn } from './logger.js';

export type FetcherState = {
  lastSeenTs: number; // unix seconds
};

export type FetcherResult = {
  state: FetcherState;
  betEvents: BetEvent[];
};

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

function isMockMode(): boolean {
  return process.env.MOCK_MODE === '1';
}

function parseFocusCategories(): string[] {
  const raw = process.env.FOCUS_CATEGORIES;
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function mockEvents(sinceTs: number): BetEvent[] {
  const ts = Math.max(sinceTs + 1, nowUnix() - 30);
  return [
    {
      marketId: 'mock-condition-1',
      marketName: 'Mock market: Will X happen?',
      outcome: 'YES',
      traderAddress: '0x1111111111111111111111111111111111111111',
      betVolumeUsd: thresholds.volumeThresholdUsd + 1234,
      timestamp: ts,
      txHash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      poolId: 'mock-condition-1',
    },
  ];
}

export async function fetchBetEvents(
  state: FetcherState,
): Promise<FetcherResult> {
  const sinceTs = state.lastSeenTs || (nowUnix() - thresholds.pollIntervalMinutes * 60);
  const gammaBaseUrl = process.env.POLYMARKET_GAMMA_BASE_URL ?? 'https://gamma-api.polymarket.com';
  const dataApiBaseUrl = process.env.POLYMARKET_DATA_API_BASE_URL ?? 'https://data-api.polymarket.com';

  if (isMockMode()) {
    const betEvents = mockEvents(sinceTs).filter((e) => e.betVolumeUsd >= thresholds.volumeThresholdUsd);
    const lastSeenTs = Math.max(sinceTs, ...betEvents.map((e) => e.timestamp));
    logInfo('Fetcher mock mode', { produced: betEvents.length, lastSeenTs });
    return { state: { lastSeenTs }, betEvents };
  }

  const adapter = new PolymarketGammaAdapter({ gammaBaseUrl, dataApiBaseUrl });
  const trades = await adapter.fetchRecentTrades(500);
  const conditionIds = trades.map((t) => t.conditionId).filter((x): x is string => typeof x === 'string' && x.length > 0);
  const eventSlugs = trades.map((t) => t.eventSlug).filter((x): x is string => typeof x === 'string' && x.length > 0);
  const marketsByConditionId = await adapter.getMarketsByConditionIds(conditionIds);
  const eventsBySlug = await adapter.getEventsBySlugs(eventSlugs);
  const events = adapter.toBetEvents(trades, marketsByConditionId);
  const focusCats = parseFocusCategories();

  if (process.env.DEBUG_CATEGORIES === '1') {
    const marketSample = conditionIds.slice(0, 3).map((cid) => {
      const mk = marketsByConditionId.get(cid);
      return {
        conditionId: cid,
        marketName: mk?.question ?? mk?.title ?? mk?.slug ?? null,
        rawCategory: (mk as any)?.category ?? null,
        normalized: PolymarketGammaAdapter.marketCategories(mk),
      };
    });
    const eventSample = eventSlugs.slice(0, 3).map((slug) => {
      const ev = eventsBySlug.get(slug);
      return {
        eventSlug: slug,
        eventTitle: (ev as any)?.title ?? null,
        rawCategory: (ev as any)?.category ?? null,
        rawSubcategory: (ev as any)?.subcategory ?? null,
        normalized: PolymarketGammaAdapter.eventCategories(ev as any),
      };
    });
    logInfo('Gamma categories debug', { focusCats, marketSample, eventSample });
  }

  const fresh = events
    .filter((e) => e.timestamp > sinceTs)
    .filter((e) => e.betVolumeUsd >= thresholds.volumeThresholdUsd)
    .filter((e) => {
      if (focusCats.length === 0) return true;
      const mk = e.poolId ? marketsByConditionId.get(e.poolId) : marketsByConditionId.get(e.marketId);
      const ev = e.eventSlug ? (eventsBySlug.get(e.eventSlug) as any) : undefined;
      const cats = [
        ...PolymarketGammaAdapter.eventCategories(ev),
        ...PolymarketGammaAdapter.marketCategories(mk),
      ];
      return focusCats.some((c) => cats.includes(c));
    })
    .sort((a, b) => a.timestamp - b.timestamp);

  const lastSeenTs = fresh.length ? fresh[fresh.length - 1]!.timestamp : sinceTs;

  if (fresh.length === 0) logWarn('No qualifying bet events in window', { sinceTs, threshold: thresholds.volumeThresholdUsd, focusCats });
  else logInfo('Fetched qualifying bet events', { count: fresh.length, sinceTs, lastSeenTs, focusCats });

  return { state: { lastSeenTs }, betEvents: fresh };
}

