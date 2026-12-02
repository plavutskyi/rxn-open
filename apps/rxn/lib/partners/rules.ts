/**
 * The partner programme's numbers — the one place to change them. A partner shares a link
 * (`rxn.gg/r/<code>`); the traders who join through it pay RXN's builder fee as anyone does, and a part of that fee is
 * the partner's. Rewards come from the builder fee RXN was paid, in USDC, and only from it; a payout is the operator's own
 * transfer, signed by him — nothing here moves money. The engine and its rates are not touched: an
 * invited trader pays exactly what anyone pays, and gets nothing the page could promise yet — season points for
 * invitations are the rules (s1.1: the inviter's tenth only, not live), a bonus for the invited a new version of them.
 *
 * Pure. Relative imports only: `node --test` and `apps/rxn-partners` import this module directly.
 */

const MICRO = 1_000_000;

export const PARTNER = {
  /** Basis points of the RXN fee the invited traders paid: 25 %. */
  shareBps: 2_500,
  /** The most an ambassador's share may be (40 %), and only by the operator's agreement — a line in `AMBASSADORS`. */
  ambassadorMaxBps: 4_000,
  /** How long a trader's fees count for their partner: twelve months from the trader's first trade through RXN. */
  months: 12,
  /** The least payout, micro-USDC: $10. Less waits for the next week. */
  payoutMinMicro: 10 * MICRO,
  /** How long a browser keeps the first partner link it came with; and how long a join with no trade holds its place. */
  windowDays: 30,
} as const;

/**
 * Ambassadors — a higher share, by hand alone: the partner's address (lower case) and the share in basis
 * points, at most `ambassadorMaxBps`. There is no page and no request that changes this list; a change is a commit.
 */
export const AMBASSADORS: Readonly<Record<string, number>> = {};

/**
 * Codes the operator took back — one that passes for RXN or for someone else: its link opens the site with no code, a join
 * to it is no join, and nobody can claim it again. A change is a commit, as for `AMBASSADORS`.
 */
export const REVOKED_CODES: readonly string[] = [];

/** A partner's share in basis points: 25 %, or the ambassador's agreed share, never above 40 % nor below 25 %. */
export function shareBpsOf(address: string, ambassadors: Readonly<Record<string, number>> = AMBASSADORS): number {
  const agreed = ambassadors[address.toLowerCase()];
  if (typeof agreed !== 'number' || !Number.isInteger(agreed)) return PARTNER.shareBps;
  return Math.min(PARTNER.ambassadorMaxBps, Math.max(PARTNER.shareBps, agreed));
}

/**
 * A partner's part of fees: whole micro-USDC times the share, rounded down once. The weekly statement and the partner's
 * desk both take it from here, so a figure on the page and a line of the money are the same arithmetic.
 */
export function earnedOf(feesMicro: number, shareBps: number): number {
  return Math.floor((feesMicro * shareBps) / 10_000);
}

/**
 * The moment a trader's fees stop counting: the same UTC date and time twelve months after their first trade. A first
 * trade on 29 February counts until 1 March of the next year (the calendar has no 29th then). `months` null — a term with
 * no end (a rule set may have none, `PARTNER2`): never.
 */
export function shareEndsAt(firstTradeAt: number, months: number | null = PARTNER.months): number {
  if (months === null) return Number.POSITIVE_INFINITY;
  const d = new Date(firstTradeAt);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
}

/** A share in words: «25%», «32.5%». */
export const percentOf = (bps: number): string => `${Math.round(bps) / 100}%`;

/* ------------------------------------------------------------------ partners 2 -- */

