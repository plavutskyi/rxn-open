/**
 * A made-up Community Cup for `RXN_CUP=fixtures` (with `RXN_COMPETITIONS=fixtures`, never on a deployment): six
 * communities' teams around today, made-up wallets and figures — the same on every run — and what the engine would say of
 * them, so rxn.gg/cup, its rules and a team's rxn.gg/c/<code> can be looked at on this machine without reaching
 * Hyperliquid. One wallet stands disqualified with its reason, two of one team are linked by a made-up ring on the first
 * day only that the organiser found one person's — their share against each other has fallen under the threshold since,
 * and the group holds (one carries the other) — two of another team by a ring still waiting for the organiser's word (each
 * counts on its own meanwhile), two of different teams by another (each in its own team, marked), and two of a third team
 * the organiser found one person's, one of which left its team on the second day — the link and the word stand, the other
 * stays team-only and the pair counts for nothing — so every state shows.
 *
 * Each wallet's account is the competitions' own made-up one (`lib/competitions/fixtures.ts` `fixtureAccount`); the cup's
 * figures and the builder's days (each wallet's volume through RXN, the file reaching about midday as the real one does,
 * the rules against farming read) are made here from the address alone.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { CUP, cupFoldFrom, linkKeyOf, type CupFarmDay, type CupFigures, type CupFold } from '../../engine/cup.ts';
import { DEFAULT_COMPETITION_RULES } from '../../engine/competition.ts';
import { fixtureAccount, fixtureWallet } from '../competitions/fixtures.ts';
import type { Competition } from '../competitions/model.ts';
import type { CompetitionStore } from '../competitions/store.ts';
import { FIXTURE_PARTNERS } from '../partners/fixtures.ts';
import type { CupPlan } from './plan.ts';
import type { CupStore } from './store.ts';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The made-up teams: code, name, captain (a made-up partner's code, or none), and how many wallets joined. */
export const FIXTURE_TEAMS: readonly Readonly<{ code: string; name: string; captain: string | null; size: number }>[] = [
  { code: 'nightdesk-squad', name: 'Night Desk', captain: 'nightdesk', size: 9 },
  { code: 'kiyo-squad', name: 'Kiyo Squad', captain: 'kiyo', size: 8 },
  { code: 'delta-flow-team', name: 'Delta Flow', captain: 'deltaflow', size: 7 },
  { code: 'seoul-scalpers', name: 'Seoul Scalpers', captain: null, size: 6 },
  { code: 'hl-anon', name: 'HL Anon', captain: null, size: 4 },
  { code: 'tg-alpha', name: 'TG Alpha', captain: null, size: 3 },
];

export const FIXTURE_CUP_ID = 'cup-fixture';

/** The made-up cup around `now`: six days in of twenty-one, no prize set — as the real one stands until the organizer sets it. */
export function fixturePlan(now: number): CupPlan {
  const today = Date.parse(`${dayOf(now)}T00:00:00Z`);
  return { id: FIXTURE_CUP_ID, name: 'Community Cup', organizer: null, from: dayOf(today - 6 * DAY), to: dayOf(today + (CUP.period.days - 7) * DAY), teams: FIXTURE_TEAMS.map((t) => t.code), prizes: null, final: null, changes: [] };
}

/** A steady number in [0, 1) from an address and a salt: the same on every run. */
function seeded(address: string, salt: number): number {
  let x = (parseInt(address.slice(-8), 16) ^ (salt * 0x9e3779b1) ^ parseInt(address.slice(2, 10), 16)) >>> 0 || 1;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return (x >>> 0) / 4_294_967_296;
}

/** The made-up wallets of a team, by its place in the list. */
export const fixtureCupWallet = (team: number, k: number): string => fixtureWallet(0x200 + team * 0x20 + k);

/** A made-up wallet's volume through RXN on a day: some days none. */
export function fixtureDayVolume(address: string, day: string): number {
  const d = Date.parse(`${day}T00:00:00Z`) / DAY;
  const s = seeded(address, 11 + (d % 97));
  if (s < 0.25) return 0;
  return Math.round(300 + seeded(address, 7) * 6_000 * (0.4 + s));
}

/** How much more than its RXN volume a made-up account trades elsewhere: most well under half, a few over. */
const elsewhere = (address: string) => (seeded(address, 13) < 0.15 ? 1.4 + seeded(address, 14) : 0.05 + seeded(address, 14) * 0.6);

