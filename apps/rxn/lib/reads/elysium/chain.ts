/**
 * Elysium as RXN's reads name it: Kinetiq's L2 for Hyperliquid — an Arbitrum Orbit chain that settles to
 * HyperEVM, chain 99901, gas in HYPE, 100 ms blocks — and where each of its facts is read. Not Vulcan Forged's Elysium
 * (chain 1339, DefiLlama's `elsm`): every source here names Kinetiq's chain by its own id, and a pool or a pair of
 * another chain is never taken for it.
 *
 * **Every address and node here is from Elysium's official documentation** (`ELYSIUM_DOCS`, elysium.kinetiq.xyz/docs,
 * read 11 November 2026; the pages that give them say «Last updated November 9, 2026») — never from a chat, a pinned
 * message or a brief: the Discord of a project on Elysium was taken over on 10 November 2026, and a wrong «canonical» address marks
 * the real token a copy and lets the copy through. Each one carries the page it stands on; one the documentation does
 * not name is not here. So **kHYPE is not in this list**: no page of the documentation names its address on Elysium,
 * and RXN neither calls any address canonical kHYPE nor marks another a copy of it until one does.
 *
 * - **GeckoTerminal** (network `elysium`) — new pools, a token's pools and holders, prices of pools.
 * - **DexScreener** (chain `elysium`) — a token's pairs and their prices, beside GeckoTerminal's.
 * - **DefiLlama** — the chain's TVL (chain «Elysium Kinetiq», key `elysium`) and the bridge (`kinetiq-elysium-bridge`).
 * - **Elysium's RPC** — blocks: the height every answer is stamped with. The deployment's own (`RXN_ELYSIUM_RPC`)
 *   first; the public one only to fall back on: «Every user shares the public RPC, so use a provider endpoint for
 *   production traffic» (`ELYSIUM_DOCS.connecting`), and it throttles whoever asks more than a few calls a second.
 *
 * The three sources' own names for the chain (`geckoterminal`, `dexscreener`, `defillama*`) are theirs, not Elysium's:
 * no page of Elysium's documentation gives them, and they stay to be seen live before the switch goes on.
 *
 * **Chain 99901 and the bridge's days are declared once, by the bridge** (`lib/bridge/elysium.ts`, `ELYSIUM`,
 * `CANONICAL_EXIT_DAYS`): these reads take them from there and write neither again.
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

import type { CanonicalToken } from '../../../engine/elysium.ts';
import { CANONICAL_EXIT_DAYS, ELYSIUM } from '../../bridge/elysium.ts';

/** The pages of Elysium's official documentation an address, a node or a number here stands on. */
export const ELYSIUM_DOCS = {
  /** Chain id 99901, HYPE as the currency, the public RPC and the advice against it in production. */
  connecting: 'https://elysium.kinetiq.xyz/docs/connecting-to-elysium',
  /** «Key contracts»: WHYPE and USDC — «the canonical ones; look-alike tokens exist». */
  contracts: 'https://elysium.kinetiq.xyz/docs/contract-addresses',
  /** «These representations are already deployed on mainnet»: USDC, KNTQ and WHYPE, HyperEVM's address beside Elysium's. */
  bridged: 'https://elysium.kinetiq.xyz/docs/bridging-hyperevm-tokens-to-elysium',
  /** 100 ms blocks; «Withdrawals: standard optimistic withdrawals with a challenge period of about 5.5 days». */
  about: 'https://elysium.kinetiq.xyz/docs/what-is-elysium',
  /** HyperCore's prices on chain come with a read precompile that «ships in an ArbOS network upgrade about four weeks after mainnet»: no oracle until then. */
  marketData: 'https://elysium.kinetiq.xyz/docs/hypercore-market-data',
} as const;

