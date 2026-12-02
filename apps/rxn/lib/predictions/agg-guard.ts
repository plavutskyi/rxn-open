/**
 * What the person's wallet is asked to sign on an AGG fill, read before it is asked: only what this trade
 * needs, on this trade's venues, never more than it spends — anything else is refused and nothing is signed.
 *
 * The venues' own published contracts come with the quote (`VenueBook`, from the server's register): the chain each
 * venue trades on, the token a buy pays with and its decimals, the contracts a buy approves, the order domains it signs.
 * A step is held to the book of its own venue, and that venue must be on the route:
 *
 * - **A transaction** sends no native value, on the venue's chain, and calls the venue's own token: `approve` to one of
 *   the venue's contracts — unlimited only where the venue's exchange takes one, as AGG documents (Limitless, Predict,
 *   Myriad); else no more than the trade, in the token's own decimals. Any other call is refused.
 * - **A Safe transaction**, signed as a hash or as typed data: a plain call (`operation` 0), no value, its call as above.
 * - **Typed data**, by kind and nothing else: a venue's order on its own domain — a buy (`side` 0), open to any taker,
 *   paying no more than the person asked to spend and no more a share than the quote's worst level with its slippage
 *   (`priceCap`, $1 at most); or, in a fill that sells (`sellShares`), a sale (`side` 1) of the position's own token by
 *   the person's own wallet, giving no more shares than were sold and none below the quote's worst bid less its slippage
 *   (`priceFloor`) — signed by the wallet itself or, on Polymarket, nested for the person's Polymarket wallet
 *   (`TypedDataSign`); that wallet's own batch of calls (`Batch`: its approvals to Polymarket's contracts, the wrap of
 *   USDC.e into pUSD, a fee to a pinned address — `guardWalletBatch`); Polymarket's `ClobAuth`; Hyperliquid's
 *   builder-fee approval (up to 0.1 %, to a builder the deployment pins), a USDC transfer to one's own account, or of a
 *   fee's size to an address the deployment pins; a move between one's own perps and spot; an ERC-2612 permit of the
 *   venue's token to its contracts, within the trade. Every other kind — Permit2, an agent's approval, a multi-sig
 *   switch — is refused.
 * - **A message** in words may be signed (a venue's sign-in); a raw hash may not.
 * - **The `agg` key** signs only a Hyperliquid order of this fill (`hl-sign-…`, venue Hyperliquid on the route).
 *
 * The figures — the trade's cap in a token's units, a fee's size, a share's most — are the engine's
 * (`engine/agg-limits.ts`). The pinned addresses travel with the quote's books from the server (`RXN_AGG_HL_BUILDERS`,
 * `RXN_AGG_FEE_TO`): none pinned, no builder approval and no fee to anyone else is signed.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { AGG_FEE_SHARE, AGG_ROOM, MAX_UINT256, sharesRaw, usdOfRaw, withinFeeUsd, withinOrderPrice, withinSalePrice, withinTrade, withinTradeUsd } from '../../engine/agg-limits.ts';

/** A venue's published contracts, as the server's register names them for a quote. */
export type VenueBook = Readonly<{
  venue: string;
  chainId: number;
  /** The tokens a buy pays with, and their decimals. */
  collateral: readonly Readonly<{ address: string; decimals: number }>[];
  /** The contracts a buy approves: its exchange(s), its adapter. */
  spenders: readonly string[];
  /** The domains its orders are signed on — with the version each exchange signs under, where the register names it. */
  orderDomains: readonly Readonly<{ name: string; verifyingContract: string; version?: string }>[];
  /** Its exchange takes an unlimited approval, as AGG documents it. */
  unlimitedApproval: boolean;
  /** The most one share of this quote may cost in this venue's order, set by the server from the quote's own levels; absent, $1. */
  priceCap?: number;
  /**
   * The least one share of a sale may bring in this venue's order, set by the server from the quote's own bids
   * (`engine/agg-limits.ts` `orderPriceFloor`); absent, no sale is signed on this venue.
   */
  priceFloor?: number;
  /** The builders a Hyperliquid builder-fee approval may name: the deployment's pinned ones. */
  builders?: readonly string[];
  /** The addresses a fee may be sent to: the deployment's pinned ones. */
  feeTo?: readonly string[];
  /**
   * The venue's own ids of the outcome this quote buys there (its token), when the server could read them for the event:
   * an order naming another is refused. Absent — the fill holds every order on the venue to one token (`agg-fill.ts`).
   */
  tokenIds?: readonly string[];
}>;

export type GuardLimits = Readonly<{
  /** What the trade takes, in dollars, as the review said it. */
  spendUsd: number;
  /**
   * What the person asked to spend, in dollars — the sum they typed. The trade's money on its way to the venue (a
   * transfer of their own to the bridge, a move between their own accounts) carries the venue's and the bridge's fees
   * too, which the ticket's sum of the shares does not: it is held to this, the person's own figure. Absent — to
   * `spendUsd` alone.
   */
  askedUsd?: number;
  /** The deployment's most for one buy (`RXN_AGG_MAX_USD`), as the status says it: every order of the fill together stays under it. */
  maxUsd?: number;
  /** RXN's rate on a buy (`RXN_AGG_FEE_BIPS`), as the status says it: a fee's step pays no more than it of what was asked. */
  feeBips?: number;
  /**
   * A sale of the person's own position: the shares the review sold. Every order of the fill is then a sale — of the
   * position's own token (`VenueBook.tokenIds`, which a sale must have), by the person's own wallet, giving no more shares
   * than these together and none below the book's floor (`priceFloor`); a buy is refused. Absent — a buy, and every sale
   * is refused.
   */
  sellShares?: number;
  /**
   * A withdrawal from the person's Polymarket wallet to their own address (`guardWithdrawBatch`): at most this many units
   * of its six-decimal dollar tokens, as a decimal string. Every step is then that wallet's own batch, paying out only to
   * the person's own address; anything else is refused. Absent — a trade.
   */
  withdrawRaw?: string;
  /** The venues of this fill's route. */
  venues: readonly string[];
  /** The route's venues' published contracts. */
  books: readonly VenueBook[];
}>;

/**
 * A step allowed, with what the page says on it; `share` — a fee's share the step pays to an address no one pinned (the
 * venue router's own, AGG's platform share), said for the record so the address can be checked and pinned.
 */
export type Guarded = Readonly<{ ok: true; detail: string | null; share?: Readonly<{ to: string; raw: string }>; moved?: Moved } | { ok: false; why: GuardRefusal }>;

/**
 * What a withdrawal's step pays the person (`guardWithdrawBatch`): the units of six-decimal dollars it moves, and the
 * tokens they arrive as — summed over every step of the withdrawal, and said after it, as they are.
 */
