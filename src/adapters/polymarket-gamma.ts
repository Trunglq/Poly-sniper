import { fetchJson } from '../pipeline/http.js';
import type { BetEvent } from '../types.js';
import { logInfo } from '../pipeline/logger.js';

type GammaMarket = {
  id?: string | number;
  conditionId?: string;
  question?: string;
  title?: string;
  slug?: string;
  outcomes?: string[];
  category?: string;
  tags?: Array<{ slug?: string; name?: string } | string>;
};

type DataApiTrade = {
  // data-api.polymarket.com/trades (fields vary; keep permissive)
  proxyWallet?: string;
  timestamp?: number;
  conditionId?: string;
  side?: string;
  asset?: string;
  outcome?: string;
  title?: string;
  slug?: string;
  eventSlug?: string;
  price?: number | string;
  size?: number | string;
  amount?: number | string;
  transactionHash?: string;
};

type GammaEvent = {
  slug?: string;
  title?: string | null;
  category?: string | null;
  subcategory?: string | null;
  tags?: Array<{ slug?: string; name?: string } | string>;
};

export type PolymarketGammaAdapterOptions = {
  gammaBaseUrl: string; // https://gamma-api.polymarket.com
  dataApiBaseUrl: string; // https://data-api.polymarket.com
};

export class PolymarketGammaAdapter {
  constructor(private opts: PolymarketGammaAdapterOptions) {}

  async getMarketsByConditionIds(conditionIds: string[]): Promise<Map<string, GammaMarket>> {
    const uniq = Array.from(new Set(conditionIds)).filter(Boolean);
    if (uniq.length === 0) return new Map();

    // Gamma OpenAPI defines `condition_ids` as an array query param.
    // In practice this means repeating the param: ?condition_ids=<id1>&condition_ids=<id2>...
    const out = new Map<string, GammaMarket>();

    const batchSize = 50;
    for (let i = 0; i < uniq.length; i += batchSize) {
      const batch = uniq.slice(i, i + batchSize);
      const url = new URL('/markets', this.opts.gammaBaseUrl);
      url.searchParams.set('limit', String(Math.min(200, batch.length)));
      url.searchParams.set('related_tags', 'true');
      for (const cid of batch) url.searchParams.append('condition_ids', cid);

      try {
        const markets = await fetchJson<GammaMarket[]>(url.toString());
        if (process.env.DEBUG_CATEGORIES === '1') {
          logInfo('Gamma markets batch fetched', {
            requested: batch.length,
            returned: markets.length,
          });
        }
        for (const mk of markets) {
          if (mk.conditionId) out.set(mk.conditionId, mk);
        }
      } catch (err) {
        if (process.env.DEBUG_CATEGORIES === '1') {
          logInfo('Gamma markets batch fetch failed', { err: String(err) });
        }
      }
    }

    return out;
  }

  static marketCategories(mk: GammaMarket | undefined): string[] {
    if (!mk) return [];
    const cats: string[] = [];
    if (mk.category) cats.push(mk.category);
    if (Array.isArray(mk.tags)) {
      for (const t of mk.tags) {
        if (typeof t === 'string') cats.push(t);
        else {
          if (t.slug) cats.push(t.slug);
          if (t.name) cats.push(t.name);
        }
      }
    }
    return cats.map((s) => s.trim().toLowerCase()).filter(Boolean);
  }

