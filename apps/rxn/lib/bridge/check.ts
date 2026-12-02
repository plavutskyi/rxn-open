/**
 * rxn.gg/bridge's check of Relay's answer: the rule widened to every route Relay offers here — nothing the
 * person signs is taken on Relay's word. The server asks Relay (`app/api/bridge/route.ts`) and this module reads the
 * answer before the page sees it: the summary (who is paid, what goes in and what comes out, RXN's fee, a slippage
 * floor) and every step, decoded. A step this module cannot read is refused with the whole route — never signed blind.
 *
 * The steps Relay returns for these routes (live quotes of 4.11, `fixtures/relay-routes.json`) and what is held of each:
 *
 * **EVM** (every EVM chain: Ethereum, Base, Arbitrum, Robinhood Chain, HyperEVM…), at most one approval and then one
 * step that moves the money:
 * - `approve` — the input token's own `approve`, to the contract the next step calls, for no more than the amount;
 * - `deposit` into Relay's depository (`depositNative` / `depositErc20`): the person the depositor, exactly the amount —
 *   a bridge, or a cross-chain swap Relay's solver fills on the other side;
 * - `swap` or `deposit` through Relay's router — `multicall` with the chain's coin, or the approval proxy's
 *   `transferAndMulticall` with a token: exactly the amount in, then every call the router makes, decoded and encoded
 *   back byte for byte: Relay's fee to Relay's solver within a cap; the input approved to 0x's AllowanceHolder; 0x's own
 *   `exec` into the Settler 0x's registry names on that chain (read by the server), which must pay the router at least
 *   the floor the person was shown of the output asked (Relay is asked for 0x alone, the one venue RXN reads); and last,
 *   the sweep of the output to the recipient (one chain) or its deposit into the depository with the person as depositor
 *   (two chains). Any other venue or call, a call allowed to fail, or a payment to anyone else refuses the route — a
 *   chain where 0x has no route (HyperEVM, 4.11) offers its bridges and deposits, not its swaps.
 *
 * **Solana**, one step: Relay's depository program alone (`deposit_native` / `deposit_token`, the layout), or a
 * swap on Solana through Jupiter v6's `route`, read: the person its only authority, no platform fee, no more in than
 * the amount, Jupiter's own floor no lower than the one shown, the output into the person's own account of the output
 * mint. Around it only: System (a transfer to Relay's solver within the cap, or into the person's own temporary wSOL
 * account the same transaction closes back to them), Token (sync, close, Relay's fee from the person's account of the
 * input to Relay's solver's), Associated Token (accounts of the person), Compute Budget (a priority fee of 0.005 SOL at
 * most) and the memo of the order. The token accounts are held to their owner and mint as the server reads them on
 * Solana (`CheckContext`). The person is the only signer.
 *
 * **HyperCore** (the person's Hyperliquid account as the source): Relay's nonce-mapping signature (`RelayNonceMapping`
 * on Ethereum, the person as wallet and depositor, the order's id) and Hyperliquid's own `sendAsset` of exactly the
 * amount — in the decimals of Relay's own lists, never the quote's — of the asset asked, to Relay's depository on
 * HyperCore.
 *
 * What is not read, said plainly: the order id a depository deposit carries, and the id a HyperCore nonce mapping ties
 * the person's send to, are Relay's (they bind the money to the order on Relay's side; neither is the request id); what
 * a 0x Settler or Jupiter route does between pulling the input and paying at least the floor is the venue's own code,
 * held by its on-chain floor; and across chains the 0x floor before the deposit is Relay's, the solver's fill after it
 * being held by the quote's own floor on the other chain.
 *
 * The price is the person's to see before signing: the quote carries what the route costs (`cost` — what goes in less
 * what comes out, `engine/route-cost.ts`), and a route out of Elysium or into it that costs more than Elysium's own
 * limit, or that Relay did not price, is refused with a sentence saying why and what else can be done (`priceRefusal`).
 *
 * Relay's contracts are pinned here from its «Contract Addresses» (read 4.11), never read from Relay's answer.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { decodeAbiParameters, decodeFunctionData, encodeFunctionData, erc20Abi, parseAbi, parseAbiParameters, type Hex } from 'viem';
import { isEvmAddress } from '../../engine/address.ts';
import { SEND_ASSET_FIELDS, SEND_ASSET_TYPE } from '../../engine/dex-money.ts';
import { routeCost, type RouteCost } from '../../engine/route-cost.ts';
import { isSolanaAddress, type SolanaInstruction } from '../deposit/solana-tx.ts';
import { addressKey, HYPERCORE, isAddressOf, SOLANA, type ServerChain, type Vm } from './chains.ts';
import { costRefusal, exitNote, gasNote, touchesElysium, type CostRefusal, type GasNote } from './elysium.ts';
import type { ExitPaths } from '../../engine/elysium-exit.ts';
import { appFeeProblem, appFees, feeBps, RELAY_REFERRER, routeKind, type FeeConfig, type RouteKind } from './fees.ts';
import { readJupiterRoute, type JupiterRoute } from './jupiter.ts';

/* ------------------------------------------------------------------ pins -- */

/** Relay's v2 depository, the same address on every EVM chain Relay lists (`/chains` `protocol.v2`, 4.11). */
export const EVM_DEPOSITORY = '0x4cd00e387622c35bddb9b4c962c136462338bc31';
/** Relay's routers and approval proxies, v3 and v3.2 (live together since 26.10), on each EVM family Relay deploys to. */
export const RELAY_ROUTERS: readonly string[] = [
  '0xb92fe925dc43a0ecde6c8b1a2709c170ec4fff4f', // v3 Router (Cancun)
  '0x0729e2a4716d9f7dd17858d5d504426d228697f7', // v3.2 Router (Cancun)
  '0x9ef6d3c2f60d7b9008d74cab1fc0f899c957c819', // v3 Router (London)
  '0x6328ea02d28131e58b28e55c6258258a30d90e05', // v3.2 Router (London)
  '0xe16870b028704e38dbc254a84d3f72c8ba345ca9', // v3 Router (zkEVM)
];
export const RELAY_PROXIES: readonly string[] = [
  '0xccc88a9d1b4ed6b0eaba998850414b24f1c315be', // v3 ApprovalProxy (Cancun)
  '0x5567954cd026cebfe486062cb75848e0f1c12e58', // v3.2 ApprovalProxy (Cancun)
  '0x8754bc615047de01228a7527b712806a71a8dc9a', // v3 ApprovalProxy (London)
  '0xe4dfbd5e6784db1058124e2c87554c0591f0fb7b', // v3.2 ApprovalProxy (London)
  '0xf6e54bbf91e564fcf0df3ed9f2dd82913e9232c3', // v3 ApprovalProxy (zkEVM)
];
/** Each approval proxy's own router (the proxy's immutable, by family): the calls run in that router alone. */
export const PROXY_ROUTER: Readonly<Record<string, string>> = {
  '0xccc88a9d1b4ed6b0eaba998850414b24f1c315be': '0xb92fe925dc43a0ecde6c8b1a2709c170ec4fff4f',
  '0x5567954cd026cebfe486062cb75848e0f1c12e58': '0x0729e2a4716d9f7dd17858d5d504426d228697f7',
  '0x8754bc615047de01228a7527b712806a71a8dc9a': '0x9ef6d3c2f60d7b9008d74cab1fc0f899c957c819',
  '0xe4dfbd5e6784db1058124e2c87554c0591f0fb7b': '0x6328ea02d28131e58b28e55c6258258a30d90e05',
  '0xf6e54bbf91e564fcf0df3ed9f2dd82913e9232c3': '0xe16870b028704e38dbc254a84d3f72c8ba345ca9',
};
/** Relay's solvers («Solver Addresses», 4.11): where the router pays Relay's own fee. */
export const EVM_SOLVER = '0xf70da97812cb96acdf810712aa562db8dfa3dbef';
export const SVM_SOLVER = 'F7p3dFrjRTbtRp8FRF6qHLomXbKRBzpvBLjtQcfcgmNe';
/** 0x's AllowanceHolder — the same address on every chain: the one venue a router step may call (Relay is asked for 0x alone). */
export const ZEROEX_ALLOWANCE_HOLDER = '0x0000000000001ff3684f28c67538d4d072c22734';
/** 0x's Deployer registry: `ownerOf(2)` is the Settler 0x runs for taker-submitted swaps on that chain (the server reads it). */
export const ZEROEX_DEPLOYER = '0x00000000000004533fe15556b1e086bb1a72ceae';
/** 0x's word for a chain's own coin as the token a Settler buys. */
const ZEROEX_NATIVE = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';
/** Relay's depository on HyperCore (`/chains`, chain 1337, `protocol.v2`, 4.11). */
export const HYPERCORE_DEPOSITORY = '0x66cf0aace1b4e562593bec10ec7868fba9932224';
/** Relay's names for USDC on HyperCore: the perps balance, and spot's USDC by its token id. */
export const PERPS_USDC = '0x00000000000000000000000000000000';
export const SPOT_USDC = '0x6d1e7cde53ba9467b783cb7c530ce054';

