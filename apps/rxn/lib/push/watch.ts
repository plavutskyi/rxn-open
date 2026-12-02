/**
 * The watch behind Web Push (the third step of `server.ts`): once a minute, for every browser kept, the same
 * reads and the same rules as the open tab (`lib/pwa/notes.ts`, `components/trading/Notify.tsx`) — the Guard fired,
 * liquidation risk, the price alerts, funding against a position — and, with the Monitor on (`RXN_MONITOR=on`), its own:
 * an event of the calendar on a market held, and the night's quiet hours. Each note goes under the tab's own tag, so a
 * device that has the tab open too shows it once, in the language of the page that asked (`words.ts`).
 *
 * Reads are Hyperliquid's public `/info` through the bot's own client (`infoClient`: those reads and no other) and its
 * parsers. What a run may spend, in what order and from which budget is `limits.ts` — the worst minute's arithmetic:
 * Hyperliquid's own perps of every account holding a position every minute, of an account never read yet, of one with
 * no position every few minutes; then the HIP-3 venues they hold, in passes — each account one venue a pass, the first
 * pass always in its room, so one venue of every account is read, and its rules said, before any fills — then the
 * fills where a position shrank, in a pass of their own, one queue, the account waiting longest first, each read only
 * while its heaviest answer fits beside what the venues still waiting need; then those venues; then the markets; each
 * counted in the deployment's shared budget (`lib/v1/budget.ts`) even when the public REST has spent it; the look over
 * every venue and the list of venues from their reserve and what is left. A run never weighs more than its budget.
 * Whatever does not fit waits for the next run, the least recently read first, and the run says so (`heldWaiting`,
 * `firstWaiting`, `roundsWaiting`, `venuesWaiting`, `fillsWaiting`, `dropped`, `waiting`, every reason at once): the
 * admin shows it, and `/api/push` takes no new account while an account's own perps or every venue of an account
 * waited. One run at a time (the store's lock).
 *
 * - **Guard fired** — a position smaller or gone since the last read of its venue: the fills between the two reads
 *   (`owed`, read in step 2 in their turn — within `GUARD_MINUTES` at the ceiling, whatever the other accounts do — and
 *   dropped, logged, an hour after they were first owed), those of a Guard order (`isGuardFill`, the order id RXN's Guard
 *   writes), one note per order, once. Fills that did not fit wait owed for the next run; the account's other rules are
 *   said all the same.
 * - **Liquidation risk** — the mark `RISK.warn` of the way from the entry to the liquidation price; again after `RISK.rearm`.
 * - **Funding against a position** — `FUNDING.high` an hour or more; again after `FUNDING.rearm` (the engine's lines).
 * - **A price alert** — reached at the mid (else the mark): said once, then gone from the row and named back to its
 *   browser (`said`).
 * - **The Monitor** — the calendar's warnings for HIP-3 markets held (`calendarNews`, the bot's own), once each; between
 *   23:00 and 07:00 in the device's zone a note comes without a sound — the Guard and a liquidation always with one.
 *
 * **Sending** (`limits.ts`): a pass of the Guard and liquidation risk of every browser first, each account's first
 * browser before its second; then a pass of the rest, at most `pricesPerRun` price alerts of a browser a run.
 * `sendAtOnce` browsers at a time, a browser's notes one after another, each given `sendTimeoutMs`; a browser whose push
 * service failed a message gets no more that run; one whose subscription is done for (`GONE`: 403, 404, 410), or whose key
 * no message can be encrypted for (`UNSEALABLE`), is removed at once; one refused 400, 401 or 413 (`REFUSED`) only when
 * that answer did not come for most of the people with an account the run reached (`refusalOf`: rows of prices only do
 * not vote; an account a push service took a message for is one person, never joined with another; one network's refused
 * accounts are one) — most of them, and it may be RXN's own request at fault: every row stays, and the run says so
 * (`behind.refused`). So nobody's browsers, however many and however broken, hold back another
 * person's warning or hide a dead row, and a fault of RXN's never empties the rows of people with an account. Rows of
 * prices only do not vote: refused while no push service took a message, they go, and their page writes them again on
 * its next visit.
 *
 * A rule counts as said browser by browser: its note goes to each browser of the account until that browser's push
 * service took it (`reached`), and it is spent only once every browser kept has it — a stranger's browser on the same
 * public address taking the note never counts for the person's own. A Guard not reached by every browser is kept as it
 * was read (`guards`) and sent again every minute for an hour to those it did not reach — its fills never read again, so
 * its account goes behind in the fills' queue as any account answered — a risk or funding rule stays armed for them, a
 * calendar event untold. A row whose account the watch read holding a position lives on
 * (`hold`, `store.ts`). Nothing here signs, trades or holds a key; the VAPID key only signs the push service's request.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { quietFor, silentNow, type MonitorKind } from '../../engine/alerts-monitor.ts';
import { routeKindOf } from '../../engine/alerts-routes.ts';
import { calendarNews } from '../vendor/rxn-bot/src/calendar.ts';
import { answerWeight, parseDexes, parseDexState, parseFills, parseMarkets, type Fill, type Info, type InfoBody, type MarketCtx, type Markets, type Position } from '../vendor/rxn-bot/src/hyperliquid.ts';
import { coinKey, dexOf } from '../vendor/rxn-bot/src/links.ts';
import { isGuardFill } from '../vendor/rxn-bot/src/rules.ts';
import { WORDS } from '../vendor/rxn-bot/src/words.ts';
import { crossing, eventNote, FUNDING, fundingCost, priceReached, pushPayload, RISK, riskWay, type Note } from '../pwa/notes.ts';
import { GUARD_MINUTES, HELD_WEIGHT, PUSH_LIMITS, ROW_TTL_MS } from './limits.ts';
import { holdOf, LOAD_KEY, toldOf, type AccountWatch, type GuardNote, type Held, type Load, type Owed, type PushBehind, type PushRow, type PushRun, type PushStore } from './store.ts';
import { REFUSED, sendPush, type PushResult, type SendOptions, type Vapid } from './webpush.ts';
import { fundingNoteIn, guardNoteIn, liquidationNoteIn, priceNoteIn, type PushLang } from './words.ts';
import type { PushSubscriptionData } from './subscription.ts';

/** Weight a run may spend at most (`limits.ts`). */
export const PUSH_WEIGHT = PUSH_LIMITS.weightPerMinute;
const MINUTE = 60_000;
/** A run a minute late or early does not skip an account due. */
const SLACK_MS = 5_000;
/** The list of dexes is read again this often; above this many listed (a testnet lists hundreds) no look over all. */
const DEXES_EVERY_MS = 60 * MINUTE;
const SWEEP_DEXES = 32;
/** A dex's markets weigh this; a fills read this, and one more for every 20 fills it brings (`PUSH_LIMITS.fillsMost` at most). */
const MARKETS_READ = 20;
const FILLS_READ = 20;
/** A fills answer this light at most (400 fills): among accounts that waited as long, those go first. */
const FILLS_LIGHT = 2 * FILLS_READ;
/** Fills are never owed from further back, and a Guard's note read is never kept longer: each is tried for this long. */
export const FILLS_BACK_MS = 60 * MINUTE;
/** A Guard's notes one account keeps waiting at most (`GuardNote`), the newest. */
const GUARDS_KEEP = 20;
/** The most fills one answer brings: one that full may have left some out — the rest are owed from its last. */
const FILLS_PAGE = 2_000;
/** Hyperliquid's clock and ours: the fills between two reads are asked this much wider on each side. */
const FILLS_SKEW_MS = 10_000;
/** Reads of step 1 made at once — the weight of each taken before it is made. */
const READS_AT_ONCE = 8;
/** Sending stops this long after the run began — the function's minute, with room to save — or a few seconds after it began to send. */
const SEND_UNTIL_MS = 45_000;
const SEND_LEAST_MS = 3_000;
/** The lock outlives a run that died, but not the next minute's. */
const LOCK_MS = 55_000;
/** The load lives a few runs: `/api/push` measures room by the latest. */
const LOAD_TTL_MS = 10 * MINUTE;

