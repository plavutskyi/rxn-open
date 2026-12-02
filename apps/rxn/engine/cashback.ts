/**
 * Cashback on trades through RXN, the way Tiger.com's «Hyperliquid Affiliate» pays it — at twice its rate:
 * 20 % of Hyperliquid's own fee on every fill of an order RXN placed — the exchange's part of the fee, not RXN's builder
 * fee — paid back in USDC from RXN's own builder income, never more than three quarters of RXN's own fee on that fill
 * (`rxnCapBps`), on the trader's claim, from $10. A fill counts once it is settled: two days old, when Hyperliquid's
 * builder file for its day is final (Tiger: «within 48 hours»).
 *
 * - **The fee.** A trader's own fill (`userFillsByTime`) says its whole fee (`fee`, builder fee included) and RXN's part
 *   (`builderFee`): Hyperliquid's part is the difference. Only fees in a dollar coin count (USDC; a HIP-3 dex's USDH or
 *   USDe at par): a spot buy that pays its fee in the token bought is left out.
 * - **Whose order.** A fill is RXN's for certain when RXN's builder file lists it (`file`), or when RXN is the only
 *   builder the trader has approved (`only`, `approvedBuilders`) — then any builder fee on it is RXN's. Hyperliquid's
 *   builder files stop at about 12:10 UTC each day, so the second rule carries the afternoons. A fill with a builder fee
 *   neither rule proves (`rate` — another builder may charge the same) is shown to the operator, never credited.
 * - **Claimed.** A claim asks for all that is available, at least `minClaimMicro`; one open claim at a time. The operator
 *   pays it from his own wallet and writes it down with its transfer (`paid`) — nothing here moves money.
 * - **Available** = credited − paid − asked. Paid above credited owes nothing until credited catches up, and the balance
 *   says so (`overpaidMicro`).
 *
 * Whole micro-USDC throughout, never a float sum. Pure. Relative imports only: `node --test` imports this module directly.
 */

const BPS = 10_000;
const MICRO = 1_000_000;
const DAY_MS = 86_400_000;

export const CASHBACK = {
  /** Of Hyperliquid's own fee on a fill of RXN's order, the part paid back: 20 % — twice Tiger's 10 %. */
  feeBps: 2_000,
  /**
   * Of RXN's own fee on that fill, the most its cashback is: 75 % — RXN never pays out more than it took on a fill, and
   * keeps room for the 25 % a partner who brought the trader earns of it. Binds only where Hyperliquid's part is high (a
   * HIP-3 market's own share on top): a taker fill at the first tier gives back 0.9 bp of RXN's 2.
   */
  rxnCapBps: 7_500,
  /** A claim is taken from this much, micro-USDC: $10 — Tiger's floor, and the partners' payout floor. */
  minClaimMicro: 10 * MICRO,
  /** A fill counts once its UTC day ended this long ago: Hyperliquid's builder file of the day is final by then. */
  settleMs: 2 * DAY_MS,
} as const;

/** Fee coins counted, at par with the dollar. */
export const DOLLAR_COINS: ReadonlySet<string> = new Set(["USDC", "USDH", "USDE"]);

/** A dollar figure as Hyperliquid writes it, in whole micro-USDC, the digits past the sixth dropped; null when it is not one. */
export function microOf(raw: unknown): number | null {
  const text = typeof raw === "number" && Number.isFinite(raw) ? raw.toFixed(6) : typeof raw === "string" ? raw.trim() : "";
  const m = /^(-?)(\d{1,15})(?:\.(\d+))?$/.exec(text);
  if (!m) return null;
  const micro = Number(m[2]) * MICRO + Number((m[3] ?? "").slice(0, 6).padEnd(6, "0"));
  if (!Number.isSafeInteger(micro)) return null;
  return m[1] === "-" ? -micro : micro;
}

/** One of the trader's own fills, the fields cashback reads. */
export type CashFill = Readonly<{
  at: number;
  coin: string;
  /** `B` or `A`, as `userFills` says it. */
  side: string;
  px: string;
  sz: string;
  tid: number;
  /** The whole fee, RXN's part included, micro of `feeToken`. */
  feeMicro: number;
  /** RXN's part — or another builder's —, micro; 0 with none. */
  builderFeeMicro: number;
  feeToken: string;
}>;

