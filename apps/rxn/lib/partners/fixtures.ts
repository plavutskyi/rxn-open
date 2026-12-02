/**
 * Made-up weeks of the partner programme for `RXN_PARTNERS_STORE=fixtures` (never on a deployment, `store.ts`): three
 * partners, their traders and their fills over the last six full weeks, counted by the very code the weekly job runs —
 * the graph's bindings through `weekLines` and `weekBreakdown`, the debts through `standings` — so the cabinet
 * and the operator's table show on this machine exactly what real weeks would. Made-up addresses, made-up fills. Pure.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { weekLabelOf, type Statement } from './books.ts';
import type { Source } from './code.ts';
import type { Binding } from './graph.ts';
import { standings, usdcOf, weekBreakdown, weekLines, type FeeFill } from './ledger.ts';
import { PARTNER } from './rules.ts';

const DAY = 86_400_000;
const M = 1_000_000;

/** A made-up partner already in the fixtures, so its link opens the site with its code. */
export const FIXTURE_CODE = 'nightdesk';

/** Made-up partners: the one whose link works and whose cabinet any wallet that signs in sees, one small, one paid. */
export const FIXTURE_PARTNERS = [
  { code: FIXTURE_CODE, address: '0x00000000000000000000000000000000000f1e7e', referees: 26, size: 9_000 },
  { code: 'deltaflow', address: '0x00000000000000000000000000000000000de17a', referees: 7, size: 1_500 },
  { code: 'kiyo', address: '0x0000000000000000000000000000000000001c10', referees: 11, size: 4_000 },
] as const;

/** The fixtures' clicks of each link by place, and how many came before places were counted. */
export const FIXTURE_CLICKS: Readonly<Record<string, Readonly<Record<Source, number>> & { before: number }>> = {
  [FIXTURE_CODE]: { direct: 96, x: 214, tg: 61, li: 12, card: 29, embed: 47, before: 40 },
  deltaflow: { direct: 11, x: 20, tg: 0, li: 6, card: 0, embed: 0, before: 0 },
  kiyo: { direct: 30, x: 12, tg: 71, li: 0, card: 25, embed: 9, before: 0 },
};

const SOURCES_CYCLE: readonly Source[] = ['x', 'x', 'tg', 'direct', 'x', 'card', 'tg', 'li', 'x', 'direct', 'embed'];

/** A steady stream of made-up numbers: the same fixtures on every run. */
function random(seed: number): () => number {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4_294_967_296;
  };
}

/** The Monday (UTC) of the week `at` is in. */
const mondayOf = (at: number) => {
  const d = new Date(at);
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return start - ((new Date(start).getUTCDay() + 6) % 7) * DAY;
};

export type FixtureBooks = Readonly<{ statements: readonly Statement[]; bindings: readonly Binding[] }>;