export type Send = (subscription: PushSubscriptionData, payload: string, vapid: Vapid, options: SendOptions) => Promise<PushResult>;

/**
 * The deployment's shared budget of Hyperliquid's weight (`lib/v1/budget.ts`, the window `hl-weight`): true — counted.
 * `force` — counted even when the window is spent: push's own reads (accounts with a position, their fills, the markets).
 */
export type SharedBudget = Readonly<{ take(weight: number, force: boolean): Promise<boolean> }>;

export type WatchDeps = Readonly<{
  store: PushStore;
  vapid: Vapid;
  info: Info;
  /** The Monitor's rules (`RXN_MONITOR=on`): the calendar and the quiet hours. */
  monitor: boolean;
  /** The deployment's shared budget; none — push counts only its own. */
  shared?: SharedBudget | null;
  send?: Send;
  now?: () => number;
  /** How long one message may take (`PUSH_LIMITS.sendTimeoutMs`; a test's own, shorter). */
  sendTimeoutMs?: number;
  log?: (event: string, detail?: Readonly<Record<string, unknown>>) => void;
}>;

export type WatchReport = Readonly<{
  ran: boolean;
  why?: string;
  /** Browsers kept; accounts among them; those holding a position; accounts read. */
  rows: number;
  accounts: number;
  held: number;
  read: number;
  /** Accounts with a position due this minute that the run did not read — the signal that push is past its ceiling. */
  heldWaiting: number;
  /** Accounts never read that the run did not read: a new browser's account, kept and still not read. */
  firstWaiting: number;
  /** Accounts holding a HIP-3 position none of whose venues was read this minute — the signal that push is past its ceiling. */
  roundsWaiting: number;
  /** HIP-3 venues of accounts with a position not read this minute: read in turn, first the next. */
  venuesWaiting: number;
  /** Accounts whose fills are owed and were not read this run (the Guard's note waits its turn). */
  fillsWaiting: number;
  /** Accounts whose owed fills were dropped unread this run: an hour since they were first owed. */
  dropped: number;
  /** Every account due that the run did not read; looks over every venue that did not fit. */
  waiting: number;
  sweepsWaiting: number;
  /** Weight the run spent: never more than `PUSH_WEIGHT`. */
  weight: number;
  /** Notes made; messages sent; those not delivered (tried again where a rule allows); rows removed as gone; notes left for the next run. */
  notes: number;
  sent: number;
  failed: number;
  gone: number;
  deferred: number;
  /** Every reason push is behind, as data (`PushBehind`), or null. */
  behind: PushBehind | null;
}>;

/**
 * One account as this run read it: each venue's positions read and when each answered; the venues first read after the
 * fills (`late`: what shrank there is owed to the next run); whether every venue was looked at; the fills still owed
 * after this run (`owed`), those it read (`paid`, the time they cover, and `fills`), and what the answer weighed.
 */
type Read = {
  watch: AccountWatch;
  states: Map<string, readonly Position[]>;
  answered: Map<string, number>;
  late: Set<string>;
  swept: boolean;
  owed: Owed | null;
  paid: Owed | null;
  fills: readonly Fill[];
  fillsCost?: number;
};

const heldOf = (positions: readonly Position[]): readonly Held[] => positions.map((p) => ({ coin: p.coin, side: p.side, size: p.size }));
const keyOf = (p: Readonly<{ coin: string; side: string }>) => `${p.coin}:${p.side}`;
const positionsOf = (read: Read): readonly Position[] => [...read.states.values()].flat();
/** When a venue of an account was last read: Hyperliquid's own perps with the account, a HIP-3 venue by its own record. */
const venueAt = (watch: AccountWatch, dex: string): number | null => (dex === '' ? watch.readAt : (watch.venues?.[dex] ?? watch.readAt));
/** The positions of the venues not read this run: as their venue was last read — never taken for closed. */
const carriedOf = (read: Read): readonly Held[] => read.watch.positions.filter((p) => !read.states.has(dexOf(p.coin)));

/** Positions smaller or gone since the last read: where a Guard may have fired. */
export function shrunk(before: readonly Held[], after: readonly Held[]): readonly Held[] {
  return before.filter((b) => {
    const now = after.find((a) => keyOf(a) === keyOf(b));
    return !now || now.size < b.size - 1e-12;
  });
}

/** Two stretches of owed fills as one: every position named, from the earlier read to the later answer. */
export function mergeOwed(a: Owed | null | undefined, b: Owed | null | undefined): Owed | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return { held: [...a.held, ...b.held.filter((h) => !a.held.some((x) => keyOf(x) === keyOf(h)))], from: Math.min(a.from, b.from), to: Math.max(a.to, b.to) };
}

/** What shrank on these venues since each was last read — from that read to the moment this one answered. */
function shrinkOf(watch: AccountWatch, states: ReadonlyMap<string, readonly Position[]>, answered: ReadonlyMap<string, number>, venues: Iterable<string>, now: number): Owed | null {
  if (watch.readAt === null) return null;
  let owed: Owed | null = null;
  for (const dex of venues) {
    const positions = states.get(dex);
    const from = venueAt(watch, dex);
    if (!positions || from === null) continue;
    const gone = shrunk(watch.positions.filter((p) => dexOf(p.coin) === dex), heldOf(positions));
    if (gone.length) owed = mergeOwed(owed, { held: gone, from, to: answered.get(dex) ?? now });
  }
  return owed;
}

/**
 * What an account owes after a read: what it owed (dropped once older than `FILLS_BACK_MS`), and the positions that
 * shrank on the venues read — each from its venue's last read to the moment this one answered.
 */
export function owedAfter(watch: AccountWatch, states: ReadonlyMap<string, readonly Position[]>, answered: ReadonlyMap<string, number>, now: number): Owed | null {
  const before = watch.owed && watch.owed.from >= now - FILLS_BACK_MS ? watch.owed : null;
  return mergeOwed(before, shrinkOf(watch, states, answered, states.keys(), now));
}