/** A `userFills` / `userFillsByTime` row as cashback reads it; null when it is not one. */
export function cashFillOf(raw: unknown): CashFill | null {
  const f = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!f) return null;
  const at = typeof f.time === "number" && Number.isFinite(f.time) ? f.time : NaN;
  const tid = typeof f.tid === "number" && Number.isSafeInteger(f.tid) ? f.tid : NaN;
  const fee = microOf(f.fee);
  const builder = f.builderFee === undefined || f.builderFee === null ? 0 : microOf(f.builderFee);
  if (!Number.isFinite(at) || !Number.isFinite(tid) || fee === null || builder === null) return null;
  if (typeof f.coin !== "string" || typeof f.px !== "string" || typeof f.sz !== "string" || typeof f.side !== "string") return null;
  return { at, coin: f.coin, side: f.side, px: f.px, sz: f.sz, tid, feeMicro: fee, builderFeeMicro: builder, feeToken: typeof f.feeToken === "string" ? f.feeToken.toUpperCase() : "USDC" };
}

/** How a fill's builder fee is known to be RXN's. */
export type Whose = "file" | "only" | "rate" | "none";

/**
 * The key a fill is found by in RXN's builder file: who, which market, which side, the second, the price and the size as
 * numbers (`59542` and `59542.0` are one price). The file writes sides `Bid` / `Ask`, the fills `B` / `A`.
 */
export function fillKey(user: string, coin: string, side: string, atMs: number, px: string | number, sz: string | number): string {
  const s = side === "Bid" || side === "B" ? "B" : side === "Ask" || side === "A" ? "A" : side;
  return `${user.toLowerCase()}|${coin}|${s}|${Math.floor(atMs / 1000)}|${Number(px)}|${Number(sz)}`;
}

/** Whose a fill is: RXN's file lists it, RXN is the trader's only builder, a builder fee neither proves, or no builder fee. */
export function whoseOf(user: string, fill: CashFill, fileKeys: ReadonlySet<string>, onlyRxn: boolean): Whose {
  if (fill.builderFeeMicro <= 0) return "none";
  if (fileKeys.has(fillKey(user, fill.coin, fill.side, fill.at, fill.px, fill.sz))) return "file";
  return onlyRxn ? "only" : "rate";
}

/** Hyperliquid's own fee on a fill — the whole fee less the builder's —, micro-USDC; 0 for a fee not in a dollar coin. */
export function exchangeFeeMicro(fill: CashFill): number {
  if (!DOLLAR_COINS.has(fill.feeToken)) return 0;
  return Math.max(0, fill.feeMicro - fill.builderFeeMicro);
}

/**
 * The cashback of one fill of RXN's order: `feeBps` of Hyperliquid's own fee, never more than `capBps` of RXN's own fee on
 * the fill, rounded down. A maker's rebate gives none.
 */
export const fillCashbackMicro = (fill: CashFill, feeBps: number = CASHBACK.feeBps, capBps: number = CASHBACK.rxnCapBps): number =>
  Math.min(Math.floor((exchangeFeeMicro(fill) * feeBps) / BPS), Math.floor((Math.max(0, fill.builderFeeMicro) * capBps) / BPS));

/**
 * Whether a fill falls in a stretch when the trader earns no cashback — `[from, to)`, the RXN Cup's: from the moment the
 * wallet joined it to the season's end or the cup's close, its perp fills' share of RXN's fee goes to the cup's pool instead
 * (`cup-pool.ts`).
 */
export const pausedAt = (pauses: ReadonlyArray<readonly [from: number, to: number]>, at: number): boolean => pauses.some(([a, b]) => at >= a && at < b);

/** When fills count up to (not including): the start of the UTC day `settleMs` before today's. */
export function settledBefore(now: number, settleMs: number = CASHBACK.settleMs): number {
  return Math.floor(now / DAY_MS) * DAY_MS - settleMs + DAY_MS;
}

/** A trader's cashback counted so far: up to `through`, never again. */
export type Tally = Readonly<{
  user: string;
  /** Fills at or before this moment are counted; the next count starts after it. */
  through: number;
  /** The fills at `through` itself already counted — a page of fills may end inside one millisecond. */
  edge: readonly number[];
  /** Credited cashback, micro-USDC. */
  creditedMicro: number;
  /** Of it, from fills RXN's file lists. */
  fileMicro: number;
  /** Fills credited, and their volume, micro-USD. */
  fills: number;
  volumeMicro: number;
  /** Cashback of fills with a builder fee neither rule proves RXN's: shown to the operator, never credited. */
  unprovenMicro: number;
}>;

