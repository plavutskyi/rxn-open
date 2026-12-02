/**
 * What `/api/elysium` answers, as the section's page reads it: the server's shapes
 * (`lib/reads/elysium/hub.ts`), written here again because a page never imports the reads — it asks for them.
 */

export type Missing = 'network' | 'holders' | 'code' | 'trades' | 'prices' | 'balance' | 'head';
export type Block = Readonly<{ height: number; at: string | null; ageSec: number | null; rpc: 'own' | 'public' }> | null;
export type Refusal = Readonly<{ ok: false; code: 'off' | 'source' | 'spent' | 'unlisted'; retryInSec: number }>;
export type Answer<T> = Readonly<{ ok: true; data: T }> | Refusal;

export type FlagCode = 'liquidity-under-1k' | 'created-under-1h' | 'top10-holders' | 'symbol-of-canonical' | 'can-mint' | 'upgradeable' | 'liquidity-locked';
export type Flag = Readonly<{ code: FlagCode; value: number | string; fact: string; tone: 'risk' | 'warn' | 'info' }>;
export type Unchecked = 'mint' | 'upgradeable' | 'holders';

export type RadarToken = Readonly<{
  address: string;
  symbol: string | null;
  name: string | null;
  pool: string;
  dex: string | null;
  quote: string | null;
  createdAt: string | null;
  ageMinutes: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  trades24h: number | null;
  poolPriceUsd: number | null;
  change24hPct: number | null;
  holders: Readonly<{ count: number | null; top10Pct: number | null }> | null;
  mint: 'found' | 'none' | null;
  upgradeable: boolean | null;
  lockedPct: number | null;
  flags: readonly Flag[];
  risk: number;
  unchecked: readonly Unchecked[];
}>;

export type Radar = Readonly<{
  asOf: string;
  block: Block;
  stale: boolean;
  network: Readonly<{ tvlUsd: number | null; tvlChange24hPct: number | null; bridgeUsd: number | null; bridgeHype: number | null; transactions24h: number | null }> | null;
  tokens: readonly RadarToken[];
  unread: number;
  missing: readonly Missing[];
}>;

export type BoardRow = Readonly<{ trader: string; volumeUsd: number; trades: number; buys: number; sells: number; tokens: number; realizedUsd: number | null; roundTrips: number; lastAt: number }>;
export type Board = Readonly<{
  asOf: string;
  block: Block;
  stale: boolean;
  pools: readonly Readonly<{ pool: string; name: string | null; dex: string | null; volume24hUsd: number | null; read: number }>[];
  from: string | null;
  to: string | null;
  cut: boolean;
  traders: number;
  trades: number;
  volumeUsd: number;
  byVolume: readonly BoardRow[];
  byRealized: readonly BoardRow[];
  unread: number;
  missing: readonly Missing[];
}>;

export type Holding = Readonly<{ symbol: string; address: string; amount: string | null; usd: number | null; priceUsd: number | null }>;
export type Balance = Readonly<{ address: string; asOf: string; block: Block; holdings: readonly Holding[]; totalUsd: number | null; complete: boolean; unpriced: readonly string[]; missing: readonly Missing[] }>;

/** A sale simulated on Elysium (`lib/reads/elysium/sell-check.ts`). */
export type SellCheck = Readonly<
  | { verdict: 'passed'; buyTaxPct: number; transferTaxPct: number; sellTaxPct: number }
  | { verdict: 'failed'; at: 'buy' | 'transfer' | 'sale' }
  | { verdict: 'unchecked'; why: 'no-pool' | 'no-manager' | 'pool-empty' | 'not-read' | 'spent' }
>;
export type SellAnswer = Readonly<{ token: string; pool: string | null; dex: string | null; holder: string | null; check: SellCheck; run: Readonly<{ sent: string; bought: string; moved: string; sold: string }> | null; asOf: string; block: Block }>;

/** What the server tells the page of its moving money: whether RXN's bridge serves Elysium here, and its own bridge's days. */
export type Move = Readonly<{ on: boolean; exitDays: number; maxLossPct: number }>;
