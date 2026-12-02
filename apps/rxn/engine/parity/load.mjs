/**
 * The two engines the parity test compares: RXN's copy (this folder's
 * parent) and the original futures engine it was copied from
 * (`lib/arc/perps` of the same repository).
 *
 * This file and `parity.test.mjs` / `golden.mjs` are the only places under
 * `apps/rxn/engine` that name the original — on purpose, to compare bytes;
 * the guard test (`guard.test.mjs`) allows exactly these three files that
 * one path and nothing else. Once RXN lives in a repository of its own the
 * original is not there: the comparison then runs against the bytes the
 * original wrote, kept in `golden.json`.
 *
 * The original resolves `viem` from the repository's root; where the root has
 * no `node_modules` (a fresh checkout), the same pinned version is taken from
 * this engine's own (`package.json`: viem 2.55.11, as the root's lock).
 *
 * Two differences are the copy's by right. The name: the trading key's, «RXN»
 * here and «Ryntra» in the original, said in three lines of
 * `agent-key.ts` (`NAME_LINES`), and the fee's in the one error `market.ts`
 * throws above 5 bps (`FEE_NAME_LINES`) — and, in its own words, a few lines
 * of comments where the original said another product's (`OWN_WORDS`). And the changes of the money logic RXN
 * makes: 0.5 bps on a HIP-3 market in
 * growth mode and the builder on post-only at 0, in four blocks of
 * `ticket.ts` and `intent.ts` (`FEE_CHANGE`); and the leverage up to the market's own maximum, with no
 * ceiling of RXN's, in three blocks of `market.ts` and two of its test (`LEVERAGE_CHANGE`). And the trading key's
 * life: seven days by default where the original's is a day, in three blocks of `agent-key.ts` (`KEY_LIFE_CHANGE`).
 * `loadCopyUnderOriginalName` writes the names back; `loadCopyAsOriginal`
 * writes back the name and every change — so the copy
 * can be held to the original's bytes on every case — and each refuses when a
 * line or a block is not there exactly once.
 */

import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";

export const ENGINE = new URL("../", import.meta.url);
export const ORIGINAL = new URL("../../../../lib/arc/perps/", import.meta.url);
const REPO_LIB = new URL("../../../../lib/", import.meta.url);

/** The modules whose bytes are compared, by their file in both engines. */
export const COMPARED = {
  msgpack: ["msgpack.ts", "msgpack.ts"],
  actions: ["actions.ts", "actions.ts"],
  signing: ["signing.ts", "signing.ts"],
  intent: ["intent.ts", "intent.ts"],
  market: ["market.ts", "market.ts"],
  ticket: ["ticket.ts", "ticket.ts"],
  /* The approvals moved out of the original's `transfer.ts` (the rest of it — the deposit from Arc — is not in RXN). */
  agentKey: ["agent-key.ts", "transfer.ts"],
};

const lines = (...rows) => rows.join("\n");

/** The trading key's name: the copy's and the original's. */
export const KEY_NAME = Object.freeze({ copy: "RXN", original: "Ryntra" });

/** The lines of `agent-key.ts` that say the key's name — as the copy writes them, and as the original's `transfer.ts` does. */
export const NAME_LINES = Object.freeze([
  ['export const AGENT_NAME = "RXN";', 'export const AGENT_NAME = "Ryntra";'],
  ["/** The end an approval names (`RXN valid_until <ms>`), or null for a name that is not RXN's. */", "/** The end an approval names (`Ryntra valid_until <ms>`), or null for a name that is not Ryntra's. */"],
  [String.raw`  const match = typeof name === "string" ? /^RXN valid_until (\d{13})$/.exec(name) : null;`, String.raw`  const match = typeof name === "string" ? /^Ryntra valid_until (\d{13})$/.exec(name) : null;`],
]);

/** The line of `market.ts` that says whose fee it is, as the copy writes it and as the original does. */
export const FEE_NAME_LINES = Object.freeze([
  ['    throw new Error("RXN\'s fee on perps is at most 5 bps.");', '    throw new Error("Ryntra\'s fee on perps is at most 5 bps.");'],
]);

/**
 * The lines the copy says in its own words where the original said another product's — its name for itself, the plan of
 * a venue RXN has no adapter for — and two lines that no longer give the day the venues were read: as the copy writes
 * each, by file. The original's lines, in the same order, are read from a file beside this one (`ORIGINAL_WORDS`) where
 * the checkout holds it; the open copy of the code carries none of the original's own words, and there these lines are
 * not written back — which changes no case, all of them being comments — and the test of them says why it does not run.
 */
const OWN_LINES = Object.freeze({
  "intent.ts": Object.freeze([
    lines(
      " * The venues an intent can name: Hyperliquid, the one RXN trades on, and",
      " * Uniswap v4, which the list keeps from the engine this one was copied",
      " * from — RXN has no adapter for it (`venues.ts` offers Hyperliquid alone).",
    ),
  ]),
  "history-schema.sql": Object.freeze(["-- RXN's durable market history: funding of every venue and Hyperliquid's trades."]),
  "history-sources.ts": Object.freeze([" * Limits as the venues publish them, and what the collector spends:"]),
  "history-venues.ts": Object.freeze([" * Venues and what was checked live:"]),
});