/** A made-up wallet's own fills, folded as the cup folds them, from `from` to `until`. */
export function fixtureCupFold(address: string, from: number, until: number): CupFold {
  const fold = cupFoldFrom();
  const perp: Record<string, number> = {};
  const closes: Record<string, number[]> = {};
  const gross: Record<string, number> = {};
  const value = fixtureAccount(address).capitalUsd ?? 1_000;
  const lev = 1 + seeded(address, 15) * (seeded(address, 16) < 0.12 ? 30 : 12);
  for (let t = Math.floor(from / DAY) * DAY; t < until; t += DAY) {
    const day = dayOf(t);
    const rxn = fixtureDayVolume(address, day);
    if (!rxn) continue;
    perp[String(Math.floor((t + 12 * HOUR) / HOUR))] = Math.round(rxn * (1 + elsewhere(address)));
    gross[String(Math.floor((t + 12 * HOUR) / CUP.leverageStepMs))] = Math.round(value * lev);
    const n = Math.min(CUP.gate.minCloses, Math.floor(seeded(address, 17 + (t / DAY) % 31) * 3));
    if (n) closes[day] = Array.from({ length: n }, (_, i) => i + 1);
  }
  return { ...fold, perp, closes, gross };
}

/** A made-up wallet's cup figures, as a reading from `from` to `until` would make them. */
export function fixtureCupFigures(address: string, from: number, until: number): CupFigures {
  const fold = fixtureCupFold(address, from, until);
  const capital = fixtureAccount(address).capitalUsd ?? 1_000;
  const days: Record<string, readonly [number, number]> = {};
  for (let t = Math.floor(from / DAY) * DAY; t < until; t += DAY) {
    const r = (seeded(address, 40 + (t / DAY) % 53) - 0.47) * 0.06;
    days[dayOf(t)] = [Math.round(capital * r * 100) / 100, capital];
  }
  const closeDays = Object.values(fold.closes).filter((ids) => ids.length);
  const top = Math.max(0, ...Object.values(fold.gross));
  return { closes: closeDays.reduce((s, ids) => s + ids.length, 0), closeDays: closeDays.length, leverage: Math.round((top / capital) * 100) / 100, days };
}

/** A made-up captain's wallet: the partners' fixtures'. */
export const fixtureCaptain = async (code: string): Promise<string | null> => FIXTURE_PARTNERS.find((p) => p.code === code)?.address ?? null;

/**
 * The made-up wallet that stands disqualified, the two of one team linked by a ring the organiser found one person's, the
 * two of another team whose ring waits for the organiser's word, the two of different teams, and the two of a third team
 * found one person's — the second of which left its team after the start.
 */
export const FIXTURE_DQ = fixtureCupWallet(1, 2);
export const FIXTURE_LINKED = [fixtureCupWallet(0, 4), fixtureCupWallet(0, 5)] as const;
export const FIXTURE_REVIEW = [fixtureCupWallet(1, 4), fixtureCupWallet(1, 5)] as const;
export const FIXTURE_CROSS = [fixtureCupWallet(2, 4), fixtureCupWallet(3, 1)] as const;
export const FIXTURE_LEFT = [fixtureCupWallet(2, 1), fixtureCupWallet(2, 2)] as const;