export type Moved = Readonly<{ raw: string; tokens: readonly ('USDC' | 'USDC.e' | 'pUSD')[] }>;
export type GuardRefusal = 'value' | 'call' | 'amount' | 'operation' | 'recipient' | 'agent' | 'shape' | 'venue' | 'chain' | 'kind' | 'side' | 'taker' | 'price' | 'outcome';

const SELECTORS = { approve: '095ea7b3', transfer: 'a9059cbb', setApprovalForAll: 'a22cb465' } as const;
const same = (a: unknown, b: string) => typeof a === 'string' && a.toLowerCase() === b.toLowerCase();
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const usd = (n: number) => `$${n.toFixed(2)}`;
const no = (why: GuardRefusal): Guarded => ({ ok: false, why });

/**
 * Where a buy on another network may be paid from the person's Hyperliquid account: the bridge's own depository on
 * Hyperliquid, as the bridge itself publishes it — Relay, `GET https://api.relay.link/chains`, the chain `hyperliquid`
 * (id 1337), `protocol.v2.depository`. A transfer there is the trade's money leaving for the venue; any other address
 * that is not the person's own is refused. An address added here must be read from the bridge's own list, never from a
 * request.
 */
export const HL_BRIDGE_DEPOSITORIES: readonly string[] = ['0x66cf0aace1b4e562593bec10ec7868fba9932224'];

/** The addresses the deployment pins for this fill, from every book of its route: builders, or where a fee may go. */
const pinned = (limits: GuardLimits, key: 'builders' | 'feeTo'): readonly string[] => limits.books.flatMap((b) => b[key] ?? []);
const ZERO = /^0x0{40}$/i;
/** The most the trade's own money may be on its way: what the person asked to spend, never less than the ticket's sum. */
const moneyCap = (limits: GuardLimits): number => Math.max(limits.spendUsd, typeof limits.askedUsd === 'number' && Number.isFinite(limits.askedUsd) ? limits.askedUsd : 0);
/**
 * The most the orders of one fill may pay together, in dollars: what the person asked to spend, never more than the
 * deployment's most for one buy — each with the room every sum has, to the cent.
 */
export function ordersCapUsd(limits: GuardLimits): number {
  const most = typeof limits.maxUsd === 'number' && Number.isFinite(limits.maxUsd) && limits.maxUsd > 0 ? limits.maxUsd : Infinity;
  const cap = Math.min(moneyCap(limits), most);
  return Number.isFinite(cap) ? Math.ceil(cap * AGG_ROOM * 100 - 1e-9) / 100 : 0;
}

/** A buy, as a venue's order writes it: `side` 0, or the word. */
const isBuy = (side: unknown) => side === 0 || side === 0n || side === '0' || (typeof side === 'string' && side.toUpperCase() === 'BUY');
/** What a sale may sign: the order (plain, or nested for the Polymarket wallet), the order book's sign-in, that wallet's own batch. */
const SALE_KINDS: readonly string[] = ['Order', 'TypedDataSign', 'ClobAuth', 'Batch'];
/** A sale, as a venue's order writes it: `side` 1, or the word. */
const isSell = (side: unknown) => side === 1 || side === 1n || side === '1' || (typeof side === 'string' && side.toUpperCase() === 'SELL');

/** The book of a step's venue — only when that venue is on the route. */
export function bookOf(venue: string, limits: GuardLimits): VenueBook | null {
  if (!limits.venues.includes(venue)) return null;
  return limits.books.find((b) => b.venue === venue) ?? null;
}

/** An ERC-20 call, read: what it calls, to whom, how much; null when the data is not one of the calls a fill makes. */
export function readCall(data: string | null): Readonly<{ call: keyof typeof SELECTORS; to: string; amount: bigint | null }> | null {
  if (!data || !/^0x[0-9a-fA-F]*$/.test(data) || data.length < 10) return null;
  const selector = data.slice(2, 10).toLowerCase();
  const call = (Object.keys(SELECTORS) as (keyof typeof SELECTORS)[]).find((k) => SELECTORS[k] === selector);
  if (!call || data.length !== 10 + 128) return null;
  const to = `0x${data.slice(10 + 24, 10 + 64)}`;
  const word = BigInt(`0x${data.slice(10 + 64, 10 + 128)}`);
  return { call, to, amount: call === 'setApprovalForAll' ? null : word };
}

/** One call to `token` on the venue's chain: an approval of the venue's own token to one of its contracts, held to the trade. */
function guardCall(token: string, data: string | null, book: VenueBook, limits: GuardLimits): Guarded {
  const call = readCall(data);
  if (!call) return no('call');
  if (call.call !== 'approve') return no('call');
  const paid = book.collateral.find((c) => same(token, c.address));
  if (!paid) return no('recipient');
  if (!book.spenders.some((s) => same(call.to, s))) return no('recipient');
  if (call.amount === MAX_UINT256) return book.unlimitedApproval ? { ok: true, detail: `→ ${short(call.to)} · ∞` } : no('amount');
  if (call.amount === null || !withinTrade(call.amount, limits.spendUsd, paid.decimals)) return no('amount');
  const dollars = usdOfRaw(call.amount, paid.decimals);
  return { ok: true, detail: `→ ${short(call.to)} · ${dollars !== null ? usd(dollars) : ''}` };
}

/** A transaction the wallet sends: on its venue's chain, no native value, one approval as above. */
export function guardTransaction(tx: Readonly<{ chainId: number; to: string; value: string; data: string | null }>, venue: string, limits: GuardLimits): Guarded {
  const book = bookOf(venue, limits);
  if (!book) return no('venue');
  if (tx.chainId !== book.chainId) return no('chain');
  if (!/^0*$/.test(tx.value)) return no('value');
  return guardCall(tx.to, tx.data, book, limits);
}

/** A Safe transaction: a plain call, no value, on its venue's chain, its call as above. */
export function guardSafe(message: Record<string, unknown>, chainId: number | null, venue: string, limits: GuardLimits): Guarded {
  const book = bookOf(venue, limits);
  if (!book) return no('venue');
  if (chainId !== null && chainId !== book.chainId) return no('chain');
  if (Number(message.operation ?? NaN) !== 0) return no('operation');
  if (!/^0*$/.test(String(message.value ?? ''))) return no('value');
  const to = typeof message.to === 'string' ? message.to : null;
  const data = typeof message.data === 'string' ? message.data : null;
  if (!to || !data) return no('shape');
  return guardCall(to, data, book, limits);
}

const usdField = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const bigField = (v: unknown): bigint | null => {
  try {
    return typeof v === 'bigint' ? v : typeof v === 'number' && Number.isInteger(v) ? BigInt(v) : typeof v === 'string' && /^(\d+|0x[0-9a-fA-F]+)$/.test(v) ? BigInt(v) : null;
  } catch {
    return null;
  }
};

type Typed = Readonly<{ domain?: Record<string, unknown>; types?: unknown; primaryType: string; message: Record<string, unknown> }>;

