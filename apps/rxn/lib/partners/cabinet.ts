/**
 * The partner's cabinet: what rxn.gg/referrals shows a partner once they sign in — their referrals one by one,
 * their days and weeks — made from the weekly statements kept (`books.ts`), the same lines the money is paid from. Kept
 * by the store for each partner when a statement comes (`store.ts` `keep`), read with the partner's signature only.
 *
 * - **No full address, nothing finer than a day.** A statement holds the traders' addresses and times for the operator; the
 *   cabinet holds each one shortened (`0x12ab…89cd`) with days only, and only for a trader whose join said so in the
 *   words they signed (`told`, on newer joins). Joins from before have no row at all: one sum for all of them, so no
 *   figure of one can be matched to Hyperliquid's public record of RXN's fills.
 * - **Nothing made up.** Every figure is a sum of the statements' lines: a referral's volume, fees and the partner's
 *   share of them over every week that counted them, the last day they traded, the weeks and the days. The table and the
 *   chart by day start with the first statement that has them (`since`); weeks before have their totals only.
 *
 * Pure. Relative imports only: `node --test` and `apps/rxn-partners` import this module directly.
 */

import type { Source } from './code.ts';
import type { Statement } from './books.ts';

/** One referral of a partner, as the partner sees it. Times are whole UTC days: an hour would match a public fill. */
export type CabinetRow = Readonly<{
  /** The address shortened (`0x12ab…89cd`): only a trader whose join words said so has a row at all. */
  who: string;
  /** The day the join that holds was signed (ms at 00:00 UTC). */
  at: number;
  source: Source | null;
  /** The day of the first fill through RXN; null before one. */
  firstAt: number | null;
  fills: number;
  volumeMicro: number;
  feesMicro: number;
  earnedMicro: number;
  /** The day of the last counted fill. */
  lastAt: number | null;
  /** No longer counted for this partner in the latest week (the programme's rules took the join back). */
  out?: true;
}>;

/**
 * The referrals who joined before the words said a partner sees them (older joins): no row each, one sum — how many
 * traded and what they paid — and the days they last traded, apart from any figure, for «active in the period». Fewer
 * than `EARLIER_MIN`: how many only, every figure 0 (`summed: false`).
 */
export type CabinetEarlier = Readonly<{ count: number; summed: boolean; trading: number; volumeMicro: number; feesMicro: number; earnedMicro: number; lastDays: readonly string[] }>;

export type CabinetWeek = Readonly<{ start: string; end: string; referees: number; traders: number; volumeMicro: number; feesMicro: number; earnedMicro: number }>;
export type CabinetDay = Readonly<{ day: string; traders: number; volumeMicro: number; feesMicro: number; earnedMicro: number }>;

export type Cabinet = Readonly<{
  v: 1;
  /** The last day the latest statement covers. */
  through: string;
  /** The first day the referrals and the days are counted from; null while no statement has them. */
  since: string | null;
  /** Traders bound to the partner by the latest week's end — those who never traded since `since` included. */
  referees: number;
  /** Those with a row: a fill or a join since `since`, told. Newest join first. */
  referrals: readonly CabinetRow[];
  earlier: CabinetEarlier;
  /** Every week kept, oldest first: the referral lines alone (an agent creator's share is not in them). */
  weeks: readonly CabinetWeek[];
  /** Every day with a counted fill since `since`, oldest first. */
  days: readonly CabinetDay[];
}>;

const DAY = 86_400_000;

/** The fewest earlier referrals whose sum the cabinet shows: below it, only how many. */
export const EARLIER_MIN = 3;

/** An address as a partner may see it: the first and last four of its hex. */
export const maskOf = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** A moment as the cabinet keeps it: its UTC day. */
export const dayStart = (ms: number): number => Math.floor(ms / DAY) * DAY;