/** Seeds the made-up cup: its teams into the competitions' store, its people, a disqualification, a word on a link, the rules' days. */
export async function seedCupFixtures(competitions: CompetitionStore, store: CupStore, plan: CupPlan, now: number): Promise<void> {
  const start = Date.parse(`${plan.from}T00:00:00Z`);
  for (const [i, code] of plan.teams.entries()) {
    const t = FIXTURE_TEAMS.find((x) => x.code === code) ?? { code, name: code, captain: null, size: 5 };
    const c: Competition = { code, name: t.name, partner: t.captain, from: plan.from, to: plan.to, rules: DEFAULT_COMPETITION_RULES, at: start - 3 * DAY, closedAt: null };
    if ((await competitions.create(c)) === 'taken') continue;
    for (let k = 0; k < t.size; k += 1) {
      const address = fixtureCupWallet(i, k);
      // Most joined before the start; a few during the first days.
      const at = k % 4 === 3 ? Math.min(now - HOUR, start + ((k % 3) + 1) * DAY + 3 * HOUR) : start - DAY + k * 60_000;
      await competitions.join(code, address, at);
    }
  }
  await store.disqualify(plan.id, FIXTURE_DQ, { reason: 'Mirror orders against another entrant’s wallet on HYPE, two days running', at: now - DAY });
  await store.reviewLink(plan.id, linkKeyOf(...FIXTURE_LINKED), { verdict: 'one', at: now - DAY });
  await store.reviewLink(plan.id, linkKeyOf(...FIXTURE_LEFT), { verdict: 'one', at: now - DAY });
  const joined = new Map<string, number>();
  for (const code of plan.teams) for (const m of await competitions.members(code)) joined.set(m.address, Math.max(start, m.at));
  const rings = [FIXTURE_LINKED, FIXTURE_REVIEW, FIXTURE_CROSS, FIXTURE_LEFT].map(([a, b]): readonly [string, string] => (a < b ? [a, b] : [b, a]));
  // Each day out the night after: the file reaches about 12:10 UTC, as RXN's real one does.
  for (let t = start; t + DAY + 2 * HOUR <= now; t += DAY) {
    const day = dayOf(t);
    const counted: Record<string, number> = {};
    for (const [w, at] of joined) {
      const usd = at >= t + DAY ? 0 : fixtureDayVolume(w, day) * (at > t ? 0.5 : 1);
      if (usd > 0) counted[w] = usd;
    }
    // The one-person ring trades $2,500 against each other on the first day only — linked that day (a quarter or more of
    // the larger one's volume), under a fifth by the sixth day; the review and cross rings every day, far more than a fifth;
    // the ring of the wallet that left, on the two days before it left.
    const ringUsd = (i: number) => (i === 0 ? (t === start ? 2_500 : 0) : i === 3 ? (t < start + 2 * DAY ? 4_000 : 0) : 4_000);
    const today = rings.map(([a, b], i): readonly [string, string, number] => [a, b, ringUsd(i)]).filter(([, , usd]) => usd > 0);
    for (const [a, b, usd] of today) for (const w of [a, b]) counted[w] = (counted[w] ?? 0) + usd;
    const farm: CupFarmDay = {
      day,
      lastAt: t + 12 * HOUR + 10 * 60_000,
      counted,
      pairs: today.map(([a, b, usd]) => [a, b, usd, 8] as const),
      seen: Object.fromEntries(Object.keys(counted).map((w) => [w, t + HOUR])),
      flagsRead: true,
      flagged: t === start ? Object.fromEntries(rings.flatMap(([a, b]) => [[a, [0, 820] as const], [b, [0, 790] as const]])) : {},
    };
    await store.putFarmDay(plan.id, farm);
  }
  // The second of the third team's pair leaves on the second day, as the competitions' door does it: the cup's record first.
  const leftAt = Math.min(now - HOUR, start + 2 * DAY + 3 * HOUR);
  const leaving = FIXTURE_LEFT[1];
  const team = plan.teams.find((code) => FIXTURE_TEAMS.findIndex((x) => x.code === code) === 2);
  const member = team ? (await competitions.members(team)).find((m) => m.address === leaving) : undefined;
  if (team && member && leftAt >= start) {
    await store.putLeft(plan.id, leaving, { team, joinedAt: member.at, leftAt });
    await competitions.leave(team, leaving, true);
  }
}

/**
 * A made-up wallet's `portfolio` for a look at its place: its value flat at its made-up capital, its PnL drifting to its
 * made-up return over the last thirty days, two-hourly over the week and daily over the month — or an empty account.
 */
export function fixtureWindows(address: string, now: number) {
  // A made-up wallet whose address ends in «ee» has an empty account: the card turns to the deposit.
  if (address.toLowerCase().endsWith('ee')) return { week: { value: [[now, 0] as [number, number]], pnl: [[now, 0] as [number, number]], volume: 0 }, month: { value: [], pnl: [], volume: 0 }, allTime: { value: [], pnl: [], volume: 0 } };
  const a = fixtureAccount(address);
  const capital = a.capitalUsd ?? 1_000;
  const total = (a.pnlUsd ?? 0) * 1.4;
  const at = (t: number) => (total * (t - (now - 30 * DAY))) / (30 * DAY);
  const series = (from: number, step: number) => {
    const value: [number, number][] = [];
    const pnl: [number, number][] = [];
    for (let t = from; t <= now; t += step) {
      value.push([t, capital + at(t)]);
      pnl.push([t, at(t) - at(from)]);
    }
    return { value, pnl, volume: a.fills > 0 ? 50_000 : 0 };
  };
  return { week: series(now - 7 * DAY, 2 * HOUR), month: series(now - 30 * DAY, DAY), allTime: series(now - 30 * DAY, DAY) };
}
