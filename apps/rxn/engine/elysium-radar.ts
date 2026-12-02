/**
 * The radar of new tokens on Elysium: the risk flags a person reads in one look, each a fact with its number,
 * on top of the facts RXN's reads already give agents (`elysium.ts` `tokenFacts`) — the same thresholds, the same words,
 * so the site and an agent never say two things of one token.
 *
 * - **New pool** — its pool was made under an hour ago (`tokenFacts`, `created-under-1h`): the pool's age, which
 *   is not the token's — a token may be older than its newest pool.
 * - **Low liquidity** — under $1,000 in its pools (`liquidity-under-1k`).
 * - **Can mint** — its contract (through a proxy, the implementation's) has a mint function (`token-code.ts`).
 * - **Upgradeable** — its code can be replaced by whoever administers the proxy.
 * - **Top 10 hold X %** — the ten largest holders' share, when a source gives it (`top10-holders`). Never red: the
 *   source's ten largest include the token's pools (a Uniswap v4 pool manager holds every v4 pool's tokens) and the burn
 *   address, so a high share is often the pool itself — said in the fact, not painted as a risk.
 * - **Liquidity locked X %** — the share of the pool's liquidity a source says is locked. Neutral, not good news: for
 *   how long it is locked is not read.
 * - **Copies a symbol** — a canonical token's symbol at another address (`symbol-of-canonical`).
 *
 * A fact that was not read is not a flag: an unknown is never «no» and never «yes» — what was not read is listed apart
 * (`radarUnchecked`), so a row with nothing read never passes for a row with nothing found. The tone is a colour for
 * the eye — `risk`, `warn` or `info` — never a verdict on the token: «Can mint» is red because more can be made, not
 * because someone will.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { tokenFacts, type CanonicalToken, type TokenFact, type TokenFactCode } from "./elysium.ts";

export type RadarFlagCode = TokenFactCode | "can-mint" | "upgradeable" | "liquidity-locked";
export type RadarTone = "risk" | "warn" | "info";
export type RadarFlag = Readonly<{ code: RadarFlagCode; value: number | string; fact: string; tone: RadarTone }>;

/** The order a row shows its flags: the worst first, the good news last. */
const ORDER: readonly RadarFlagCode[] = ["symbol-of-canonical", "can-mint", "upgradeable", "top10-holders", "liquidity-under-1k", "created-under-1h", "liquidity-locked"];

const pctWords = (pct: number) => `${(Math.round(pct * 10) / 10).toFixed(1)}%`;

/** The radar's words for the reads' facts where the radar knows more: whose age it is, what the top ten include. */
function radarFact(fact: TokenFact): string {
  if (fact.code === "top10-holders") return `${fact.fact} The source counts its pools and the burn address among them.`;
  if (fact.code === "created-under-1h") return `Its pool was ${fact.fact.charAt(0).toLowerCase()}${fact.fact.slice(1)}`;
  return fact.fact;
}

function toneOf(fact: TokenFact): RadarTone {
  if (fact.code === "symbol-of-canonical") return "risk";
  /* The source's ten largest holders count the pools and the burn address: a share, not a risk by itself. */
  if (fact.code === "top10-holders") return "info";
  return "warn";
}

/**
 * A token's flags on the radar: `tokenFacts` with their tones, then what its code and its pool say. `mint` other than
 * `found`, `upgradeable` and `lockedPct` null — no flag (what was not read is `radarUnchecked`'s).
 */
export function radarFlags(input: Readonly<{
  address: string;
  symbol: string | null;
  liquidityUsd: number | null;
  createdAt: number | null;
  top10Pct: number | null;
  now: number;
  canonical: readonly CanonicalToken[];
  /** `token-code.ts`: `found`, `none` (readable code without one) or null (not read). */
  mint: "found" | "none" | null;
  mintNames?: readonly string[];
  upgradeable: boolean | null;
  /** The share of the pool's liquidity a source says is locked, 0–100. */
  lockedPct: number | null;
}>): RadarFlag[] {
  const flags: RadarFlag[] = tokenFacts(input).map((f) => ({ ...f, fact: radarFact(f), tone: toneOf(f) }));
  if (input.mint === "found") {
    const named = input.mintNames && input.mintNames.length > 0 ? input.mintNames.join(", ") : "a mint function";
    flags.push({ code: "can-mint", value: named, fact: `Its contract has ${named}: more of it can be made.`, tone: "risk" });
  }
  if (input.upgradeable === true) flags.push({ code: "upgradeable", value: "EIP-1967", fact: "Its contract is an upgradeable proxy: its code can be replaced.", tone: "warn" });
  const locked = input.lockedPct;
  if (typeof locked === "number" && Number.isFinite(locked) && locked > 0 && locked <= 100) {
    const value = Math.round(locked * 10) / 10;
    flags.push({ code: "liquidity-locked", value, fact: `${pctWords(locked)} of its pool’s liquidity is locked, by its data source; for how long is not read.`, tone: "info" });
  }
  return flags.sort((a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code));
}

/** How many of a row's flags are red: the radar's «fewest red flags» order sorts on it, then on liquidity. */
export const riskCount = (flags: readonly RadarFlag[]): number => flags.filter((f) => f.tone === "risk").length;

export type RadarUnchecked = "mint" | "upgradeable" | "holders";

/**
 * What a row's checks did not read: its mint functions, whether its code can be replaced, its holders. A row with any
 * of them is not «no flags» — it is «not checked» for those — and never comes first in the «fewest red flags» order.
 */
export function radarUnchecked(input: Readonly<{ mint: "found" | "none" | null; upgradeable: boolean | null; holdersRead: boolean }>): RadarUnchecked[] {
  const out: RadarUnchecked[] = [];
  if (input.mint === null) out.push("mint");
  if (input.upgradeable === null) out.push("upgradeable");
  if (!input.holdersRead) out.push("holders");
  return out;
}