/**
 * Polymarket's own contracts on Polygon, as Polymarket publishes them (its client's production environment and its
 * Protocol V2 contract list) and AGG names them for wallets that check what they sign. Each is named here by what the
 * person's Polymarket wallet may grant it, and nothing else.
 */
export const POLYMARKET = {
  /** pUSD, the collateral every Polymarket buy pays with; USDC and USDC.e are wrapped into it one to one. */
  pusd: '0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB',
  usdce: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
  usdc: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
  /** The permissionless wrap: takes USDC or USDC.e from the caller and mints pUSD to the address it names. */
  onramp: '0x93070a847efEf7F70739046A929D47a521F5B8ee',
  /**
   * The permissionless unwrap (`CollateralOfframp`, its code read on Polygon): takes pUSD from the caller and pays USDC or
   * USDC.e to the address it names — how a buy's fee leaves the person's Polymarket wallet.
   */
  offramp: '0x2957922Eb93258b93368531d39fAcCA3B4dC5854',
  /** Where positions are held: the conditional tokens of the older markets, and Protocol V2's PositionManager. */
  ctf: '0x4D97DCd97eC945f40cF65F87097ACe5EA0476045',
  positionManager: '0x006F54F7f9A22e0000CC2AB60031000000ae9fEF',
  standardExchange: '0xE111180000d2663C0091e4f400237545B87B996B',
  negRiskExchange: '0xe2222d279d744050d28e00520010520000310F59',
  negRiskAdapter: '0xd91E80cF2E7be2e162c6513ceD06f1dD0dA35296',
  collateralAdapter: '0xAdA100Db00Ca00073811820692005400218FcE1f',
  negRiskCollateralAdapter: '0xadA2005600Dec949baf300f4C6120000bDB6eAab',
  /*
   * The pair Polymarket's exchange repository lists: live on Polygon too, and pUSD names it a wrapper as it names the pair
   * above (both read on chain, 20.11.2026) — a setup may name either.
   */
  collateralAdapterV2: '0xADa100874d00e3331D00F2007a9c336a65009718',
  negRiskCollateralAdapterV2: '0xAdA200001000ef00D07553cEE7006808F895c6F1',
  exchangeV3: '0xe3333700cA9d93003F00f0F71f8515005F6c00Aa',
  router: '0x12121212006e4CD160D18e3f00711DA5c3372600',
  binaryModule: '0x1000008dD9001B968442c1000017eaE6E0dA00Ba',
  negRiskModule: '0x200000900045e3B6259600682756002200028933',
  /** Never granted anything: an operator approval would let it move every position in the wallet. */
  autoRedeemer: '0xa1200000d0002264C9a1698e001292D00E1b00af',
} as const;

export const POLYMARKET_ROUTER = POLYMARKET.router;
export const POLYMARKET_AUTO_REDEEMER = POLYMARKET.autoRedeemer;
/** Where Polymarket positions are held: Protocol V2's PositionManager, and the conditional tokens of its older markets. */
export const POLYMARKET_POSITIONS: readonly string[] = [POLYMARKET.positionManager, POLYMARKET.ctf];

/**
 * What a Polymarket wallet may grant, token by token — the approvals Polymarket's own client requires for trading, less
 * two it also asks for: the AutoRedeemer, which AGG says it never approves (an operator approval would let it move every
 * position in the wallet; AGG redeems itself), and the perps deposit, which is no prediction's and not among the grants
 * AGG documents for a setup. Both stay refused: a setup naming either is held whole, said in the log call by call, and
 * moves nothing. pUSD to the exchanges, adapters and router; the older markets' positions to the exchanges, adapters
 * and modules; Protocol V2's positions to its exchange and router; USDC and USDC.e only to the wrap, which turns them
 * into pUSD in the same wallet.
 */
const POLYMARKET_GRANTS: readonly Readonly<{ token: string; call: 'approve' | 'setApprovalForAll'; to: readonly string[] }>[] = [
  { token: POLYMARKET.pusd, call: 'approve', to: [POLYMARKET.standardExchange, POLYMARKET.negRiskExchange, POLYMARKET.negRiskAdapter, POLYMARKET.collateralAdapter, POLYMARKET.negRiskCollateralAdapter, POLYMARKET.collateralAdapterV2, POLYMARKET.negRiskCollateralAdapterV2, POLYMARKET.exchangeV3, POLYMARKET.router] },
  { token: POLYMARKET.usdce, call: 'approve', to: [POLYMARKET.onramp] },
  { token: POLYMARKET.usdc, call: 'approve', to: [POLYMARKET.onramp] },
  { token: POLYMARKET.ctf, call: 'setApprovalForAll', to: [POLYMARKET.standardExchange, POLYMARKET.negRiskExchange, POLYMARKET.negRiskAdapter, POLYMARKET.collateralAdapter, POLYMARKET.negRiskCollateralAdapter, POLYMARKET.collateralAdapterV2, POLYMARKET.negRiskCollateralAdapterV2, POLYMARKET.binaryModule, POLYMARKET.negRiskModule] },
  { token: POLYMARKET.positionManager, call: 'setApprovalForAll', to: [POLYMARKET.exchangeV3, POLYMARKET.router] },
];

/** The wrap's own call: `wrap(address asset, address to, uint256 amount)`. */
const WRAP_SELECTOR = '62355638';
/** The unwrap's own call: `unwrap(address asset, address to, uint256 amount)`. */
const UNWRAP_SELECTOR = '8cc7104f';

/**
 * The most a fee's step may pay, in the token's six decimals: RXN's rate of what the person asked to spend, and one unit
 * for rounding; where the rate is not said, a fee's share of the ticket's sum, as before.
 */
export function feeCapRaw(limits: GuardLimits): bigint {
  const asked = typeof limits.askedUsd === 'number' && Number.isFinite(limits.askedUsd) && limits.askedUsd > 0 ? limits.askedUsd : limits.spendUsd;
  if (typeof limits.feeBips === 'number' && Number.isInteger(limits.feeBips) && limits.feeBips >= 0 && limits.feeBips <= 500) return BigInt(Math.floor(asked * limits.feeBips * 100 + 1e-6)) + 1n;
  return BigInt(Math.floor(limits.spendUsd * AGG_FEE_SHARE * 1e6 + 1e-6));
}

const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

