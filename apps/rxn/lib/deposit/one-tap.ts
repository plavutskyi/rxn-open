/**
 * The deposit window's one card: from «I came» to «I trade» in as few presses as there can be. What the card
 * says is decided here, from what was read — the Hyperliquid account, and the connected wallet on the networks RXN's
 * bridge already serves (`lib/bridge`, Relay) — and nothing here sends or signs:
 *
 * - **Money already on Hyperliquid** and trading not on yet — no deposit at all: «Your $X on Hyperliquid is ready»
 *   (`ready`), one button that does only what is left (turn trading on) and leads to the ticket.
 * - **Money in the wallet** — the card offers one move (`move`): the wallet's balances on the card's networks
 *   (`CARD_CHAINS`), each priced (a dollar coin at a dollar, a network's own coin at Hyperliquid's middle for it), those
 *   worth moving (`MIN_MOVE_USD`, what can go after the gas a coin keeps — `engine/deposit-move.ts`) ranked USDC first,
 *   then the other dollar coins, then the coins; on each rank the cheaper network first (`CARD_CHAINS`' order), then the
 *   larger balance. The first few are quoted by this site's server, and of the quoted the cheapest wins — on a tie within
 *   a few cents the better rank, then the faster (`bestQuoted`).
 * - **Something, but under what is worth moving** (`short`) — the coin for gas, dust: said as that.
 * - **Nothing** (`empty`) — where to send money to, honestly.
 *
 * How many signatures the press asks for is counted from the server's quote — one per step the wallet carries out — and
 * from what turning trading on still needs (the RXN key, RXN's fee): said before the press, never more than that.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { firstMoveUnits, routeTotalUsd, sendableUnits, unitsUsd } from '../../engine/deposit-move.ts';
import { HYPERCORE, SOLANA, type BridgeChain, type Token } from '../bridge/chains.ts';
import { PERPS_USDC, SPOT_USDC } from '../bridge/check.ts';
import type { PageQuote, QuoteError } from '../bridge/client.ts';
import type { Access } from '../trading/store.ts';

/**
 * The networks the card reads, the cheapest to move from first: Arbitrum and Base (cents), Optimism, HyperEVM, Solana,
 * Polygon, BNB, Avalanche — and Ethereum last, whose gas is the dearest. Only those the bridge lists as a source.
 */
export const CARD_CHAINS: readonly number[] = [42161, 8453, 10, 999, SOLANA, 137, 56, 43114, 1];

/** The least worth moving, in dollars: under it the card says the wallet holds too little. */
export const MIN_MOVE_USD = 5;

/** How many of the ranked balances the server is asked to quote before the card picks one. */
export const QUOTED = 3;

/** Two quotes this close in dollars cost the same: the better rank wins (USDC first), then the faster. */
export const SAME_COST_USD = 0.05;

/** A network's own coin by Relay's name for it, and the coin of Hyperliquid's middles that prices it. */
const COIN_MIDS: Readonly<Record<string, string>> = { eth: 'ETH', sol: 'SOL', bnb: 'BNB', avax: 'AVAX', matic: 'POL', pol: 'POL', hype: 'HYPE' };

/** Dollar coins: USDC first, then the rest. */
const DOLLARS: readonly string[] = ['usdc', 'usdt'];

export type Holding = Readonly<{
  chain: BridgeChain;
  token: Token;
  /** What the wallet holds, in the token's whole units. */
  units: bigint;
  /** A network's own coin (the gas). */
  native: boolean;
  /** The token's price in dollars; null — unpriced. */
  price: number | null;
  /** What it is worth; null — unpriced. */
  usd: number | null;
}>;

/** What the card reads on a network: its own coin and its dollar coins, as the bridge features them. */
export function tokensToRead(chain: BridgeChain): readonly Token[] {
  const dollars = chain.featured.filter((t) => t.asset !== null && DOLLARS.includes(t.asset));
  return [chain.native, ...dollars].filter((t, i, all) => all.findIndex((u) => u.address === t.address) === i);
}

/** A token's price in dollars: a dollar coin at a dollar, a network's own coin at Hyperliquid's middle; null — unpriced. */
export function priceOf(token: Token, native: boolean, mids: Readonly<Record<string, number>>): number | null {
  if (token.asset !== null && DOLLARS.includes(token.asset)) return 1;
  if (!native) return null;
  const coin = token.asset ? COIN_MIDS[token.asset] : undefined;
  const mid = coin ? mids[coin] : undefined;
  return typeof mid === 'number' && Number.isFinite(mid) && mid > 0 ? mid : null;
}

