/**
 * A made-up desk for `RXN_PARTNERS_STORE=fixtures` with the desk switched on (never on a deployment, `desk-wire.ts`):
 * one partner and five people who confirmed the link — three of them trading as told, one who joined before the words
 * said a partner sees them, one who never traded — their days in made-up builder files to yesterday, the weekly
 * statements of every week the weekly job would have made by now, counted from the same fills by the job's own code
 * (`graph.ts` `resolve`, `ledger.ts` `weekLines`, `weekBreakdown`, `standings`), the payouts the operator would have made
 * from them on Mondays, and the link's steps in the count of places — so the whole desk, statement weeks and estimate
 * after them, can be looked at on this machine. Like the programme's own fixtures, every wallet that signs in is shown
 * this partner's desk. Under the programme's second rules (`second`) the weeks are statements of those rules: three of
 * the people active, the first rung, the next at five. Made-up addresses, made-up figures, the same every run for the
 * same day.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { memoryRefStore, type RefTallyStore } from '../ref-tally.ts';
import { DAY_MS, dayMs, dayOf, type FileDay, type StatsStore, type Tally } from '../stats/stats.ts';
import { weekLabelOf, type Statement } from './books.ts';
import { weekOf } from './desk.ts';
import { FIXTURE_CODE, FIXTURE_PARTNERS } from './fixtures.ts';
import { resolve, type Join, type Partner } from './graph.ts';
import { standings, termsOf, usdcOf, weekBreakdown, weekLines, type FeeFill, type Payout, type Terms } from './ledger.ts';
import { PARTNER, PARTNER2, shareBps2Of } from './rules.ts';
import { memoryPartnerStore, type PartnerStore } from './store.ts';

/** The made-up partner of the desk: the programme's first made-up partner, its link and address. */
export const DESK_PARTNER_ADDRESS = FIXTURE_PARTNERS[0].address;

/** RXN's builder fee on these made-up fills: 2 bps of the volume. */
const FEE = 0.0002;

/**
 * The made-up people: when each confirmed the link (days before now, at 09:00 UTC), how they trade, where the link was.
 * The third joined yesterday and traded the same afternoon: the desk waits for that week's statement. The fifth joined
 * before the words said a partner sees them (no `told`): alone among such traders, left out of every sum.
 */
const PEOPLE: readonly Readonly<{ wallet: string; joined: number; size: number; keen: number; source?: 'x' | 'tg' | 'card'; only?: number; told: boolean }>[] = [
  { wallet: `0x${'d1'.repeat(19)}a1`, joined: 24, size: 30_000, keen: 0.8, source: 'x', told: true },
  { wallet: `0x${'d2'.repeat(19)}b2`, joined: 11, size: 9_000, keen: 0.6, source: 'tg', told: true },
  { wallet: `0x${'d3'.repeat(19)}c3`, joined: 1, size: 1_600, keen: 1, source: 'card', only: 1, told: true },
  { wallet: `0x${'d4'.repeat(19)}d4`, joined: 2, size: 0, keen: 0, source: 'x', told: true },
  { wallet: `0x${'d5'.repeat(19)}e5`, joined: 33, size: 6_000, keen: 0.5, told: false },
];

/** The weekly job reads a week two days after it ends, at its daily run at 04:25 UTC. */
const READ_AFTER_MS = 2 * DAY_MS + (4 * 60 + 25) * 60_000;

/** Others who trade through RXN: in the files, never the partner's. */
const OTHERS = [`0x${'e5'.repeat(20)}`, `0x${'e6'.repeat(20)}`];

function random(seed: number): () => number {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4_294_967_296;
  };
}

export type DeskWorld = Readonly<{ partner: Partner; store: PartnerStore; stats: StatsStore; tally: RefTallyStore }>;