/** A rule's note, in whichever language its browser speaks, and what it changes once it reached every browser of its account. */
export type Fired = Readonly<{
  tag: string;
  kind: Note['kind'];
  note: (lang: PushLang) => Note;
  effect: Readonly<{ told: string } | { risk: string } | { funding: string }>;
}>;

/** A note's name among those out (`AccountWatch.reached`): `guard:<oid>`, `event:<key>`, `risk:<coin>:<side>`, `funding:<coin>:<side>`. */
export const reachOf = (effect: Fired['effect']): string => ('told' in effect ? effect.told : 'risk' in effect ? `risk:${effect.risk}` : `funding:${effect.funding}`);

/** The Guard's fills on these positions, one note per order not told yet — read `at`, kept as read until it reaches someone. */
export function guardsOf(fills: readonly Fill[], gone: readonly Held[], told: readonly string[], at: number): readonly GuardNote[] {
  const byOrder = new Map<number, Fill[]>();
  for (const fill of fills) {
    if (!isGuardFill(fill) || told.includes(`guard:${fill.oid}`)) continue;
    // A sell closes a long; a buy, a short.
    if (!gone.some((g) => g.coin === fill.coin && g.side === (fill.buy ? 'short' : 'long'))) continue;
    byOrder.set(fill.oid, [...(byOrder.get(fill.oid) ?? []), fill]);
  }
  return [...byOrder.entries()].map(([oid, list]) => {
    const size = list.reduce((t, f) => t + f.size, 0);
    return { oid, coin: list[0]!.coin, side: list[0]!.buy ? 'short' : 'long', size, price: list.reduce((t, f) => t + f.price * f.size, 0) / size, pnl: list.reduce((t, f) => t + f.closedPnl, 0), at };
  });
}

/** A Guard's note, in whichever language its browser speaks. */
const guardFired = (g: GuardNote): Fired => {
  const input = { coin: g.coin, side: g.side, price: null, oid: g.oid, filled: { size: g.size, price: g.price, pnl: g.pnl } };
  return { tag: `guard:${g.oid}`, kind: 'guard', note: (lang: PushLang) => guardNoteIn(lang, input), effect: { told: `guard:${g.oid}` } };
};

/** How long until, in the Monitor's words: `3 h`, `40 min`; null once it has begun (the bot's own rule). */
function until(at: number, now: number, lang: PushLang): string | null {
  const minutes = Math.round((at - now) / 60_000);
  if (minutes <= 0) return null;
  const w = WORDS[lang];
  return minutes < 120 ? w.minutes(minutes) : w.hours(Math.round(minutes / 60));
}

/** The calendar's warnings for the positions held, not told yet — the Monitor's own words, as the bot says them. */
export function eventNotes(positions: readonly Position[], told: readonly string[], now: number, lang: PushLang = 'en'): readonly Note[] {
  const w = WORDS[lang];
  return calendarNews(positions, now)
    .filter((news) => !told.includes(`event:${news.key}`))
    .map((news) => {
      const when = until(news.at, now, lang);
      const title = news.what === 'closed' ? (when ? w.closes(when) : w.closedNow) : when ? w.eventSoon(w.event(news.what), when) : w.event(news.what);
      const list = news.held.map((p) => w.position(p.coin.slice(p.coin.indexOf(':') + 1), p.side)).join(w.sep);
      return eventNote({ key: news.key, title, body: `${w.holding(list)}.`, coin: news.held[0]!.coin });
    });
}

/** Whether a browser takes notes of this kind by push: every kind, unless the notifications screen named them. */
export const takes = (row: Pick<PushRow, 'kinds'>, kind: Note['kind']): boolean => {
  if (!row.kinds) return true;
  const route = routeKindOf(kind);
  return route === null || row.kinds.includes(route);
};

/** The Monitor's name of a note's kind, for the quiet hours. */
const QUIET_KIND: Readonly<Record<Note['kind'], MonitorKind>> = { guard: 'guard', liquidation: 'liquidation', price: 'price', funding: 'funding', fill: 'price', divergence: 'price', event: 'event' };

/** A reading back under its rearm line: a new crossing, said again to every browser. */
const under = (reading: number | null, rearm: number): boolean => reading !== null && Number.isFinite(reading) && reading < rearm;

/**
 * The rules over one read of an account: what fired, and what the watch keeps of it should it not reach every browser —
 * a fired rule stays armed and untold until `settled` says its note reached every browser of the account; each browser
 * it reached (`reached`) is not sent it again, each it did not is, the next run, while the rule still holds. The Guard
 * from fills read (`paid`) and from the notes read before and not delivered yet to every browser (`guards`, an hour at
 * most: `expired` — those older); with no fills read this run, the rest are said all the same and the fills stay owed.
 * A venue not read this run says nothing: its positions and its rules stay as they were, and it is read first the next
 * minute.
 */