export const RELAY_SOLANA_PROGRAM = '99vQwtBwYtrqqD9YSXbdum3KBdxPAVxYTaQ3cfnJSrN2';
export const RELAY_SOLANA_DEPOSITORY = 'Dodg2HifwU8rmaVVyMyUZDGTRbqAJTyVYxXPwcbNpBKc';
export const RELAY_SOLANA_VAULT = '7uTT8Xi5RWXzy7h9XL244GRgEycDYDhLjr3ZyNdXi8pZ';
const SOL = {
  system: '11111111111111111111111111111111',
  token: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  token2022: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
  ata: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
  compute: 'ComputeBudget111111111111111111111111111111',
  memo: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
  jupiter: 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',
  wsol: 'So11111111111111111111111111111111111111112',
} as const;
/** The most a Solana transaction may pay in priority fees: 0.005 SOL. */
const PRIORITY_MAX_LAMPORTS = 5_000_000n;
const SOL_NATIVE = '11111111111111111111111111111111';
const EVM_NATIVE = '0x0000000000000000000000000000000000000000';
const ZERO = EVM_NATIVE;

/** What Relay's own fee may take of the input, besides RXN's rate: 1.5 % (Relay's are 0–15 bps, 4.11). */
export const RELAY_FEE_CAP_BPS = 150;
/** The least the slippage floor may leave of what Relay says arrives. */
export const MIN_FILL = 0.9;
/**
 * A route that loses more than this share of its value to price impact is not offered. Elysium's routes are held to a
 * limit of their own, far below this one (`elysium.ts` `ELYSIUM_MAX_LOSS_PCT`, `priceRefusal`); every other chain's
 * keep this.
 */
export const MAX_IMPACT_PCT = 30;
/** The chain Relay's nonce mapping is signed on (Ethereum): wallets sign it there, nowhere else. */
const NONCE_MAPPING_CHAIN = 1;

/* ------------------------------------------------------------------- ask -- */

/** The slippage a person may set, in basis points; anything else is Relay's own («auto»). */
export const SLIPPAGES: readonly number[] = [10, 50, 100, 300];

export type Side = Readonly<{ chainId: number; vm: Vm; currency: string; native: boolean }>;

export type BridgeAsk = Readonly<{
  from: Side;
  to: Side;
  units: bigint;
  sender: string;
  recipient: string;
  kind: RouteKind;
  bps: number;
  /** The slippage the person set, in basis points, or null for Relay's own («auto»). */
  slippageBps: number | null;
  /** The input's decimals as Relay's own chain lists give them — never the quote's word; null when the lists do not name the token. */
  fromDecimals: number | null;
}>;

/** A token account on Solana as the server read it: its owner and mint. */
export type SolanaAccount = Readonly<{ owner: string; mint: string }>;

/**
 * What the check cannot know from Relay's answer and the server reads from the chain itself: each 0x Settler a router
 * step calls (`chainId:address`, checked against 0x's registry), and the owner and mint of each Solana token account a
 * swap moves money from or to (`null` — no such account yet). A check that needs one it was not given says so in
 * `need`, and the route reads them and checks again.
 */
export type CheckContext = Readonly<{
  settlers: ReadonlySet<string>;
  accounts: ReadonlyMap<string, SolanaAccount | null>;
  need: Readonly<{ settlers: Set<string>; accounts: Set<string> }>;
}>;
export const emptyContext = (settlers: Iterable<string> = [], accounts: Iterable<readonly [string, SolanaAccount | null]> = []): CheckContext => ({ settlers: new Set(settlers), accounts: new Map(accounts), need: { settlers: new Set(), accounts: new Set() } });
/** The check's answer when it still needs the chain read (`CheckContext.need`). */
export const NEEDS_CHAIN = 'RXN needs to read the chain first.';

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function currencyOk(vm: Vm, chain: ServerChain, currency: unknown): currency is string {
  if (typeof currency !== 'string') return false;
  if (currency === chain.native.address) return true;
  if (vm === 'evm') return isEvmAddress(currency);
  if (vm === 'hypercore') return /^0x[0-9a-fA-F]{32}$/.test(currency);
  if (vm === 'svm') return isSolanaAddress(currency);
  return false;
}

/** The page's ask, checked against Relay's chains and the fee config — or why it is refused before Relay is asked. */
export function askOf(body: unknown, chains: readonly ServerChain[], fees: FeeConfig): BridgeAsk | string {
  const b = record(body);
  const fromChain = chains.find((c) => c.id === b?.fromChain);
  const toChain = chains.find((c) => c.id === b?.toChain);
  if (!b || !fromChain || !fromChain.from) return 'Unknown source chain.';
  if (!toChain || !toChain.to) return 'Unknown destination chain.';
  if (!currencyOk(fromChain.vm, fromChain, b.fromCurrency)) return 'Unknown source token.';
  if (!currencyOk(toChain.vm, toChain, b.toCurrency)) return 'Unknown destination token.';
  if (typeof b.amount !== 'string' || !/^[1-9]\d{0,39}$/.test(b.amount)) return 'Not an amount.';
  const senderVm: Vm = fromChain.vm === 'hypercore' ? 'evm' : fromChain.vm;
  if (!isAddressOf(senderVm, b.sender)) return 'Not a sender.';
  if (!isAddressOf(toChain.vm, b.recipient)) return 'Not a recipient.';
  const fromCurrency = addressKey(fromChain.vm, b.fromCurrency);
  const toCurrency = addressKey(toChain.vm, b.toCurrency);
  const kind = routeKind({
    fromChain: fromChain.id,
    fromCurrency,
    fromAsset: fromChain.assets[fromCurrency] ?? null,
    toChain: toChain.id,
    toCurrency,
    toAsset: toChain.assets[toCurrency] ?? null,
    hypercore: HYPERCORE,
  });
  if (!kind) return 'Nothing to change.';
  const sender = addressKey(senderVm, b.sender);
  const recipient = addressKey(toChain.vm, b.recipient);
  /* A swap on Solana pays the wallet that signs: Jupiter's output account is the person's own. */
  if (fromChain.vm === 'svm' && toChain.id === fromChain.id && recipient !== sender) return 'On Solana a swap pays your own wallet.';
  return {
    from: { chainId: fromChain.id, vm: fromChain.vm, currency: fromCurrency, native: fromCurrency === fromChain.native.address },
    to: { chainId: toChain.id, vm: toChain.vm, currency: toCurrency, native: toCurrency === toChain.native.address },
    units: BigInt(b.amount),
    sender,
    recipient,
    kind,
    bps: feeBps(kind, fees),
    fromDecimals: fromChain.decimals[fromCurrency] ?? null,
    slippageBps: SLIPPAGES.includes(b.slippageBps as number) ? (b.slippageBps as number) : null,
  };
}

/** Relay's quote request for the ask: exact input, refunds to the sender, RXN's mark as `referrer`, RXN's fee as `appFees` (none at 0). */
export function quoteRequest(ask: BridgeAsk, fees: FeeConfig): Record<string, unknown> {
  return {
    user: ask.sender,
    recipient: ask.recipient,
    originChainId: ask.from.chainId,
    destinationChainId: ask.to.chainId,
    originCurrency: ask.from.currency,
    destinationCurrency: ask.to.currency,
    amount: ask.units.toString(),
    tradeType: 'EXACT_INPUT',
    refundTo: ask.sender,
    /* A swap on an EVM chain goes through 0x alone: its Settler is the venue RXN reads to the byte. */
    ...(ask.from.vm === 'evm' ? { includedOriginSwapSources: ['0x'] } : {}),
    ...(ask.slippageBps ? { slippageTolerance: String(ask.slippageBps) } : {}),
    ...appFees(ask.bps, fees),
    referrer: RELAY_REFERRER,
  };
}