/** Each partner's cabinet, from every statement kept (in any order). */
export function cabinetsOf(statements: readonly Statement[]): ReadonlyMap<string, Cabinet> {
  const weeks = [...statements].sort((a, b) => (a.week.label < b.week.label ? -1 : 1));
  const latest = weeks.at(-1);
  if (!latest) return new Map();
  const withRows = weeks.filter((s) => s.referrals !== undefined);
  const since = withRows[0]?.week.start ?? null;

  const partners = new Set<string>();
  for (const s of weeks) for (const l of s.lines) partners.add(l.partner);

  const out = new Map<string, Cabinet>();
  for (const partner of [...partners].sort()) {
    type Acc = { told: boolean; at: number; source: Source | null; firstAt: number | null; fills: number; volume: number; fees: number; earned: number; lastAt: number | null };
    const rows = new Map<string, Acc>();
    for (const s of withRows) {
      for (const r of s.referrals ?? []) {
        if (r.partner !== partner) continue;
        const row = rows.get(r.referee) ?? { told: false, at: r.at, source: null, firstAt: null, fills: 0, volume: 0, fees: 0, earned: 0, lastAt: null };
        // The latest week's join is the one that holds; its words and place say what the partner sees.
        row.told = r.told;
        row.at = r.at;
        row.source = r.source;
        row.firstAt = r.firstAt ?? row.firstAt;
        row.fills += r.fills;
        row.volume += r.volumeMicro;
        row.fees += r.feesMicro;
        row.earned += r.earnedMicro;
        if (r.lastAt !== null) row.lastAt = Math.max(row.lastAt ?? r.lastAt, r.lastAt);
        rows.set(r.referee, row);
      }
    }
    // Taken back in the latest week: the rules found the join was the partner's own, or a ring.
    const gone = new Set(latest.voided.filter((v) => v.referrer === partner).map((v) => v.referee));
    const referrals: CabinetRow[] = [];
    const earlier = { count: 0, summed: true, trading: 0, volumeMicro: 0, feesMicro: 0, earnedMicro: 0, lastDays: [] as string[] };
    for (const [referee, r] of rows) {
      if (!r.told) {
        if (gone.has(referee)) continue;
        earlier.count += 1;
        earlier.trading += r.fills > 0 ? 1 : 0;
        earlier.volumeMicro += r.volume;
        earlier.feesMicro += r.fees;
        earlier.earnedMicro += r.earned;
        if (r.lastAt !== null) earlier.lastDays.push(new Date(r.lastAt).toISOString().slice(0, 10));
        continue;
      }
      referrals.push({
        who: maskOf(referee),
        at: dayStart(r.at),
        source: r.source,
        firstAt: r.firstAt === null ? null : dayStart(r.firstAt),
        fills: r.fills,
        volumeMicro: r.volume,
        feesMicro: r.fees,
        earnedMicro: r.earned,
        lastAt: r.lastAt === null ? null : dayStart(r.lastAt),
        ...(gone.has(referee) ? { out: true as const } : {}),
      });
    }
    // Newest join first, then the larger; the order says nothing finer than the day.
    referrals.sort((a, b) => b.at - a.at || b.volumeMicro - a.volumeMicro);
    earlier.lastDays.sort();
    // Fewer than three: their sum would be one trader's own figures, and they were never told a partner sees them.
    if (earlier.count < EARLIER_MIN) Object.assign(earlier, { summed: false, trading: 0, volumeMicro: 0, feesMicro: 0, earnedMicro: 0, lastDays: [] });
    const days = new Map<string, { traders: number; volume: number; fees: number; earned: number }>();
    for (const s of withRows) {
      for (const d of s.days ?? []) {
        if (d.partner !== partner) continue;
        const a = days.get(d.day) ?? { traders: 0, volume: 0, fees: 0, earned: 0 };
        a.traders += d.traders;
        a.volume += d.volumeMicro;
        a.fees += d.feesMicro;
        a.earned += d.earnedMicro;
        days.set(d.day, a);
      }
    }
    out.set(partner, {
      v: 1,
      through: latest.week.end,
      since,
      referees: latest.lines.find((l) => l.partner === partner)?.referees ?? 0,
      referrals,
      earlier,
      weeks: weeks.flatMap((s) => {
        const l = s.lines.find((x) => x.partner === partner);
        return l ? [{ start: s.week.start, end: s.week.end, referees: l.referees, traders: l.traders, volumeMicro: l.volumeMicro, feesMicro: l.feesMicro, earnedMicro: l.earnedMicro }] : [];
      }),
      days: [...days.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([day, d]) => ({ day, traders: d.traders, volumeMicro: d.volume, feesMicro: d.fees, earnedMicro: d.earned })),
    });
  }
  return out;
}

/** A cabinet as the store gave it back, or null when it is not one. The page trusts nothing it did not check. */
export function parseCabinet(raw: unknown): Cabinet | null {
  const ok = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
  const day = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  /** A whole UTC day in ms — nothing finer reaches a page. */
  const whole = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v % DAY === 0;
  const when = (v: unknown) => v === null || whole(v);
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  if (c.v !== 1 || !day(c.through) || !(c.since === null || day(c.since)) || !ok(c.referees)) return null;
  if (!Array.isArray(c.referrals) || !Array.isArray(c.weeks) || !Array.isArray(c.days) || !c.earlier || typeof c.earlier !== 'object') return null;
  const e = c.earlier as Record<string, unknown>;
  if (![e.count, e.trading, e.volumeMicro, e.feesMicro, e.earnedMicro].every(ok) || typeof e.summed !== 'boolean' || !Array.isArray(e.lastDays) || !e.lastDays.every(day)) return null;
  const row = (r: Record<string, unknown>) => typeof r.who === 'string' && /^0x[0-9a-f]{4}…[0-9a-f]{4}$/.test(r.who) && whole(r.at) && when(r.firstAt) && when(r.lastAt) && [r.fills, r.volumeMicro, r.feesMicro, r.earnedMicro].every(ok);
  if (!c.referrals.every((r) => r && typeof r === 'object' && row(r as Record<string, unknown>))) return null;
  if (!c.weeks.every((w) => w && typeof w === 'object' && day((w as CabinetWeek).start) && day((w as CabinetWeek).end))) return null;
  if (!c.days.every((d) => d && typeof d === 'object' && day((d as CabinetDay).day))) return null;
  return c as unknown as Cabinet;
}