export function accountStep(read: Read, markets: Markets, now: number, monitor: boolean): Readonly<{ fired: readonly Fired[]; watch: AccountWatch; expired: number }> {
  const { watch } = read;
  const positions = positionsOf(read);
  const carried = carriedOf(read);
  const was = watch.reached ?? {};
  /** What a note still out reached so far, kept for the next run. */
  const reached: Record<string, readonly string[]> = {};
  const carry = (id: string) => {
    if (was[id]?.length) reached[id] = was[id]!;
  };
  const before = (watch.guards ?? []).filter((g) => !watch.told.includes(`guard:${g.oid}`));
  const waiting = before.filter((g) => now - g.at < FILLS_BACK_MS);
  const found = read.paid ? guardsOf(read.fills, read.paid.held, watch.told, now).filter((g) => !waiting.some((w) => w.oid === g.oid)) : [];
  const guards = [...waiting, ...found].slice(-GUARDS_KEEP);
  for (const g of guards) carry(`guard:${g.oid}`);
  const fired: Fired[] = guards.map(guardFired);
  const risk: Record<string, boolean> = {};
  const funding: Record<string, boolean> = {};
  for (const position of carried) {
    risk[keyOf(position)] = watch.risk[keyOf(position)] ?? true;
    funding[keyOf(position)] = watch.funding[keyOf(position)] ?? true;
    carry(`risk:${keyOf(position)}`);
    carry(`funding:${keyOf(position)}`);
  }
  for (const position of positions) {
    const key = keyOf(position);
    const market = markets.get(coinKey(position.coin));
    const mark = market?.mark ?? position.mark;
    const way = riskWay({ side: position.side, entry: position.entry, liquidation: position.liquidation, mark });
    const near = crossing(watch.risk[key] ?? true, way, RISK.warn, RISK.rearm);
    // Kept armed until the note reached every browser (`settled`); back under its line, a new crossing for all.
    risk[key] = near.fire ? true : near.armed;
    if (!under(way, RISK.rearm)) carry(`risk:${key}`);
    if (near.fire && mark !== null && position.liquidation !== null) {
      const input = { coin: position.coin, side: position.side, mark, liquidation: position.liquidation };
      fired.push({ tag: `liquidation:${position.coin}`, kind: 'liquidation', note: (lang) => liquidationNoteIn(lang, input), effect: { risk: key } });
    }
    // A market not read this run says nothing of funding: the rule stays as it was.
    if (!market) {
      funding[key] = watch.funding[key] ?? true;
      carry(`funding:${key}`);
      continue;
    }
    const cost = fundingCost(position.side, market.funding);
    const paying = crossing(watch.funding[key] ?? true, cost, FUNDING.high, FUNDING.rearm);
    funding[key] = paying.fire ? true : paying.armed;
    if (!under(cost, FUNDING.rearm)) carry(`funding:${key}`);
    if (paying.fire) {
      const input = { coin: position.coin, side: position.side, rate: market.funding };
      fired.push({ tag: `funding:${position.coin}`, kind: 'funding', note: (lang) => fundingNoteIn(lang, input), effect: { funding: key } });
    }
  }
  if (monitor) {
    for (const news of eventNotes(positions, watch.told, now)) {
      carry(news.tag);
      fired.push({ tag: news.tag, kind: 'event', note: (lang) => eventNotes(positions, watch.told, now, lang).find((n) => n.tag === news.tag) ?? news, effect: { told: news.tag } });
    }
  }
  const kept = [...heldOf(positions), ...carried];
  const dexes = [...new Set(kept.map((p) => dexOf(p.coin)).filter(Boolean))];
  const venues: Record<string, number> = {};
  for (const dex of dexes) {
    const at = read.states.has(dex) ? now : venueAt(watch, dex);
    if (at !== null) venues[dex] = at;
  }
  return {
    fired,
    expired: before.length - waiting.length,
    watch: {
      ...watch,
      readAt: now,
      sweptAt: read.swept ? now : watch.sweptAt,
      dexes,
      venues,
      positions: kept,
      risk,
      funding,
      // What the fills pass left owed, and what the look found shrunk on a venue read after it: the next run's.
      owed: read.late.size ? mergeOwed(read.owed, shrinkOf(watch, read.states, read.answered, read.late, now)) : read.owed,
      fillsCost: read.fillsCost ?? watch.fillsCost,
      // Answered: behind every account that waited longer, whatever its Guard's note does after.
      fillsAt: read.paid ? now : watch.fillsAt,
      guards,
      reached,
    },
  };
}

/**
 * What the watch keeps once the notes were sent, browser by browser: `delivered` — the tags each row's push service took
 * this run; `rows` — the account's browsers kept after the run. A rule whose note has now reached every one of them is
 * spent (told, disarmed); one that has not keeps the browsers it reached (`reached`) and goes again the next run to the
 * others only — a stranger's browser on the same public address taking the note never counts for the person's own that
 * did not. A Guard's note not reached by every browser stays as it was read (`guards`) — its fills are not read again,
 * so it never holds a place in the fills' queue that another account waits for.
 */
export function settled(before: AccountWatch, step: Readonly<{ fired: readonly Fired[]; watch: AccountWatch }>, delivered: ReadonlyMap<string, ReadonlySet<string>>, rows: readonly string[]): AccountWatch {
  const told: string[] = [];
  const risk = { ...step.watch.risk };
  const funding = { ...step.watch.funding };
  const kept = new Set(rows);
  // Only the browsers still kept: a row gone is owed nothing.
  const reached: Record<string, readonly string[]> = {};
  for (const [id, list] of Object.entries(step.watch.reached ?? {})) {
    const still = list.filter((r) => kept.has(r));
    if (still.length) reached[id] = still;
  }
  const spent = new Set<string>();
  for (const f of step.fired) {
    const id = reachOf(f.effect);
    const got = new Set(reached[id] ?? []);
    for (const r of rows) if (delivered.get(r)?.has(f.tag)) got.add(r);
    // A browser it did not reach yet: out still, to that browser only. An account with no browser left keeps it as it was.
    if (rows.length === 0 || rows.some((r) => !got.has(r))) {
      if (got.size) reached[id] = [...got];
      continue;
    }
    delete reached[id];
    spent.add(id);
    if ('told' in f.effect) told.push(f.effect.told);
    else if ('risk' in f.effect) risk[f.effect.risk] = false;
    else funding[f.effect.funding] = false;
  }
  const guards = (step.watch.guards ?? []).filter((g) => !spent.has(`guard:${g.oid}`));
  return { ...step.watch, risk, funding, told: toldOf(before.told, told), guards, reached };
}

/** A row's price alerts reached now: each note in its browser's language, and the alert it was. */
export function priceNotes(row: PushRow, markets: Markets): readonly Readonly<{ note: Note; alert: string }>[] {
  const out: { note: Note; alert: string }[] = [];
  for (const alert of row.prices) {
    const market = markets.get(coinKey(alert.coin));
    const price = market ? (market.mid ?? market.mark) : null;
    if (price === null || !priceReached(alert, price)) continue;
    out.push({ note: priceNoteIn(row.lang ?? 'en', { id: alert.id, coin: alert.coin, op: alert.op, level: alert.level, price }), alert: alert.id });
  }
  return out;
}

/**
 * Who stands behind the run's 400, 401 and 413 (`REFUSED`), as people: is it RXN's own request at fault, or those
 * subscriptions'? Only rows of an account vote — a row of prices only is anyone's to make, from as many networks as one
 * has. An account a push service took a message for this run (`took`) is one person who says RXN's request works, never
 * joined with another — so nobody's rows on other people's public addresses make them fewer. The accounts refused (none of
 * their rows took a message this run) are joined through the networks their refused rows came from (`by`): one network's
 * many accounts are one person, and so are accounts chained through networks. A refused row of an account that took a
 * message is that row's own end. `people` — everyone who voted; `refused` — by status, the people refused it.
 */
export function refusalOf(took: readonly PushRow[], refusedOf: ReadonlyMap<number, readonly PushRow[]>): Readonly<{ people: number; refused: ReadonlyMap<number, number> }> {
  const fine = new Set(took.flatMap((row) => (row.address ? [row.address] : [])));
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    // Shorten the way for the next time.
    for (let at = x; at !== root; ) {
      const next = parent.get(at)!;
      parent.set(at, root);
      at = next;
    }
    return root;
  };
  const join = (a: string, b: string) => {
    for (const x of [a, b]) if (!parent.has(x)) parent.set(x, x);
    const [ra, rb] = [find(a), find(b)];
    if (ra !== rb) parent.set(ra, rb);
  };
  const voters = (list: readonly PushRow[]) => list.filter((row): row is PushRow & { address: string } => row.address !== null && !fine.has(row.address));
  const accounts = new Set<string>();
  for (const list of refusedOf.values()) {
    for (const row of voters(list)) {
      const me = `account:${row.address}`;
      accounts.add(me);
      join(me, me);
      if (row.by) join(me, `net:${row.by}`);
    }
  }
  const refused = new Map([...refusedOf].map(([status, list]) => [status, new Set(voters(list).map((row) => find(`account:${row.address}`))).size]));
  return { people: fine.size + new Set([...accounts].map(find)).size, refused };
}

