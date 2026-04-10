import type { BetEvent } from '../types.js';

// Placeholder adapter to be implemented later.
export class PolymarketSubgraphAdapter {
  async fetchBetEventsSince(_sinceTs: number): Promise<BetEvent[]> {
    return [];
  }
}