/** The made-up world at `now`: every day to yesterday read, the people's fills in them, the weeks made of them. */
export function deskWorld(now: number, second = false): DeskWorld {
  const today = dayMs(dayOf(now));
  const partner: Partner = { code: FIXTURE_CODE, address: DESK_PARTNER_ADDRESS, at: today - 40 * DAY_MS };
  const base = memoryPartnerStore();
  void base.claim(partner);
  const joins: Join[] = PEOPLE.map((p) => ({ referee: p.wallet, code: FIXTURE_CODE, at: today - p.joined * DAY_MS + 9 * 3_600_000, ...(p.source ? { source: p.source } : {}), ...(p.told ? { told: true as const } : {}) }));
  for (const j of joins) void base.join(j);
  for (let k = 0; k < 58; k += 1) void base.click(FIXTURE_CODE, '', k % 3 === 0 ? 'tg' : 'x');

  const rnd = random(259);
  const files = new Map<string, FileDay>();
  const fills: FeeFill[] = [];
  const fileOf = (day: string): FileDay => {
    const kept = files.get(day);
    if (kept) return kept;
    const at = dayMs(day);
    const traders: Record<string, Tally> = {};
    // Each wallet's first fill of the day, as the stats cron keeps it: the afternoon, after a morning join.
    const firsts: Record<string, number> = {};
    for (const p of PEOPLE) {
      const from = today - p.joined * DAY_MS;
      if (!p.size || at < from || at >= today) continue;
      if (p.only !== undefined && at < today - p.only * DAY_MS) continue;
      if (rnd() > p.keen) continue;
      const volume = Math.round(p.size * (0.5 + rnd()));
      traders[p.wallet] = [volume, Math.round(volume * FEE * 1e6) / 1e6, 1 + Math.floor(rnd() * 6)];
      firsts[p.wallet] = at + 14 * 3_600_000;
      // The same day as the weekly job reads it from the builder file: one fill at that hour.
      fills.push({ user: p.wallet, at: firsts[p.wallet]!, feeMicro: Math.round(volume * FEE * 1e6), notionalMicro: volume * 1_000_000 });
    }
    for (const w of OTHERS) {
      const volume = Math.round(20_000 + rnd() * 40_000);
      traders[w] = [volume, Math.round(volume * FEE * 1e6) / 1e6, 3];
      firsts[w] = at + 8 * 3_600_000;
    }
    const file: FileDay = { v: 1, day, status: 'ok', readAt: now, traders, firsts, kinds: {}, rows: 0, skipped: 0, lastAt: null };
    files.set(day, file);
    return file;
  };
  // Every day from the partner's claim to yesterday, in order: the same fills whatever is asked first.
  for (let at = partner.at; at < today; at += DAY_MS) fileOf(dayOf(at));
  const { statements, payouts } = weeksOf(partner, joins, fills, now, second);
  void base.keep(statements);
  for (const p of payouts) void base.pay(p);
  const stats: StatsStore = {
    files: async (days) => days.map((d) => (dayMs(d) < today ? fileOf(d) : null)),
    putFile: async () => {},
    indexer: async (days) => days.map(() => null),
    putIndexer: async () => {},
    sync: async () => null,
    putSync: async () => {},
  };

  // The link's steps over the last 30 days, a day at a time: 46 opened, 11 wallets, 6 with money, 3 first trades.
  const tally = memoryRefStore();
  // `seed` sets a field, so each day's count is written whole.
  const days = new Map<string, Record<string, number>>();
  const add = (step: string, total: number) => {
    for (let k = 0; k < total; k += 1) {
      const day = dayOf(today - ((k * 7) % 29) * DAY_MS);
      const field = `${k % 3 === 0 ? 'partner-tg' : 'partner-x'}|${FIXTURE_CODE}|${step}`;
      const d = days.get(day) ?? {};
      d[field] = (d[field] ?? 0) + 1;
      days.set(day, d);
    }
  };
  add('visit', 46);
  add('wallet', 11);
  add('funded', 6);
  add('trade', 3);
  for (const [day, fields] of days) tally.seed(day, fields);

  // Whoever signs in is the made-up partner here, as the programme's fixtures show their first partner to anyone.
  const store: PartnerStore = { ...base, byAddress: async () => partner, byCode: async (code) => (code === FIXTURE_CODE ? partner : null) };
  return { partner, store, stats, tally };
}