/**
 * The second rule set of the programme, off until rxn.gg's own server flag `RXN_PARTNERS2` says `on`. It is one
 * switch: the weekly job asks rxn.gg which rules count (`GET /api/partners/books`), and rxn.gg keeps no statement of the
 * other rules. Every number below is a proposal and changes only by a commit. What changes against the first:
 *
 * - **The term is a setting** (`months`): how long a trader's fees count from their first trade; null — no end.
 * - **A ladder by active traders, not by volume** (`steps`): 25 % to start, up to 40 % for a partner who keeps enough
 *   *active* traders. Volume never moves a step: a partner cannot buy one by trading with their own money.
 * - **Active is money brought in, and days of trading** (`activeAt`): by the recount the trader brought at least
 *   `active.fundedMicro` onto their account from an exchange or a bridge — Hyperliquid's own deposit, or a send from one
 *   of `FUNDING_SOURCES` — less every withdrawal and every send out to another address, and traded through RXN on at least
 *   `active.days` different UTC days of the last `active.windowDays`. A send from another wallet never counts: the same
 *   $100 passed along a row of wallets is on one of them at any moment, so it makes one active trader, never many.
 * - **Never the partner's money**: a trader who got anything from one of the partner's wallets (`walletsOf` — the wallet
 *   that holds the link, where its payouts go and what it signs in with, and the wallets the public record ties to it) is
 *   never active, whatever else came in.
 * - **Recounted, not live** (`recountDays`): the step is counted at each recount — every `recountDays` from `recountFrom` (a
 *   Monday, so a recount is a statement week's start) — and holds until the next one. A week is paid at the step of the
 *   recount it starts in.
 * - **A held payout** (`hold`): owed, not due, until the operator looks — when many of the partner's joins of the last
 *   `recountDays` the graph takes back as one person's wallets, when their active traders jump at one recount, or by the
 *   owner's hand. The operator holds and lets go on rxn.gg/admin with a reason (`HoldDecision`); a release lets go what the
 *   owner looked at — the joins taken back before it and the jump of the recount it was given in — and anything new
 *   holds again.
 * - **A fee given back** (the rewards) is RXN's own part of it only, as under the first rules: the partner's share
 *   of each fill — at the step of that fill's own week — and an agent creator's are kept out of the refund
 *   (`apps/rxn-partners/src/shares.ts`), so the partner's share, a creator's and a refund together never pass the fee,
 *   and a partners' week never waits on a rewards' week.
 *
 * Pure: the weekly statement (`apps/rxn-partners`) and the partner's desk read the same functions.
 */
export const PARTNERS2_FLAG = 'RXN_PARTNERS2';

/** Whether the second rule set counts: only an explicit `on`. */
export const partners2On = (env: Readonly<Record<string, string | undefined>>): boolean => env[PARTNERS2_FLAG]?.trim().toLowerCase() === 'on';

/**
 * The term the pages and the documents state, in months, by the rules this deployment counts by. The words take a count:
 * a term with no end (`months: null`) needs words of its own on every page before the flag is switched on.
 */
export function termMonthsOf(env: Readonly<Record<string, string | undefined>>): number {
  const months = partners2On(env) ? PARTNER2.months : PARTNER.months;
  if (months === null) throw new Error('A term with no end needs words of its own on the pages before it is switched on.');
  return months;
}

/** A rung of the ladder: from this many active traders, this share. */
export type Step = Readonly<{ active: number; bps: number }>;

export type Partners2 = Readonly<{
  /** Written into every statement made by these rules. */
  version: 'p2';
  /** Months a trader's fees count from their first trade; null — no end. */
  months: number | null;
  /** The ladder, lowest first: the first rung at 0 active traders, every share between 25 % and 40 %. */
  steps: readonly Step[];
  active: Readonly<{
    /** Money brought in by the recount, net of what went out, micro-USDC: from an exchange or a bridge only. */
    fundedMicro: number;
    /** Different UTC days with a fill through RXN … */
    days: number;
    /** … within this many days before the recount. */
    windowDays: number;
  }>;
  /** Days between recounts of the step. */
  recountDays: number;
  /** The first recount, a Monday (`YYYY-MM-DD`, UTC): before it every partner is on the first rung. */
  recountFrom: string;
  hold: Readonly<{
    /** Joins of the last `recountDays` the graph took back as one person's (self, linked, a ring): at least this many … */
    voidedMin: number;
    /** … and at least this many thousandths of the partner's joins of those days. */
    voidedPerMille: number;
    /** Active traders up by at least this many since the recount before. */
    jump: number;
  }>;
  /** The least payout, micro-USDC: less waits for the next week. */
  payoutMinMicro: number;
}>;

export const PARTNER2: Partners2 = {
  version: 'p2',
  months: 24,
  steps: [
    { active: 0, bps: 2_500 },
    { active: 5, bps: 3_000 },
    { active: 15, bps: 3_500 },
    { active: 30, bps: 4_000 },
  ],
  active: { fundedMicro: 100 * MICRO, days: 3, windowDays: 30 },
  recountDays: 28,
  recountFrom: '2026-11-02',
  hold: { voidedMin: 3, voidedPerMille: 300, jump: 10 },
  payoutMinMicro: PARTNER.payoutMinMicro,
};

