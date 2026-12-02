/**
 * Elysium in rxn.gg/bridge: Kinetiq's L2 on Hyperliquid, chain 99901, gas in HYPE. The bridge serves every
 * EVM chain Relay lists (`chains.ts`); Elysium is the one it holds back until the deployment names it —
 * `RXN_BRIDGE_ELYSIUM=on` (`true`, `1`), read by the server on each ask, as the bridge's rates are. Anything else —
 * nothing, a typo — and chain 99901 is not served, whatever Relay lists: not shown, not asked, not quoted. It is turned
 * on only by setting the flag on a deployment; the page's chain picker is a step of its own.
 *
 * With the flag on, Elysium is an EVM chain like the others, with five holds of its own:
 *
 * - **its gas is pinned**, never Relay's word: HYPE, 18 decimals, at the zero address — Relay's list naming another coin
 *   drops the chain. Its asset is HYPE's (`hype`), so HYPE on Elysium to HYPE on HyperEVM is a bridge, not a swap. Every
 *   quote of a route that touches Elysium says so in one line before the person signs (`gasNote`);
 * - **its USDC is Kinetiq's own address** (`ELYSIUM_USDC`), never a look-alike Relay's list might name (`elysiumAsset`);
 * - **its node is the deployment's alone** (`RXN_EVM_RPC_99901`, `chains.ts` `nodeOf`): no default is pinned, so without
 *   one its swaps are refused and its balances not shown — its bridges and deposits stay;
 * - **its 0x Settler is read from 0x's own registry** on Elysium through that node (`registry.ts`), never written here:
 *   0x changed it once already in the first days of the chain. AllowanceHolder and the registry are 0x's addresses on
 *   every Cancun chain, Elysium among them (0x's `chain_config.json`, `elysium`, 99901);
 * - **its routes have a price limit of their own** (`ELYSIUM_MAX_LOSS_PCT`): a route out of Elysium or into it that
 *   would cost the person more, or that Relay did not price, is not signed — the person reads why, and what else can
 *   be done (`costRefusal`). Every other chain keeps the bridge's own limit (`check.ts` `MAX_IMPACT_PCT`).
 *
 * Out of Elysium there are two ways, and every quote that leaves it shows both with their price before the person signs
 * (`exitNote`): the fast route — Relay's: a solver pays on the other chain and takes its price for it, the quote's own
 * figure, never one written here — and Elysium's own bridge, which holds a withdrawal for about a week
 * (`CANONICAL_EXIT_DAYS`) and takes no fee for speed. A fast route above `ELYSIUM_EXIT_WARN_PCT` is said in a yellow
 * line with its figure; above `ELYSIUM_MAX_LOSS_PCT` it is not offered. RXN does not send the slow way for the person.
 *
 * RXN's fees stay the bridge's (`fees.ts`): into Hyperliquid 0, the same asset to another chain the bridge rate, a
 * swap the swap rate. Vulcan Forged's chain also named Elysium (1339) is another chain: nothing here keys on a name.
 *
 * Where each fact is from (read 11.11.2026):
 * - the chain id, HYPE and its 18 decimals — the chain registry's own entry for 99901
 *   (https://github.com/ethereum-lists/chains/blob/master/_data/chains/eip155-99901.json);
 * - the tokens' addresses — Kinetiq's «Contract addresses» (https://elysium.kinetiq.xyz/docs/contract-addresses);
 * - the challenge period — Kinetiq's «What is Elysium» (https://kinetiq.xyz/docs/elysium-technical-overview): «a
 *   challenge period of about 5.5 days»; the wait of a withdrawal through Kinetiq's bridge back, as Kinetiq's team gave it
 *   to builders in November 2026: 7 days, to be shortened — the longer of the two is said;
 * - 0x's contracts — https://github.com/0xProject/0x-settler/blob/master/chain_config.json, `elysium`.
 * Kinetiq's pages were read through a web search of Kinetiq's own site, not opened themselves. A live check holds
 * Relay's list to these before the flag goes on.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { exitPaths, type ExitPaths } from '../../engine/elysium-exit.ts';
import { costOver, type RouteCost } from '../../engine/route-cost.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** Elysium mainnet's chain id (Kinetiq; its testnet is 99801). */
export const ELYSIUM = 99901;

export const ELYSIUM_FLAG = 'RXN_BRIDGE_ELYSIUM';

/** Whether this deployment serves Elysium in the bridge: «on», «true» or «1»; anything else — off. */
export const elysiumOn = (env: Env): boolean => ['on', 'true', '1'].includes(env[ELYSIUM_FLAG]?.trim().toLowerCase() ?? '');