/* ----------------------------------------------------------------- steps -- */

export type EvmTx = Readonly<{ from: string; to: string; data: string; value: string; chainId: number }>;
export type TypedData = Readonly<{ domain: Record<string, unknown>; types: Record<string, unknown>; primaryType: string; message: Record<string, unknown> }>;
export type SendAsset = Readonly<{ hyperliquidChain: 'Mainnet'; destination: string; sourceDex: string; destinationDex: string; token: string; amount: string; fromSubAccount: string; nonce: number }>;

export type BridgeStep =
  | Readonly<{ kind: 'evm-tx'; id: string; role: 'approve' | 'deposit' | 'swap'; tx: EvmTx }>
  | Readonly<{ kind: 'solana'; id: string; instructions: readonly SolanaInstruction[]; lookupTables: readonly string[] }>
  | Readonly<{ kind: 'hl-authorize'; id: string; typed: TypedData; post: Readonly<Record<string, unknown>> }>
  | Readonly<{ kind: 'hl-send'; id: string; action: SendAsset }>;

export type Amount = Readonly<{ chainId: number; address: string; symbol: string; decimals: number; units: string; usd: number | null; logo: string | null }>;

export type BridgeQuote = Readonly<{
  requestId: string;
  kind: RouteKind;
  bps: number;
  from: Amount;
  to: Amount & Readonly<{ min: string }>;
  recipient: string;
  /** Each fee in dollars as Relay priced it; null where Relay did not say. */
  fees: Readonly<{ relayUsd: number | null; gasUsd: number | null; fillUsd: number | null; rxnUsd: number | null }>;
  /**
   * What the route costs the person — what goes in less what comes out, in dollars and in percent of what goes in
   * (`engine/route-cost.ts`): the two amounts the page shows before the press, never a third figure. Null where Relay
   * did not price a side; a route of Elysium is never offered so (`priceRefusal`).
   */
  cost: RouteCost | null;
  /** The coin the network's fees are paid in, where the person is told before signing: Elysium's HYPE (`elysium.ts` `gasNote`). */
  gas: GasNote | null;
  /**
   * Out of Elysium, both ways before the click (`elysium.ts` `exitNote`): this fast route at its own price, yellow above
   * the line, and Elysium's own bridge — its days, no fee for speed. Null on every route that does not leave Elysium.
   */
  exit: ExitPaths | null;
  seconds: number | null;
  /** The whole route's price impact and the swap's alone, in percent (negative is a loss). */
  impact: number | null;
  swapImpact: number | null;
  /** Output per unit of input. */
  rate: number | null;
  via: string | null;
  steps: readonly BridgeStep[];
}>;

const HEX32 = /^0x[0-9a-fA-F]{64}$/;
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
/** An integer amount as Relay writes it — decimal digits or 0x hex — or null. */
const unitsOf = (v: unknown): bigint | null => {
  if (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0) return BigInt(v);
  if (typeof v !== 'string' || !/^(\d{1,78}|0x[0-9a-fA-F]{1,64})$/.test(v)) return null;
  return BigInt(v);
};
const lower = (v: unknown): string => (typeof v === 'string' ? v.toLowerCase() : '');
const same = (a: unknown, b: string) => typeof a === 'string' && a.toLowerCase() === b.toLowerCase();

function amountOf(v: unknown, vm: Vm): Amount | null {
  const a = record(v);
  const c = record(a?.currency);
  const units = unitsOf(a?.amount);
  if (!a || !c || units === null || typeof c.chainId !== 'number' || typeof c.address !== 'string' || typeof c.decimals !== 'number' || !Number.isInteger(c.decimals) || c.decimals < 0 || c.decimals > 36) return null;
  const meta = record(c.metadata);
  const logo = typeof meta?.logoURI === 'string' ? meta.logoURI : null;
  return {
    chainId: c.chainId,
    address: addressKey(vm, c.address),
    symbol: typeof c.symbol === 'string' ? c.symbol.replace(/[<>]/g, '').slice(0, 16) : '',
    decimals: c.decimals,
    units: units.toString(),
    usd: num(a.amountUsd),
    logo,
  };
}

/** The quote's cost from Relay's own two dollar amounts — what goes in, what comes out (`details.currencyIn`, `currencyOut`). */
const costOf = (details: Record<string, unknown> | null): RouteCost | null => routeCost(num(record(details?.currencyIn)?.amountUsd), num(record(details?.currencyOut)?.amountUsd));

/**
 * Why a route out of Elysium or into it is refused for its price, read from Relay's answer as the check reads it: Relay
 * did not price it, or it costs the person more than Elysium's own limit (`elysium.ts` `costRefusal`,
 * `ELYSIUM_MAX_LOSS_PCT`). Null for a route within the limit, and for every route that does not touch Elysium — those
 * keep `MAX_IMPACT_PCT`. The check refuses with its `detail`; the server asks here again for the page's word and its
 * figures.
 */
export function priceRefusal(ask: BridgeAsk, body: unknown): CostRefusal | null {
  if (!touchesElysium(ask.from.chainId, ask.to.chainId)) return null;
  const details = record(record(body)?.details);
  return costRefusal(costOf(details), num(record(details?.totalImpact)?.percent));
}

/**
 * Relay's answer checked against the ask and cut to what the page needs. A string — why the route is refused; the page
 * shows nothing of a refused quote but those few words.
 */
export function checkQuote(ask: BridgeAsk, body: unknown, ctx: CheckContext = emptyContext()): BridgeQuote | string {
  const b = record(body);
  if (!b) return 'Relay’s answer is not a quote.';
  if (typeof b.message === 'string' && !Array.isArray(b.steps)) return b.message.replace(/[<>]/g, '').slice(0, 160);
  const details = record(b.details);
  if (!details) return 'Relay’s quote has no details.';
  if (typeof b.requestId !== 'string' || !HEX32.test(b.requestId)) return 'Relay’s quote names no order.';
  const requestId = b.requestId.toLowerCase();
  if (typeof details.recipient !== 'string' || addressKey(ask.to.vm, details.recipient) !== ask.recipient) return 'Relay’s quote pays someone else.';
  const inn = amountOf(details.currencyIn, ask.from.vm);
  const out = amountOf(details.currencyOut, ask.to.vm);
  if (!inn || inn.chainId !== ask.from.chainId || inn.address !== ask.from.currency || BigInt(inn.units) !== ask.units) return 'Relay’s quote takes something else.';
  /* The decimals are Relay's lists', not the quote's: a send from Hyperliquid is written in them. */
  if (ask.fromDecimals !== null ? inn.decimals !== ask.fromDecimals : ask.from.vm === 'hypercore') return 'Relay’s quote counts the coin in other units.';
  if (!out || out.chainId !== ask.to.chainId || out.address !== ask.to.currency) return 'Relay’s quote pays something else.';
  const outUnits = BigInt(out.units);
  const min = unitsOf(record(details.currencyOut)?.minimumAmount);
  if (outUnits <= 0n || min === null) return 'Relay’s quote has no amount out.';
  if (min > outUnits || Number(min) < Number(outUnits) * MIN_FILL) return 'Relay’s quote leaves too much to slippage.';
  /* Elysium first, by its own limit: its refusal says what the route costs and what else can be done. */
  const priced = priceRefusal(ask, b);
  if (priced) return priced.detail;
  const impact = num(record(details.totalImpact)?.percent);
  if (impact !== null && impact < -MAX_IMPACT_PCT) return 'This route loses too much to price impact.';

  const fees = record(b.fees);
  const app = record(fees?.app);
  const appUnits = unitsOf(app?.amount) ?? 0n;
  const appCurrency = record(app?.currency);
  const feeProblem = appFeeProblem({
    bps: ask.bps,
    units: ask.units,
    fee: appUnits > 0n ? { amount: appUnits, sameCurrency: appCurrency?.chainId === ask.from.chainId && typeof appCurrency?.address === 'string' && addressKey(ask.from.vm, appCurrency.address) === ask.from.currency, usd: num(app?.amountUsd) } : null,
    inputUsd: inn.usd,
  });
  if (feeProblem) return feeProblem;

  const steps = stepsOf({ ask, requestId, min, ctx }, b.steps, Number(inn.decimals));
  if (typeof steps === 'string') return steps;
  if (ctx.need.settlers.size > 0 || ctx.need.accounts.size > 0) return NEEDS_CHAIN;

  const usd = (name: string) => num(record(fees?.[name])?.amountUsd);
  const seconds = num(details.timeEstimate);
  const route = record(record(details.route)?.origin);
  const via = typeof route?.router === 'string' && /^[\w.-]{1,24}$/.test(route.router) ? route.router : null;
  return {
    requestId,
    kind: ask.kind,
    bps: ask.bps,
    from: inn,
    to: { ...out, min: min.toString() },
    recipient: ask.recipient,
    fees: { relayUsd: usd('relayerService'), gasUsd: usd('gas'), fillUsd: usd('relayerGas'), rxnUsd: appUnits > 0n ? usd('app') : 0 },
    cost: costOf(details),
    gas: gasNote(ask.from.chainId, ask.to.chainId),
    exit: exitNote(ask.from.chainId, ask.to.chainId, costOf(details)),
    seconds: seconds !== null && seconds >= 0 ? seconds : null,
    impact,
    swapImpact: num(record(details.swapImpact)?.percent),
    rate: num(details.rate),
    via,
    steps,
  };
}