export const ELYSIUM_CHAIN = {
  name: 'Elysium',
  by: 'Kinetiq',
  /** `ELYSIUM_DOCS.connecting`, «Network configuration»: mainnet 99901 (the testnet is 99801) — the bridge's `ELYSIUM`. */
  chainId: ELYSIUM,
  /** `ELYSIUM_DOCS.connecting`: currency HYPE. */
  gas: 'HYPE',
  /** `ELYSIUM_DOCS.about`: «100 ms real canonical blocks». */
  blockMs: 100,
  /** How long a withdrawal through Elysium's own bridge waits — the bridge's `CANONICAL_EXIT_DAYS` (a week; the challenge period of `ELYSIUM_DOCS.about` alone is «about 5.5 days»). */
  exitDays: CANONICAL_EXIT_DAYS,
  geckoterminal: 'elysium',
  dexscreener: 'elysium',
  defillamaChain: 'Elysium Kinetiq',
  defillamaKey: 'elysium',
  defillamaBridge: 'kinetiq-elysium-bridge',
  /** `ELYSIUM_DOCS.connecting`, «Public endpoints», mainnet. */
  publicRpc: 'https://rpc.elysium.kinetiq.xyz',
} as const;

/** The other chain named Elysium — never read here, named so no one mistakes one for the other. */
export const NOT_THIS_ELYSIUM = { name: 'Elysium by Vulcan Forged', chainId: 1339, defillamaKey: 'elsm' } as const;

export type ElysiumSymbol = 'WHYPE' | 'USDC' | 'KNTQ';
export type ElysiumToken = CanonicalToken & Readonly<{ symbol: ElysiumSymbol; name: string; note: string; /** The page of Elysium's documentation that names this address. */ source: string }>;

/**
 * Elysium's canonical tokens, each at the address Elysium's documentation gives and with the page that gives it: a
 * pool's quote, and the symbols a copy would borrow. A token the documentation does not name is not canonical here.
 */
export const ELYSIUM_TOKENS: readonly ElysiumToken[] = [
  // https://elysium.kinetiq.xyz/docs/contract-addresses — «Key contracts», WHYPE (and «already deployed on mainnet» in `bridged`).
  { symbol: 'WHYPE', name: 'Wrapped HYPE', address: '0xbA876237B0F021A6c6D852d6c26E107997cC5E81', note: 'HYPE, the gas, wrapped as a token: its pools price HYPE on Elysium.', source: ELYSIUM_DOCS.contracts },
  // https://elysium.kinetiq.xyz/docs/contract-addresses — «Key contracts», USDC (and «already deployed on mainnet» in `bridged`).
  { symbol: 'USDC', name: 'USD Coin (bridged from HyperEVM)', address: '0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65', note: 'The bridged representation of HyperEVM’s USDC.', source: ELYSIUM_DOCS.contracts },
  // https://elysium.kinetiq.xyz/docs/bridging-hyperevm-tokens-to-elysium — «These representations are already deployed on mainnet», KNTQ.
  { symbol: 'KNTQ', name: 'Kinetiq Governance Token (bridged from HyperEVM)', address: '0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0', note: 'The bridged representation of Kinetiq’s token.', source: ELYSIUM_DOCS.bridged },
];

export const tokenOf = (symbol: ElysiumSymbol): ElysiumToken => ELYSIUM_TOKENS.find((t) => t.symbol === symbol)!;

/**
 * HYPE itself — Elysium's gas (`ELYSIUM_DOCS.connecting`: currency HYPE), which has no contract — as GeckoTerminal and
 * DexScreener name it in a pool: the zero address. Uniswap v4's and Montra's pools quote it, not WHYPE (20 of Elysium's
 * 20 newest pools on 11 November 2026): a pool's price of it is HYPE's on Elysium, and a token that takes its symbol at
 * another address is said to.
 */
export const ELYSIUM_NATIVE = Object.freeze({ symbol: 'HYPE', name: 'HYPE (native: the gas)', address: '0x0000000000000000000000000000000000000000', source: ELYSIUM_DOCS.connecting });

/** A token address as the sources key it: lower case. */
export const lowerOf = (address: string) => address.toLowerCase();

/** HYPE on Elysium in a pool: native HYPE first — the new pools quote it — then WHYPE, in lower case as the sources key them. */
export const HYPE_ADDRESSES: readonly string[] = [ELYSIUM_NATIVE.address, lowerOf(tokenOf('WHYPE').address)];