/** The original's own lines for `OWN_LINES`: by file, each as its rows, in the same order. */
const ORIGINAL_WORDS = new URL("./original-words.json", import.meta.url);

/** Whether this checkout holds the original's own lines (`ORIGINAL_WORDS`). */
export function originalWordsPresent() {
  return existsSync(ORIGINAL_WORDS);
}

/** Each of the copy's own lines beside the original's, by file; throws unless the original's file has a line for each. */
function ownWords() {
  if (!originalWordsPresent()) return {};
  const theirs = JSON.parse(readFileSync(ORIGINAL_WORDS, "utf8"));
  const out = {};
  for (const [file, mine] of Object.entries(OWN_LINES)) {
    const rows = theirs[file];
    if (!Array.isArray(rows) || rows.length !== mine.length) throw new Error(`The original's words for ${file}: ${mine.length} expected.`);
    out[file] = Object.freeze(mine.map((line, i) => Object.freeze([line, lines(...rows[i])])));
  }
  return out;
}

/**
 * The lines the copy says in its own words and the original's, by file: `[mine, theirs]` — none where this checkout
 * does not hold the original's (`originalWordsPresent`).
 */
export const OWN_WORDS = Object.freeze(ownWords());

/** By file, the lines the copy says as its own: the names, and its own words. */
export const NAMED = Object.freeze({ "agent-key.ts": NAME_LINES, "market.ts": FEE_NAME_LINES, ...OWN_WORDS });

/** Each `[mine, theirs]` of `pairs` written back as the original has it; throws unless each is in the text exactly once. */
function writeBack(file, text, pairs) {
  let out = text;
  for (const [mine, theirs] of pairs) {
    const count = out.split(mine).length - 1;
    if (count !== 1) throw new Error(`${file} says «${mine.split("\n")[0]}…» ${count} times, not once.`);
    out = out.replace(mine, () => theirs);
  }
  return out;
}

/** A file's text with each of the copy's name lines written as the original writes it; throws unless each is there exactly once. */
export function underOriginalName(text, file = "agent-key.ts") {
  if (!NAMED[file]) throw new Error(`No name of RXN's is said in ${file}.`);
  return writeBack(file, text, NAMED[file]);
}

/**
 * The fee change RXN makes to the original's money logic (in RXN only): 0.005 % on a HIP-3 market in growth mode
 * (`ticket.ts`), and the builder on a post-only order at 0 (`intent.ts`) — no fee, its volume still the builder's.
 * Each block as the copy writes it and as the original does. `underFeeChangeUndone` writes them back and refuses when
 * any block is not there exactly once; nothing else differs.
 */
export const FEE_CHANGE = Object.freeze({
  "ticket.ts": Object.freeze([
    [
      lines(
        " * - **RXN's fee** — by the market, wherever the order is placed",
        " *   from: 0.02 % on every order that may take liquidity, 0.005 % on a HIP-3",
        " *   market in growth mode, 0 on post-only. Hyperliquid takes the",
      ),
      lines(" * - **Ryntra's fee** — one rate wherever the order is placed from: 0.02 % on", " *   every order that may take liquidity, 0 on post-only. Hyperliquid takes the"),
    ],
    [
      lines(
        "export const RYNTRA_FEE_TENTHS = { order: 20, maker: 0 } as const;",
        "",
        "/**",
        " * RXN's rate on a HIP-3 market in growth mode: 0.005 % — Hyperliquid cuts its own fee there by 90 % or",
        " * more (trading/fees: 0.9 bps taker on trade[XYZ]), and 0.02 % would be the dearest part of the trade.",
        " */",
        "export const RYNTRA_GROWTH_TENTHS = 5;",
      ),
      "export const RYNTRA_FEE_TENTHS = { order: 20, maker: 0 } as const;",
    ],
    [
      lines(
        "/** Ryntra's fee on one order, in tenths of a basis point — the same on every view, the phone and the default page; on a HIP-3 market in growth mode (`growth`), RXN's growth rate. */",
        "export function ryntraTenthsFor(type: OrderType, tif: Tif, growth = false): number {",
        '  if (type === "trailing") return 0;',
        '  if (type === "limit" && tif === "Alo") return RYNTRA_FEE_TENTHS.maker;',
        "  return growth ? RYNTRA_GROWTH_TENTHS : RYNTRA_FEE_TENTHS.order;",
      ),
      lines(
        "/** Ryntra's fee on one order, in tenths of a basis point — the same on every view, the phone and the default page. */",
        "export function ryntraTenthsFor(type: OrderType, tif: Tif): number {",
        '  if (type === "trailing") return 0;',
        '  if (type === "limit" && tif === "Alo") return RYNTRA_FEE_TENTHS.maker;',
        "  return RYNTRA_FEE_TENTHS.order;",
      ),
    ],
  ]),
  "intent.ts": Object.freeze([
    [
      lines(
        "      /* RXN: a builder at 0 rides too — post-only pays nothing, and its volume is still the builder's. */",
        "      if (spec.builder) action.builder = { b: spec.builder.address.toLowerCase(), f: builderFee(spec.builder.tenthsBps) };",
      ),
      "      if (spec.builder && spec.builder.tenthsBps > 0) action.builder = { b: spec.builder.address.toLowerCase(), f: builderFee(spec.builder.tenthsBps) };",
    ],
  ]),
});