/** Hyperliquid's middles (`allMids`) as numbers, the coins the card prices with; anything else is left out. */
export function midsOf(answer: unknown): Readonly<Record<string, number>> {
  const out: Record<string, number> = {};
  if (!answer || typeof answer !== 'object') return out;
  for (const coin of new Set(Object.values(COIN_MIDS))) {
    const v = Number((answer as Record<string, unknown>)[coin]);
    if (Number.isFinite(v) && v > 0) out[coin] = v;
  }
  return out;
}

/** What the wallet holds on a network, from the server's balances (base units by token address); nothing held is left out. */
export function holdingsOf(chain: BridgeChain, balances: Readonly<Record<string, string>> | null, mids: Readonly<Record<string, number>>): readonly Holding[] {
  if (!balances) return [];
  const out: Holding[] = [];
  for (const token of tokensToRead(chain)) {
    const raw = balances[token.address] ?? balances[token.address.toLowerCase()];
    if (typeof raw !== 'string' || !/^\d{1,80}$/.test(raw)) continue;
    const units = BigInt(raw);
    if (units <= 0n) continue;
    const native = token.address === chain.native.address;
    const price = priceOf(token, native, mids);
    out.push({ chain, token, units, native, price, usd: unitsUsd(units, token.decimals, price) });
  }
  return out;
}

/** A balance worth moving: what can go of it (after the gas a coin keeps) and its worth, its rank and the first offer. */
export type Candidate = Readonly<{
  holding: Holding;
  sendable: bigint;
  sendableUsd: number;
  /** 0 — USDC, 1 — another dollar coin, 2 — a network's own coin. */
  kind: 0 | 1 | 2;
  /** The first amount the card offers, in the token's units. */
  offer: bigint;
}>;

const kindOf = (h: Holding): 0 | 1 | 2 => (h.token.asset === 'usdc' ? 0 : h.token.asset !== null && DOLLARS.includes(h.token.asset) ? 1 : 2);
const chainRank = (id: number) => {
  const at = CARD_CHAINS.indexOf(id);
  return at < 0 ? CARD_CHAINS.length : at;
};

/** The balances worth moving, best first: USDC, other dollar coins, the coins; the cheaper network, then the larger. */
export function candidatesOf(holdings: readonly Holding[], min = MIN_MOVE_USD): readonly Candidate[] {
  const out: Candidate[] = [];
  for (const h of holdings) {
    if (h.price === null || h.chain.id === HYPERCORE || !h.chain.from) continue;
    const sendable = sendableUnits(h.units, h.native);
    const sendableUsd = unitsUsd(sendable, h.token.decimals, h.price);
    if (sendableUsd === null || sendableUsd < min) continue;
    out.push({ holding: h, sendable, sendableUsd, kind: kindOf(h), offer: firstMoveUnits(sendable, h.token.decimals, h.price) });
  }
  return out.sort((a, b) => a.kind - b.kind || chainRank(a.holding.chain.id) - chainRank(b.holding.chain.id) || b.sendableUsd - a.sendableUsd);
}

/** A candidate with the server's answer for its offer: a quote, or why there is none. */
export type Quoted = Readonly<{ candidate: Candidate; quote: PageQuote | null; error: QuoteError | null }>;

/** What a quote costs the person: the route's loss and the network's fee on top (`engine/deposit-move.ts`). */
export const quoteCostUsd = (quote: PageQuote): number | null => routeTotalUsd(quote.cost?.lossUsd ?? null, quote.fees.gasUsd);

/**
 * The route the card offers, of the quoted: the cheapest; on a tie within `SAME_COST_USD`, the better rank (USDC first),
 * then the faster. A quote whose cost is unpriced comes after every priced one. Null — none was quoted.
 */
export function bestQuoted(list: readonly Quoted[]): Quoted | null {
  const quoted = list.filter((q): q is Quoted & { quote: PageQuote } => q.quote !== null);
  if (quoted.length === 0) return null;
  const costOf = (q: Quoted & { quote: PageQuote }) => quoteCostUsd(q.quote) ?? Number.POSITIVE_INFINITY;
  return [...quoted].sort((a, b) => {
    const ca = costOf(a);
    const cb = costOf(b);
    /* Priced before unpriced; then the cheaper, unless within a few cents. */
    if (Number.isFinite(ca) !== Number.isFinite(cb)) return Number.isFinite(ca) ? -1 : 1;
    if (Math.abs(ca - cb) > SAME_COST_USD) return ca - cb;
    const sa = a.quote.seconds ?? Number.MAX_SAFE_INTEGER;
    const sb = b.quote.seconds ?? Number.MAX_SAFE_INTEGER;
    return a.candidate.kind - b.candidate.kind || sa - sb || (Number.isFinite(ca) ? ca - cb : 0);
  })[0]!;
}

