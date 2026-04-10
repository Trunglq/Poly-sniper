type InsiderRecord = {
  walletAddress: string;
  score: number;
  lastSeenTs: number;
  lastBet: {
    marketName: string;
    outcome: string;
    volumeUsd: number;
    txHash?: string;
  };
  walletSnapshot: {
    nonce: number;
    firstTxTimestamp: number | null;
    tokenBalances: { usdc?: number; pol?: number };
  };
  reasons: string[];
};

type ApiResponse = {
  updatedAt: number;
  insiders: InsiderRecord[];
};

import { headers } from 'next/headers';

async function getData(): Promise<ApiResponse> {
  const h = await headers();
  const host = h.get('host');
  const proto = process.env.TMA_BASE_URL_PROTO ?? (process.env.NODE_ENV === 'production' ? 'https' : 'http');
  const url = host ? `${proto}://${host}/api/insiders` : `${proto}://localhost:3000/api/insiders`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) return { updatedAt: Date.now(), insiders: [] };
  return (await res.json()) as ApiResponse;
}

export default async function Page() {
  const data = await getData();
  return (
    <main style={{ padding: 16 }}>
      <h2 style={{ margin: 0 }}>Poly-sniper — Insider leaderboard</h2>
      <div style={{ opacity: 0.7, marginTop: 6, fontSize: 12 }}>
        Updated: {new Date(data.updatedAt).toLocaleString()}
      </div>

      <div style={{ marginTop: 12, overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 13 }}>
          <thead>
            <tr>
              {['Wallet', 'Score', 'Market', 'Outcome', 'Volume($)', 'Nonce', 'FirstTx', 'Reasons'].map((h) => (
                <th key={h} style={{ textAlign: 'left', borderBottom: '1px solid #ddd', padding: '8px 6px' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.insiders.map((r) => (
              <tr key={r.walletAddress}>
                <td style={{ padding: '8px 6px', borderBottom: '1px solid #f0f0f0', whiteSpace: 'nowrap' }}>
                  <a href={`https://polygonscan.com/address/${r.walletAddress}`} target="_blank" rel="noreferrer">
                    {r.walletAddress.slice(0, 6)}…{r.walletAddress.slice(-4)}
                  </a>
                </td>
                <td style={{ padding: '8px 6px', borderBottom: '1px solid #f0f0f0' }}>{r.score.toFixed(2)}</td>
                <td style={{ padding: '8px 6px', borderBottom: '1px solid #f0f0f0' }}>{r.lastBet.marketName}</td>
                <td style={{ padding: '8px 6px', borderBottom: '1px solid #f0f0f0' }}>{r.lastBet.outcome}</td>
                <td style={{ padding: '8px 6px', borderBottom: '1px solid #f0f0f0' }}>{r.lastBet.volumeUsd.toFixed(2)}</td>
                <td style={{ padding: '8px 6px', borderBottom: '1px solid #f0f0f0' }}>{r.walletSnapshot.nonce}</td>
                <td style={{ padding: '8px 6px', borderBottom: '1px solid #f0f0f0' }}>
                  {r.walletSnapshot.firstTxTimestamp
                    ? new Date(r.walletSnapshot.firstTxTimestamp * 1000).toLocaleDateString()
                    : 'n/a'}
                </td>
                <td style={{ padding: '8px 6px', borderBottom: '1px solid #f0f0f0' }}>{r.reasons.join(', ')}</td>
              </tr>
            ))}
            {data.insiders.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ padding: '10px 6px', opacity: 0.7 }}>
                  No insider records yet. Run the pipeline (MOCK_MODE=1) to generate sample data.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </main>
  );
}

