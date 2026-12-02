/**
 * What a partner earned: a share of the builder fee RXN was paid by the traders they brought, for twelve months
 * from each trader's first trade through RXN — counted a week at a time from Hyperliquid's builder files
 * (`apps/rxn-partners`), in whole micro-USDC, never through a float sum.
 *
 * - **Earned in the week** — for each partner, the fees their traders paid inside the week and inside each trader's
 *   twelve months, summed, then times the partner's share, rounded down once. **Only fills RXN was paid for certain**:
 *   those in Hyperliquid's builder file. A trader's own fill after the file stops is RXN's only by its rate (`inferred`) —
 *   another frontend at the same rate, or a builder of the trader's own, looks the same — so it is shown, never credited.
 *   Fees are counted as the file writes them, in the market's dollar coin (USDC, or a HIP-3 dex's USDH, USDe at par).
 * - **Owed** — everything earned in the weeks kept so far, less every payout the operator has recorded to date (`Payout`,
 *   his own record of each transfer with its transaction), whenever it was made. A partner is due a payout once owed
 *   reaches $10; less waits for the next week. Paid above earned owes nothing until earned catches up, and each statement
 *   says so.
 *
 * Nothing here pays. The statement says to whom and how much; the transfer is the operator's, signed by him. Pure.
 * Relative imports only: `node --test` and `apps/rxn-partners` import this module directly.
 */

import type { Source } from './code.ts';
import type { Binding } from './graph.ts';
import { earnedOf, PARTNER, shareBpsOf, shareEndsAt } from './rules.ts';

/** One fill of an invited trader, as the ledger counts it. */
export type FeeFill = Readonly<{ user: string; at: number; feeMicro: number; notionalMicro: number; inferred?: boolean }>;

/** A transfer the operator made to a partner, written down by him after it went. */
export type Payout = Readonly<{ partner: string; micro: number; at: number; tx: string }>;

export type Window = Readonly<{ fromMs: number; toMs: number }>;

/** A partner's week. */
export type WeekLine = Readonly<{
  partner: string;
  code: string;
  shareBps: number;
  /** Traders bound to the partner by the week's end. */
  referees: number;
  /** Of them, those with a counted fill in the week. */
  traders: number;
  volumeMicro: number;
  feesMicro: number;
  earnedMicro: number;
  /** Fees of the partner's traders RXN may have been paid but no builder file shows (`inferred`): not credited. */
  uncreditedMicro: number;
  /** The second rules: active traders at the recount the week is paid by (`rules.ts` `activeAt`) — what set `shareBps`. */
  active?: number;
}>;

/** How the ledger takes one fill: not the partner's (`skip`), seen but not credited (`uncredited`), or counted. */
type Take = Readonly<{ how: 'skip' } | { how: 'uncredited' | 'counted'; binding: Binding; user: string }>;

/**
 * What a week is counted by. The first rules (`termsOf`): twelve months, 25 % or an ambassador's share. The second
 * (`rules.ts` `PARTNER2`): the term of the rule set and each partner's share at the recount the week starts in. Either
 * way the fees counted are the fees the builder file writes: a reward on a trade gives back RXN's own part of its fee only
 * (`apps/rxn-partners/src/shares.ts` keeps the partner's share of each fill out of it), so nothing a partner earned is
 * ever taken back later.
 */
export type Terms = Readonly<{
  /** Months a trader's fees count from their first trade; null — no end. */
  months: number | null;
  /** A partner's share for the week, basis points. */
  shareOf: (partner: string) => number;
  /** A partner's active traders at the recount, written on the line (the second rules); absent — not written. */
  activeOf?: (partner: string) => number;
}>;

/** The first rules: twelve months, the partner's share (25 %, or an ambassador's). */
export const termsOf = (ambassadors?: Readonly<Record<string, number>>): Terms => ({ months: PARTNER.months, shareOf: (partner) => shareBpsOf(partner, ambassadors) });