/** How long a push service keeps a note for a device that is off: a result or an alert a day, a warning six hours. */
const ttlOf = (note: Note): number => (note.kind === 'guard' || note.kind === 'price' ? 86_400 : 6 * 3_600);

/** The Guard and liquidation risk: what goes before anything else. */
const urgentOf = (note: Note): boolean => note.kind === 'guard' || note.kind === 'liquidation';

const fresh = (address: string): AccountWatch => ({ address, readAt: null, sweptAt: null, dexes: [], venues: {}, positions: [], risk: {}, funding: {}, told: [], owed: null });

/** Hyperliquid's «too many»: nothing more this run. */
const busy = (error: unknown) => (error as { status?: number } | null)?.status === 429;

/** `work` over every item, `at` of them at once, in their order. */
export async function eachAtOnce<T>(items: readonly T[], at: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(at, items.length) }, async () => {
      while (next < items.length) await work(items[next++]!);
    }),
  );
}

/** A promise, or a refusal once `ms` passed: a push service that never answers holds nobody. */
function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([promise, new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(`no answer in ${ms} ms`)), ms)))]).finally(() => clearTimeout(timer));
}

/** One message to send: its browser, its note, the price alert it says, whether it goes in the first pass, and its browser's place among its account's. */
type Job = { row: PushRow; note: Note; alert?: string; urgent: boolean; seat: number };