/**
 * The leverage change (in RXN only): a market's own maximum on Hyperliquid, where the original holds it to
 * 20× on BTC, ETH and SOL and 10× elsewhere. Three blocks of `market.ts`, as the copy writes them and as the original does.
 */
export const LEVERAGE_CHANGE = Object.freeze({
  "market.ts": Object.freeze([
    [
      lines(" * Leverage: 2x by default, up to the market's own maximum on Hyperliquid", " * (RXN); above 5x the"),
      lines(" * Leverage: 2x by default; a ceiling of 20x on BTC, ETH and SOL and 10x on", " * every other market, never above the market's own maximum; above 5x the"),
    ],
    [
      lines("export const CONFIRM_ABOVE_LEVERAGE = 5;", "const PERP_MAX_DECIMALS = 6;"),
      lines("export const CONFIRM_ABOVE_LEVERAGE = 5;", "const MAJOR_CEILING = 20;", "const OTHER_CEILING = 10;", 'const MAJORS: ReadonlySet<string> = new Set(["BTC", "ETH", "SOL"]);', "const PERP_MAX_DECIMALS = 6;"),
    ],
    [
      lines(
        "/** The leverage a person may choose on a market: the market's own maximum (RXN — no ceiling of RXN's). */",
        "export function leverageCeiling(_coin: string, marketMax: number): number {",
        "  return Math.max(1, Math.floor(marketMax));",
      ),
      lines(
        "/** The leverage a person may choose on a market: Ryntra's ceiling, never above the market's own. */",
        "export function leverageCeiling(coin: string, marketMax: number): number {",
        "  const own = MAJORS.has(coin) ? MAJOR_CEILING : OTHER_CEILING;",
        "  return Math.max(1, Math.min(own, Math.floor(marketMax)));",
      ),
    ],
  ]),
  "market.test.mjs": Object.freeze([
    [
      lines(
        "test(\"the leverage ceiling: the market's own maximum, whole (RXN)\", () => {",
        "  assert.equal(leverageCeiling(\"BTC\", 40), 40);",
        "  assert.equal(leverageCeiling(\"ETH\", 25), 25);",
        "  assert.equal(leverageCeiling(\"SOL\", 20), 20);",
        "  assert.equal(leverageCeiling(\"HYPE\", 10), 10);",
        "  assert.equal(leverageCeiling(\"xyz:TSLA\", 10.5), 10);",
        "  assert.equal(leverageCeiling(\"ATOM\", 5), 5);",
        "  assert.equal(leverageCeiling(\"AVAX\", 0), 1);",
      ),
      lines(
        "test(\"the leverage ceilings: 20x on BTC, ETH, SOL, 10x elsewhere, never above the market\", () => {",
        "  assert.equal(leverageCeiling(\"BTC\", 40), 20);",
        "  assert.equal(leverageCeiling(\"ETH\", 25), 20);",
        "  assert.equal(leverageCeiling(\"SOL\", 20), 20);",
        "  assert.equal(leverageCeiling(\"HYPE\", 10), 10);",
        "  assert.equal(leverageCeiling(\"DOGE\", 10), 10);",
        "  assert.equal(leverageCeiling(\"ATOM\", 5), 5);",
        "  assert.equal(leverageCeiling(\"AVAX\", 25), 10);",
      ),
    ],
    ["  assert.equal(buildTicket({ ...base, margin: 20, leverage: 26 }).problem, \"ABOVE_CEILING\");", "  assert.equal(buildTicket({ ...base, margin: 20, leverage: 21 }).problem, \"ABOVE_CEILING\");"],
  ]),
});

/**
 * The key's life (in RXN only): seven days unless the person chose a day or three, where the original's key lives a day
 * unless the person chose longer; the shortest choice named as the least a key lives, and the page's offer to renew a
 * key in its last day. Three blocks of `agent-key.ts`, none of them a line that says the key's name.
 */