/**
 * Whether a trader's fills made within `span` (`fromMs` in, `toMs` out) earn their partner a share — the one rule both the
 * weekly statement and the partner's desk count by. The trader joined at `joinAt`; their first fill through RXN was at
 * `firstAt`. Every fill of the span counts, or none does:
 *
 * - the join came before the first trade (a wallet that traded before its join brought nobody) — so before every fill;
 * - the span reaches the first trade — a trader has no fill before it;
 * - the span ends by the moment the months run out (`shareEndsAt`).
 *
 * The statement asks it of one fill, `[at, at + 1)`. The desk, which reads a day's summary, asks it of a whole day — and
 * where only the day of the first trade is known, with `firstAt` the earliest moment it may have been. Each condition only
 * tightens as `firstAt` moves earlier, so whatever this says for that moment it says for the true one: the desk never
 * credits a fill the statement does not.
 */
export function credited(span: Window, joinAt: number, firstAt: number, months: number | null = PARTNER.months): boolean {
  return firstAt >= joinAt && span.toMs > firstAt && span.toMs <= shareEndsAt(firstAt, months);
}

/**
 * One fill as the ledger takes it: a fill of a trader bound by the week's end, inside the week, credited by `credited`;
 * a whole count of micro-USDC. Only a fill in a builder file is counted; one RXN's only by its rate (`inferred`) is seen,
 * never credited. `weekLines` and `weekBreakdown` both read fills through this — the partner's cabinet adds up to the
 * very sums the money is paid from.
 */
function takeOf(f: FeeFill, partnerOf: ReadonlyMap<string, Binding>, firstTradeAt: (wallet: string) => number | null, week: Window, months: number | null): Take {
  const user = f.user.toLowerCase();
  const binding = partnerOf.get(user);
  if (!binding || f.at < week.fromMs || f.at >= week.toMs) return { how: 'skip' };
  const first = firstTradeAt(user);
  if (first === null || !credited({ fromMs: f.at, toMs: f.at + 1 }, binding.at, first, months)) return { how: 'skip' };
  if (!Number.isSafeInteger(f.feeMicro) || f.feeMicro < 0 || !Number.isSafeInteger(f.notionalMicro) || f.notionalMicro < 0) return { how: 'skip' };
  return { how: f.inferred ? 'uncredited' : 'counted', binding, user };
}

/** The traders bound by the week's end, each to their one partner. */
function boundBy(bindings: readonly Binding[], week: Window): ReadonlyMap<string, Binding> {
  const partnerOf = new Map<string, Binding>();
  for (const b of bindings) if (b.at < week.toMs) partnerOf.set(b.referee.toLowerCase(), b);
  return partnerOf;
}

/** A fill the week counts. */
type Counted = Readonly<{ f: FeeFill; binding: Binding; user: string }>;

/** Every fill of the week as the ledger takes it — `weekLines` and `weekBreakdown` both count from this, so a row, a day and a line are the same fees. */
function countWeek(partnerOf: ReadonlyMap<string, Binding>, fills: readonly FeeFill[], firstTradeAt: (wallet: string) => number | null, week: Window, terms: Terms) {
  const counted: Counted[] = [];
  const uncredited = new Map<string, number>();
  for (const f of fills) {
    const take = takeOf(f, partnerOf, firstTradeAt, week, terms.months);
    if (take.how === 'skip') continue;
    if (take.how === 'uncredited') uncredited.set(take.binding.referrer, (uncredited.get(take.binding.referrer) ?? 0) + f.feeMicro);
    else counted.push({ f, binding: take.binding, user: take.user });
  }
  return { counted: counted as readonly Counted[], uncredited };
}

/**
 * Each partner's week: the fills of their traders inside the window and inside each trader's months. A trader counts
 * from their first trade (`firstTradeAt`), never before their join.
 */