/** Each of Relay's steps read, and the set of them held to one movement of the money. */
/** What every step is held to: the ask, the order, the floor the person was shown, what the server read from the chain. */
type Route = Readonly<{ ask: BridgeAsk; requestId: string; min: bigint; ctx: CheckContext }>;

function stepsOf(route: Route, raw: unknown, inDecimals: number): readonly BridgeStep[] | string {
  const { ask, requestId } = route;
  const list = Array.isArray(raw) ? raw : [];
  if (list.length === 0 || list.length > 3) return 'Relay’s steps are not a route RXN takes.';
  const steps: BridgeStep[] = [];
  for (const rawStep of list) {
    const step = record(rawStep);
    const id = typeof step?.id === 'string' ? step.id.slice(0, 24) : '';
    if (!step || !id) return 'Relay’s step has no name.';
    if (typeof step.requestId !== 'string' || step.requestId.toLowerCase() !== requestId) return 'Relay’s steps belong to different orders.';
    const items = Array.isArray(step.items) ? step.items : [];
    if (items.length !== 1) return 'Relay’s step is not one action.';
    const data = record(record(items[0])?.data);
    if (!data) return 'Relay’s step has no data.';
    let checked: BridgeStep | string;
    if (ask.from.vm === 'evm') checked = step.kind === 'transaction' ? evmStep(route, id, data) : `Relay asks for a step RXN does not take («${id}»).`;
    else if (ask.from.vm === 'svm') checked = step.kind === 'transaction' ? solanaStep(route, id, data) : `Relay asks for a step RXN does not take («${id}»).`;
    else if (ask.from.vm === 'hypercore') checked = step.kind === 'signature' ? hlAuthorize(ask, id, data) : step.kind === 'transaction' ? hlSend(ask, id, data, inDecimals) : `Relay asks for a step RXN does not take («${id}»).`;
    else checked = 'RXN does not send from this chain.';
    if (typeof checked === 'string') return checked;
    steps.push(checked);
  }
  return shapeProblem(ask, steps) ?? steps;
}

/** The set of steps, not only each: at most one approval first, of the contract the one movement then calls. */
function shapeProblem(ask: BridgeAsk, steps: readonly BridgeStep[]): string | null {
  if (ask.from.vm === 'evm') {
    const moves = steps.filter((s) => s.kind === 'evm-tx' && s.role !== 'approve');
    const approvals = steps.filter((s) => s.kind === 'evm-tx' && s.role === 'approve');
    if (moves.length !== 1 || approvals.length > 1 || steps[steps.length - 1] !== moves[0]) return 'Relay’s steps are not one transfer.';
    if (approvals.length === 1) {
      if (ask.from.native) return 'Relay asks to approve a coin that needs none.';
      const spender = decodeFunctionData({ abi: erc20Abi, data: (approvals[0] as Extract<BridgeStep, { kind: 'evm-tx' }>).tx.data as Hex }).args[0] as string;
      if (!same(spender, (moves[0] as Extract<BridgeStep, { kind: 'evm-tx' }>).tx.to)) return 'Relay’s approval is for another contract than the transfer.';
    }
    return null;
  }
  if (ask.from.vm === 'svm') return steps.length === 1 ? null : 'Relay’s steps are not one transfer.';
  if (ask.from.vm === 'hypercore') {
    const [authorize, send] = steps;
    if (steps.length !== 2 || authorize?.kind !== 'hl-authorize' || send?.kind !== 'hl-send') return 'Relay’s steps are not one transfer.';
    if (Number(authorize.typed.message.nonce) !== send.action.nonce) return 'Relay’s signature is for another transfer.';
    return null;
  }
  return 'RXN does not send from this chain.';
}

/* ------------------------------------------------------------------- EVM -- */

const ROUTER_ABI = parseAbi([
  'struct Call3Value { address target; bool allowFailure; uint256 value; bytes callData; }',
  'function multicall(Call3Value[] calls, address refundTo, address nftRecipient, bytes metadata) payable',
  'function transferAndMulticall(address[] tokens, uint256[] amounts, Call3Value[] calls, address refundTo, address nftRecipient, bytes metadata) payable',
  'function cleanupErc20s(address[] tokens, address[] recipients, uint256[] amounts, bytes metadata)',
  'function depositNative(address depositor, bytes32 id) payable',
  'function depositErc20(address depositor, address token, uint256 amount, bytes32 id)',
]);
/** The router's own calls Relay's live routes use, by selector: its native sweep and its call with its balance. */
const SEL = {
  approve: '0x095ea7b3',
  cleanupErc20s: '0x9bb43718',
  /** `(uint256 amount, address recipient, bytes metadata)`: the router's coin to a recipient — 0 is all of it. */
  cleanupNative: '0xa6bd8c96',
  /** `(uint256 amount, address target, bytes data)`: a call with the router's coin — 0 is all of it. */
  callWithBalance: '0x5d1fe6a2',
} as const;

type Call = Readonly<{ target: string; allowFailure: boolean; value: bigint; callData: string }>;

function decode(abi: readonly unknown[], data: string): Readonly<{ functionName: string; args: readonly unknown[] }> | null {
  try {
    const call = decodeFunctionData({ abi: abi as never, data: data as Hex }) as unknown as { functionName: string; args?: readonly unknown[] };
    return { functionName: call.functionName, args: call.args ?? [] };
  } catch {
    return null;
  }
}

function params(types: string, data: string): readonly unknown[] | null {
  try {
    return decodeAbiParameters(parseAbiParameters(types), `0x${data.slice(10)}` as Hex);
  } catch {
    return null;
  }
}