/** Six made-up weeks to the last full one before `now`, each as `apps/rxn-partners` would write it. */
export function fixtureBooks(now: number, weeksBack = 6): FixtureBooks {
  const lastMonday = mondayOf(now) - 7 * DAY;
  const firstMonday = lastMonday - (weeksBack - 1) * 7 * DAY;
  const rnd = random(78);
  const bindings: Binding[] = [];
  const fills: FeeFill[] = [];
  FIXTURE_PARTNERS.forEach((p, pi) => {
    for (let k = 0; k < p.referees; k += 1) {
      const referee = `0x${(pi + 1).toString(16).padStart(2, '0')}${Math.floor(rnd() * 0xffffff).toString(16).padStart(6, '0')}${k.toString(16).padStart(32, '0')}`;
      // Joins spread over the weeks, more of them lately; the first few before the words said an address is shown.
      const at = firstMonday + Math.floor(Math.pow(rnd(), 0.7) * (weeksBack * 7 - 1) * DAY);
      // A join before the words has neither a place nor `told`, as a real one from then.
      bindings.push({ referee, referrer: p.address, code: p.code, at, ...(k % 9 === 4 ? {} : { source: SOURCES_CYCLE[(k + pi) % SOURCES_CYCLE.length], told: true as const }) });
      // A few never trade; the rest trade some days, each at their own size.
      if (k % 6 === 5) continue;
      const size = p.size * (0.2 + rnd() * 2.4);
      const keen = 0.15 + rnd() * 0.55;
      const quits = rnd() < 0.25 ? at + Math.floor(rnd() * 14) * DAY : Infinity;
      for (let day = Math.ceil((at - firstMonday) / DAY); day < weeksBack * 7; day += 1) {
        const dayAt = firstMonday + day * DAY;
        if (dayAt > quits || rnd() > keen) continue;
        const n = 1 + Math.floor(rnd() * 5);
        for (let i = 0; i < n; i += 1) {
          const t = Math.max(at + 60_000, dayAt + Math.floor(rnd() * DAY));
          if (t >= dayAt + DAY) continue;
          const notionalMicro = Math.round(size * (0.3 + rnd() * 1.4)) * M;
          // RXN's fee: 4 bps of the notional for most fills; the hours after the builder file stops are uncredited.
          fills.push({ user: referee, at: t, notionalMicro, feeMicro: Math.round(notionalMicro * 0.0004), inferred: new Date(t).getUTCHours() >= 22 });
        }
      }
    }
  });
  const first = new Map<string, number>();
  for (const f of fills) first.set(f.user, Math.min(first.get(f.user) ?? f.at, f.at));
  const firstTradeAt = (w: string) => first.get(w) ?? null;

  const statements: Statement[] = [];
  const paidAt = lastMonday - 6 * DAY;
  for (let w = 0; w < weeksBack; w += 1) {
    const fromMs = firstMonday + w * 7 * DAY;
    const week = { fromMs, toMs: fromMs + 7 * DAY };
    const start = new Date(fromMs).toISOString().slice(0, 10);
    const bound = bindings.filter((b) => b.at < week.toMs);
    const lines = weekLines(bound, fills, firstTradeAt, week);
    const { referrals, days } = weekBreakdown(bound, fills, firstTradeAt, week);
    // The operator paid kiyo once, in the week before the last.
    const payouts = week.toMs > paidAt ? [{ partner: FIXTURE_PARTNERS[2].address, micro: 24 * M, at: paidAt, tx: `0x${'7c'.repeat(32)}` }] : [];
    const { standings: stand, stray } = standings([...statements.map((s) => s.lines), lines], payouts, week.toMs + 2 * DAY);
    const due = stand.filter((st) => st.dueMicro > 0).map((st) => ({ partner: st.partner, code: st.code, micro: st.dueMicro, usdc: usdcOf(st.dueMicro) }));
    const totals = new Map<string, { volumeMicro: number; feesMicro: number }>();
    for (const l of [...statements.flatMap((s) => s.lines), ...lines]) {
      const t = totals.get(l.partner) ?? { volumeMicro: 0, feesMicro: 0 };
      totals.set(l.partner, { volumeMicro: t.volumeMicro + l.volumeMicro, feesMicro: t.feesMicro + l.feesMicro });
    }
    statements.push({
      v: 1,
      kind: 'rxn.partners-statement',
      week: { label: weekLabelOf(start) as string, start, end: new Date(week.toMs - DAY).toISOString().slice(0, 10) },
      readAt: week.toMs + 2 * DAY,
      complete: true,
      rules: { shareBps: PARTNER.shareBps, months: PARTNER.months, payoutMinMicro: PARTNER.payoutMinMicro },
      lines,
      standings: stand,
      due,
      dueMicro: due.reduce((a, d) => a + d.micro, 0),
      voided: w === weeksBack - 1 ? [{ referee: '0x000000000000000000000000000000000000beef', referrer: FIXTURE_PARTNERS[0].address, code: FIXTURE_CODE, why: 'linked' }] : [],
      voidedBy: { self: 0, before: w === weeksBack - 1 ? 2 : 0, linked: w === weeksBack - 1 ? 1 : 0, ring: 0, unchecked: 0 },
      bindings: bound.length,
      totals: [...totals.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([partner, t]) => ({ partner, ...t })),
      stray,
      notes: [],
      // The first two weeks were made before the cabinet's lines: the table counts from the third.
      ...(w >= 2 ? { referrals, days } : {}),
    });
  }
  return { statements, bindings };
}