export function weekLines(
  bindings: readonly Binding[],
  fills: readonly FeeFill[],
  firstTradeAt: (wallet: string) => number | null,
  week: Window,
  ambassadors?: Readonly<Record<string, number>>,
  terms: Terms = termsOf(ambassadors),
): readonly WeekLine[] {
  const partnerOf = boundBy(bindings, week);
  const acc = new Map<string, { code: string; referees: number; traders: Set<string>; volume: number; fees: number }>();
  for (const b of partnerOf.values()) {
    const a = acc.get(b.referrer) ?? { code: b.code, referees: 0, traders: new Set<string>(), volume: 0, fees: 0 };
    a.referees += 1;
    acc.set(b.referrer, a);
  }
  const { counted, uncredited } = countWeek(partnerOf, fills, firstTradeAt, week, terms);
  for (const c of counted) {
    const a = acc.get(c.binding.referrer)!;
    a.traders.add(c.user);
    a.volume += c.f.notionalMicro;
    a.fees += c.f.feeMicro;
  }
  return [...acc.entries()]
    .sort((x, y) => (x[0] < y[0] ? -1 : 1))
    .map(([partner, a]) => {
      const shareBps = terms.shareOf(partner);
      const line: WeekLine = { partner, code: a.code, shareBps, referees: a.referees, traders: a.traders.size, volumeMicro: a.volume, feesMicro: a.fees, earnedMicro: earnedOf(a.fees, shareBps), uncreditedMicro: uncredited.get(partner) ?? 0 };
      return terms.activeOf ? { ...line, active: terms.activeOf(partner) } : line;
    });
}

/**
 * A trader's week as the partner's cabinet shows it: each trader bound by the week's end who traded in it or
 * joined in it, with the fills `weekLines` counted for them. `earnedMicro` is the trader's fees times the share, rounded down for the trader — the
 * partner's own sum (`WeekLine.earnedMicro`) is rounded once for all, so the rows may add up to a few micro-USDC less.
 */
export type RefLine = Readonly<{
  referee: string;
  partner: string;
  code: string;
  /** The join that holds, ms. */
  at: number;
  /** Where the link was, as the trader's browser said it; null when it did not (an older join). */
  source: Source | null;
  /** The trader signed words that say the partner sees their address shortened: only then is it shown. */
  told: boolean;
  /** The trader's first fill through RXN, ms; null before one. */
  firstAt: number | null;
  fills: number;
  volumeMicro: number;
  feesMicro: number;
  earnedMicro: number;
  /** The last counted fill in the week, ms. */
  lastAt: number | null;
}>;

/** A partner's day (UTC): the fills `weekLines` counted, by the day they were made. */
export type DayLine = Readonly<{ partner: string; day: string; traders: number; volumeMicro: number; feesMicro: number; earnedMicro: number }>;

/** The week of each of a partner's traders and of each day: what the cabinet's table and chart read. Same fills, same sums. */
export function weekBreakdown(
  bindings: readonly Binding[],
  fills: readonly FeeFill[],
  firstTradeAt: (wallet: string) => number | null,
  week: Window,
  ambassadors?: Readonly<Record<string, number>>,
  terms: Terms = termsOf(ambassadors),
): Readonly<{ referrals: readonly RefLine[]; days: readonly DayLine[] }> {
  const partnerOf = boundBy(bindings, week);
  const rows = new Map<string, { b: Binding; fills: number; volume: number; fees: number; lastAt: number | null }>();
  for (const [user, b] of partnerOf) rows.set(user, { b, fills: 0, volume: 0, fees: 0, lastAt: null });
  const days = new Map<string, { partner: string; day: string; traders: Set<string>; volume: number; fees: number }>();
  const { counted } = countWeek(partnerOf, fills, firstTradeAt, week, terms);
  for (const { f, binding, user } of counted) {
    const row = rows.get(user)!;
    row.fills += 1;
    row.volume += f.notionalMicro;
    row.fees += f.feeMicro;
    row.lastAt = Math.max(row.lastAt ?? f.at, f.at);
    const day = new Date(f.at).toISOString().slice(0, 10);
    const key = `${binding.referrer}|${day}`;
    const d = days.get(key) ?? { partner: binding.referrer, day, traders: new Set<string>(), volume: 0, fees: 0 };
    d.traders.add(user);
    d.volume += f.notionalMicro;
    d.fees += f.feeMicro;
    days.set(key, d);
  }
  const share = (partner: string, fees: number) => earnedOf(fees, terms.shareOf(partner));
  return {
    // A trader who traded in the week, or joined in it: the rest of the bound are a count in `lines` (`referees`), so a
    // statement grows with the week's activity, never with every join ever made.
    referrals: [...rows.entries()]
      .filter(([, r]) => r.fills > 0 || (r.b.at >= week.fromMs && r.b.at < week.toMs))
      .sort((x, y) => (x[1].b.referrer < y[1].b.referrer ? -1 : x[1].b.referrer > y[1].b.referrer ? 1 : x[0] < y[0] ? -1 : 1))
      .map(([referee, r]) => ({
        referee,
        partner: r.b.referrer,
        code: r.b.code,
        at: r.b.at,
        source: r.b.source ?? null,
        told: r.b.told === true,
        firstAt: firstTradeAt(referee),
        fills: r.fills,
        volumeMicro: r.volume,
        feesMicro: r.fees,
        earnedMicro: share(r.b.referrer, r.fees),
        lastAt: r.lastAt,
      })),
    days: [...days.values()]
      .sort((x, y) => (x.partner < y.partner ? -1 : x.partner > y.partner ? 1 : x.day < y.day ? -1 : 1))
      .map((d) => ({ partner: d.partner, day: d.day, traders: d.traders.size, volumeMicro: d.volume, feesMicro: d.fees, earnedMicro: share(d.partner, d.fees) })),
  };
}