type Field = Readonly<{ name: string; type: string }>;
/** A typed domain's own fields, in EIP-712's order; a domain names some of them, in this order. */
const DOMAIN_TYPE: readonly Field[] = [
  { name: 'name', type: 'string' },
  { name: 'version', type: 'string' },
  { name: 'chainId', type: 'uint256' },
  { name: 'verifyingContract', type: 'address' },
  { name: 'salt', type: 'bytes32' },
];
const DOMAIN_FIELDS = ['name', 'version', 'chainId', 'verifyingContract'] as const;
/** The person's Polymarket wallet's batch, as Polymarket's relayer client types it. */
const DEPOSIT_WALLET_TYPES: Readonly<Record<string, readonly Field[]>> = {
  Batch: [
    { name: 'wallet', type: 'address' },
    { name: 'nonce', type: 'uint256' },
    { name: 'deadline', type: 'uint256' },
    { name: 'calls', type: 'Call[]' },
  ],
  Call: [
    { name: 'target', type: 'address' },
    { name: 'value', type: 'uint256' },
    { name: 'data', type: 'bytes' },
  ],
};
/** A Polymarket order of the current exchanges, and the same order nested for a wallet contract (ERC-7739), as Polymarket's clients type them. */
const ORDER_FIELDS: readonly Field[] = [
  { name: 'salt', type: 'uint256' },
  { name: 'maker', type: 'address' },
  { name: 'signer', type: 'address' },
  { name: 'tokenId', type: 'uint256' },
  { name: 'makerAmount', type: 'uint256' },
  { name: 'takerAmount', type: 'uint256' },
  { name: 'side', type: 'uint8' },
  { name: 'signatureType', type: 'uint8' },
  { name: 'timestamp', type: 'uint256' },
  { name: 'metadata', type: 'bytes32' },
  { name: 'builder', type: 'bytes32' },
];
const NESTED_ORDER_TYPES: Readonly<Record<string, readonly Field[]>> = {
  TypedDataSign: [
    { name: 'contents', type: 'Order' },
    { name: 'name', type: 'string' },
    { name: 'version', type: 'string' },
    { name: 'chainId', type: 'uint256' },
    { name: 'verifyingContract', type: 'address' },
    { name: 'salt', type: 'bytes32' },
  ],
  Order: ORDER_FIELDS,
};

/** An object with exactly these keys and no other. */
const exactKeys = (o: unknown, keys: readonly string[]): boolean =>
  !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(o, k));

/**
 * Whether the types a request names are exactly these — every struct, every field's name and type, in order — and its
 * domain's type, where it names one, the domain's own fields in EIP-712's order: the wallet hashes what the types say,
 * so a type of another shape would have it sign what is not read here.
 */
function canonicalTypes(types: unknown, canonical: Readonly<Record<string, readonly Field[]>>, domain: Readonly<Record<string, unknown>>): boolean {
  if (!types || typeof types !== 'object' || Array.isArray(types)) return false;
  const t = types as Record<string, unknown>;
  const fieldsAre = (got: unknown, want: readonly Field[]) =>
    Array.isArray(got) && got.length === want.length && want.every((f, i) => exactKeys(got[i], ['name', 'type']) && (got[i] as Field).name === f.name && (got[i] as Field).type === f.type);
  const structs = Object.keys(t).filter((k) => k !== 'EIP712Domain');
  if (structs.length !== Object.keys(canonical).length || !structs.every((k) => fieldsAre(t[k], canonical[k] ?? []))) return false;
  return t.EIP712Domain === undefined || fieldsAre(t.EIP712Domain, DOMAIN_TYPE.filter((f) => domain[f.name] !== undefined));
}

const word32Address = (data: string, i: number): string | null => {
  const w = data.slice(10 + i * 64, 10 + (i + 1) * 64);
  return w.length === 64 && /^0{24}/.test(w) ? `0x${w.slice(24)}` : null;
};

/**
 * Polymarket's own wallet for the person on Polygon — AGG's «deposit wallet», one per person, from which their
 * Polymarket orders are placed — signs a batch of calls the wallet then makes itself (domain `DepositWallet`, version 1;
 * `Batch(address wallet,uint256 nonce,uint256 deadline,Call[] calls)`, `Call(address target,uint256 value,bytes data)`).
 * AGG asks for one on the first trade (the approvals, with the buy's wrap in it), on a buy whose funds still wait as
 * USDC.e (the wrap alone), and for the fee of a buy paid from that wallet (`purpose` a fee). Held call by call:
 *
 * - no native value; nothing to the AutoRedeemer;
 * - an `approve` or a granting `setApprovalForAll` only as `POLYMARKET_GRANTS` names it;
 * - a wrap only of USDC or USDC.e, only into this same wallet;
 * - a `transfer` of pUSD or USDC.e only to the person's own address, within what they asked to spend; or, on a fee's
 *   step, to an address the deployment pins;
 * - on a fee's step, pUSD let to the offramp and unwrapped, twice at most: to an address the deployment pins (RXN's
 *   share), and at most once to an address not pinned (the platform's, said back as `share` for the record); the approval and the
 *   unwraps of the same sum — the fee together never more than RXN's rate of what was asked (`feeCapRaw`);
 * - nothing else. A batch with one call that does not fit is refused whole.
 */
