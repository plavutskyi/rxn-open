/**
 * The account's mode on Hyperliquid, said plainly: which of Hyperliquid's three modes an account is in, what
 * that mode means for its margin, and what another mode would change — facts of Hyperliquid's own docs («Account
 * abstraction modes», «Portfolio margin»), never advice, never a verdict on which is better.
 *
 * - **Standard** (`userAbstraction` «default» — an account that never chose — or «disabled», once chosen): a balance per
 *   perp venue, Hyperliquid's own and each HIP-3 dex, and spot apart. A position draws margin from its venue's balance
 *   alone. Cross margin holds on each venue apart (Hyperliquid's docs, «Liquidations»): the cross positions of a venue
 *   share its balance and are liquidated together, an isolated position stands on its own margin. No daily cap on
 *   actions (the limits on requests an address makes hold for every account alike).
 * - **Unified** («unifiedAccount»): one balance per token, in spot. The USDC there is the margin of Hyperliquid's perps
 *   and of every venue that settles in USDC; a venue on another token draws on that token's balance. Hyperliquid limits
 *   it to 50 000 actions a day. Its docs give no rule of liquidation position by position here: nothing is said of it.
 * - **Portfolio margin** («portfolioMargin»): spot and perps margined as one portfolio. Tokens such as HYPE and BTC
 *   count toward margin, at part of their value. The ratio is the account's, but past 0.95 the account becomes open to
 *   liquidation, not liquidated whole: Hyperliquid liquidates it part by part — perp positions or spot borrows, in no set
 *   order — until it is no longer liquidatable (its page and FAQ on portfolio margin, read 8.11 through a search's
 *   excerpts). RXN's words say no more than «part by part». The same 50 000 actions a day.
 *   When Hyperliquid's caps are hit — its supply and borrow caps on tokens — the account falls back to margining without
 *   portfolio margin (its page on portfolio margin). Its requirement on the account's
 *   value stands apart, and the docs' figures for it contradict each other (under $25M on the page, under $5M in the
 *   FAQ): nothing of it is said.
 *
 * Any other word (the discontinued dex abstraction, a mode Hyperliquid adds later) is kept by its own name: RXN reads its
 * margin as a standard account's (`info.ts` `parseAccountMode`), and says no more of it than that.
 *
 * One source for the page (`lib/portfolio/mode.ts`), the ticket and an agent through MCP: no fetch, no clock, no store.
 * `parseAccountMode` stays the margin's own reading; a test holds the two the same.
 *
 * Pure, no imports: the page reaches it, and nothing of signing comes with it (`tests/door.test.mjs`).
 */

/** Hyperliquid's three modes, in the order its docs name them to a person: what each account starts in first. */
export const ACCOUNT_KINDS = ["standard", "unified", "portfolio"] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

/** The mode as read: one of the three, or another Hyperliquid word kept as it was said. */
export type AccountModeRead = Readonly<{ kind: AccountKind | "other"; name: string }>;

/** `userAbstraction`'s words for each mode. */
const WORDS: Readonly<Record<string, AccountKind>> = {
  default: "standard",
  disabled: "standard",
  unifiedAccount: "unified",
  portfolioMargin: "portfolio",
};

/**
 * `userAbstraction`: the account's mode; null when the answer is not a string (unread is never taken for standard). It
 * reads every string as `info.ts` `parseAccountMode` does, so the mode said and the margin read never part: a word of
 * Hyperliquid's three modes is its mode; an empty one is standard, as its margin is read; any other word is kept by its
 * own name.
 */
export function parseAccountKind(body: unknown): AccountModeRead | null {
  if (typeof body !== "string") return null;
  if (body.trim() === "") return { kind: "standard", name: body };
  const kind = Object.hasOwn(WORDS, body) ? WORDS[body]! : "other";
  return { kind, name: body };
}