export const KEY_LIFE_CHANGE = Object.freeze({
  "agent-key.ts": Object.freeze([
    [
      lines(" * one replaces it. It lives seven days unless the person chose a day or", " * three, and in its last day the page offers, in one quiet line, to renew it."),
      lines(" * one replaces it. It lives a day unless the person chose longer — never", " * more than seven — and the page warns an hour before its end."),
    ],
    [
      lines(
        "/** Seven days unless the person chose shorter (RXN): a key that lived a day turned trading off the next day. */",
        "export const AGENT_DAYS = 7;",
        "export const AGENT_MAX_DAYS = 7;",
        "/** The lifetimes the page offers. */",
        "export const AGENT_DAY_CHOICES = [1, 3, 7] as const;",
        "/** The shortest life of a key the page makes: its shortest choice. */",
        "export const AGENT_MIN_DAYS = AGENT_DAY_CHOICES[0];",
        "/**",
        " * An hour of slack around a key's life: a key the account lists up to an hour past seven days is still its own, and an",
        " * «RXN» key with an hour or less left has not taken this one's place («Turn off» approves one that lives two minutes).",
        " */",
        "export const AGENT_WARN_MS = 3_600_000;",
        "/** In its last day the page says when the key ends and offers to renew it — a line under the ticket, never a window over the work (RXN). */",
        "export const AGENT_RENEW_MS = 86_400_000;",
      ),
      lines(
        "export const AGENT_DAYS = 1;",
        "export const AGENT_MAX_DAYS = 7;",
        "/** The lifetimes the page offers. */",
        "export const AGENT_DAY_CHOICES = [1, 3, 7] as const;",
        "/** How long before its end the page says the key is ending. */",
        "export const AGENT_WARN_MS = 3_600_000;",
      ),
    ],
    [
      "/** A lifetime the person may choose: a whole number of days from one to seven; anything else is the default seven. */",
      "/** A lifetime the person may choose: a whole number of days from one to seven; anything else is the default day. */",
    ],
  ]),
});

/**
 * The liquidation change (in RXN only): the ticket's estimate as Hyperliquid works the price out — an isolated
 * position's opening fee out of its own margin, the maintenance of a tiered market less the tier's deduction and weighed
 * in the tier the position is worth at its liquidation — and the rate a TP or an SL pays to leave, said on the ticket.
 * The original estimates with the margin whole and the rate of the tier the position is in now.
 */