export function guardWalletBatch(domain: Record<string, unknown>, message: Record<string, unknown>, wallet: string, venue: string, limits: GuardLimits, purpose: string | null, types: unknown): Guarded {
  if (venue !== 'polymarket') return no('venue');
  const book = bookOf(venue, limits);
  if (!book) return no('venue');
  if (!same(domain.name, 'DepositWallet') || domain.version !== '1') return no('kind');
  if (Number(domain.chainId ?? NaN) !== book.chainId) return no('chain');
  /* What the wallet signs is what is read here: the types are the batch's own, the message has their fields and no other. */
  if (!exactKeys(domain, DOMAIN_FIELDS) || !canonicalTypes(types, DEPOSIT_WALLET_TYPES, domain)) return no('shape');
  if (!exactKeys(message, ['wallet', 'nonce', 'deadline', 'calls']) || bigField(message.nonce) === null || bigField(message.deadline) === null) return no('shape');
  const own = typeof domain.verifyingContract === 'string' && EVM_ADDRESS.test(domain.verifyingContract) ? domain.verifyingContract : null;
  if (!own) return no('shape');
  /* The batch is the person's own wallet's: it names that wallet, or the person. */
  if (!(same(message.wallet, own) || same(message.wallet, wallet))) return no('recipient');
  const calls = Array.isArray(message.calls) ? (message.calls as unknown[]) : null;
  if (!calls || calls.length === 0 || calls.length > 32) return no('shape');
  const fee = purpose !== null && /fee/.test(purpose);
  const feeTo = pinned(limits, 'feeTo');
  let toFee = 0n;
  let toSelf = 0;
  /* A fee paid through the unwrap: what pUSD lets the offramp take, and what its unwraps pay out — the same sum. */
  let offrampLet = 0n;
  let unwrapped = 0n;
  /* The fee's unwraps: RXN's own share to a pinned address, and at most one more — the platform's. */
  const ours: bigint[] = [];
  const others: { to: string; raw: bigint }[] = [];
  for (const raw of calls) {
    /* A call is `Call(address target,uint256 value,bytes data)` and nothing else: a key the wallet would not sign is no call. */
    const c = raw as Record<string, unknown> | null;
    if (!exactKeys(c, ['target', 'value', 'data'])) return no('shape');
    const target = typeof c!.target === 'string' ? c!.target : null;
    const data = typeof c!.data === 'string' ? c!.data : null;
    if (!target || !EVM_ADDRESS.test(target) || !data || !/^0x(?:[0-9a-fA-F]{2})*$/.test(data)) return no('shape');
    if (bigField(c!.value) !== 0n) return no('value');
    /* The wrap: USDC or USDC.e in, pUSD out — into this wallet and nowhere else. */
    if (same(target, POLYMARKET.onramp) && data.slice(2, 10).toLowerCase() === WRAP_SELECTOR && data.length === 10 + 192) {
      const asset = word32Address(data, 0);
      const into = word32Address(data, 1);
      if (!asset || !(same(asset, POLYMARKET.usdce) || same(asset, POLYMARKET.usdc))) return no('recipient');
      if (!into || !same(into, own)) return no('recipient');
      continue;
    }
    /*
     * A fee's unwrap: pUSD out of this wallet as USDC or USDC.e, to an address the deployment pins for fees — only on a
     * fee's step. AGG pays a buy's fee this way, one unwrap for each share of it.
     */
    if (same(target, POLYMARKET.offramp) && data.slice(2, 10).toLowerCase() === UNWRAP_SELECTOR && data.length === 10 + 192) {
      if (!fee) return no('call');
      const asset = word32Address(data, 0);
      const to = word32Address(data, 1);
      if (!asset || !(same(asset, POLYMARKET.usdce) || same(asset, POLYMARKET.usdc))) return no('recipient');
      if (!to) return no('recipient');
      const paid = BigInt(`0x${data.slice(10 + 128, 10 + 192)}`);
      if (feeTo.some((a) => same(to, a))) ours.push(paid);
      else others.push({ to: to.toLowerCase(), raw: paid });
      unwrapped += paid;
      toFee += paid;
      continue;
    }
    const call = readCall(data);
    if (!call) return no('call');
    if (same(call.to, POLYMARKET.autoRedeemer)) return no('recipient');
    /* pUSD let to the offramp: only on a fee's step, for the unwraps that pay the fee, and of their sum exactly. */
    if (call.call === 'approve' && same(target, POLYMARKET.pusd) && same(call.to, POLYMARKET.offramp)) {
      if (!fee || call.amount === null) return no('recipient');
      offrampLet += call.amount;
      continue;
    }
    if (call.call === 'transfer') {
      const token = same(target, POLYMARKET.pusd) || same(target, POLYMARKET.usdce) ? 6 : null;
      const dollars = token !== null && call.amount !== null ? usdOfRaw(call.amount, token) : null;
      if (dollars === null || call.amount === null) return no('recipient');
      if (same(call.to, wallet)) toSelf += dollars;
      else if (fee && feeTo.some((a) => same(call.to, a))) toFee += call.amount;
      else return no('recipient');
      continue;
    }
    const grant = POLYMARKET_GRANTS.find((g) => g.call === call.call && same(target, g.token));
    if (!grant || !grant.to.some((a) => same(call.to, a))) return no('recipient');
    /* Only to grant: the word after the operator is «true». */
    if (call.call === 'setApprovalForAll' && !/0{63}1$/.test(data)) return no('call');
  }
  if (offrampLet !== unwrapped) return no('amount');
  /*
   * A fee paid through the unwrap goes to RXN — an unwrap to a pinned address, of something — and at most one share more
   * to an address not pinned, two unwraps in all: the person pays no more than the fee the ticket showed (below), whoever
   * its other share is for. Once the platform's address is pinned too, both its shares are pinned ones. Three unwraps,
   * two to addresses not pinned, or none to a pinned one: refused.
   */
  const unwraps = ours.length + others.length;
  if (unwraps > 0 && (ours.length === 0 || ours.reduce((t, x) => t + x, 0n) <= 0n || others.length > 1 || unwraps > 2)) return no('recipient');
  if (toFee > feeCapRaw(limits)) return no('amount');
  if (toSelf > 0 && !withinTradeUsd(toSelf, moneyCap(limits))) return no('amount');
  const share = others[0] ? { share: { to: others[0].to, raw: others[0].raw.toString() } } : {};
  return { ok: true, detail: toFee > 0n ? `→ ${short(feeTo[0] ?? '')} · ${usd(usdOfRaw(toFee, 6) ?? 0)}` : null, ...share };
}

/**
 * The order a typed message signs: a venue's `Order` itself, or — signed for Polymarket's own wallet of the person —
 * the same order nested in `TypedDataSign` (ERC-7739, as Polymarket's client builds it for a deposit wallet): the
 * exchange's domain outside, the wallet's own name, version, chain and address inside, the order as its `contents`.
 * Null for any other message.
 */
export function orderOf(typed: Readonly<{ primaryType: string; message: Record<string, unknown> }>): Readonly<Record<string, unknown>> | null {
  if (typed.primaryType === 'Order') return typed.message;
  if (typed.primaryType !== 'TypedDataSign') return null;
  const contents = typed.message.contents;
  return contents && typeof contents === 'object' && !Array.isArray(contents) ? (contents as Record<string, unknown>) : null;
}

/** POLY_1271: an order signed by a wallet contract on the person's behalf, as Polymarket's exchange names it. */
const POLY_1271 = 3;