/** What the card shows. */
export type Card =
  | Readonly<{ kind: 'reading' }>
  /** Money on Hyperliquid, trading not on yet: pick it up — no deposit. */
  | Readonly<{ kind: 'ready'; usd: number }>
  /** The wallet holds money worth moving: the ranked balances. */
  | Readonly<{ kind: 'move'; candidates: readonly Candidate[] }>
  /** The wallet holds something, under what is worth moving (the gas, dust). */
  | Readonly<{ kind: 'short'; holdings: readonly Holding[] }>
  /** Nothing anywhere. */
  | Readonly<{ kind: 'empty' }>;

/** The steps where the account stands that turning trading on still has left: the key, RXN's fee — or nothing. */
const LEFT_TO_ENABLE: readonly Access[] = ['off', 'replaced', 'fee'];

/**
 * The card for what was read. `hlUsd` — what the Hyperliquid account is worth (null — unread); `holdings` — the wallet's
 * balances on the card's networks (null — still read); `add` — the person asked to add money though some is there.
 */
export function cardOf(input: Readonly<{ access: Access; hlUsd: number | null; holdings: readonly Holding[] | null; add?: boolean; min?: number }>): Card {
  const { access, hlUsd, holdings } = input;
  if (!input.add && hlUsd !== null && hlUsd > 0 && LEFT_TO_ENABLE.includes(access)) return { kind: 'ready', usd: hlUsd };
  /* Whether the money on Hyperliquid is to be picked up is known only once the account was read. */
  if (access === 'loading' || holdings === null) return { kind: 'reading' };
  const candidates = candidatesOf(holdings, input.min ?? MIN_MOVE_USD);
  if (candidates.length > 0) return { kind: 'move', candidates };
  const held = holdings.filter((h) => h.units > 0n);
  return held.length > 0 ? { kind: 'short', holdings: held } : { kind: 'empty' };
}

/** What turning trading on still needs: the RXN key, RXN's fee. */
export type Enabling = Readonly<{ key: boolean; fee: boolean }>;

/** The signatures a press asks for: one per step of the route the wallet carries out, and one per approval still needed. */
export function signaturesOf(quote: Pick<PageQuote, 'steps'> | null, enabling: Enabling): Readonly<{ move: number; enable: number; total: number }> {
  const move = quote ? quote.steps.length : 0;
  const enable = (enabling.key ? 1 : 0) + (enabling.fee ? 1 : 0);
  return { move, enable, total: move + enable };
}

/** What a fresh quote at the press may move from the one on screen before it is shown again rather than signed: 0.5 %. */
export const MOVED_BPS = 50n;

/**
 * The quote asked again at the press, against the one the person saw: `ok` — sign it; `moved` — what arrives or its floor
 * fell more than `MOVED_BPS`, shown first and signed only on another press; `changed` — not the same amount or the same
 * account, never signed.
 */
export function freshCheck(shown: Pick<PageQuote, 'to'>, fresh: Pick<PageQuote, 'to' | 'from' | 'recipient'>, units: bigint, recipient: string): 'ok' | 'moved' | 'changed' {
  if (fresh.recipient.toLowerCase() !== recipient.toLowerCase() || fresh.from.units !== units.toString()) return 'changed';
  const keep = (v: string) => (BigInt(v) * (10_000n - MOVED_BPS)) / 10_000n;
  return BigInt(fresh.to.units) < keep(shown.to.units) || BigInt(fresh.to.min) < keep(shown.to.min) ? 'moved' : 'ok';
}

/** USDC on the account a deposit lands in: spot's for a unified account, the perps' for every other. */
export const landingUsdc = (unified: boolean): string => (unified ? SPOT_USDC : PERPS_USDC);

/** Base units as dollars of a token of `decimals` places (USDC on Hyperliquid has 8). */
export const dollarsOf = (units: string, decimals: number): number => unitsUsd(BigInt(units), decimals, 1) ?? 0;
