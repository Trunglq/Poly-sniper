import pLimit from 'p-limit';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type RateLimitOptions = {
  concurrency: number;
  minTimeMs: number;
};

export function createRateLimiter(opts: RateLimitOptions) {
  const limit = pLimit(Math.max(1, opts.concurrency));
  let lastStart = 0;

  async function schedule<T>(task: () => Promise<T>): Promise<T> {
    return limit(async () => {
      const now = Date.now();
      const wait = Math.max(0, opts.minTimeMs - (now - lastStart));
      lastStart = now + wait;
      if (wait > 0) await sleep(wait);
      return task();
    });
  }

  return { schedule };
}