/** Typed data the wallet signs, by its kind: the kinds a fill signs, each held to the trade; any other kind refused. */
export function guardTyped(typed: Typed, wallet: string, venue: string, limits: GuardLimits, purpose: string | null): Guarded {
  const { primaryType, message } = typed;
  const domain = typed.domain ?? {};
  /* A withdrawal signs the Polymarket wallet's own batch and nothing else. */
  if (typeof limits.withdrawRaw === 'string') return primaryType === 'Batch' ? guardWithdrawBatch(domain, message, wallet, venue, limits, typed.types) : no('kind');
  /*
   * A sale signs the venue's order, its order book's sign-in and the Polymarket wallet's own batch (its grants, a fee) —
   * nothing else: a sale moves no money in, so no transfer from Hyperliquid, no bridge's note, no permit.
   */
  if (typeof limits.sellShares === 'number' && !SALE_KINDS.includes(primaryType)) return no('kind');
  const chainId = Number(domain.chainId ?? NaN);
  /*
   * A step belongs to a venue of the route — but for one case: the person's Hyperliquid account paying for a buy on
   * another venue. AGG names such a step Hyperliquid's though the route does not trade there; it is held as any transfer
   * of Hyperliquid's below, and nothing else of Hyperliquid's passes this way.
   */
  const hlMoney = primaryType === 'HyperliquidTransaction:UsdSend' || primaryType === 'HyperliquidTransaction:SendAsset' || primaryType === 'HyperliquidTransaction:UsdClassTransfer';
  /* The bridge's own word that goes with such a transfer (below): it moves nothing by itself. */
  const bridgeNote = primaryType === 'NonceMapping';
  if (!limits.venues.includes(venue) && !(venue === 'hyperliquid' && (hlMoney || bridgeNote))) return no('venue');

  /*
   * The bridge's note for a transfer from Hyperliquid (Relay, «Hyperliquid Support»: «Authorize — sign a nonce-mapping
   * message that associates a specific nonce with a request ID»). A Hyperliquid transfer carries no memo, so the person
   * says which transfer of theirs — by its nonce — pays for which request. It names no money and no recipient: the
   * transfer itself is a step of its own, held to the bridge's depository and to the trade above. Taken only whole and
   * only about the person's own wallet: Relay's domain, no contract, Hyperliquid's name, wallet and depositor both the
   * signer, a 32-byte id, a nonce.
   */
  if (bridgeNote) {
    if (!same(domain.name, 'RelayNonceMapping') || !(typeof domain.verifyingContract === 'string' && ZERO.test(domain.verifyingContract))) return no('kind');
    if (message.chainId !== 'hyperliquid') return no('chain');
    if (!same(message.wallet, wallet) || !same(message.depositor, wallet)) return no('recipient');
    if (!(typeof message.id === 'string' && /^0x[0-9a-fA-F]{64}$/.test(message.id))) return no('shape');
    const nonce = bigField(message.nonce);
    if (nonce === null || nonce <= 0n) return no('shape');
    return { ok: true, detail: null };
  }

  /* Hyperliquid's own actions, on the wallet's chain: the builder's fee, a USDC transfer, a move between one's own accounts. */
  if (primaryType === 'HyperliquidTransaction:ApproveBuilderFee') {
    /* Only to a builder the deployment pins: any other address would take the fee on every Hyperliquid trade. */
    if (!pinned(limits, 'builders').some((b) => same(message.builder, b))) return no('recipient');
    const rate = Number(String(message.maxFeeRate ?? '').replace('%', ''));
    return Number.isFinite(rate) && rate <= 0.1 + 1e-12 ? { ok: true, detail: `≤ ${rate}%` } : no('amount');
  }
  if (primaryType === 'HyperliquidTransaction:UsdClassTransfer') {
    const amount = usdField(message.amount);
    return amount !== null && withinTradeUsd(amount, moneyCap(limits)) ? { ok: true, detail: usd(amount) } : no('amount');
  }
  if (primaryType === 'HyperliquidTransaction:UsdSend' || primaryType === 'HyperliquidTransaction:SendAsset') {
    if (primaryType.endsWith('SendAsset') && !/^USDC(:|$)/.test(String(message.token ?? ''))) return no('kind');
    const amount = usdField(message.amount);
    if (amount === null) return no('shape');
    const destination = typeof message.destination === 'string' ? message.destination : null;
    const own = destination !== null && same(destination, wallet);
    /* A fee goes only to an address the deployment pins, and only of a fee's size. */
    const fee = purpose !== null && /fee/.test(purpose) && destination !== null && pinned(limits, 'feeTo').some((a) => same(destination, a)) && withinFeeUsd(amount, limits.spendUsd);
    /* The trade's own money on its way to the venue: only to the bridge's published depository on Hyperliquid, and — like every transfer here — never more than the trade. */
    const bridge = destination !== null && HL_BRIDGE_DEPOSITORIES.some((a) => same(destination, a));
    if (!own && !fee && !bridge) return no('recipient');
    /* The trade's own money, to the person's own account or to the bridge: up to what they asked to spend. A fee: to the trade, as before. */
    return withinTradeUsd(amount, own || bridge ? moneyCap(limits) : limits.spendUsd) ? { ok: true, detail: `${own ? '' : `→ ${short(destination ?? '')} · `}${usd(amount)}` } : no('amount');
  }

  /* Polymarket's own wallet for the person: a batch of the calls it makes itself. */
  if (primaryType === 'Batch') return guardWalletBatch(domain, message, wallet, venue, limits, purpose, typed.types);

  /* A Safe transaction signed as typed data: held as any Safe transaction. */
  if (primaryType === 'SafeTx') return guardSafe(message, Number.isFinite(chainId) ? chainId : null, venue, limits);

  /* Polymarket's sign-in to its order book: no money in it. */
  if (primaryType === 'ClobAuth') return venue === 'polymarket' && same(domain.name, 'ClobAuthDomain') ? { ok: true, detail: null } : no('kind');

  const book = bookOf(venue, limits);
  if (!book) return no('venue');
  if (chainId !== book.chainId) return no('chain');

  /* An ERC-2612 permit of the venue's own token to one of its contracts, within the trade. */
  if (primaryType === 'Permit') {
    const token = book.collateral.find((c) => same(domain.verifyingContract, c.address));
    if (!token || !book.spenders.some((s) => same(message.spender, s))) return no('recipient');
    const value = bigField(message.value);
    return value !== null && withinTrade(value, limits.spendUsd, token.decimals) ? { ok: true, detail: `→ ${short(String(message.spender))} · ${usd(usdOfRaw(value, token.decimals) ?? 0)}` } : no('amount');
  }

  /*
   * An order on the venue's own exchange: a buy, open to any taker, paying no more than the person asked to spend in the
   * venue's token, and no more a share than the quote said with its slippage; in a fill that sells, only a sale of the
   * position's own shares (`guardSale`) — never an order only one counterparty can fill. Signed for Polymarket's own wallet of the person, the same order comes
   * nested (`TypedDataSign`): held the same, and only as that wallet's own — the wallet it names inside is the order's
   * maker and signer, signing as a wallet contract.
   */
  if (primaryType === 'Order' || primaryType === 'TypedDataSign') {
    const at = book.orderDomains.find((d) => same(domain.verifyingContract, d.verifyingContract) && same(domain.name, d.name));
    if (!at) return no('recipient');
    /* Signed under the version the exchange itself signs under, where the register names it. */
    if (at.version !== undefined && domain.version !== at.version) return no('recipient');
    const order = orderOf(typed);
    if (!order) return no('shape');
    if (primaryType === 'TypedDataSign') {
      if (venue !== 'polymarket') return no('kind');
      /* What the wallet signs is what is read here: the nested order's own types, and their fields and no other. */
      if (!exactKeys(domain, DOMAIN_FIELDS) || !canonicalTypes(typed.types, NESTED_ORDER_TYPES, domain)) return no('shape');
      if (!exactKeys(message, ['contents', 'name', 'version', 'chainId', 'verifyingContract', 'salt']) || !exactKeys(order, ORDER_FIELDS.map((f) => f.name))) return no('shape');
      if (!same(message.name, 'DepositWallet') || message.version !== '1' || Number(message.chainId ?? NaN) !== book.chainId) return no('kind');
      if (!(typeof message.salt === 'string' && /^0x0{64}$/.test(message.salt))) return no('shape');
      const own = typeof message.verifyingContract === 'string' && EVM_ADDRESS.test(message.verifyingContract) ? message.verifyingContract : null;
      if (!own || !same(order.maker, own) || !same(order.signer, own)) return no('recipient');
      if (Number(order.signatureType ?? NaN) !== POLY_1271) return no('kind');
      if (bigField(order.salt) === null || bigField(order.timestamp) === null || ![order.metadata, order.builder].every((w) => typeof w === 'string' && /^0x[0-9a-fA-F]{64}$/.test(w))) return no('shape');
    }
    const maker = bigField(order.makerAmount);
    const taken = bigField(order.takerAmount);
    const paid = book.collateral[0];
    if (maker === null || taken === null || !paid) return no('shape');
    if (order.taker !== undefined && !(typeof order.taker === 'string' && ZERO.test(order.taker))) return no('taker');
    /* A sale of the person's own position, only in a fill that is one — and a buy never in it. */
    if (typeof limits.sellShares === 'number') {
      if (!isSell(order.side)) return no('side');
      return guardSale(order, primaryType === 'TypedDataSign', wallet, maker, taken, book, limits.sellShares, paid.decimals);
    }
    if (!isBuy(order.side)) return no('side');
    if (!withinTrade(maker, Math.min(moneyCap(limits), typeof limits.maxUsd === 'number' && limits.maxUsd > 0 ? limits.maxUsd : Infinity), paid.decimals)) return no('amount');
    if (!withinOrderPrice(maker, taken, typeof book.priceCap === 'number' ? book.priceCap : 1)) return no('price');
    /* The outcome the event's quote buys on this venue, where the server named it: never another market's token. */
    if (book.tokenIds && !(orderToken(order) !== null && book.tokenIds.includes(orderToken(order)!))) return no('outcome');
    return { ok: true, detail: usd(usdOfRaw(maker, paid.decimals) ?? 0) };
  }
  return no('kind');
}