/**
 * Hyperliquid's limit on the actions a day of a unified or portfolio-margin account (its docs); standard has none. The
 * same figure as `dex-money.ts` `UNIFIED_ACTIONS_A_DAY` — a test holds the two — kept here so the page reaches nothing of
 * the money's signing.
 */
export const ACTIONS_A_DAY = 50_000;

/** The margin ratio of a portfolio-margin account past which it can be liquidated, part by part (its docs, «Portfolio margin»). */
export const PORTFOLIO_LIQUIDATION_RATIO = 0.95;
/** Spot tokens Hyperliquid's docs name as counting toward a portfolio-margin account's margin. */
export const PORTFOLIO_COLLATERAL: readonly string[] = ["HYPE", "BTC"];

export type ModeFacts = Readonly<{
  /** Where the margin sits: a balance per perp venue, apart from spot; one balance per token in spot; one portfolio. */
  money: "venue" | "token" | "portfolio";
  /** Spot tokens beyond a venue's own margin token that count toward margin, at part of their value. */
  collateral: readonly string[];
  /**
   * How Hyperliquid liquidates: a venue's cross positions together on its balance (an isolated one on its own margin),
   * or, past the account's ratio, the account part by part; null — unsaid.
   */
  liquidation: Readonly<{ by: "venue" }> | Readonly<{ by: "account"; ratio: number }> | null;
  /** Hyperliquid's limit on the account's actions a day; null — no daily cap. */
  actionsADay: number | null;
  /** When Hyperliquid's caps are hit (supply and borrow caps on tokens), the account falls back to margining without this mode. */
  fallsBack: boolean;
}>;

export const MODE_FACTS: Readonly<Record<AccountKind, ModeFacts>> = {
  standard: { money: "venue", collateral: [], liquidation: { by: "venue" }, actionsADay: null, fallsBack: false },
  unified: { money: "token", collateral: [], liquidation: null, actionsADay: ACTIONS_A_DAY, fallsBack: false },
  portfolio: { money: "portfolio", collateral: PORTFOLIO_COLLATERAL, liquidation: { by: "account", ratio: PORTFOLIO_LIQUIDATION_RATIO }, actionsADay: ACTIONS_A_DAY, fallsBack: true },
};

/** What can differ between two modes, in the order a person reads it: the money first. */
export const MODE_CHANGES = ["money", "collateral", "liquidation", "actions"] as const;
export type ModeChange = (typeof MODE_CHANGES)[number];

const same = (a: ModeFacts["liquidation"], b: ModeFacts["liquidation"]): boolean => a?.by === b?.by && (a?.by !== "account" || (b?.by === "account" && a.ratio === b.ratio));

/**
 * What would be otherwise in mode `to` for an account in `from`, each said as `to`'s own fact: the place of the money,
 * the tokens that count toward margin, how it is liquidated, the limit on actions. A fact `to`'s docs leave unsaid (a
 * unified account's liquidation) is not a change: nothing is said in its place. An account read in another mode compares
 * as a standard one, the way its margin is read. Nothing for the same mode.
 */
export function modeChanges(from: AccountKind | "other", to: AccountKind): readonly ModeChange[] {
  const a = MODE_FACTS[from === "other" ? "standard" : from];
  const b = MODE_FACTS[to];
  const out: ModeChange[] = [];
  if (a.money !== b.money) out.push("money");
  if (a.collateral.join() !== b.collateral.join()) out.push("collateral");
  if (b.liquidation !== null && !same(a.liquidation, b.liquidation)) out.push("liquidation");
  if (a.actionsADay !== b.actionsADay) out.push("actions");
  return out;
}

/** The modes an account is not in, each with what it would change: Hyperliquid's order, the account's own left out. */
export function otherModes(from: AccountKind | "other"): readonly Readonly<{ kind: AccountKind; changes: readonly ModeChange[] }>[] {
  return ACCOUNT_KINDS.filter((kind) => kind !== from).map((kind) => ({ kind, changes: modeChanges(from, kind) }));
}
