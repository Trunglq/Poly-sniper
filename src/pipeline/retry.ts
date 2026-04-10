export type RetryOptions = {
  retries: number;
  baseDelayMs: number;
  maxDelayMs: number;
};

export type RetryContext = {
  attempt: number; // 0-based
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function jitter(ms: number): number {
  const r = Math.random() * 0.4 + 0.8; // 0.8..1.2
  return Math.round(ms * r);
}

export function isRetryableHttpStatus(status: number): boolean {
  return status === 429 || (status >= 500 && status <= 599);
}

export async function withRetry<T>(
  fn: (ctx: RetryContext) => Promise<T>,
  opts: Partial<RetryOptions> = {},
): Promise<T> {
  const options: RetryOptions = {
    retries: opts.retries ?? 4,
    baseDelayMs: opts.baseDelayMs ?? 500,
    maxDelayMs: opts.maxDelayMs ?? 10_000,
  };

  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= options.retries; attempt++) {
    try {
      return await fn({ attempt });
    } catch (err) {
      lastErr = err;
      if (attempt >= options.retries) break;

      const backoff = Math.min(options.maxDelayMs, options.baseDelayMs * 2 ** attempt);
      await sleep(jitter(backoff));
    }
  }

  throw lastErr;
}