/**
 * A sale's order: the person's own position and nothing else — the token the server read as the position's
 * (`tokenIds`), which a sale must name; made by the person's own wallet, so what it brings goes back there (signed
 * nested, the Polymarket wallet that signs; signed plainly, the wallet itself, as maker and signer); giving no more
 * shares than the review sold, and none for less than the book's floor (`priceFloor`), which a sale must have.
 */
function guardSale(order: Readonly<Record<string, unknown>>, nested: boolean, wallet: string, maker: bigint, taken: bigint, book: VenueBook, sellShares: number, decimals: number): Guarded {
  if (!nested && !(same(order.maker, wallet) && same(order.signer, wallet))) return no('recipient');
  const token = orderToken(order);
  if (!book.tokenIds || book.tokenIds.length === 0 || token === null || !book.tokenIds.includes(token)) return no('outcome');
  const most = sharesRaw(sellShares, decimals);
  if (most === null || maker <= 0n || maker > most) return no('amount');
  if (typeof book.priceFloor !== 'number' || !withinSalePrice(maker, taken, book.priceFloor)) return no('price');
  return { ok: true, detail: `${shareWords(maker, decimals)} · ≥ ${usd(usdOfRaw(taken, decimals) ?? 0)}` };
}

/** Shares as the step says them: «2.12 sh». */
const shareWords = (raw: bigint, decimals: number) => `${(Math.floor((usdOfRaw(raw, decimals) ?? 0) * 100) / 100).toFixed(2)} sh`;

/** The shares a sale's order gives, in shares; null for no order, a buy, or a venue with no book on the route. */
export function orderSharesOf(typed: Readonly<{ primaryType: string; message: Record<string, unknown> }>, venue: string, limits: GuardLimits): number | null {
  const order = orderOf(typed);
  const paid = bookOf(venue, limits)?.collateral[0];
  const maker = order && isSell(order.side) ? bigField(order.makerAmount) : null;
  return maker === null || !paid ? null : usdOfRaw(maker, paid.decimals);
}

/**
 * A withdrawal from the person's Polymarket wallet (its own `Batch`, as a buy's setup is): every call pays out to the
 * person's own address and nowhere else — pUSD let to Polymarket's offramp and unwrapped there to USDC or USDC.e for the
 * person (the approval of the same sum as the unwraps), or one of the wallet's dollar tokens sent to the person — and
 * together no more than the withdrawal names (`withdrawRaw`). No value, no other call, no other recipient.
 */
export function guardWithdrawBatch(domain: Record<string, unknown>, message: Record<string, unknown>, wallet: string, venue: string, limits: GuardLimits, types: unknown): Guarded {
  if (venue !== 'polymarket') return no('venue');
  const book = bookOf(venue, limits);
  if (!book) return no('venue');
  if (!same(domain.name, 'DepositWallet') || domain.version !== '1') return no('kind');
  if (Number(domain.chainId ?? NaN) !== book.chainId) return no('chain');
  if (!exactKeys(domain, DOMAIN_FIELDS) || !canonicalTypes(types, DEPOSIT_WALLET_TYPES, domain)) return no('shape');
  if (!exactKeys(message, ['wallet', 'nonce', 'deadline', 'calls']) || bigField(message.nonce) === null || bigField(message.deadline) === null) return no('shape');
  const own = typeof domain.verifyingContract === 'string' && EVM_ADDRESS.test(domain.verifyingContract) ? domain.verifyingContract : null;
  if (!own) return no('shape');
  if (!(same(message.wallet, own) || same(message.wallet, wallet))) return no('recipient');
  const most = typeof limits.withdrawRaw === 'string' && /^\d{1,20}$/.test(limits.withdrawRaw) ? BigInt(limits.withdrawRaw) : null;
  if (most === null || most <= 0n) return no('amount');
  const calls = Array.isArray(message.calls) ? (message.calls as unknown[]) : null;
  if (!calls || calls.length === 0 || calls.length > 8) return no('shape');
  const dollars = [POLYMARKET.pusd, POLYMARKET.usdce, POLYMARKET.usdc];
  const tokenOf = (address: string): Moved['tokens'][number] => (same(address, POLYMARKET.usdc) ? 'USDC' : same(address, POLYMARKET.usdce) ? 'USDC.e' : 'pUSD');
  const tokens = new Set<Moved['tokens'][number]>();
  let offrampLet = 0n;
  let unwrapped = 0n;
  let out = 0n;
  for (const raw of calls) {
    const c = raw as Record<string, unknown> | null;
    if (!exactKeys(c, ['target', 'value', 'data'])) return no('shape');
    const target = typeof c!.target === 'string' ? c!.target : null;
    const data = typeof c!.data === 'string' && /^0x[0-9a-fA-F]*$/.test(c!.data) ? c!.data : null;
    if (!target || !data) return no('shape');
    if (bigField(c!.value) !== 0n) return no('value');
    /* pUSD unwrapped by Polymarket's offramp, to the person. */
    if (same(target, POLYMARKET.offramp) && data.slice(2, 10).toLowerCase() === UNWRAP_SELECTOR && data.length === 10 + 192) {
      const asset = word32Address(data, 0);
      const to = word32Address(data, 1);
      if (!asset || !(same(asset, POLYMARKET.usdce) || same(asset, POLYMARKET.usdc))) return no('recipient');
      if (!to || !same(to, wallet)) return no('recipient');
      const paid = BigInt(`0x${data.slice(10 + 128, 10 + 192)}`);
      unwrapped += paid;
      out += paid;
      tokens.add(tokenOf(asset));
      continue;
    }
    const call = readCall(data);
    if (!call || !dollars.some((d) => same(target, d))) return no('call');
    /* The offramp let take the wallet's pUSD — the sum the unwraps pay the person, checked below. */
    if (call.call === 'approve' && same(target, POLYMARKET.pusd) && same(call.to, POLYMARKET.offramp) && call.amount !== null) {
      offrampLet += call.amount;
      continue;
    }
    /* One of the wallet's dollar tokens sent straight to the person. */
    if (call.call === 'transfer' && same(call.to, wallet) && call.amount !== null) {
      out += call.amount;
      tokens.add(tokenOf(target));
      continue;
    }
    return no('recipient');
  }
  if (offrampLet !== unwrapped) return no('amount');
  if (out <= 0n || out > most) return no('amount');
  return { ok: true, detail: `→ ${short(wallet)} · ${usd(usdOfRaw(out, 6) ?? 0)}`, moved: { raw: out.toString(), tokens: [...tokens] } };
}