/**
 * The weeks the weekly job would have made by `now`, each from the log and the fills as they stood at its end, and the
 * payouts the operator would have made on the Monday after each: what the latest statement said was owed, from the minimum.
 */
function weeksOf(partner: Partner, joins: readonly Join[], fills: readonly FeeFill[], now: number, second: boolean): Readonly<{ statements: Statement[]; payouts: Payout[] }> {
  const statements: Statement[] = [];
  // The second rules: three active traders at every recount — the first rung.
  const terms: Terms = second ? { months: PARTNER2.months, shareOf: (p) => shareBps2Of(p, 3), activeOf: () => 3 } : termsOf();
  const payouts: Payout[] = [];
  for (let monday = weekOf(partner.at); monday + 7 * DAY_MS + READ_AFTER_MS <= now; monday += 7 * DAY_MS) {
    const week = { fromMs: monday, toMs: monday + 7 * DAY_MS };
    const seen = fills.filter((f) => f.at < week.toMs);
    const first = new Map<string, number>();
    for (const f of seen) first.set(f.user, Math.min(first.get(f.user) ?? f.at, f.at));
    const firstTradeAt = (w: string) => first.get(w) ?? null;
    const graph = resolve({ partners: [partner], joins: joins.filter((j) => j.at < week.toMs), firstTradeAt, linked: () => false });
    const lines = weekLines(graph.bindings, seen, firstTradeAt, week, undefined, terms);
    const { referrals, days } = weekBreakdown(graph.bindings, seen, firstTradeAt, week, undefined, terms);
    const readAt = week.toMs + READ_AFTER_MS;
    const { standings: stand, stray } = standings([...statements.map((s) => s.lines), lines], payouts, readAt);
    const due = stand.filter((s) => s.dueMicro > 0).map((s) => ({ partner: s.partner, code: s.code, micro: s.dueMicro, usdc: usdcOf(s.dueMicro) }));
    const start = dayOf(monday);
    const totals = new Map<string, { volumeMicro: number; feesMicro: number }>();
    for (const l of [...statements.flatMap((s) => s.lines), ...lines]) {
      const t = totals.get(l.partner) ?? { volumeMicro: 0, feesMicro: 0 };
      totals.set(l.partner, { volumeMicro: t.volumeMicro + l.volumeMicro, feesMicro: t.feesMicro + l.feesMicro });
    }
    statements.push({
      v: 1,
      kind: 'rxn.partners-statement',
      week: { label: weekLabelOf(start) as string, start, end: dayOf(week.toMs - DAY_MS) },
      readAt,
      complete: true,
      rules: second ? { shareBps: PARTNER.shareBps, months: PARTNER2.months, payoutMinMicro: PARTNER2.payoutMinMicro, version: PARTNER2.version } : { shareBps: PARTNER.shareBps, months: PARTNER.months, payoutMinMicro: PARTNER.payoutMinMicro },
      lines,
      standings: stand,
      due,
      dueMicro: due.reduce((a, d) => a + d.micro, 0),
      voided: graph.voided.map((v) => ({ referee: v.referee, referrer: v.referrer, code: v.code, why: v.why })),
      voidedBy: { self: 0, before: 0, linked: 0, ring: 0, unchecked: 0 },
      bindings: graph.bindings.length,
      totals: [...totals.entries()].map(([p, t]) => ({ partner: p, ...t })),
      stray,
      notes: [],
      referrals,
      days,
      ...(second ? { held: [] } : {}),
    });
    // The Monday after the statement, in the afternoon: the operator sends what it says is due.
    const payday = week.toMs + 7 * DAY_MS + 14 * 3_600_000;
    for (const d of due) if (payday <= now) payouts.push({ partner: d.partner, micro: d.micro, at: payday, tx: `0x${(payday / 1_000).toString(16).padStart(64, 'a').slice(-64)}` });
  }
  return { statements, payouts };
}