/** Whether a route goes out of Elysium or into it (a swap on Elysium does both). */
export const touchesElysium = (fromChain: number, toChain: number): boolean => fromChain === ELYSIUM || toChain === ELYSIUM;

/** Elysium's gas coin as the chain has it: what Relay's `/chains` must say of its `currency`. */
export const ELYSIUM_GAS = Object.freeze({ address: '0x0000000000000000000000000000000000000000', symbol: 'HYPE', decimals: 18, asset: 'hype' });

/**
 * Elysium's canonical USDC and wrapped HYPE, from Kinetiq's «Contract addresses»
 * (https://elysium.kinetiq.xyz/docs/contract-addresses, 11.11.2026), in lower case as the bridge keys an address.
 * Kinetiq warns there of look-alike tokens. WHYPE is also 0x's `wnative` for 99901 (0x-settler `chain_config.json`):
 * the two sources agree, and a test holds them together.
 */
export const ELYSIUM_USDC = '0xb47c4c8f73f009cc0c0d3f92b388d13e293f0b65';
export const ELYSIUM_WHYPE = '0xba876237b0f021a6c6d852d6c26e107997cc5e81';

/** Relay's id of USDC: the same id on two chains is the same asset (`fees.ts` `routeKind`). */
const USDC_ASSET = 'usdc';

/**
 * Unit's BTC, ETH and SOL on Elysium — the assets Hyperliquid's spot holds through Unit, bridged to Elysium — by the
 * address Kinetiq's or Unit's own documentation gives each. None yet: until a published page names one, a token Relay
 * lists on Elysium as `btc`, `eth` or `sol` is a token of its own — shown, routed, but a route through it is a swap at
 * the swap's rate and never «the same asset on another chain». The day a page names one, its address goes here.
 */
export const ELYSIUM_UNIT_ASSETS: Readonly<Record<'btc' | 'eth' | 'sol', string | null>> = Object.freeze({ btc: null, eth: null, sol: null });

/**
 * The asset a token of Elysium is, held to the chain's own addresses and never to the id Relay's list gives it: the
 * gas coin is HYPE, Kinetiq's USDC is USDC, Unit's assets are theirs only at their published addresses
 * (`ELYSIUM_UNIT_ASSETS`), and no other address is any of them — a look-alike that Relay names `usdc`, `hype` or `btc`
 * is a token of its own, so a route through it is a swap, never «the same asset on another chain».
 */
export function elysiumAsset(address: string, asset: string | null, units: Readonly<Record<string, string | null>> = ELYSIUM_UNIT_ASSETS): string | null {
  const at = address.toLowerCase();
  if (at === ELYSIUM_GAS.address) return ELYSIUM_GAS.asset;
  if (at === ELYSIUM_USDC) return USDC_ASSET;
  for (const [unit, pinned] of Object.entries(units)) if (pinned && pinned.toLowerCase() === at) return unit;
  if (asset === ELYSIUM_GAS.asset || asset === USDC_ASSET || (asset !== null && asset in units)) return null;
  return asset;
}

/** The challenge period of a withdrawal by Elysium's documentation: «about 5.5 days» (see the sources above). */
export const CHALLENGE_DAYS = 5.5;

/**
 * How long a withdrawal through Elysium's own bridge waits before it pays out, as the person should expect it: 7 days,
 * as Kinetiq gives it for its bridge back — longer than the challenge period alone (`CHALLENGE_DAYS`), and the longer
 * is said. It takes no fee for speed: only the network's fees on each side.
 */
export const CANONICAL_EXIT_DAYS = 7;

/**
 * The most a route out of Elysium or into it may cost the person, in percent of what goes in — the one place this
 * limit is written (the check, the page's refusal, the docs and the live check all read it here). The cost is the
 * quote's own: what goes in less what comes out, as the page shows it (`engine/route-cost.ts`).
 *
 * Why 10: in the chain's first days leaving it through Relay cost about 8 % (RXN's own quotes of 11.11.2026: −8.3 % for
 * 1 and for 100 HYPE). A route that costs more than ten times the yellow line is not one a person should take by a
 * click: the week through Elysium's own bridge costs nothing for speed.
 */
export const ELYSIUM_MAX_LOSS_PCT = 10;

/**
 * Above this a fast way out of Elysium is said in a yellow line, with its figure, before the click (`exitNote`): a
 * percent of the amount is a cost a person should read before signing, whatever a route says of itself. No figure for
 * the fast route is written anywhere: RXN holds none but a quote's own, and each quote says its own.
 */