function evmStep(route: Route, id: string, data: Record<string, unknown>): BridgeStep | string {
  const { ask } = route;
  const value = unitsOf(data.value ?? '0');
  const to = lower(data.to);
  if (!same(data.from, ask.sender) || data.chainId !== ask.from.chainId || !isEvmAddress(to) || typeof data.data !== 'string' || !/^0x[0-9a-fA-F]{8,}$/.test(data.data) || value === null) return 'Relay’s transaction is not the one asked for.';
  const calldata = data.data.toLowerCase();
  const tx: EvmTx = { from: ask.sender, to, data: calldata, value: `0x${value.toString(16)}`, chainId: ask.from.chainId };
  const crossChain = ask.to.chainId !== ask.from.chainId;

  /* The input token's approval of Relay's contract the next step calls (held there), never more than the amount. */
  if (calldata.startsWith(SEL.approve)) {
    if (ask.from.native || to !== ask.from.currency || value !== 0n) return 'Relay’s approval is not for the coin asked.';
    const call = decode(erc20Abi, calldata);
    const [spender, amount] = (call?.args ?? []) as readonly [unknown, unknown];
    if (call?.functionName !== 'approve' || typeof amount !== 'bigint' || typeof spender !== 'string') return 'Relay’s approval is not an approval.';
    if (amount > ask.units || ![EVM_DEPOSITORY, ...RELAY_PROXIES].includes(spender.toLowerCase())) return 'Relay’s approval goes beyond the transfer.';
    return { kind: 'evm-tx', id, role: 'approve', tx };
  }

  /* Relay's depository: the person deposits exactly the amount; Relay's solver pays on the other chain. */
  if (to === EVM_DEPOSITORY) {
    if (!crossChain) return 'Relay’s deposit is for another chain.';
    const call = decode(ROUTER_ABI, calldata);
    if (ask.from.native) {
      if (call?.functionName !== 'depositNative' || !same(call.args[0], ask.sender) || value !== ask.units) return 'Relay’s deposit is not the person’s.';
    } else {
      const [depositor, token, amount] = (call?.args ?? []) as readonly [unknown, unknown, unknown];
      if (call?.functionName !== 'depositErc20' || !same(depositor, ask.sender) || !same(token, ask.from.currency) || amount !== ask.units || value !== 0n) return 'Relay’s deposit is not the person’s.';
    }
    return { kind: 'evm-tx', id, role: 'deposit', tx };
  }

  /* Relay's router: the coin with `multicall`, a token through the approval proxy's `transferAndMulticall`. */
  const top = decode(ROUTER_ABI, calldata);
  let calls: readonly Call[];
  /* Leftovers go back to the person; across chains Relay's solver may take them back to refund on the source chain. */
  const refunds = crossChain ? [ZERO, ask.sender, EVM_SOLVER] : [ZERO, ask.sender];
  if (RELAY_ROUTERS.includes(to) && top?.functionName === 'multicall') {
    if (!ask.from.native || value !== ask.units) return 'Relay’s swap sends another amount.';
    const [list, refundTo, nft] = top.args as readonly [readonly Call[], string, string];
    if (!refunds.includes(refundTo.toLowerCase()) || !refunds.includes(nft.toLowerCase())) return 'Relay’s swap refunds someone else.';
    calls = list;
  } else if (RELAY_PROXIES.includes(to) && top?.functionName === 'transferAndMulticall') {
    const [tokens, amounts, list, refundTo, nft] = top.args as readonly [readonly string[], readonly bigint[], readonly Call[], string, string];
    if (ask.from.native || value !== 0n || tokens.length !== 1 || !same(tokens[0], ask.from.currency) || amounts.length !== 1 || amounts[0] !== ask.units) return 'Relay’s swap takes another amount.';
    if (!refunds.filter((a) => a !== ZERO).includes(refundTo.toLowerCase()) || !refunds.includes(nft.toLowerCase())) return 'Relay’s swap refunds someone else.';
    calls = list;
  } else return 'Relay’s transaction goes somewhere RXN does not send.';
  const problem = routerCallsProblem(route, calls, PROXY_ROUTER[to] ?? to);
  if (problem) return problem;
  return { kind: 'evm-tx', id, role: crossChain ? 'deposit' : 'swap', tx };
}

/**
 * Every call Relay's router makes, read: see the module's word. The one venue is 0x — its AllowanceHolder `exec` into
 * the Settler 0x's registry names on this chain (the server reads it: `ctx.settlers`), the Settler paying the router at
 * least the floor the person was shown. Null when all of the calls are what a route is.
 */
export function routerCallsProblem(route: Route, calls: readonly Call[], router: string): string | null {
  const { ask } = route;
  const crossChain = ask.to.chainId !== ask.from.chainId;
  const cap = (ask.units * BigInt(RELAY_FEE_CAP_BPS + ask.bps)) / 10_000n + 1n;
  let toSolver = 0n;
  let venue = false;
  let approved = false;
  /* The router the calls run in — the one called, or the proxy's own: the 0x Settler pays it, and it alone sweeps. */
  const inRouter = (target: string) => target === router;
  for (const [index, call] of calls.entries()) {
    const target = call.target.toLowerCase();
    const sel = call.callData.slice(0, 10).toLowerCase();
    const last = index === calls.length - 1;
    if (call.allowFailure) return 'Relay’s swap lets a call fail.';
    if (RELAY_ROUTERS.includes(target)) {
      if (call.value !== 0n || !inRouter(target)) return 'Relay’s swap runs in two routers.';
      if (sel === SEL.cleanupErc20s) {
        const c = decode(ROUTER_ABI, call.callData);
        const [tokens, recipients, amounts] = (c?.args ?? []) as readonly [readonly string[], readonly string[], readonly bigint[]];
        if (c?.functionName !== 'cleanupErc20s' || !exact(ROUTER_ABI, c, call.callData) || tokens.length !== 1 || recipients.length !== 1 || amounts.length !== 1) return 'Relay’s sweep is not readable.';
        const recipient = recipients[0]!.toLowerCase();
        if (recipient === EVM_SOLVER && same(tokens[0], ask.from.currency) && !ask.from.native && amounts[0]! > 0n && !venue) toSolver += amounts[0]!;
        else if (last && venue && !crossChain && recipient === ask.recipient && same(tokens[0], ask.to.currency) && !ask.to.native && amounts[0] === 0n) return toSolver <= cap ? null : 'Relay’s fee is beyond its cap.';
        else return 'Relay’s sweep pays someone else.';
        if (toSolver > cap) return 'Relay’s fee is beyond its cap.';
        continue;
      }
      if (sel === SEL.cleanupNative) {
        const p = params('uint256, address, bytes', call.callData);
        if (!p) return 'Relay’s sweep is not readable.';
        const [amount, recipient] = p as readonly [bigint, string];
        if (recipient.toLowerCase() === EVM_SOLVER && ask.from.native && amount > 0n && !venue) toSolver += amount;
        else if (last && venue && !crossChain && recipient.toLowerCase() === ask.recipient && ask.to.native && amount === 0n) return toSolver <= cap ? null : 'Relay’s fee is beyond its cap.';
        else return 'Relay’s sweep pays someone else.';
        if (toSolver > cap) return 'Relay’s fee is beyond its cap.';
        continue;
      }
      if (sel === SEL.callWithBalance) {
        const p = params('uint256, address, bytes', call.callData);
        if (!p || !last || !crossChain || !venue) return 'Relay’s router makes a call RXN does not take.';
        const [amount, target2, inner] = p as readonly [bigint, string, string];
        const dep = decode(ROUTER_ABI, inner);
        if (amount !== 0n || target2.toLowerCase() !== EVM_DEPOSITORY || dep?.functionName !== 'depositNative' || !exact(ROUTER_ABI, dep, inner) || !same(dep.args[0], ask.sender)) return 'Relay’s deposit is not the person’s.';
        return toSolver <= cap ? null : 'Relay’s fee is beyond its cap.';
      }
      return 'Relay’s router makes a call RXN does not take.';
    }
    if (sel === SEL.approve) {
      /* The input, approved to 0x's AllowanceHolder alone, before the one venue call. */
      const c = decode(erc20Abi, call.callData);
      const [spender, amount] = (c?.args ?? []) as readonly [string, bigint];
      if (c?.functionName !== 'approve' || ask.from.native || target !== ask.from.currency || call.value !== 0n || typeof amount !== 'bigint' || amount > ask.units || approved || venue) return 'Relay’s router approves beyond the swap.';
      if (spender.toLowerCase() !== ZEROEX_ALLOWANCE_HOLDER) return 'Relay’s router approves someone RXN does not pay.';
      approved = true;
      continue;
    }
    if (target !== ZEROEX_ALLOWANCE_HOLDER) return 'Relay routes this swap through a venue RXN cannot read.';
    if (venue || last) return 'Relay’s swap makes a call RXN does not take.';
    if (!ask.from.native && !approved) return 'Relay’s swap calls a venue it did not approve.';
    const problem = zeroExProblem(route, call, router, toSolver);
    if (problem) return problem;
    venue = true;
  }
  return crossChain ? 'Relay’s swap deposits nothing.' : 'Relay’s swap pays the output to nobody.';
}

const ZEROEX_ABI = parseAbi([
  'function exec(address operator, address token, uint256 amount, address target, bytes data) payable',
  'struct AllowedSlippage { address recipient; address buyToken; uint256 minAmountOut; }',
  'function execute(AllowedSlippage slippage, bytes[] actions, bytes32 zid) payable',
]);