export const LIQUIDATION_CHANGE = Object.freeze({
  "market.ts": Object.freeze([
    [lines("/** A market's margin table as Hyperliquid weighs maintenance: each tier's floor, its rate and its deduction, lowest first. */", "type MaintenanceRow = Readonly<{ lowerBound: number; rate: number; deduction: number }>;", "", "function maintenanceRows(marketMax: number, tiers: readonly MarginTier[] | null | undefined): readonly MaintenanceRow[] {", "  const sorted = tiers && tiers.length > 0 ? [...tiers].sort((a, b) => a.lowerBound - b.lowerBound) : [{ lowerBound: 0, maxLeverage: marketMax }];", "  const rows: MaintenanceRow[] = [];", "  for (const tier of sorted) {", "    const rate = 1 / (2 * tier.maxLeverage);", "    const last = rows[rows.length - 1];", "    rows.push({ lowerBound: last ? tier.lowerBound : 0, rate, deduction: last ? last.deduction + tier.lowerBound * (rate - last.rate) : 0 });", "  }", "  return rows;", "}", "", "/** The row a position worth `notional` falls in. */", "function rowAt(rows: readonly MaintenanceRow[], notional: number): MaintenanceRow {", "  let found = rows[0];", "  for (const row of rows) if (notional >= row.lowerBound) found = row;", "  return found;", "}", "", "/**", " * Hyperliquid's maintenance margin on a market with margin tiers (trading/margin-tiers): `notional × rate − deduction`,", " * the rate half the initial margin at the tier's maximum leverage, the deduction summed tier by tier —", " * `deduction(n) = deduction(n − 1) + lowerBound(n) × (rate(n) − rate(n − 1))`, none in the first — so the requirement", " * does not jump at a tier's edge. Without a table: the market's maximum, no deduction. `margin` — what a position worth", " * `notional` must keep.", " */", "export function maintenanceAt(notional: number, marketMax: number, tiers: readonly MarginTier[] | null | undefined): Readonly<{ rate: number; deduction: number; margin: number }> {", "  const { rate, deduction } = rowAt(maintenanceRows(marketMax, tiers), notional);", "  return { rate, deduction, margin: Math.max(0, notional * rate - deduction) };", "}", "", "/**", " * `price − side · margin_available / size / (1 − l · side)` (trading/liquidations), worked in the tier the position is", " * worth AT its liquidation, as Hyperliquid weighs it: the margin a position keeps grows with its value, so a short whose", " * liquidation stands far above the price is weighed there in a higher tier, and a large long falling to its liquidation", " * may drop to a lower one. Each tier gives one price; the price is the one whose value falls in its own tier — there is", " * exactly one, since what a position keeps grows with its value more slowly than its equity moves. `money` — the", " * isolated margin, or the cross account's value less what its other positions keep.", " */", "function liquidationAcross(side: 1 | -1, price: number, size: number, money: number, rows: readonly MaintenanceRow[]): number {", "  const now = rowAt(rows, price * size);", "  const at = (row: MaintenanceRow) => price - (side * (money - (price * size * row.rate - row.deduction))) / size / (1 - row.rate * side);", "  for (let i = 0; i < rows.length; i += 1) {", "    const liq = at(rows[i]);", "    const value = liq * size;", "    if (value >= rows[i].lowerBound && value < (rows[i + 1]?.lowerBound ?? Number.POSITIVE_INFINITY)) return liq;", "  }", "  return at(now);", "}", "", "/**", " * Where an isolated position is liquidated (trading/liquidations): the maintenance margin is half the initial margin at", " * the tier's maximum leverage, less the tier's deduction (`maintenanceAt`), weighed at the liquidation's own value", " * (`liquidationAcross`). `tiers` — the market's table; without one, `maxLeverage`'s rate alone. Null when it never is (a", " * long whose margin covers the whole price: at 1×, `liquidationOrNone`).", " */", "export function isolatedLiquidationPrice(args: Readonly<{ side: PerpSide; entry: number; size: number; margin: number; maxLeverage: number; tiers?: readonly MarginTier[] | null }>): number | null {", "  const { entry, size, margin, maxLeverage } = args;", "  if (!(entry > 0 && size > 0 && margin > 0 && maxLeverage > 0)) return null;", "  const price = liquidationAcross(args.side === \"long\" ? 1 : -1, entry, size, margin, maintenanceRows(maxLeverage, args.tiers));", "  return liquidationOrNone(price, entry);", "}", "", "/**", " * Where a cross position is liquidated — an estimate (trading/liquidations):", " * the same formula with `margin_available = account_value −", " * maintenance_margin_required`, the account's whole cross value standing", " * behind the position. Other cross positions move it too, so the ticket says", " * «≈». Null when it never is on this account's money.", " */", "export function crossLiquidationPrice(args: Readonly<{ side: PerpSide; entry: number; size: number; accountValue: number; otherMaintenance: number; maxLeverage: number; tiers?: readonly MarginTier[] | null }>): number | null {", "  const { entry, size, accountValue, otherMaintenance, maxLeverage } = args;", "  if (!(entry > 0 && size > 0 && maxLeverage > 0) || !Number.isFinite(accountValue)) return null;", "  const price = liquidationAcross(args.side === \"long\" ? 1 : -1, entry, size, accountValue - Math.max(0, otherMaintenance), maintenanceRows(maxLeverage, args.tiers));", "  return liquidationOrNone(price, entry);", "}", "") + "\n", lines("/**", " * Where an isolated position is liquidated (trading/liquidations):", " * `price − side · margin_available / size / (1 − l · side)`, with", " * `l = 1 / maintenance leverage` — the maintenance margin is half the initial", " * margin at the tier's maximum leverage. Null when it never is (a long whose", " * margin covers the whole price: at 1×, `liquidationOrNone`).", " */", "export function isolatedLiquidationPrice(args: Readonly<{ side: PerpSide; entry: number; size: number; margin: number; maxLeverage: number }>): number | null {", "  const { entry, size, margin, maxLeverage } = args;", "  if (!(entry > 0 && size > 0 && margin > 0 && maxLeverage > 0)) return null;", "  const side = args.side === \"long\" ? 1 : -1;", "  const l = 1 / (2 * maxLeverage);", "  const available = margin - entry * size * l;", "  const price = entry - (side * available) / size / (1 - l * side);", "  return liquidationOrNone(price, entry);", "}", "", "/**", " * Where a cross position is liquidated — an estimate (trading/liquidations):", " * the same formula with `margin_available = account_value −", " * maintenance_margin_required`, the account's whole cross value standing", " * behind the position. Other cross positions move it too, so the ticket says", " * «≈». Null when it never is on this account's money.", " */", "export function crossLiquidationPrice(args: Readonly<{ side: PerpSide; entry: number; size: number; accountValue: number; otherMaintenance: number; maxLeverage: number }>): number | null {", "  const { entry, size, accountValue, otherMaintenance, maxLeverage } = args;", "  if (!(entry > 0 && size > 0 && maxLeverage > 0) || !Number.isFinite(accountValue)) return null;", "  const side = args.side === \"long\" ? 1 : -1;", "  const l = 1 / (2 * maxLeverage);", "  const available = accountValue - Math.max(0, otherMaintenance) - entry * size * l;", "  const price = entry - (side * available) / size / (1 - l * side);", "  return liquidationOrNone(price, entry);", "}", "") + "\n"],
  ]),
  "ticket.ts": Object.freeze([
    [lines("  marketLimitPrice,", "  maintenanceAt,", "  maxLeverageAt,") + "\n", lines("  marketLimitPrice,", "  maxLeverageAt,") + "\n"],
    [lines("  ryntraFee: number;", "  /** The rate a TP or an SL riding with the order pays to leave at the market: Hyperliquid's taker rate and RXN's. */", "  exitRate: number;") + "\n", lines("  ryntraFee: number;") + "\n"],
    [lines("    ryntraFee: 0,", "    exitRate,") + "\n", lines("    ryntraFee: 0,") + "\n"],
    [lines("    ryntraFee,", "    exitRate,", "    total,") + "\n", lines("    ryntraFee,", "    total,") + "\n"],
    [lines("  /* Where the position after this order is liquidated — worked from the market's price now, as Hyperliquid marks it:", "     the part opening at another price brings its profit or loss to now; what is held is already at the mark (its margin,", "     the cross account's value and the maintenance its cross positions need). The order's fee comes out of the money", "     behind the position — Hyperliquid takes an isolated position's fee out of its own margin (testnet) — and", "     the position is weighed in the tier it is worth at its liquidation (`market.ts`, `liquidationAcross`). */", "  let liquidationPrice: number | null = null;", "  const crossMode = input.marginMode === \"cross\";", "  if (opening > 0) {", "    const mark = positive(input.mid) ? input.mid : entry;", "    const adding = holding !== null && !reduces;", "    const heldSize = adding && holding ? Math.abs(holding.size) : 0;", "    const finalSize = heldSize + opening;", "    const tierMax = maxLeverageAt(finalSize * mark, input.marketMax, input.tiers);", "    const carried = opening * sign * (mark - entry);", "    const fees = hyperliquidFee + ryntraFee;", "    if (crossMode) {", "      const cross = input.cross;", "      if (cross) {", "        const heldMaintenance = heldSize > 0 ? maintenanceAt(heldSize * mark, input.marketMax, input.tiers).margin : 0;", "        liquidationPrice = crossLiquidationPrice({ side: input.side, entry: mark, size: finalSize, accountValue: cross.accountValue - fees + carried, otherMaintenance: Math.max(0, cross.maintenance - heldMaintenance), maxLeverage: tierMax, tiers: input.tiers });", "      }", "    } else {", "      const heldMargin = adding && holding ? (holding.margin ?? 0) : 0;", "      /* A long at 1× — its money the whole value at its entry, a market buy, a limit under the mark, or more bought to one", "         held at 1× — is liquidated only by the fee taken out of it, a few hundredths of a percent of the price (testnet: an", "         ETH long at 1×, Hyperliquid's liquidationPx 0.78 at 1709): said as none, and the Guard stands nothing there. */", "      const covered = input.side === \"long\" && leverage <= 1 && (!adding || (holding?.leverage ?? leverage) <= 1);", "      liquidationPrice = covered ? null : isolatedLiquidationPrice({ side: input.side, entry: mark, size: finalSize, margin: heldMargin + margin + carried - fees, maxLeverage: tierMax, tiers: input.tiers });", "    }", "  }", "") + "\n", lines("  /* Where the position after this order is liquidated — worked from the market's price now, as Hyperliquid marks it:", "     the part opening at another price brings its profit or loss to now; what is held is already at the mark (its margin,", "     the cross account's value and the maintenance its cross positions need). */", "  let liquidationPrice: number | null = null;", "  const crossMode = input.marginMode === \"cross\";", "  if (opening > 0) {", "    const mark = positive(input.mid) ? input.mid : entry;", "    const adding = holding !== null && !reduces;", "    const heldSize = adding && holding ? Math.abs(holding.size) : 0;", "    const finalSize = heldSize + opening;", "    const tierMax = maxLeverageAt(finalSize * mark, input.marketMax, input.tiers);", "    const carried = opening * sign * (mark - entry);", "    if (crossMode) {", "      const cross = input.cross;", "      if (cross) {", "        const heldMaintenance = heldSize > 0 ? (heldSize * mark) / (2 * maxLeverageAt(heldSize * mark, input.marketMax, input.tiers)) : 0;", "        liquidationPrice = crossLiquidationPrice({ side: input.side, entry: mark, size: finalSize, accountValue: cross.accountValue - hyperliquidFee - ryntraFee + carried, otherMaintenance: Math.max(0, cross.maintenance - heldMaintenance), maxLeverage: tierMax });", "      }", "    } else {", "      const heldMargin = adding && holding ? (holding.margin ?? 0) : 0;", "      liquidationPrice = isolatedLiquidationPrice({ side: input.side, entry: mark, size: finalSize, margin: heldMargin + margin + carried, maxLeverage: tierMax });", "    }", "  }", "") + "\n"],
  ]),
  "market.test.mjs": Object.freeze([
    [lines("  leverageSteps,", "  maintenanceAt,", "  marketOrderAction,") + "\n", lines("  leverageSteps,", "  marketOrderAction,") + "\n"],
    [lines("test(\"maintenance on a tiered market: the rate of the position's tier less the tier's deduction (trading/margin-tiers)\", () => {", "  // ETH's table on testnet, 01.12: 25× to $20k, 10× to $50k, 5× above.", "  const tiers = [{ lowerBound: 0, maxLeverage: 25 }, { lowerBound: 20_000, maxLeverage: 10 }, { lowerBound: 50_000, maxLeverage: 5 }];", "  const first = maintenanceAt(10_000, 25, tiers);", "  assert.equal(first.rate, 0.02);", "  assert.equal(first.deduction, 0);", "  assert.ok(Math.abs(first.margin - 200) < 1e-9);", "  // deduction(1) = 20 000 × (5 % − 2 %) = 600; deduction(2) = 600 + 50 000 × (10 % − 5 %) = 3 100.", "  const second = maintenanceAt(30_000, 25, tiers);", "  assert.equal(second.rate, 0.05);", "  assert.ok(Math.abs(second.deduction - 600) < 1e-9);", "  assert.ok(Math.abs(second.margin - 900) < 1e-9, \"30 000 × 5 % − 600\");", "  const third = maintenanceAt(80_000, 25, tiers);", "  assert.ok(Math.abs(third.deduction - 3_100) < 1e-9);", "  assert.ok(Math.abs(third.margin - 4_900) < 1e-9, \"80 000 × 10 % − 3 100\");", "  // No jump at a tier's edge: the requirement just under it equals the one at it.", "  for (const edge of [20_000, 50_000]) assert.ok(Math.abs(maintenanceAt(edge - 1e-6, 25, tiers).margin - maintenanceAt(edge, 25, tiers).margin) < 1e-6, String(edge));", "  // Without a table: the market's maximum, nothing deducted.", "  assert.deepEqual(maintenanceAt(1_000_000, 40, null), { rate: 1 / 80, deduction: 0, margin: 12_500 });", "});", "", "test(\"a liquidation is weighed in the tier the position is worth at it, its deduction taken (trading/liquidations)\", () => {", "  const tiers = [{ lowerBound: 0, maxLeverage: 25 }, { lowerBound: 20_000, maxLeverage: 10 }, { lowerBound: 50_000, maxLeverage: 5 }];", "  /* At the liquidation the equity left is what Hyperliquid asks there: money + PnL = maintenanceAt(value there). */", "  const holds = (side, entry, size, money, liq) => {", "    const equity = money + (side === \"long\" ? liq - entry : entry - liq) * size;", "    return Math.abs(equity - maintenanceAt(liq * size, 25, tiers).margin) < 1e-6;", "  };", "  // A $30 000 long at 5×: in the second tier now and at its liquidation.", "  const long = isolatedLiquidationPrice({ side: \"long\", entry: 2_000, size: 15, margin: 6_000, maxLeverage: 10, tiers });", "  assert.ok(holds(\"long\", 2_000, 15, 6_000, long), String(long));", "  assert.ok(long < isolatedLiquidationPrice({ side: \"long\", entry: 2_000, size: 15, margin: 6_000, maxLeverage: 10 }), \"the deduction moves it further away\");", "  // A $24 000 long at 3×: second tier now, first at its liquidation (worth under $20 000 there).", "  const drops = isolatedLiquidationPrice({ side: \"long\", entry: 2_000, size: 12, margin: 8_000, maxLeverage: 10, tiers });", "  assert.ok(drops * 12 < 20_000 && holds(\"long\", 2_000, 12, 8_000, drops), String(drops));", "  // A $10 000 short whose liquidation stands far up: first tier now, worth past $50 000 there — the third tier's rate.", "  const far = crossLiquidationPrice({ side: \"short\", entry: 2_000, size: 5, accountValue: 60_000, otherMaintenance: 0, maxLeverage: 25, tiers });", "  assert.ok(far * 5 > 50_000 && holds(\"short\", 2_000, 5, 60_000, far), String(far));", "  // Without a table: the rate of `maxLeverage` alone, as it always was.", "  const plain = isolatedLiquidationPrice({ side: \"long\", entry: 100_000, size: 0.001, margin: 50, maxLeverage: 40 });", "  assert.equal(plain, isolatedLiquidationPrice({ side: \"long\", entry: 100_000, size: 0.001, margin: 50, maxLeverage: 40, tiers: null }));", "  // The same money behind an isolated and a cross position: the same price.", "  assert.ok(Math.abs(isolatedLiquidationPrice({ side: \"short\", entry: 2_000, size: 15, margin: 6_000, maxLeverage: 10, tiers }) - crossLiquidationPrice({ side: \"short\", entry: 2_000, size: 15, accountValue: 6_000, otherMaintenance: 0, maxLeverage: 10, tiers })) < 1e-9);", "});", "") + "\n", ""],
  ]),
  "ticket.test.mjs": Object.freeze([
    [lines("  /* The order's fee comes out of an isolated position's own margin, as Hyperliquid takes it (testnet). */", "  near(ticket.liquidationPrice, isolatedLiquidationPrice({ side: \"long\", entry: 60_000, size: ticket.sizeNumber, margin: ticket.margin - ticket.hyperliquidFee - ticket.ryntraFee, maxLeverage: 40 }));") + "\n", lines("  near(ticket.liquidationPrice, isolatedLiquidationPrice({ side: \"long\", entry: 60_000, size: ticket.sizeNumber, margin: ticket.margin, maxLeverage: 40 }));") + "\n"],
    [lines("  near(adding.liquidationPrice, isolatedLiquidationPrice({ side: \"long\", entry: 60_000, size: 0.02, margin: 120 + adding.margin - adding.hyperliquidFee - adding.ryntraFee, maxLeverage: 40 }));") + "\n", lines("  near(adding.liquidationPrice, isolatedLiquidationPrice({ side: \"long\", entry: 60_000, size: 0.02, margin: 120 + adding.margin, maxLeverage: 40 }));") + "\n"],
  ]),
});

