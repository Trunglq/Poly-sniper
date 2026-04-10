import { withRetry, isRetryableHttpStatus } from './retry.js';

export type HttpOptions = {
  timeoutMs?: number;
  headers?: Record<string, string>;
};

function parseRetryAfterMs(res: Response): number | null {
  const h = res.headers.get('retry-after');
  if (!h) return null;
  const seconds = Number(h);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class HttpError extends Error {
  status: number;
  url: string;
  bodyText: string | undefined;

  constructor(message: string, params: { status: number; url: string; bodyText: string | undefined }) {
    super(message);
    this.status = params.status;
    this.url = params.url;
    this.bodyText = params.bodyText;
  }
}

export async function fetchJson<T>(
  url: string,
  init: RequestInit = {},
  opts: HttpOptions = {},
): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const headers = { ...(opts.headers ?? {}), ...(init.headers ?? {}) } as Record<string, string>;

  return withRetry(async () => {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), timeoutMs);

    try {
      const res = await fetch(url, { ...init, headers, signal: ac.signal });
      if (!res.ok) {
        const bodyText = await res.text().catch(() => undefined);
        if (isRetryableHttpStatus(res.status)) {
          const retryAfter = parseRetryAfterMs(res);
          if (retryAfter) await sleep(Math.min(30_000, retryAfter));
          throw new HttpError(`Retryable HTTP error ${res.status}`, { status: res.status, url, bodyText });
        }
        throw new HttpError(`HTTP error ${res.status}`, { status: res.status, url, bodyText });
      }

      return (await res.json()) as T;
    } finally {
      clearTimeout(t);
    }
  });
}