/**
 * 0x's own call, read: AllowanceHolder lets the Settler pull no more than the amount of the input from the router, and
 * the Settler must pay the router at least `minAmountOut` of the output, or the whole transaction reverts. The Settler is
 * the one 0x's registry names on this chain — read by the server, never Relay's word; the router is the one the calls
 * run in; on one chain the floor is the one the person was shown.
 */
function zeroExProblem(route: Route, call: Call, router: string, paid: bigint): string | null {
  const { ask, ctx, min } = route;
  const exec = decode(ZEROEX_ABI, call.callData);
  if (exec?.functionName !== 'exec' || !exact(ZEROEX_ABI, exec, call.callData)) return 'Relay’s 0x call is not readable.';
  const [operator, token, amount, settlerRaw, inner] = exec.args as readonly [string, string, bigint, string, string];
  const settler = settlerRaw.toLowerCase();
  if (operator.toLowerCase() !== settler) return 'Relay’s 0x call hands the coins to someone else.';
  /* All of the amount is spent: Relay's fee before, the rest into 0x — nothing left for a refund to anyone. */
  if (!(ask.from.native ? token.toLowerCase() === ZERO : same(token, ask.from.currency)) || amount + paid !== ask.units || call.value !== (ask.from.native ? amount : 0n)) return 'Relay’s 0x call moves another amount.';
  const key = `${ask.from.chainId}:${settler}`;
  if (!ctx.settlers.has(key)) {
    ctx.need.settlers.add(key);
    return null;
  }
  const execute = decode(ZEROEX_ABI, inner);
  if (execute?.functionName !== 'execute') return 'Relay’s 0x swap is not readable.';
  const [slippage] = execute.args as readonly [{ recipient: string; buyToken: string; minAmountOut: bigint }];
  const crossChain = ask.to.chainId !== ask.from.chainId;
  /* Across chains the router deposits the coin it bought (`callWithBalance`); on one chain it sweeps the output. */
  const buys = crossChain || ask.to.native ? ZEROEX_NATIVE : ask.to.currency;
  if (slippage.recipient.toLowerCase() !== router) return 'Relay’s 0x swap pays someone else.';
  if (slippage.buyToken.toLowerCase() !== buys) return 'Relay’s 0x swap buys something else.';
  if (crossChain ? slippage.minAmountOut <= 0n : slippage.minAmountOut < min) return 'Relay’s 0x swap has a lower floor than shown.';
  return null;
}

/** Whether `data` is exactly what its decoding encodes back to: no bytes hidden after the arguments. */
function exact(abi: readonly unknown[], call: Readonly<{ functionName: string; args: readonly unknown[] }>, data: string): boolean {
  try {
    return (encodeFunctionData as (input: unknown) => string)({ abi, functionName: call.functionName, args: call.args }).toLowerCase() === data.toLowerCase();
  } catch {
    return false;
  }
}

/* ---------------------------------------------------------------- Solana -- */

/** Anchor's discriminators: the first 8 bytes of sha256(«global:deposit_native») and (…deposit_token). */
const SOLANA_DEPOSIT = { native: '0d9e0ddf5fd51c06', token: '0b9c60da27a3b413' } as const;
const hexBytes = (hex: string): Uint8Array => Uint8Array.from({ length: hex.length / 2 }, (_, i) => Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16));
const u64 = (bytes: Uint8Array, at: number): bigint => {
  let n = 0n;
  for (let i = at + 7; i >= at; i -= 1) n = (n << 8n) | BigInt(bytes[i] ?? 0);
  return n;
};
const utf8 = (hex: string): string => new TextDecoder().decode(hexBytes(hex));

type Ix = Readonly<{ programId: string; data: string; keys: readonly Readonly<{ pubkey: string; isSigner: boolean; isWritable: boolean }>[] }>;

function solanaStep(route: Route, id: string, data: Record<string, unknown>): BridgeStep | string {
  const { ask } = route;
  const list = Array.isArray(data.instructions) ? data.instructions : null;
  const tables = Array.isArray(data.addressLookupTableAddresses) ? data.addressLookupTableAddresses : [];
  if (!list || list.length === 0 || list.length > 12 || !tables.every(isSolanaAddress) || tables.length > 6) return 'Relay’s Solana transaction is not readable.';
  const ixs: Ix[] = [];
  for (const raw of list) {
    const ix = record(raw);
    const keys = Array.isArray(ix?.keys) ? ix.keys.map(record) : null;
    if (!ix || typeof ix.programId !== 'string' || !isSolanaAddress(ix.programId) || typeof ix.data !== 'string' || !/^(?:[0-9a-fA-F]{2})*$/.test(ix.data) || !keys || keys.some((k) => !k || !isSolanaAddress(k.pubkey))) return 'Relay’s Solana instruction is not readable.';
    ixs.push({ programId: ix.programId, data: ix.data.toLowerCase(), keys: keys.map((k) => ({ pubkey: k!.pubkey as string, isSigner: k!.isSigner === true, isWritable: k!.isWritable === true })) });
  }
  if (ixs.some((ix) => ix.keys.some((k) => k.isSigner && k.pubkey !== ask.sender))) return 'Relay’s Solana transaction asks another signer.';
  const problem = ixs.length === 1 && ixs[0]!.programId === RELAY_SOLANA_PROGRAM ? solanaDepositProblem(ask, ixs[0]!) : solanaSwapProblem(route, ixs);
  if (problem) return problem;
  return { kind: 'solana', id, instructions: ixs, lookupTables: tables as string[] };
}

/** The deposit, for any mint: the person signs and deposits exactly the amount, into Relay's vault. */
function solanaDepositProblem(ask: BridgeAsk, ix: Ix): string | null {
  if (ask.to.chainId === SOLANA) return 'Relay’s deposit is for another chain.';
  const bytes = hexBytes(ix.data);
  if (bytes.length !== 48 || ix.data.slice(0, 16) !== (ask.from.native ? SOLANA_DEPOSIT.native : SOLANA_DEPOSIT.token)) return 'Relay’s Solana instruction is not a deposit.';
  if (u64(bytes, 8) !== ask.units) return 'Relay’s Solana deposit moves another amount.';
  const at = (i: number) => ix.keys[i]?.pubkey;
  /* Relay's layout: native [depository, sender (signs), depositor, vault, system]; token [depository, sender, depositor,
     vault, mint, sender's token account, vault's token account, token program, associated token program, system]. */
  const programs = ask.from.native
    ? ix.keys.length === 5 && at(4) === SOL.system
    : ix.keys.length === 10 && (at(7) === SOL.token || at(7) === SOL.token2022) && at(8) === SOL.ata && at(9) === SOL.system;
  if (at(0) !== RELAY_SOLANA_DEPOSITORY || at(1) !== ask.sender || ix.keys[1]?.isSigner !== true || at(2) !== ask.sender || at(3) !== RELAY_SOLANA_VAULT || (!ask.from.native && at(4) !== ask.from.currency) || !programs) return 'Relay’s Solana deposit is not the person’s.';
  return null;
}

/**
 * A token account the swap moves money through, held to its owner and mint as the server read them on Solana — or, one
 * that does not exist yet, to the associated token account the same transaction creates for that owner and mint (the
 * associated token program derives it, so nobody else's can be named). Null when it is that account.
 */
function accountProblem(route: Route, ixs: readonly Ix[], account: string, owner: string, mint: string): string | null {
  const known = route.ctx.accounts.get(account);
  if (known === undefined) {
    route.ctx.need.accounts.add(account);
    return null;
  }
  if (known) return known.owner === owner && known.mint === mint ? null : 'Relay’s Solana swap moves money through someone else’s account.';
  const created = ixs.some((ix) => ix.programId === SOL.ata && ix.keys[1]?.pubkey === account && ix.keys[2]?.pubkey === owner && ix.keys[3]?.pubkey === mint);
  return created ? null : 'Relay’s Solana swap pays an account that does not exist.';
}

/**
 * A swap on Solana through Jupiter v6, every instruction around it read (see the module's word). Jupiter's `route`:
 * the person its only authority, no platform fee, no more in than the amount, the output into the person's own account
 * of the output mint (or their wSOL account the transaction closes back to them), and Jupiter's own floor
 * (`quoted_out × (1 − slippage)`, which Jupiter enforces on chain) no lower than the one the person was shown.
 */