/** Every change made for RXN, by file — the fee change's, the leverage change's, the key's life and the liquidation's —, a file's blocks of each together. */
export const RXN_CHANGES = Object.freeze(
  [FEE_CHANGE, LEVERAGE_CHANGE, KEY_LIFE_CHANGE, LIQUIDATION_CHANGE].reduce((all, change) => {
    for (const [file, pairs] of Object.entries(change)) all[file] = Object.freeze([...(all[file] ?? []), ...pairs]);
    return all;
  }, {}),
);

/** A file of the copy with RXN's changes undone — the original's text; throws unless each of its blocks is there once. */
export function underRxnChangesUndone(file, text) {
  const pairs = RXN_CHANGES[file];
  if (!pairs) throw new Error(`No change made for RXN touches ${file}.`);
  return writeBack(file, text, pairs);
}

/** The fee change's files alone undone (`ticket.ts`, `intent.ts`). */
export function underFeeChangeUndone(file, text) {
  if (!FEE_CHANGE[file]) throw new Error(`The fee change touches no ${file}.`);
  return underRxnChangesUndone(file, text);
}

/* `?original-name`: the key's name written back; `?original-money`: the fee change undone too — the original whole. */
const ORIGINAL_NAME = "original-name";
const ORIGINAL_MONEY = "original-money";
let writingBack = false;

