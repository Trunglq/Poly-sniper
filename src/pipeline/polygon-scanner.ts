import type { Address, WalletData } from '../types.js';
import { PolygonscanClient } from '../adapters/polygon-polygonscan.js';
import { logInfo, logWarn } from './logger.js';

function isMockMode(): boolean {
  return process.env.MOCK_MODE === '1';
}

function mockWallet(address: Address): WalletData {
  const now = Math.floor(Date.now() / 1000);
  return {
    address,
    nonce: 3,
    firstTxTimestamp: now - 2 * 24 * 60 * 60,
    tokenBalances: { usdc: 0.2, pol: 12.34 },
  };
}

export async function scanWallet(address: Address): Promise<WalletData> {
  if (isMockMode()) {
    const w = mockWallet(address);
    logInfo('Scanner mock mode', { address, nonce: w.nonce });
    return w;
  }

  const apiKey = process.env.ETHERSCAN_API_KEY ?? process.env.POLYGONSCAN_API_KEY;
  if (!apiKey) {
    logWarn('POLYGONSCAN_API_KEY missing (wallet scan disabled)', { address });
    throw new Error('POLYGONSCAN_API_KEY missing');
  }
  const client = new PolygonscanClient({ apiKey, chainId: 137 });
  const data = await client.getWalletData(address);
  logInfo('Scanned wallet', { address, nonce: data.nonce, firstTxTimestamp: data.firstTxTimestamp });
  return data;
}