function solanaSwapProblem(route: Route, ixs: readonly Ix[]): string | null {
  const { ask, requestId, min } = route;
  if (ask.to.chainId !== SOLANA) return 'Relay’s Solana route calls a program RXN does not know.';
  const cap = (ask.units * BigInt(RELAY_FEE_CAP_BPS + ask.bps)) / 10_000n + 1n;
  const tokenPrograms: readonly string[] = [SOL.token, SOL.token2022];
  /* The person's temporary wSOL accounts: closed back to the person in this same transaction. */
  const closed = new Set(ixs.filter((ix) => tokenPrograms.includes(ix.programId) && ix.data === '09' && ix.keys.length === 3 && ix.keys[1]?.pubkey === ask.sender && ix.keys[2]?.pubkey === ask.sender).map((ix) => ix.keys[0]!.pubkey));
  const inMint = ask.from.native ? SOL.wsol : ask.from.currency;
  const outMint = ask.to.native ? SOL.wsol : ask.to.currency;
  let toSolver = 0n;
  let wrapped = 0n;
  let swapIn: bigint | null = null;
  let unitLimit = 1_400_000n;
  let unitPrice = 0n;
  let jupiterAt = -1;
  const closings = new Set<string>();
  /* Solana makes an account writable for the whole transaction when any one instruction does. */
  const writable = new Set(ixs.flatMap((ix) => ix.keys.filter((k) => k.isWritable).map((k) => k.pubkey)));
  /* The accounts the transaction creates, held after the loop to Jupiter's own source and destination. */
  const createdAccounts: string[] = [];
  let swapAccounts: readonly string[] = [];
  for (const [index, ix] of ixs.entries()) {
    const bytes = hexBytes(ix.data);
    switch (ix.programId) {
      case SOL.compute:
        /* SetComputeUnitLimit and SetComputeUnitPrice alone: the priority fee is held below. */
        if (bytes[0] === 2 && bytes.length === 5) unitLimit = BigInt(bytes[1]! | (bytes[2]! << 8) | (bytes[3]! << 16)) + (BigInt(bytes[4]!) << 24n);
        else if (bytes[0] === 3 && bytes.length === 9) unitPrice = u64(bytes, 1);
        else return 'Relay’s Solana compute instruction is not one RXN takes.';
        break;
      case SOL.memo:
        if (ix.keys.length !== 0 || utf8(ix.data).toLowerCase() !== requestId) return 'Relay’s Solana memo is not the order’s.';
        break;
      case SOL.jupiter: {
        /* route(route_plan, in_amount, quoted_out_amount, slippage_bps, platform_fee_bps), read from the front as Jupiter reads it. */
        const read: JupiterRoute | null = swapIn === null ? readJupiterRoute(bytes) : null;
        if (!read) return 'Relay’s Jupiter instruction is not a route RXN reads.';
        const inAmount: bigint = read.inAmount;
        const quotedOut = read.quotedOut;
        const slippage = BigInt(read.slippageBps);
        const platformFee = read.platformFeeBps;
        jupiterAt = index;
        const k = (i: number) => ix.keys[i]?.pubkey ?? '';
        /* `route`: [token program, the person (authority), source, destination, destination override, output mint, platform
           fee account, event authority, program, …legs]; `route_v2`: [the person, source, destination, input mint, output
           mint, input token program, output token program, destination override, event authority, program, …legs]. */
        const v1: boolean = read.version === 1;
        const authority = v1 ? 1 : 0;
        const [source, destination] = v1 ? [k(2), k(3)] : [k(1), k(2)];
        const override = v1 ? k(4) : k(7);
        const legsFrom = v1 ? 9 : 10;
        if (k(authority) !== ask.sender || ix.keys[authority]?.isSigner !== true) return 'Relay’s Jupiter route is not the person’s.';
        if (v1 ? !tokenPrograms.includes(k(0)) : !tokenPrograms.includes(k(5)) || !tokenPrograms.includes(k(6)) || k(3) !== inMint) return 'Relay’s Jupiter route is not the person’s.';
        if (platformFee !== 0 || read.positiveSlippageBps !== 0 || (v1 && k(6) !== SOL.jupiter)) return 'Relay’s Jupiter route carries a fee RXN did not ask for.';
        /* Where the output goes: the destination account itself, or — for the coin, in `route_v2` — the person's own wallet. */
        const overrideOk = override === SOL.jupiter || override === destination || (!v1 && ask.to.native && override === ask.recipient);
        if (!overrideOk || k(v1 ? 5 : 4) !== outMint) return 'Relay’s Jupiter route pays someone else.';
        /* Relay rounds the floor it shows up by a unit; Jupiter rounds its own down. */
        if (slippage > 10_000n || (quotedOut * (10_000n - slippage)) / 10_000n + 1n < min) return 'Relay’s Jupiter route has a lower floor than shown.';
        /* The coin itself goes through the person's own wSOL account, which the transaction closes back to them: its mint is read too. */
        const sourceProblem = ask.from.native && !closed.has(source) ? 'Relay’s Jupiter route spends from someone else’s account.' : accountProblem(route, ixs, source, ask.sender, inMint);
        if (sourceProblem) return sourceProblem;
        const destinationProblem = ask.to.native && !closed.has(destination) ? 'Relay’s Jupiter route pays someone else.' : accountProblem(route, ixs, destination, ask.recipient, outMint);
        if (destinationProblem) return destinationProblem;
        /* No other token account of the person's is named by the legs: the person signs for the whole route, and a venue could
           spend from one. (The wallet itself may be — Jupiter pays the coin to it — but it holds no tokens; and each leg is a
           venue program its swap variant pins, never a program Relay names.) A route through an intermediate account of the
           person's own (USDC → USDT → BONK through their USDT account) is therefore not offered. */
        for (const key of ix.keys.slice(legsFrom)) {
          if (!writable.has(key.pubkey) || key.pubkey === ask.sender || [source, destination].includes(key.pubkey)) continue;
          const known = route.ctx.accounts.get(key.pubkey);
          if (known === undefined) route.ctx.need.accounts.add(key.pubkey);
          else if (known?.owner === ask.sender) return 'Relay’s Jupiter route touches another account of the person’s.';
        }
        swapIn = inAmount;
        swapAccounts = [source, destination];
        break;
      }
      case SOL.system: {
        if (bytes.length !== 12 || ix.data.slice(0, 8) !== '02000000' || ix.keys.length !== 2 || ix.keys[0]!.pubkey !== ask.sender) return 'Relay’s Solana transfer is not one RXN takes.';
        const lamports = u64(bytes, 4);
        const dest = ix.keys[1]!.pubkey;
        if (dest === SVM_SOLVER && (ask.from.native || lamports === 0n)) toSolver += lamports;
        else if (closed.has(dest) && ask.from.native) wrapped += lamports;
        else return 'Relay’s Solana transfer pays someone else.';
        break;
      }
      case SOL.token:
      case SOL.token2022: {
        const op = bytes[0];
        if (op === 17 && bytes.length === 1 && ix.keys.length === 1 && closed.has(ix.keys[0]!.pubkey)) break; // sync the person's own wSOL account
        /* Close the temporary wSOL account back to the person: once, after the swap, the person the destination and the owner of the account. */
        if (op === 9 && bytes.length === 1 && ix.keys.length === 3 && ix.keys[1]!.pubkey === ask.sender && ix.keys[2]!.pubkey === ask.sender && jupiterAt >= 0 && !closings.has(ix.keys[0]!.pubkey)) {
          closings.add(ix.keys[0]!.pubkey);
          break;
        }
        /* Relay's fee in the input token: from the person's account of that mint to Relay's solver's, within the cap. */
        const feeAt = op === 3 && bytes.length === 9 && ix.keys.length === 3 ? { source: 0, dest: 1, owner: 2 } : op === 12 && bytes.length === 10 && ix.keys.length === 4 && ix.keys[1]!.pubkey === ask.from.currency ? { source: 0, dest: 2, owner: 3 } : null;
        if (!feeAt || ask.from.native || ix.keys[feeAt.owner]!.pubkey !== ask.sender) return 'Relay’s Solana token instruction is not one RXN takes.';
        const problem = accountProblem(route, ixs, ix.keys[feeAt.source]!.pubkey, ask.sender, inMint) ?? accountProblem(route, ixs, ix.keys[feeAt.dest]!.pubkey, SVM_SOLVER, inMint);
        if (problem) return problem;
        toSolver += u64(bytes, 1);
        break;
      }
      case SOL.ata:
        if (!(ix.data === '' || ix.data === '00' || ix.data === '01') || ix.keys[0]?.pubkey !== ask.sender || ![ask.sender, ask.recipient].includes(ix.keys[2]?.pubkey ?? '')) return 'Relay’s Solana account is not the person’s.';
        /* A temporary wSOL account may be made once, before the swap, for the person and the wSOL mint — never re-made after its close. */
        if (closed.has(ix.keys[1]?.pubkey ?? '') && (jupiterAt >= 0 || ix.keys[2]?.pubkey !== ask.sender || ix.keys[3]?.pubkey !== SOL.wsol)) return 'Relay’s Solana account is not the person’s.';
        createdAccounts.push(ix.keys[1]?.pubkey ?? '');
        break;
      default:
        return 'Relay’s Solana route calls a program RXN does not know.';
    }
  }
  if (swapIn === null) return 'Relay’s Solana swap is not one swap.';
  /* An account made here is Jupiter's source or destination: nothing else is created at the person's cost. */
  if (createdAccounts.some((a) => !swapAccounts.includes(a))) return 'Relay’s Solana account is not the person’s.';
  if (toSolver > cap) return 'Relay’s fee is beyond its cap.';
  if ((unitLimit * unitPrice) / 1_000_000n > PRIORITY_MAX_LAMPORTS) return 'Relay’s Solana transaction pays too much priority fee.';
  if (swapIn + toSolver > ask.units || wrapped + toSolver > ask.units) return 'Relay’s Solana swap moves more than asked.';
  return null;
}