/** A load hook: a file of the copy under one of the queries above, written back as the query says. Nothing else changes. */
function hookWriteBack() {
  if (writingBack) return;
  writingBack = true;
  registerHooks({
    load(url, context, nextLoad) {
      const result = nextLoad(url, context);
      if (!url.startsWith(ENGINE.href)) return result;
      const at = new URL(url);
      const file = at.pathname.split("/").pop();
      const named = (at.searchParams.has(ORIGINAL_NAME) || at.searchParams.has(ORIGINAL_MONEY)) && Object.hasOwn(NAMED, file);
      const changed = at.searchParams.has(ORIGINAL_MONEY) && Object.hasOwn(RXN_CHANGES, file);
      if (!named && !changed) return result;
      let source = String(result.source);
      if (named) source = underOriginalName(source, file);
      if (changed) source = underRxnChangesUndone(file, source);
      return { ...result, source };
    },
  });
}

async function load(root, column, query = "") {
  const out = {};
  for (const [name, files] of Object.entries(COMPARED)) out[name] = await import(new URL(files[column] + query, root).href);
  return out;
}

export function loadCopy() {
  return load(ENGINE, 0);
}

/** Proven on the files themselves first, so a missing block fails here, not as a silent copy of the copy. */
function provenWriteBacks() {
  for (const file of Object.keys(NAMED)) underOriginalName(readFileSync(new URL(file, ENGINE), "utf8"), file);
  for (const file of Object.keys(RXN_CHANGES)) underRxnChangesUndone(file, readFileSync(new URL(file, ENGINE), "utf8"));
}

