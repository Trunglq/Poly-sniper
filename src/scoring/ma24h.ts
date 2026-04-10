export type Ma24hProvider = {
  getMaUsd24h(poolId: string): Promise<number | null>;
};

// Phase 2: mock provider (no DB yet).
export class MockMa24hProvider implements Ma24hProvider {
  constructor(private fallbackMaUsd = 1000) {}

  async getMaUsd24h(_poolId: string): Promise<number | null> {
    return this.fallbackMaUsd;
  }
}

