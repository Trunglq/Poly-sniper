import { fetchJson } from '../pipeline/http.js';
import { createRateLimiter } from '../pipeline/rate-limit.js';
import type { Address, TokenBalances, WalletData } from '../types.js';

const USDC_POLYGON = '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174';

type EtherscanV2ProxyResponse<T> = {
  result: T;
};

type ExplorerApiResponse<T> = {
  status?: string;
  message?: string;
  result: T;
};

type TxListItem = {
  timeStamp: string;
};

export type PolygonscanClientOptions = {
  apiKey?: string;
  baseUrl?: string; // default: Etherscan API V2
  chainId?: number; // required for Etherscan API V2
};

export class PolygonscanClient {
  private baseUrl: string;
  private chainId: number | null;
  private limiter = createRateLimiter({
    concurrency: 1,
    minTimeMs: Number.isFinite(Number(process.env.ETHERSCAN_MIN_TIME_MS))
      ? Number(process.env.ETHERSCAN_MIN_TIME_MS)
      : 1000,
  });
  constructor(private opts: PolygonscanClientOptions) {
    this.baseUrl = opts.baseUrl ?? 'https://api.etherscan.io/v2/api';
    this.chainId = typeof opts.chainId === 'number' ? opts.chainId : 137;
  }

  private assertOk<T>(res: ExplorerApiResponse<T> | EtherscanV2ProxyResponse<T>, context: string): T {
    // Etherscan API V2 proxy module returns `{ result: ... }` (no status/message).
    if (!('status' in res) || typeof (res as any).status === 'undefined') return (res as any).result as T;

    const r = res as ExplorerApiResponse<T>;
    // Explorer-style responses return HTTP 200 with status=0 on errors (missing key, rate limit, etc.)
    if (r.status === '1') return r.result;
    const msg = `${context} failed: status=${r.status} message=${r.message} result=${typeof r.result === 'string' ? r.result : '[object]'}`;
    throw new Error(msg);
  }

  private isNoTxFound(res: ExplorerApiResponse<unknown>): boolean {
    const msg = `${res.message ?? ''} ${typeof res.result === 'string' ? res.result : ''}`.toLowerCase();
    return msg.includes('no transactions found');
  }

  private withKey(url: URL): URL {
    if (this.opts.apiKey) url.searchParams.set('apikey', this.opts.apiKey);
    // Etherscan API V2 requires chainid; Polygonscan classic ignores unknown params.
    if (this.chainId) url.searchParams.set('chainid', String(this.chainId));
    return url;
  }

  private async rlFetch<T>(url: string): Promise<T> {
    return this.limiter.schedule(() => fetchJson<T>(url));
  }

  async getNonce(address: Address): Promise<number> {
    const url = this.withKey(new URL(this.baseUrl));
    url.searchParams.set('module', 'proxy');
    url.searchParams.set('action', 'eth_getTransactionCount');
    url.searchParams.set('address', address);
    url.searchParams.set('tag', 'latest');
    const res = await this.rlFetch<ExplorerApiResponse<string> | EtherscanV2ProxyResponse<string>>(url.toString());
    const hex = this.assertOk(res, 'getNonce') ?? '0x0';
    const n = Number.parseInt(hex, 16);
    return Number.isFinite(n) ? n : 0;
  }

  async getFirstTxTimestamp(address: Address): Promise<number | null> {
    const url = this.withKey(new URL(this.baseUrl));
    url.searchParams.set('module', 'account');
    url.searchParams.set('action', 'txlist');
    url.searchParams.set('address', address);
    url.searchParams.set('page', '1');
    url.searchParams.set('offset', '1');
    url.searchParams.set('sort', 'asc');
    const res = await this.rlFetch<ExplorerApiResponse<TxListItem[] | string>>(url.toString());
    if (res.status !== '1' && this.isNoTxFound(res)) return null;
    const result = this.assertOk(res, 'getFirstTxTimestamp');
    if (typeof result === 'string') return null;
    const first = result?.[0];
    if (!first?.timeStamp) return null;
    const ts = Number(first.timeStamp);
    return Number.isFinite(ts) ? ts : null;
  }

  async getNativeBalancePol(address: Address): Promise<number | null> {
    const url = this.withKey(new URL(this.baseUrl));
    url.searchParams.set('module', 'account');
    url.searchParams.set('action', 'balance');
    url.searchParams.set('address', address);
    url.searchParams.set('tag', 'latest');
    const res = await this.rlFetch<ExplorerApiResponse<string>>(url.toString());
    const rawWei = this.assertOk(res, 'getNativeBalancePol');
    const wei = Number(rawWei ?? NaN);
    if (!Number.isFinite(wei)) return null;
    return wei / 1e18;
  }

  async getUsdcBalance(address: Address): Promise<number | null> {
    const url = this.withKey(new URL(this.baseUrl));
    url.searchParams.set('module', 'account');
    url.searchParams.set('action', 'tokenbalance');
    url.searchParams.set('contractaddress', USDC_POLYGON);
    url.searchParams.set('address', address);
    url.searchParams.set('tag', 'latest');
    const res = await this.rlFetch<ExplorerApiResponse<string>>(url.toString());
    const rawBal = this.assertOk(res, 'getUsdcBalance');
    const raw = Number(rawBal ?? NaN);
    if (!Number.isFinite(raw)) return null;
    return raw / 1e6;
  }

  async getWalletData(address: Address): Promise<WalletData> {
    // IMPORTANT: Keep this sequential to respect free-tier rate limits.
    const nonce = await this.getNonce(address);
    const firstTxTimestamp = await this.getFirstTxTimestamp(address);
    const usdc = await this.getUsdcBalance(address);
    const pol = await this.getNativeBalancePol(address);

    const tokenBalances: TokenBalances = {};
    if (typeof usdc === 'number') tokenBalances.usdc = usdc;
    if (typeof pol === 'number') tokenBalances.pol = pol;

    return { address, nonce, firstTxTimestamp, tokenBalances };
  }
}