/** The copy, its key under the original's name and the fee change kept: it then differs from the original in the fee change's cases only. */
export function loadCopyUnderOriginalName() {
  hookWriteBack();
  provenWriteBacks();
  return load(ENGINE, 0, `?${ORIGINAL_NAME}`);
}

/** The copy with its key's name written back and the fee change undone: every case must then give the original's bytes. */
export function loadCopyAsOriginal() {
  hookWriteBack();
  provenWriteBacks();
  return load(ENGINE, 0, `?${ORIGINAL_MONEY}`);
}

export function originalPresent() {
  return existsSync(new URL("intent.ts", ORIGINAL)) && existsSync(new URL("transfer.ts", ORIGINAL));
}

let hooked = false;

/** The original engine, or null when this checkout has none (RXN on its own). */
export async function loadOriginal() {
  if (!originalPresent()) return null;
  if (!hooked) {
    hooked = true;
    const fallback = new URL("package.json", ENGINE).href;
    registerHooks({
      resolve(specifier, context, nextResolve) {
        try {
          return nextResolve(specifier, context);
        } catch (error) {
          const bare = !specifier.startsWith(".") && !specifier.startsWith("/") && !specifier.includes(":");
          if (bare && error?.code === "ERR_MODULE_NOT_FOUND" && context.parentURL?.startsWith(REPO_LIB.href)) return nextResolve(specifier, { ...context, parentURL: fallback });
          throw error;
        }
      },
    });
  }
  return load(ORIGINAL, 1);
}
