# Memory (Poly-sniper)

## Key decisions
- Data source: Gamma API first; keep adapter boundary to swap to Subgraph later.
- Wallet enrichment: Polygonscan API first; RPC can be added as fallback.
- Scheduler: `node-cron` (internal).
- Storage: local JSON snapshots initially; can migrate to SQLite/Postgres later.