  async getEventsBySlugs(slugs: string[]): Promise<Map<string, GammaEvent>> {
    const uniq = Array.from(new Set(slugs)).filter(Boolean);
    if (uniq.length === 0) return new Map();

    const out = new Map<string, GammaEvent>();
    const batchSize = 50;

    for (let i = 0; i < uniq.length; i += batchSize) {
      const batch = uniq.slice(i, i + batchSize);
      const url = new URL('/events', this.opts.gammaBaseUrl);
      url.searchParams.set('limit', String(Math.min(200, batch.length)));
      url.searchParams.set('related_tags', 'true');
      for (const s of batch) url.searchParams.append('slug', s);

      try {
        const events = await fetchJson<GammaEvent[]>(url.toString());
        if (process.env.DEBUG_CATEGORIES === '1') {
          logInfo('Gamma events batch fetched', { requested: batch.length, returned: events.length });
        }
        for (const ev of events) {
          if (ev.slug) out.set(ev.slug, ev);
        }
      } catch (err) {
        if (process.env.DEBUG_CATEGORIES === '1') logInfo('Gamma events batch fetch failed', { err: String(err) });
      }
    }

    return out;
  }

  static eventCategories(ev: GammaEvent | undefined): string[] {
    if (!ev) return [];
    const cats: string[] = [];
    if (ev.category) cats.push(ev.category);
    if (ev.subcategory) cats.push(ev.subcategory);
    if (Array.isArray(ev.tags)) {
      for (const t of ev.tags) {
        if (typeof t === 'string') cats.push(t);
        else {
          if (t.slug) cats.push(t.slug);
          if (t.name) cats.push(t.name);
        }
      }
    }
    return cats.map((s) => s.trim().toLowerCase()).filter(Boolean);
  }

  async fetchRecentTrades(limit = 200): Promise<DataApiTrade[]> {
    const url = new URL('/trades', this.opts.dataApiBaseUrl);
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('offset', '0');
    url.searchParams.set('takerOnly', 'true');
    const trades = await fetchJson<DataApiTrade[]>(url.toString());
    if (process.env.DEBUG_TRADES === '1') {
      const keys = trades[0] ? Object.keys(trades[0] as Record<string, unknown>).slice(0, 60) : [];
      const sample = trades.slice(0, 3).map((t) => ({
        timestamp: t.timestamp,
        conditionId: t.conditionId,
        outcome: t.outcome,
        side: t.side,
        proxyWallet: t.proxyWallet,
        amount: t.amount,
        asset: t.asset,
        price: t.price,
        size: t.size,
        transactionHash: t.transactionHash,
        title: t.title,
        slug: t.slug,
        eventSlug: t.eventSlug,
      }));
      logInfo('Data API trades sample', { count: trades.length, keys, sample });
    }
    return trades;
  }

  toBetEvents(trades: DataApiTrade[], marketsByConditionId: Map<string, GammaMarket>): BetEvent[] {
    const out: BetEvent[] = [];
    for (const t of trades) {
      const ts = typeof t.timestamp === 'number' ? t.timestamp : null;
      const addr = (t.proxyWallet ?? '') as `0x${string}`;
      if (!ts || !addr.startsWith('0x')) continue;

      const price = Number(t.price ?? NaN);
      const size = Number(t.size ?? NaN);
      const amount = Number(t.amount ?? NaN);
      const betVolumeUsd =
        Number.isFinite(amount)
          ? amount
          : typeof t.asset === 'string' && t.asset.toUpperCase().includes('USDC') && Number.isFinite(size)
            ? size
            : Number.isFinite(price) && Number.isFinite(size)
              ? price * size
              : NaN;
      if (!Number.isFinite(betVolumeUsd)) continue;

      const conditionId = t.conditionId ?? '';
      const mk = conditionId ? marketsByConditionId.get(conditionId) : undefined;

      const ev: BetEvent = {
        marketId: conditionId || 'unknown',
        marketName: t.title ?? mk?.question ?? mk?.title ?? conditionId ?? 'Unknown market',
        outcome: t.outcome ?? 'Unknown',
        traderAddress: addr,
        betVolumeUsd,
        timestamp: ts,
      };

      const txHash = (t.transactionHash ?? undefined) as `0x${string}` | undefined;
      if (txHash) ev.txHash = txHash;
      if (conditionId) ev.poolId = conditionId;
      if (t.eventSlug) ev.eventSlug = t.eventSlug;

      out.push(ev);
    }
    return out;
  }
}