/* ------------------------------------------------------------- HyperCore -- */

const NONCE_MAPPING = [
  { name: 'chainId', type: 'string' },
  { name: 'wallet', type: 'address' },
  { name: 'depositor', type: 'address' },
  { name: 'id', type: 'bytes32' },
  { name: 'nonce', type: 'uint256' },
];
/** Spot USDC's name as `sendAsset` writes it: perps' USDC is sent by this name from the perps dex. */
const USDC_TOKEN = `USDC:${SPOT_USDC}`;

/** Relay's nonce-mapping signature: the person maps the order to their own Hyperliquid send. Rebuilt from the checked fields. */
function hlAuthorize(ask: BridgeAsk, id: string, data: Record<string, unknown>): BridgeStep | string {
  const sign = record(data.sign);
  const post = record(data.post);
  const body = record(post?.body);
  const domain = record(sign?.domain);
  const value = record(sign?.value);
  const types = record(sign?.types);
  if (sign?.signatureKind !== 'eip712' || sign.primaryType !== 'NonceMapping' || !domain || !value || !types) return 'Relay asks for a signature RXN does not take.';
  if (Object.keys(types).some((n) => n !== 'NonceMapping' && n !== 'EIP712Domain') || JSON.stringify(types.NonceMapping) !== JSON.stringify(NONCE_MAPPING)) return 'Relay’s signature is not its nonce mapping.';
  const chainId = num(domain.chainId);
  if (domain.name !== 'RelayNonceMapping' || domain.version !== '2' || chainId !== NONCE_MAPPING_CHAIN || !same(domain.verifyingContract, ZERO)) return 'Relay’s signature is not its nonce mapping.';
  const nonce = num(value.nonce);
  if (value.chainId !== 'hyperliquid' || !same(value.wallet, ask.sender) || !same(value.depositor, ask.sender) || typeof value.id !== 'string' || !HEX32.test(value.id) || nonce === null || !Number.isSafeInteger(nonce) || nonce <= 0) return 'Relay’s signature is for someone else.';
  if (post?.endpoint !== '/authorize' || post.method !== 'POST' || !body || body.type !== 'nonce-mapping' || body.walletChainId !== HYPERCORE || !same(body.wallet, ask.sender) || !same(body.depositor, ask.sender) || body.nonce !== nonce || !same(body.id, value.id) || body.signatureChainId !== chainId) return 'Relay’s signature goes somewhere RXN does not send.';
  return {
    kind: 'hl-authorize',
    id,
    typed: { domain: { name: 'RelayNonceMapping', version: '2', chainId, verifyingContract: ZERO }, types: { NonceMapping: NONCE_MAPPING }, primaryType: 'NonceMapping', message: { chainId: 'hyperliquid', wallet: ask.sender, depositor: ask.sender, id: value.id.toLowerCase(), nonce } },
    post: { type: 'nonce-mapping', walletChainId: HYPERCORE, wallet: ask.sender, nonce, id: value.id.toLowerCase(), depositor: ask.sender, signatureChainId: chainId },
  };
}

/** A decimal amount in base units, or null. */
export function decimalUnits(text: unknown, decimals: number): bigint | null {
  if (typeof text !== 'string') return null;
  const m = text.match(/^(0|[1-9]\d{0,20})(?:\.(\d+))?$/);
  if (!m) return null;
  const frac = m[2] ?? '';
  const extra = frac.slice(decimals);
  if (extra && !/^0+$/.test(extra)) return null;
  return BigInt(m[1]!) * 10n ** BigInt(decimals) + BigInt(frac.slice(0, decimals).padEnd(decimals, '0') || '0');
}

/** Hyperliquid's `sendAsset` of exactly the amount, of the asset asked, to Relay's depository on HyperCore. */
function hlSend(ask: BridgeAsk, id: string, data: Record<string, unknown>, inDecimals: number): BridgeStep | string {
  const action = record(data.action);
  const p = record(action?.parameters);
  const types = record(data.eip712Types);
  if (action?.type !== 'sendAsset' || !p || data.eip712PrimaryType !== SEND_ASSET_TYPE || !types || JSON.stringify(types[SEND_ASSET_TYPE]) !== JSON.stringify(SEND_ASSET_FIELDS)) return 'Relay’s Hyperliquid step is not a send.';
  const nonce = num(p.nonce);
  if (p.hyperliquidChain !== 'Mainnet' || !same(p.destination, HYPERCORE_DEPOSITORY) || nonce === null || !Number.isSafeInteger(nonce) || data.nonce !== nonce || p.fromSubAccount !== '') return 'Relay’s Hyperliquid send goes somewhere RXN does not send.';
  const perps = ask.from.currency === PERPS_USDC;
  const tokenOk = typeof p.token === 'string' && (perps ? p.token === USDC_TOKEN : p.token.toLowerCase().endsWith(`:${ask.from.currency}`)) && p.token.length <= 64;
  const dexOk = p.sourceDex === (perps ? '' : 'spot') && (p.destinationDex === '' || p.destinationDex === 'spot');
  if (!tokenOk || !dexOk) return 'Relay’s Hyperliquid send is of another asset.';
  if (decimalUnits(p.amount, inDecimals) !== ask.units) return 'Relay’s Hyperliquid send moves another amount.';
  return { kind: 'hl-send', id, action: { hyperliquidChain: 'Mainnet', destination: HYPERCORE_DEPOSITORY, sourceDex: p.sourceDex as string, destinationDex: p.destinationDex as string, token: p.token as string, amount: p.amount as string, fromSubAccount: '', nonce } };
}

/* ---------------------------------------------------------------- status -- */

export type BridgeStatus = Readonly<{ status: 'waiting' | 'depositing' | 'pending' | 'submitted' | 'success' | 'delayed' | 'failure' | 'refund' | 'refunded' | 'unknown'; inTxs: readonly string[]; outTxs: readonly string[]; reason: string | null }>;
const STATUSES = new Set(['waiting', 'depositing', 'pending', 'submitted', 'success', 'delayed', 'failure', 'refund', 'refunded']);

/** Relay's `/intents/status/v3`. */
export function parseStatus(body: unknown): BridgeStatus {
  const b = record(body);
  const status = typeof b?.status === 'string' && STATUSES.has(b.status) ? (b.status as BridgeStatus['status']) : 'unknown';
  const all = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^[0-9A-Za-z]{20,100}$/.test(x)).slice(0, 4) : []);
  return { status, inTxs: all(b?.inTxHashes), outTxs: all(b?.txHashes), reason: typeof b?.failReason === 'string' && b.failReason !== 'N/A' ? b.failReason.replace(/[<>]/g, '').slice(0, 120) : null };
}

export const isRequestId = (v: unknown): v is string => typeof v === 'string' && HEX32.test(v);