export const emptyTally = (user: string, from: number): Tally => ({ user: user.toLowerCase(), through: from - 1, edge: [], creditedMicro: 0, fileMicro: 0, fills: 0, volumeMicro: 0, unprovenMicro: 0 });

/**
 * The tally after more of the trader's fills, oldest first, all before `until` — each fill counted once: those after
 * `through`, and at `through` itself only those not in `edge`. `onlyRxn` — RXN is the trader's only approved builder.
 */
export function tallyOn(tally: Tally, fills: readonly CashFill[], until: number, fileKeys: ReadonlySet<string>, onlyRxn: boolean, feeBps: number = CASHBACK.feeBps): Tally {
  let { through, creditedMicro, fileMicro, fills: count, volumeMicro, unprovenMicro } = tally;
  let edge = new Set(tally.edge);
  for (const fill of [...fills].sort((a, b) => a.at - b.at || a.tid - b.tid)) {
    if (fill.at >= until || fill.at < through || (fill.at === through && edge.has(fill.tid))) continue;
    if (fill.at > through) {
      through = fill.at;
      edge = new Set();
    }
    edge.add(fill.tid);
    const whose = whoseOf(tally.user, fill, fileKeys, onlyRxn);
    if (whose === "none") continue;
    const back = fillCashbackMicro(fill, feeBps);
    if (whose === "rate") {
      unprovenMicro += back;
      continue;
    }
    creditedMicro += back;
    if (whose === "file") fileMicro += back;
    count += 1;
    volumeMicro += Math.round(Number(fill.px) * Number(fill.sz) * MICRO);
  }
  // Nothing past `through` before `until` is left to read: the next count starts at the settled line.
  if (until - 1 > through) {
    through = until - 1;
    edge = new Set();
  }
  return { user: tally.user, through, edge: [...edge], creditedMicro, fileMicro, fills: count, volumeMicro, unprovenMicro };
}

/** A claim: asked by the trader, paid by the operator and written down with its transfer. */
export type CashbackClaim = Readonly<{
  id: string;
  user: string;
  micro: number;
  at: number;
  paid?: Readonly<{ at: number; tx: string }>;
}>;

export type CashbackBalance = Readonly<{
  creditedMicro: number;
  paidMicro: number;
  /** Claimed and not yet paid. */
  askedMicro: number;
  /** Credited less paid less asked; never below 0. */
  availableMicro: number;
  /** Paid and asked above credited: owes nothing until credited catches up — said, never netted silently. */
  overpaidMicro: number;
  /** The claim open now (asked, not paid), if one is. */
  open: CashbackClaim | null;
}>;

/** A trader's balance: credited, less every payout written down, less the claim still open. Others' claims are not theirs. */
export function balanceOf(user: string, creditedMicro: number, claims: readonly CashbackClaim[]): CashbackBalance {
  const me = user.toLowerCase();
  let paid = 0;
  let asked = 0;
  let open: CashbackClaim | null = null;
  for (const c of claims) {
    if (c.user.toLowerCase() !== me || !Number.isSafeInteger(c.micro) || c.micro <= 0) continue;
    if (c.paid) paid += c.micro;
    else {
      asked += c.micro;
      if (!open || c.at > open.at) open = c;
    }
  }
  const credited = Math.max(0, Math.floor(creditedMicro));
  return { creditedMicro: credited, paidMicro: paid, askedMicro: asked, availableMicro: Math.max(0, credited - paid - asked), overpaidMicro: Math.max(0, paid + asked - credited), open };
}

export type ClaimRefusal = "below-min" | "open";

/** The claim to write down, or why not: all that is available, from `minMicro`, one open claim at a time. */
export function claimFor(balance: CashbackBalance, user: string, id: string, at: number, minMicro: number = CASHBACK.minClaimMicro): Readonly<{ ok: true; claim: CashbackClaim } | { ok: false; why: ClaimRefusal }> {
  if (balance.open) return { ok: false, why: "open" };
  if (balance.availableMicro < minMicro) return { ok: false, why: "below-min" };
  return { ok: true, claim: { id, user: user.toLowerCase(), micro: balance.availableMicro, at } };
}