/**
 * The addresses on Hyperliquid that bring money in from outside — a bridge's or an exchange's own account sending a
 * person what they moved over (lower case). A send from one of them counts as money brought in; a send from any other
 * address never does. Hyperliquid's own bridge needs no line: its deposits are written as deposits. Each address is
 * checked against a deposit seen on Hyperliquid's public ledger before it is written here; a change is a commit.
 */
export const FUNDING_SOURCES: readonly string[] = [];

/** A decision on a partner's payout, made on rxn.gg/admin with a reason: hold it by hand, or let a hold go. */
export type HoldDecision = Readonly<{ partner: string; kind: 'hold' | 'release'; reason: string; at: number }>;
export const HOLD_KINDS: readonly HoldDecision['kind'][] = ['hold', 'release'];
/** A reason is words a person wrote: at least this long, at most that. */
export const REASON_MIN = 5;
export const REASON_MAX = 300;

/** Why a payout is held: the operator's hand, joins taken back as one person's, a jump of active traders at a recount. */
export type HoldReason = 'manual' | 'voided' | 'jump';
export const HOLD_REASONS: readonly HoldReason[] = ['manual', 'voided', 'jump'];

const DAY_MS = 86_400_000;

/** The step of a count of active traders: the highest rung reached, between 25 % and 40 %. */
export function stepBpsOf(active: number, rules: Partners2 = PARTNER2): number {
  let bps: number = PARTNER.shareBps;
  for (const s of rules.steps) if (Number.isFinite(active) && active >= s.active) bps = s.bps;
  return Math.min(PARTNER.ambassadorMaxBps, Math.max(PARTNER.shareBps, bps));
}

/** The rung after a count of active traders, or null on the top one. */
export function nextStepOf(active: number, rules: Partners2 = PARTNER2): Step | null {
  return rules.steps.find((s) => s.active > active) ?? null;
}

/** A partner's share under the second rules: the step of their active traders, or an ambassador's agreed share if higher. */
export function shareBps2Of(address: string, active: number, rules: Partners2 = PARTNER2, ambassadors: Readonly<Record<string, number>> = AMBASSADORS): number {
  return Math.min(PARTNER.ambassadorMaxBps, Math.max(stepBpsOf(active, rules), shareBpsOf(address, ambassadors)));
}

/** The recount a moment falls in: its start, ms — null before the first recount (every partner on the first rung). */
export function recountOf(at: number, rules: Partners2 = PARTNER2): number | null {
  const from = Date.parse(`${rules.recountFrom}T00:00:00Z`);
  const period = rules.recountDays * DAY_MS;
  if (!Number.isFinite(at) || at < from) return null;
  return from + Math.floor((at - from) / period) * period;
}

/** The next recount after a moment, ms. */
export function nextRecountOf(at: number, rules: Partners2 = PARTNER2): number {
  const from = Date.parse(`${rules.recountFrom}T00:00:00Z`);
  const now = recountOf(at, rules);
  return now === null ? from : now + rules.recountDays * DAY_MS;
}

/**
 * Money that moved on a trader's account, as their public ledger writes it: in (`from` — who sent it; null — a deposit
 * through Hyperliquid's own bridge) or out (a withdrawal, a send to another address; `from` null). Micro-USDC.
 */
export type Flow = Readonly<{ at: number; micro: number; way: 'in' | 'out'; from: string | null }>;

/** What makes a trader active, as the public record shows it: the money that moved on their account and the moments of their fills through RXN. */
export type Activity = Readonly<{ flows: readonly Flow[]; fills: readonly number[] }>;

/**
 * The money a trader brought onto their account before `at`, net, micro-USDC: deposits through Hyperliquid's bridge and
 * sends from a funding source in, every withdrawal and send to another address out; a send from any other wallet is not
 * money brought in. Null — something came from one of `partnerWallets`: such a trader is never active.
 */