/** A partner's standing after a week: earned to date, paid to date, owed, and what to pay now. */
export type Standing = Readonly<{
  partner: string;
  code: string;
  earnedMicro: number;
  paidMicro: number;
  owedMicro: number;
  /** Owed when it reaches the minimum; otherwise 0 — it waits for the next week. */
  dueMicro: number;
  /** Paid above earned: the operator's records disagree with the files — never netted silently. */
  overpaidMicro: number;
}>;

/**
 * Standings from every week kept so far (this one among them) and every payout recorded up to `asOf` — the moment the
 * statement is made, never the week's end: a payout made after the week but before a run of it again is paid. A payout to
 * an address that is no partner is left out of the standings and listed in `stray`.
 */
export function standings(weeks: readonly (readonly WeekLine[])[], payouts: readonly Payout[], asOf: number, minMicro: number = PARTNER.payoutMinMicro): Readonly<{ standings: readonly Standing[]; stray: readonly Payout[] }> {
  const earned = new Map<string, { code: string; micro: number }>();
  for (const lines of weeks) {
    for (const l of lines) {
      const e = earned.get(l.partner) ?? { code: l.code, micro: 0 };
      e.micro += l.earnedMicro;
      earned.set(l.partner, e);
    }
  }
  const paid = new Map<string, number>();
  const stray: Payout[] = [];
  for (const p of payouts) {
    if (p.at > asOf) continue;
    const partner = p.partner.toLowerCase();
    if (!earned.has(partner) || !Number.isSafeInteger(p.micro) || p.micro <= 0) {
      stray.push(p);
      continue;
    }
    paid.set(partner, (paid.get(partner) ?? 0) + p.micro);
  }
  const out: Standing[] = [];
  for (const [partner, e] of [...earned.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const p = paid.get(partner) ?? 0;
    const owed = Math.max(0, e.micro - p);
    out.push({ partner, code: e.code, earnedMicro: e.micro, paidMicro: p, owedMicro: owed, dueMicro: owed >= minMicro ? owed : 0, overpaidMicro: Math.max(0, p - e.micro) });
  }
  return { standings: out, stray };
}

/** Micro-USDC as a person reads it: «12.345678», never a float's tail. */
export function usdcOf(micro: number): string {
  const sign = micro < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(micro));
  return `${sign}${Math.floor(abs / 1_000_000)}.${String(abs % 1_000_000).padStart(6, '0')}`;
}

/** A dollar figure, whole micro-USDC from Hyperliquid's six decimals as text: «0.040123» → 40123. Null when not one. */
export function microOf(text: string): number | null {
  const m = /^(\d{1,12})(?:\.(\d{1,6})\d*)?$/.exec(text.trim());
  if (!m) return null;
  return Number(m[1]) * 1_000_000 + Number((m[2] ?? '').padEnd(6, '0'));
}
