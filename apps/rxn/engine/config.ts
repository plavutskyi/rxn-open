/**
 * What the RXN page needs from the server — and only the server can know.
 *
 * - **The switch.** `RXN_PAUSED=1` closes trading to people with one
 *   variable; reads keep working.
 * - **The builder.** `RXN_BUILDER` — the address that receives the builder
 *   fee on Hyperliquid, set in the deployment. The fee itself is not a
 *   variable: the ceiling the person approves is 5 bps (`market.ts`), and
 *   each order carries 2 bps or none (`ticket.ts`). Hyperliquid pays a
 *   builder only while it holds at least 100 USDC in its perps account and is
 *   in the standard account mode (trading/builder-codes,
 *   trading/account-abstraction-modes): the server reads both, and until
 *   they hold the page trades without the fee rather than send orders
 *   Hyperliquid would refuse.
 * - **OFAC.** An address on the SDN list is not served (`ofac.ts`).
 *
 * The futures engine's own copy, without the fees of the transfer from
 * another network it also read: RXN has no such deposit. The builder's
 * rules are the original's, line for line.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { isEvmAddress } from "./address.ts";
import { parseAccount, type InfoFetch } from "./info.ts";
import { RYNTRA_PERP_FEE_TENTHS_BPS, RYNTRA_PERP_MAX_FEE_RATE } from "./market.ts";
import { ofacSdnEntry } from "./ofac.ts";

type Env = Record<string, string | undefined>;

/** Hyperliquid pays a builder only above this perps account value. */
export const BUILDER_MINIMUM_USD = 100;

export type BuilderState = "ACTIVE" | "NOT_SET" | "NOT_READY" | "UNKNOWN";

export type PerpsConfig = Readonly<{
  open: boolean;
  /** `tenthsBps` is the ceiling the person approves, not the rate an order carries. */
  builder: Readonly<{ address: string; tenthsBps: number; maxFeeRate: string }> | null;
  builderState: BuilderState;
  observedAt: string;
}>;

export function perpsPaused(env: Env = process.env): boolean {
  return env.RXN_PAUSED?.trim() === "1";
}

export function perpsBuilderAddress(env: Env = process.env): string | null {
  const value = env.RXN_BUILDER?.trim();
  return value && isEvmAddress(value) ? value.toLowerCase() : null;
}

/**
 * The standard account mode, as `userAbstraction` names it: «disabled» once
 * chosen, «default» for an account that never chose (every builder with 100 USDC
 * we read on 09.10 is one of the two). A unified account, portfolio margin and
 * the discontinued dex abstraction are not.
 */
const STANDARD_MODES: ReadonlySet<string> = new Set(["disabled", "default"]);

/** Whether Hyperliquid pays a builder in this account mode (`userAbstraction`): the standard one only. The builder watch reads it too (`alerts-builder.ts`). */
export function builderPaidIn(mode: string): boolean {
  return STANDARD_MODES.has(mode);
}

/** Whether Hyperliquid pays this builder now: ≥ 100 USDC in perps and the standard account mode. */
export async function builderReady(info: InfoFetch, address: string): Promise<BuilderState> {
  try {
    const [state, mode] = await Promise.all([info({ type: "clearinghouseState", user: address }), info({ type: "userAbstraction", user: address })]);
    const account = parseAccount(state);
    if (!account || typeof mode !== "string") return "UNKNOWN";
    return account.accountValue >= BUILDER_MINIMUM_USD && builderPaidIn(mode) ? "ACTIVE" : "NOT_READY";
  } catch {
    return "UNKNOWN";
  }
}

type Memo<T> = { at: number; value: T } | null;

/** The server's view, kept a short while per instance: the builder five minutes, an unknown state half a minute. */
export class PerpsConfigSource {
  private builder: Memo<BuilderState> = null;
  private builderFor: string | null = null;

  private readonly info: InfoFetch;
  private readonly now: () => number;

  constructor(info: InfoFetch, now: () => number = Date.now) {
    this.info = info;
    this.now = now;
  }

  async read(env: Env = process.env): Promise<PerpsConfig> {
    const address = perpsBuilderAddress(env);
    const builderState = await this.builderState(address);
    return {
      open: !perpsPaused(env),
      builder: address && builderState === "ACTIVE" ? { address, tenthsBps: RYNTRA_PERP_FEE_TENTHS_BPS, maxFeeRate: RYNTRA_PERP_MAX_FEE_RATE } : null,
      builderState,
      observedAt: new Date(this.now()).toISOString(),
    };
  }

  private async builderState(address: string | null): Promise<BuilderState> {
    if (!address) return "NOT_SET";
    const fresh = this.builder && this.builderFor === address && this.now() - this.builder.at < (this.builder.value === "UNKNOWN" ? 30_000 : 300_000);
    if (fresh && this.builder) return this.builder.value;
    const value = await builderReady(this.info, address);
    this.builder = { at: this.now(), value };
    this.builderFor = address;
    return value;
  }
}

/** Whether an address may be served: the OFAC SDN list in the code (an address, never a country). */
export function screenAddress(address: string): Readonly<{ clear: boolean }> {
  return { clear: ofacSdnEntry(address) === null };
}