/** One run of the watch. */
export async function runPushWatch(deps: WatchDeps): Promise<WatchReport> {
  const clock = deps.now ?? Date.now;
  const send = deps.send ?? sendPush;
  const log = deps.log ?? (() => {});
  const budget = PUSH_LIMITS.weightPerMinute;
  const empty = { rows: 0, accounts: 0, held: 0, read: 0, heldWaiting: 0, firstWaiting: 0, roundsWaiting: 0, venuesWaiting: 0, fillsWaiting: 0, dropped: 0, waiting: 0, sweepsWaiting: 0, weight: 0, notes: 0, sent: 0, failed: 0, gone: 0, deferred: 0, behind: null };
  const token = await deps.store.lock(LOCK_MS);
  if (!token) return { ran: false, why: 'another run holds the lock', ...empty };
  /** What the run spent: every ceiling is measured against it, and none passes `budget`. */
  let weight = 0;
  let stopped = false;
  /** Weight for a read, before it is made: within push's own `ceiling`, and counted in the shared budget — forced for push's own reads. */
  const take = async (cost: number, ceiling: number, force: boolean): Promise<boolean> => {
    if (stopped || weight + cost > ceiling) return false;
    // Taken before the shared budget answers: reads made at once never pass a ceiling between them.
    weight += cost;
    if (deps.shared) {
      const taken = await deps.shared.take(cost, force).catch(() => force);
      if (!taken) {
        weight -= cost;
        return false;
      }
    }
    return true;
  };
  /** Weight a read already cost (what a fills answer brought): counted, here and in the shared budget. */
  const spend = async (cost: number) => {
    if (cost <= 0) return;
    weight += cost;
    await deps.shared?.take(cost, true).catch(() => true);
  };
  const reading = async (body: InfoBody): Promise<unknown> => {
    try {
      return await deps.info(body);
    } catch (error) {
      if (busy(error)) stopped = true;
      throw error;
    }
  };
  /** Each dex's positions, or null when any dex did not answer: a dex not read would look like its positions closed. */
  const readDexes = async (address: string, dexes: readonly string[]): Promise<Map<string, readonly Position[]> | null> => {
    try {
      const states = await Promise.all(dexes.map((dex) => reading({ type: 'clearinghouseState', user: address as `0x${string}`, ...(dex ? { dex } : {}) }).then(parseDexState)));
      if (states.some((s) => s === null)) return null;
      return new Map(dexes.map((dex, i) => [dex, states[i]!.positions]));
    } catch (error) {
      log('read-failed', { message: error instanceof Error ? error.message : 'unknown' });
      return null;
    }
  };
  try {
    const now = clock();
    const rows = await deps.store.rows();
    if (rows.length === 0) {
      await deps.store.set(LOAD_KEY, JSON.stringify({ at: now, held: 0, heldWaiting: 0, roundsWaiting: 0, venuesWaiting: 0 } satisfies Load), LOAD_TTL_MS);
      return { ran: true, ...empty };
    }
    const addresses = [...new Set(rows.flatMap((r) => (r.address ? [r.address] : [])))];
    const kept = await deps.store.accounts(addresses);
    const watches = addresses.map((a, i) => kept[i] ?? fresh(a));
    const due = (w: AccountWatch, everyMin: number) => w.readAt === null || now - w.readAt >= everyMin * MINUTE - SLACK_MS;
    const oldest = (a: AccountWatch, b: AccountWatch) => (a.readAt ?? 0) - (b.readAt ?? 0);
    // An account that still owes fills, or a Guard's note, is read every minute too, whatever it holds now.
    const stepOne = (w: AccountWatch) => w.positions.length > 0 || Boolean(w.owed) || (w.guards?.length ?? 0) > 0;
    const held = watches.filter(stepOne).sort(oldest);
    const first = watches.filter((w) => w.readAt === null && !stepOne(w));
    const idle = watches.filter((w) => w.readAt !== null && !stepOne(w)).sort(oldest);
    const reads = new Map<string, Read>();
    /** Owed fills dropped unread this run: an hour since they were first owed. */
    let dropped = 0;
    const keep = (watch: AccountWatch, states: Map<string, readonly Position[]>, answeredAt: number) => {
      const answered = new Map([...states.keys()].map((dex) => [dex, answeredAt]));
      if (watch.owed && watch.owed.from < now - FILLS_BACK_MS) dropped += 1;
      reads.set(watch.address, { watch, states, answered, late: new Set(), swept: false, owed: owedAfter(watch, states, answered, now), paid: null, fills: [] });
    };

    // The venues a look goes over, as last listed (null — not listed yet): with none, no look is due and its reserve is free.
    let listed: readonly string[] | null = null;
    try {
      const raw = await deps.store.get('dexes');
      listed = raw ? (JSON.parse(raw) as string[]) : null;
    } catch {
      listed = null;
    }
    const lookDue = (w: AccountWatch) => w.sweptAt === null || now - w.sweptAt >= PUSH_LIMITS.sweepEveryMin * MINUTE - SLACK_MS;
    const looksDue = !(listed && listed.length === 0) && [...held, ...first, ...idle.filter((w) => due(w, PUSH_LIMITS.idleEveryMin))].some(lookDue);
    const forSweeps = looksDue ? PUSH_LIMITS.sweepReserve : 0;

    /*
     * 1. Every account's own perps — those with a position every minute, the least recently read first, then every
     * account never read, then those with no position every few minutes — and then the HIP-3 venues they hold, in
     * rounds: each account one venue a pass. The first pass always fits, every account's share of the minute
     * (`limits.ts`); the next ones take what is left. All before any fills, so a heavy answer of fills never costs anyone's
     * read, and an address holding on every venue never costs anyone's own perps or venue. Their weight is `HELD_WEIGHT`
     * and whatever of the markets' reserve the markets known to be wanted, and of the looks' reserve the looks not due,
     * leave.
     */
    const wantedKnown = new Set<string>(['', ...held.flatMap((w) => w.dexes), ...rows.flatMap((r) => r.prices.map((p) => dexOf(p.coin)))]);
    const marketsNeed = MARKETS_READ * Math.min(wantedKnown.size, Math.floor(PUSH_LIMITS.marketsReserve / MARKETS_READ));
    const heldCeiling = Math.max(HELD_WEIGHT, budget - forSweeps - PUSH_LIMITS.fillsReserve - marketsNeed);
    /** One account's own perps from step 1's weight: false — not read (no weight, or Hyperliquid's «too many»). */
    const readOwn = async (watch: AccountWatch): Promise<boolean> => {
      if (!(await take(PUSH_LIMITS.accountRead, heldCeiling, true))) return false;
      const states = await readDexes(watch.address, ['']);
      if (states) keep(watch, states, clock());
      return Boolean(states) || !stopped;
    };
    let heldWaiting = 0;
    await eachAtOnce(
      held.filter((w) => due(w, PUSH_LIMITS.heldEveryMin)),
      READS_AT_ONCE,
      async (watch) => {
        if (!(await readOwn(watch))) heldWaiting += 1;
      },
    );
    let firstWaiting = 0;
    await eachAtOnce(first, READS_AT_ONCE, async (watch) => {
      if (!(await readOwn(watch))) firstWaiting += 1;
    });
    // An account with no position has its share too: read every few minutes, whatever the REST spent.
    let idleWaiting = 0;
    await eachAtOnce(
      idle.filter((w) => due(w, PUSH_LIMITS.idleEveryMin)),
      READS_AT_ONCE,
      async (watch) => {
        if (!(await readOwn(watch))) idleWaiting += 1;
      },
    );
    /*
     * The HIP-3 venues: each account one a round, its venue read longest ago first; within a round, the account whose
     * last venue read is the oldest first — a share per account, not per venue, so thirteen venues of one address take
     * no more of a round than a person's one.
     */
    const turns: { read: Read; dex: string; round: number; last: number; account: number }[] = [];
    for (const read of reads.values()) {
      const venues = read.watch.dexes.map((dex) => ({ dex, last: venueAt(read.watch, dex) ?? 0 })).sort((a, b) => a.last - b.last);
      const account = Math.max(0, ...venues.map((v) => v.last));
      venues.forEach((v, round) => turns.push({ read, dex: v.dex, round, last: v.last, account }));
    }
    turns.sort((a, b) => a.round - b.round || a.account - b.account || a.last - b.last);
    const unread = new Set(turns);
    const readVenues = (ceiling: number) =>
      eachAtOnce([...unread], READS_AT_ONCE, async (turn) => {
        if (!(await take(PUSH_LIMITS.accountRead, ceiling, true))) return;
        unread.delete(turn);
        const states = await readDexes(turn.read.watch.address, [turn.dex]);
        if (states) {
          turn.read.states.set(turn.dex, states.get(turn.dex)!);
          turn.read.answered.set(turn.dex, clock());
        } else if (stopped) unread.add(turn);
      });
    await readVenues(heldCeiling);
    // What shrank, now that every venue step 1 could read is read.
    for (const read of reads.values()) read.owed = owedAfter(read.watch, read.states, read.answered, now);

    /*
     * 2. The fills where a position shrank — a pass of their own, each read only while its heaviest answer still fits
     * (`fits`), so no run passes its weight: the fills' reserve, two answers at their heaviest, and what step 1 left
     * beyond what the HIP-3 venues still waiting need — the markets' and the looks' reserves where unwanted. One queue:
     * the account that has waited longest for an answer first — since its fills were first owed, or since its last
     * answer when that came later — so an account answered goes behind every account that waited longer, whatever its
     * lane, and whether or not the Guard it brought reaches anyone (`settled`): a heavy address, a newcomer, a stranger
     * whose browser takes no note and a person each wait their turn, and nobody's turn passes `GUARD_MINUTES`.
     */
    const fillsLimit = budget - marketsNeed - forSweeps;
    // The venues still waiting keep what step 1 left beyond the fills' own reserve: the fills never take their room.
    const venuesKeep = Math.max(0, Math.min(PUSH_LIMITS.accountRead * unread.size, fillsLimit - weight - PUSH_LIMITS.fillsReserve));
    const fits = () => !stopped && weight + PUSH_LIMITS.fillsMost + venuesKeep <= fillsLimit;
    const waitedFrom = (r: Read) => Math.max(r.owed!.from, r.watch.fillsAt ?? -Infinity);
    // Among accounts that waited as long: the one answered longest ago (or never), then a light one, a new one, a heavy one.
    const answeredAt = (r: Read) => r.watch.fillsAt ?? -Infinity;
    const weighs = (r: Read) => (r.watch.fillsCost === undefined ? 1 : r.watch.fillsCost <= FILLS_LIGHT ? 0 : 2);
    const owing = [...reads.values()].filter((r) => r.owed !== null).sort((a, b) => waitedFrom(a) - waitedFrom(b) || answeredAt(a) - answeredAt(b) || weighs(a) - weighs(b));
    const readFills = async (read: Read): Promise<void> => {
      const owed = read.owed!;
      const body: InfoBody = { type: 'userFillsByTime', user: read.watch.address as `0x${string}`, startTime: owed.from - FILLS_SKEW_MS, endTime: owed.to + FILLS_SKEW_MS, aggregateByTime: true };
      // The request's own weight goes as it is asked; what the answer brings, once it came.
      await spend(FILLS_READ);
      let answer: unknown;
      try {
        answer = await reading(body);
      } catch (error) {
        log('read-failed', { message: error instanceof Error ? error.message : 'unknown' });
        return;
      }
      const cost = FILLS_READ + answerWeight(body, answer);
      await spend(cost - FILLS_READ);
      read.fills = parseFills(answer) ?? [];
      read.fillsCost = cost;
      read.paid = owed;
      // A full answer may have left fills out: the rest are owed from its last.
      const times = Array.isArray(answer) && answer.length >= FILLS_PAGE ? answer.map((f) => Number((f as { time?: unknown } | null)?.time)).filter(Number.isFinite) : [];
      const rest = times.length ? Math.max(...times) + 1 + FILLS_SKEW_MS : null;
      read.owed = rest !== null && rest > owed.from ? { ...owed, from: rest } : null;
    };
    for (const read of owing) {
      if (!fits()) break;
      await readFills(read);
    }
    const fillsWaiting = owing.filter((r) => r.paid === null).length;
    if (dropped > 0) log('fills-dropped', { accounts: dropped, afterMinutes: FILLS_BACK_MS / MINUTE });

    /* 3. The venues step 1 had no room for, from what the fills left: read before the markets, said this run, what shrank there owed to the next. */
    if (unread.size) {
      const before = new Set(unread);
      await readVenues(fillsLimit);
      for (const turn of before) if (!unread.has(turn) && turn.read.states.has(turn.dex)) turn.read.late.add(turn.dex);
    }
    const venuesWaiting = unread.size;

    /* 4. The markets of the positions read and of the price alerts, the least recently read first. */
    const wanted = new Set<string>([...[...reads.values()].flatMap((r) => positionsOf(r).map((p) => dexOf(p.coin))), ...rows.flatMap((r) => r.prices.map((p) => dexOf(p.coin)))]);
    let lastRead: Record<string, number> = {};
    try {
      lastRead = JSON.parse((await deps.store.get('markets-read')) ?? '{}') as Record<string, number>;
    } catch {
      // A value not read: every market as never read, Hyperliquid's own first.
    }
    const markets = new Map<string, MarketCtx>();
    for (const dex of [...wanted].sort((a, b) => (lastRead[a] ?? 0) - (lastRead[b] ?? 0))) {
      if (!(await take(MARKETS_READ, budget - forSweeps, true))) break;
      try {
        const parsed = parseMarkets(await reading({ type: 'metaAndAssetCtxs', ...(dex ? { dex } : {}) }));
        for (const [k, v] of parsed ?? []) markets.set(k, v);
        lastRead[dex] = now;
      } catch (error) {
        log('read-failed', { message: error instanceof Error ? error.message : 'unknown' });
        if (stopped) break;
      }
    }
    if (wanted.size) await deps.store.set('markets-read', JSON.stringify(lastRead), DEXES_EVERY_MS);

    /* 5. Every venue, for a new HIP-3 position: an account never looked over first, then the least recently — push's own, from the sweeps' reserve and what is left. */
    let sweepsWaiting = 0;
    let dexes: readonly string[] | null = listed;
    const allDexes = async (): Promise<readonly string[]> => {
      if (dexes) return dexes;
      if (!(await take(MARKETS_READ, budget, true))) return [];
      try {
        const found = parseDexes(await reading({ type: 'perpDexs' })) ?? [];
        dexes = found.length > SWEEP_DEXES ? [] : found;
        listed = dexes;
        await deps.store.set('dexes', JSON.stringify(dexes), DEXES_EVERY_MS);
      } catch (error) {
        log('read-failed', { message: error instanceof Error ? error.message : 'unknown' });
        dexes = [];
      }
      return dexes;
    };
    const sweepDue = [...reads.values()].filter((r) => lookDue(r.watch)).sort((a, b) => (a.watch.sweptAt ?? -1) - (b.watch.sweptAt ?? -1));
    for (const read of sweepDue) {
      if (stopped) break;
      const venues = await allDexes();
      const missing = venues.filter((dex) => !read.states.has(dex));
      if (missing.length === 0) {
        read.swept = venues.length > 0;
        continue;
      }
      if (!(await take(PUSH_LIMITS.accountRead * missing.length, budget, true))) {
        sweepsWaiting += 1;
        continue;
      }
      const found = await readDexes(read.watch.address, missing);
      if (!found) continue;
      const at = clock();
      for (const [dex, positions] of found) {
        read.states.set(dex, positions);
        read.answered.set(dex, at);
        read.late.add(dex);
      }
      read.swept = true;
    }

    /* 6. The rules: each account once; its notes to each of its browsers, in each one's language; each browser's price alerts. */
    const steps = new Map<string, ReturnType<typeof accountStep>>();
    for (const [address, read] of reads) steps.set(address, accountStep(read, markets, now, deps.monitor));
    // Guard's notes that reached nobody within the hour: dropped, never said an hour late.
    const guardsDropped = [...steps.values()].filter((step) => step.expired > 0).length;
    if (guardsDropped > 0) log('guard-dropped', { accounts: guardsDropped, afterMinutes: FILLS_BACK_MS / MINUTE });
    const jobs: Job[] = [];
    const seats = new Map<string, number>();
    /** Row id → the tags of notes its browser does not take (the notifications screen): counted as had, so none waits on it. */
    const declined = new Map<string, Set<string>>();
    let notes = 0;
    let deferred = 0;
    for (const row of rows) {
      const lang = row.lang ?? 'en';
      const seat = row.address ? (seats.get(row.address) ?? 0) : 0;
      if (row.address) seats.set(row.address, seat + 1);
      // Its account's notes it has not had yet: each browser its own, whatever another browser of the address took.
      const step = row.address ? steps.get(row.address) : undefined;
      const owed = step ? step.fired.filter((f) => !(step.watch.reached?.[reachOf(f.effect)] ?? []).includes(row.id)) : [];
      const fired = owed.filter((f) => takes(row, f.kind));
      for (const f of owed) if (!takes(row, f.kind)) declined.set(row.id, (declined.get(row.id) ?? new Set<string>()).add(f.tag));
      const list: { note: Note; alert?: string }[] = [...fired.map((f) => ({ note: f.note(lang) })), ...(takes(row, 'price') ? priceNotes(row, markets) : [])];
      notes += list.length;
      let prices = 0;
      for (const { note, alert } of list) {
        if (alert && prices >= PUSH_LIMITS.pricesPerRun) {
          deferred += 1;
          continue;
        }
        if (alert) prices += 1;
        jobs.push({ row, note, alert, urgent: urgentOf(note), seat });
      }
    }
    /** Row id → the tags its push service took this run: a note counts as said browser by browser (`settled`). */
    const delivered = new Map<string, Set<string>>(declined);
    const saidOf = new Map<string, string[]>();
    const dead = new Set<string>();
    const stalled = new Set<string>();
    let sent = 0;
    let failed = 0;
    let gone = 0;
    let late = 0;
    /** The rows a push service took a message for this run, and those each of 400, 401, 413 came for: removed only if not most (`refusalOf`). */
    const took = new Map<string, PushRow>();
    const refusedOf = new Map<number, PushRow[]>();
    const timeoutMs = deps.sendTimeoutMs ?? PUSH_LIMITS.sendTimeoutMs;
    const deadline = Math.max(now + SEND_UNTIL_MS, clock() + SEND_LEAST_MS);
    /** One message: true — delivered, go on with the browser's next; false — its browser gets no more this run. */
    const sendOne = async ({ row, note, alert }: Job): Promise<boolean> => {
      if (clock() > deadline) {
        late += 1;
        return false;
      }
      const silent = deps.monitor && silentNow(QUIET_KIND[note.kind], quietFor(row.zone), now);
      let result: PushResult | null = null;
      try {
        result = await within(send(row.subscription, pushPayload(note, { silent }), deps.vapid, { urgency: note.urgent ? 'high' : 'normal', topic: note.tag, ttl: ttlOf(note), timeoutMs }), timeoutMs + 250);
      } catch (error) {
        log('send-failed', { message: error instanceof Error ? error.message : 'unknown' });
      }
      if (result?.gone) {
        dead.add(row.id);
        gone += 1;
        await deps.store.remove(row.subscription.endpoint);
        return false;
      }
      if (!result?.ok) {
        failed += 1;
        stalled.add(row.id);
        // The request's fault or the subscription's: told once every answer of the run is in.
        if (result && REFUSED.has(result.status)) refusedOf.set(result.status, [...(refusedOf.get(result.status) ?? []), row]);
        return false;
      }
      sent += 1;
      took.set(row.id, row);
      if (alert) saidOf.set(row.id, [...(saidOf.get(row.id) ?? []), alert]);
      else if (row.address) {
        const got = delivered.get(row.id) ?? new Set<string>();
        got.add(note.tag);
        delivered.set(row.id, got);
      }
      return true;
    };
    /*
     * Two passes — the Guard and liquidation of every browser, then the rest — each browser's notes one after another
     * (never two of its messages at once), `sendAtOnce` browsers at a time, each account's first browser first. A browser
     * whose push service failed, or refused it for good, gets no more this run: nobody's broken browsers hold anyone.
     */
    for (const urgent of [true, false]) {
      const byRow = new Map<string, Job[]>();
      for (const job of jobs) if (job.urgent === urgent) byRow.set(job.row.id, [...(byRow.get(job.row.id) ?? []), job]);
      const queue = [...byRow.values()].sort((a, b) => a[0]!.seat - b[0]!.seat);
      await eachAtOnce(queue, PUSH_LIMITS.sendAtOnce, async (list) => {
        for (let i = 0; i < list.length; i++) {
          const { row } = list[i]!;
          if (dead.has(row.id)) return;
          if (stalled.has(row.id)) {
            deferred += list.length - i;
            return;
          }
          if (!(await sendOne(list[i]!))) {
            // Not tried (the run's time is up) or tried and failed: the rest of its notes wait for the next minute.
            if (!dead.has(row.id)) deferred += list.length - i - (stalled.has(row.id) ? 1 : 0);
            return;
          }
        }
      });
    }
    /*
     * 400, 401, 413 — about the request: from most of the people with an account the run reached, maybe RXN's own fault
     * (a broken request, a signature no push service verifies, a message too large), and no row goes for it; from a few,
     * those subscriptions' own end. People with an account, not rows (`refusalOf`): rows of prices only do not vote, an
     * account that took a message is one person who says the request works, and one network's refused accounts count
     * once — so nobody's rows, however many and from however many networks, make RXN look at fault while the people
     * reached took their notes. A row that took a message this run is never removed for a refusal of the same run.
     */
    const ours: { status: number; people: number; of: number }[] = [];
    const vote = refusalOf([...took.values()], refusedOf);
    for (const [status, list] of refusedOf) {
      const refused = vote.refused.get(status) ?? 0;
      if (refused * 2 > vote.people) {
        ours.push({ status, people: refused, of: vote.people });
        log('push-refused', { status, rows: list.length, took: took.size, people: refused, of: vote.people });
        continue;
      }
      for (const row of list) {
        if (dead.has(row.id) || took.has(row.id)) continue;
        dead.add(row.id);
        gone += 1;
        await deps.store.remove(row.subscription.endpoint);
      }
    }
    await eachAtOnce([...saidOf].filter(([id]) => !dead.has(id)), PUSH_LIMITS.sendAtOnce, ([id, alerts]) => deps.store.said(id, alerts, now));
    // Each account's notes, browser by browser: every browser of it kept after the run, and what each one's push service took.
    const staying = rows.filter((row) => !dead.has(row.id));
    for (const [address, step] of steps) await deps.store.putAccount(settled(reads.get(address)!.watch, step, delivered, staying.filter((row) => row.address === address).map((row) => row.id)));

    /* 7. What the run could do: `/api/push` measures room by it, the admin shows it. A row whose account holds a position lives on. */
    const after = watches.map((w) => (reads.has(w.address) ? steps.get(w.address)!.watch : w));
    const nowHeld = after.filter((w) => w.positions.length > 0);
    const holding = new Set(nowHeld.filter((w) => reads.has(w.address)).map((w) => w.address));
    const renew = rows.filter((r) => r.address && holding.has(r.address) && !dead.has(r.id) && holdOf(r, now) !== null).map((r) => r.id);
    if (renew.length) await deps.store.hold(renew, now);
    // An account of step 1 not read — one with a position, or a new one never read — and no new account until it is.
    const stepOneWaiting = heldWaiting + firstWaiting;
    // An account holding a HIP-3 position none of whose venues was read this minute: its share not given.
    const roundsWaiting = [...reads.values()].filter((r) => r.watch.dexes.length > 0 && !r.watch.dexes.some((dex) => r.states.has(dex))).length;
    await deps.store.set(LOAD_KEY, JSON.stringify({ at: now, held: nowHeld.length, heldWaiting: stepOneWaiting, roundsWaiting, venuesWaiting } satisfies Load), LOAD_TTL_MS);
    // Every reason at once: one never hides another. Hyperliquid's «too many» says why step 1 stopped, so it stands alone for it.
    const limited = stopped && stepOneWaiting + roundsWaiting > 0 ? { accounts: stepOneWaiting, hip3: roundsWaiting } : null;
    const reasons: PushBehind = {
      limited,
      heldWaiting: limited ? 0 : heldWaiting,
      firstWaiting: limited ? 0 : firstWaiting,
      roundsWaiting: limited ? 0 : roundsWaiting,
      full: addresses.length >= PUSH_LIMITS.accounts ? { accounts: addresses.length, of: PUSH_LIMITS.accounts } : null,
      venuesWaiting,
      fillsWaiting,
      guardMinutes: GUARD_MINUTES,
      dropped,
      guardsDropped,
      refused: ours,
      late,
    };
    const said = reasons.limited || reasons.full || reasons.refused.length || [reasons.heldWaiting, reasons.firstWaiting, reasons.roundsWaiting, venuesWaiting, fillsWaiting, dropped, guardsDropped, late].some((n) => n > 0);
    const behind = said ? reasons : null;
    const report = { ran: true, rows: rows.length, accounts: addresses.length, held: nowHeld.length, read: reads.size, heldWaiting, firstWaiting, roundsWaiting, venuesWaiting, fillsWaiting, dropped, waiting: stepOneWaiting + idleWaiting, sweepsWaiting, weight, notes, sent, failed, gone, deferred, behind };
    const counts = { rows: rows.length, accounts: addresses.length, held: nowHeld.length, read: reads.size, weight, sent, failed, gone, deferred };
    const run: PushRun = { at: now, ok: true, counts, behind };
    await deps.store.set('run', JSON.stringify(run), ROW_TTL_MS);
    return report;
  } finally {
    await deps.store.unlock(token);
  }
}