export const ELYSIUM_EXIT_WARN_PCT = 1;

/**
 * Why Relay's `currency` for Elysium is not HYPE as the chain has it, or null when it is. A list that names another
 * coin, other decimals or another address for its gas is not taken: the chain is dropped rather than shown wrong.
 */
export function gasProblem(currency: unknown): string | null {
  const c = currency && typeof currency === 'object' && !Array.isArray(currency) ? (currency as Record<string, unknown>) : null;
  if (!c || typeof c.address !== 'string' || c.address.toLowerCase() !== ELYSIUM_GAS.address) return 'Relay names another address for Elysium’s gas.';
  if (c.symbol !== ELYSIUM_GAS.symbol) return 'Relay names another coin for Elysium’s gas.';
  if (c.decimals !== ELYSIUM_GAS.decimals) return 'Relay counts Elysium’s gas in other units.';
  return null;
}

/** The coin a chain's network fees are paid in, where the person is told before signing. */
export type GasNote = Readonly<{ chainId: number; symbol: string }>;

/**
 * What a quote says of gas before the person signs: on Elysium every transaction is paid for in HYPE — a route out of
 * it needs some to be sent at all, a route into it lands tokens that need some to move again. Null for every route
 * that does not touch Elysium: the other chains' quotes say nothing new.
 */
export const gasNote = (fromChain: number, toChain: number): GasNote | null => (touchesElysium(fromChain, toChain) ? { chainId: ELYSIUM, symbol: ELYSIUM_GAS.symbol } : null);

/**
 * A route of Elysium refused for its price: the page's word for it (`bridge.errors.*`), the figures that word says, in
 * the page's own writing of a figure, and the same in a few plain words for «details».
 */
export type CostRefusal = Readonly<{ code: 'elysiumCost' | 'elysiumUnpriced'; detail: string; values: Readonly<Record<string, string>> }>;

const days = String(CANONICAL_EXIT_DAYS);
const dollarsText = (usd: number) => `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** A percent over the limit, to one place — and never the limit itself: a cost a hair over 10 % reads «10.1», not «10.0». */
const overText = (pct: number, limit: number) => Math.max(Math.round(pct * 10) / 10, (Math.floor(limit * 10) + 1) / 10).toFixed(1);

/**
 * Why a route that touches Elysium is not signed for its price, or null when it may be. `cost` is the quote's own
 * (`engine/route-cost.ts`); `impactPct` is Relay's own word for the whole route's loss (negative is a loss), taken
 * where it is the worse of the two. Unpriced — refused: a price RXN cannot show is not a price the person agreed to.
 * Over `ELYSIUM_MAX_LOSS_PCT` — refused, with the cost said and what else can be done.
 */
export function costRefusal(cost: RouteCost | null, impactPct: number | null = null): CostRefusal | null {
  if (!cost) {
    return {
      code: 'elysiumUnpriced',
      values: { days },
      detail: `Relay gave no price for this Elysium route, so RXN does not offer it: try another amount, or use Elysium’s own bridge, which takes about ${days} days.`,
    };
  }
  const lossPct = Math.max(cost.lossPct, impactPct !== null && Number.isFinite(impactPct) ? -impactPct : 0);
  if (!costOver({ ...cost, lossPct }, ELYSIUM_MAX_LOSS_PCT)) return null;
  const values = { pct: overText(lossPct, ELYSIUM_MAX_LOSS_PCT), usd: dollarsText((cost.payUsd * lossPct) / 100), limit: String(ELYSIUM_MAX_LOSS_PCT), days };
  return {
    code: 'elysiumCost',
    values,
    detail: `This route would cost about ${values.pct}% (${values.usd}), above RXN’s ${values.limit}% limit for Elysium: try another amount, or use Elysium’s own bridge, which takes about ${days} days.`,
  };
}

/**
 * The two ways out of Elysium, as a quote that leaves it shows them before the person signs: this fast route with its
 * own price (the quote's cost, `engine/route-cost.ts`) and whether it is above the yellow line, and Elysium's own bridge
 * — its days, no fee for speed. Null for a route that does not leave Elysium, or one Relay did not price (never offered).
 */
export function exitNote(fromChain: number, toChain: number, cost: RouteCost | null): ExitPaths | null {
  if (fromChain !== ELYSIUM || toChain === ELYSIUM || !cost) return null;
  return exitPaths(cost, { days: CANONICAL_EXIT_DAYS, warnPct: ELYSIUM_EXIT_WARN_PCT });
}