/** The token a venue's order names (`tokenId`, a decimal or hex integer), as a decimal string; null when it names none. */
export function orderToken(message: Readonly<Record<string, unknown>>): string | null {
  const id = message.tokenId;
  try {
    if (typeof id === 'bigint') return id >= 0n ? id.toString() : null;
    if (typeof id === 'number') return Number.isSafeInteger(id) && id >= 0 ? String(id) : null;
    if (typeof id === 'string' && /^(0x[0-9a-fA-F]{1,64}|\d{1,80})$/.test(id)) return BigInt(id).toString();
  } catch {
    return null;
  }
  return null;
}

/** What a venue's order pays, in dollars of its venue's token — the figure every order of a fill is summed by; null for no order. */
export function orderUsdOf(typed: Readonly<{ primaryType: string; message: Record<string, unknown> }>, venue: string, limits: GuardLimits): number | null {
  const order = orderOf(typed);
  const paid = bookOf(venue, limits)?.collateral[0];
  const maker = order ? bigField(order.makerAmount) : null;
  return maker === null || !paid ? null : usdOfRaw(maker, paid.decimals);
}

/** A message the wallet signs: words a venue's sign-in shows, never a raw hash the wallet cannot show. */
export function guardMessage(message: string | Readonly<{ raw: string }>, venue: string, limits: GuardLimits): Guarded {
  if (!limits.venues.includes(venue)) return no('venue');
  return typeof message === 'string' ? { ok: true, detail: null } : no('kind');
}

/** The `agg` key signs a Hyperliquid order of this fill and nothing else. */
export function guardAgent(req: Readonly<{ stepId: string; venue: string }>, limits: GuardLimits): Guarded {
  return req.stepId.startsWith('hl-sign-') && req.venue === 'hyperliquid' && limits.venues.includes('hyperliquid') ? { ok: true, detail: null } : no('agent');
}

const EVM = /^0x[0-9a-fA-F]{40}$/;

const addresses = (raw: unknown): string[] => (Array.isArray(raw) ? raw.slice(0, 8).filter((a): a is string => typeof a === 'string' && EVM.test(a)) : []);

/**
 * The books a quote brings, read whole or left out: a book that does not read whole guards nothing — its venue's steps
 * are refused. A book with no token of its own (Hyperliquid's) is kept only for the addresses it pins; its token steps
 * are refused all the same. A price cap that is not a share's price is left out: the order is then held to $1.
 */
export function readBooks(raw: unknown): readonly VenueBook[] {
  const out: VenueBook[] = [];
  for (const b of Array.isArray(raw) ? raw.slice(0, 16) : []) {
    const x = b as Record<string, unknown> | null;
    if (!x || typeof x.venue !== 'string' || !Number.isSafeInteger(x.chainId) || (x.chainId as number) <= 0) continue;
    const collateral = Array.isArray(x.collateral) ? x.collateral.filter((c) => EVM.test(String((c as { address?: unknown })?.address)) && Number.isInteger((c as { decimals?: unknown })?.decimals)) : [];
    const spenders = Array.isArray(x.spenders) ? x.spenders.filter((a): a is string => typeof a === 'string' && EVM.test(a)) : [];
    const orderDomains = Array.isArray(x.orderDomains)
      ? x.orderDomains
          .filter((d) => typeof (d as { name?: unknown })?.name === 'string' && EVM.test(String((d as { verifyingContract?: unknown })?.verifyingContract)))
          .map((d) => {
            const o = d as { name: string; verifyingContract: string; version?: unknown };
            return { name: o.name, verifyingContract: o.verifyingContract, ...(typeof o.version === 'string' && /^\d{1,3}$/.test(o.version) ? { version: o.version } : {}) };
          })
      : [];
    const builders = addresses(x.builders);
    const feeTo = addresses(x.feeTo);
    if (collateral.length === 0 && builders.length === 0 && feeTo.length === 0) continue;
    const cap = typeof x.priceCap === 'number' && Number.isFinite(x.priceCap) && x.priceCap > 0 && x.priceCap <= 1 ? x.priceCap : null;
    const floor = typeof x.priceFloor === 'number' && Number.isFinite(x.priceFloor) && x.priceFloor > 0 && x.priceFloor <= 1 ? x.priceFloor : null;
    const tokenIds = Array.isArray(x.tokenIds) ? x.tokenIds.slice(0, 8).map((t) => orderToken({ tokenId: t })).filter((t): t is string => t !== null) : null;
    out.push({
      venue: x.venue,
      chainId: x.chainId as number,
      collateral: collateral as VenueBook['collateral'],
      spenders,
      orderDomains: orderDomains as VenueBook['orderDomains'],
      unlimitedApproval: x.unlimitedApproval === true,
      ...(cap !== null ? { priceCap: cap } : {}),
      ...(floor !== null ? { priceFloor: floor } : {}),
      ...(builders.length > 0 ? { builders } : {}),
      ...(feeTo.length > 0 ? { feeTo } : {}),
      ...(tokenIds !== null ? { tokenIds } : {}),
    });
  }
  return out;
}