export function fundedOf(flows: readonly Flow[], at: number, partnerWallets: ReadonlySet<string>, sources: readonly string[] = FUNDING_SOURCES): number | null {
  let net = 0;
  for (const f of flows) {
    if (!(f.at < at) || !Number.isSafeInteger(f.micro) || f.micro <= 0) continue;
    const from = f.from?.toLowerCase() ?? null;
    if (f.way === 'out') net -= f.micro;
    else if (from !== null && partnerWallets.has(from)) return null;
    else if (from === null || sources.includes(from)) net += f.micro;
  }
  return net;
}

/**
 * Whether a trader counts as active for a partner at a recount starting at `at`: brought at least `fundedMicro` in by
 * then, net, from an exchange or a bridge, never anything from the partner's wallets, and traded through RXN on at least
 * `days` different UTC days of the `windowDays` before.
 */
export function activeAt(activity: Activity, partnerWallets: ReadonlySet<string>, at: number, rules: Partners2 = PARTNER2, sources: readonly string[] = FUNDING_SOURCES): boolean {
  const funded = fundedOf(activity.flows, at, partnerWallets, sources);
  if (funded === null || funded < rules.active.fundedMicro) return false;
  const from = at - rules.active.windowDays * DAY_MS;
  const days = new Set<number>();
  for (const t of activity.fills) if (t >= from && t < at) days.add(Math.floor(t / DAY_MS));
  return days.size >= rules.active.days;
}

/**
 * The partner's wallets as far as the record shows: the one that holds the link (its payouts go there, the desk opens
 * with its signature) and the wallets the public record ties to it — money moved with it on Hyperliquid, a trade with it
 * through RXN. Lower case.
 */
export function walletsOf(partner: string, tied: Iterable<string> = []): ReadonlySet<string> {
  const out = new Set<string>([partner.toLowerCase()]);
  for (const w of tied) if (/^0x[0-9a-fA-F]{40}$/.test(w)) out.add(w.toLowerCase());
  return out;
}

/** One of a partner's joins as a hold counts it: when, and whether the graph took it back as one person's wallets. */
export type JoinSeen = Readonly<{ at: number; voided: boolean }>;

export type HoldInput = Readonly<{
  partner: string;
  /** The end of the statement week, ms: the joins counted are those of the `recountDays` before it. */
  weekEnd: number;
  /** The start of the recount the week is paid by, ms; null — before the first. */
  recount: number | null;
  joins: readonly JoinSeen[];
  active: number;
  /** Active traders at the recount before; null — none before. */
  activeBefore: number | null;
  /** When the statement is made: decisions after it are not known to it. */
  madeAt: number;
}>;

/** The operator's latest decision on a partner known at `madeAt`, or null. */
export function decisionOf(decisions: readonly HoldDecision[], partner: string, madeAt: number): HoldDecision | null {
  const p = partner.toLowerCase();
  let out: HoldDecision | null = null;
  for (const d of decisions) if (d.partner.toLowerCase() === p && d.at <= madeAt && (!out || d.at >= out.at)) out = d;
  return out;
}

/**
 * Why a partner's payout is held after a week: by the operator's hand (their latest decision a hold); joins taken back as one
 * person's — at least `voidedMin` and `voidedPerMille` of the partner's joins of the `recountDays` before the week's end;
 * active traders up by at least `jump` since the recount before. A release lets go what the operator looked at: the joins
 * made before it and the jump of the recount it was given in — what comes after holds again.
 */
export function holdReasonsOf(input: HoldInput, decisions: readonly HoldDecision[] = [], rules: Partners2 = PARTNER2): readonly HoldReason[] {
  const decided = decisionOf(decisions, input.partner, input.madeAt);
  const out: HoldReason[] = [];
  if (decided?.kind === 'hold') out.push('manual');
  const released = decided?.kind === 'release' ? decided.at : Number.NEGATIVE_INFINITY;
  const from = Math.max(input.weekEnd - rules.recountDays * DAY_MS, released);
  const window = input.joins.filter((j) => j.at >= from && j.at < input.weekEnd);
  const voided = window.filter((j) => j.voided).length;
  if (voided >= rules.hold.voidedMin && voided * 1_000 >= rules.hold.voidedPerMille * Math.max(1, window.length)) out.push('voided');
  const lookedAt = input.recount !== null && released >= input.recount;
  if (!lookedAt && input.activeBefore !== null && input.active - input.activeBefore >= rules.hold.jump) out.push('jump');
  return out;
}
