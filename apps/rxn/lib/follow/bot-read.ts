/**
 * The bots' pages read on the server: each bot's account from Hyperliquid's public info — every fill from the account's
 * first, the funding of every market from then on, the marks now, the positions its account holds and the leverage it
 * holds on the bot's market, its grid's orders resting there now, its market's candles over the record — and its record
 * counted by the engine (`record.ts`); the shelf of top bots from those records (`engine/bot-record.ts` `shelfOf`).
 * Nothing signed, no key, no wallet.
 *
 * - **Read once, then only what is new** (`bot-history.ts`): the history is read page by page the first time, kept, and
 *   from then on only from its last row — within the bots' share of the venue's weight, shared by every instance; a
 *   history not read to now yet is said so (`READING`), and one the venue no longer keeps whole is never shown (`FILLS`).
 * - **Whole or said**: candles that do not reach the record's ends are a gap the record carries; a record with a gap is
 *   never on the shelf. The account's state or orders not read, or a page of history that failed, is no record at all:
 *   the page then says it could not be read, never a zero.
 * - **Read once a minute, for every instance** (`RecordStore`): each bot's record is read at most once a minute and
 *   kept — in this server's memory and, with the project's Redis, for every instance — so a page asked anywhere within
 *   the minute costs the venue nothing. When the weight left does not hold a new read, or the venue does not answer, the
 *   last record of the last `RECORD_STALE_MS` stands in, said with when it was read (`readAt`); a bot never read yet is
 *   said to be still read (`READING`), never «could not be read» for want of weight. The shelf reads the bots read
 *   longest ago first. A market's marks are shared by every bot on it. A record is kept under its listing as listed
 *   (`listingMark`): a listing changed — its keys, its rule, its start — is a new record, never the old one standing in.
 * - **Spot on the account** (`record.ts`): a spot fill is another market of the account; the spot pairs and their marks
 *   are read only for an account that has one, so a fee taken in the coin bought is counted in dollars at its fill's
 *   price, and what it holds there is priced.
 * - **This machine's look**: with `RXN_FOLLOW_STORE=fixtures`, off any deployment, the made-up bots' answers stand in
 *   for the venue's (`bot-fixtures.ts`).
 *
 * Server only. Relative imports only: `node --test` imports the pure parts of this module directly.
 */

import { curvePoints, shelfOf, type BotRecord, type ReadGap } from '../../engine/bot-record.ts';
import { canonicalJson } from '../../engine/canonical-json.ts';
import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { advanceCandles, advanceFills, advanceFunding, emptyHistory, unlimited, weightOf, type Budget, type HistoryStore } from './bot-history.ts';
import { fixtureInfo, fixtureStatus } from './bot-fixtures.ts';
import { botListingsOf, fixturesOn, type BotListing, type BotNetwork } from './bots.ts';
import { pageStatus, type AuthorWord, type PageStatus, type Recover } from './consent.ts';
import { heldOf, isSpot, markOf, marksOf, recordOf, type BotRead } from './record.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** One ask of Hyperliquid's info API: JSON, or a throw. */
export type Ask = (body: unknown) => Promise<unknown>;

/** A read shared for a while by everyone who asks meanwhile (`lib/markets/read.ts` `keep`). */
export type KeepRead = <T>(key: string, ms: number, read: () => Promise<T>) => Promise<T>;

/** The candles a record is drawn on: the finest of these whose count over the record stays under the venue's 5 000. */
export const CANDLES = [
  { interval: '15m', ms: 15 * 60_000 },
  { interval: '1h', ms: 3_600_000 },
  { interval: '4h', ms: 4 * 3_600_000 },
  { interval: '1d', ms: 86_400_000 },
] as const;
export const CANDLES_MAX = 4_900;
/** How long one bot's read is kept for everyone, and a market's marks for every bot on it. */
export const READ_KEEP_MS = 60_000;
export const MARKS_KEEP_MS = 30_000;
/** How old the last record may be to stand in for one the weight or the venue did not give now; how long Redis keeps it. */
export const RECORD_STALE_MS = 60 * 60_000;
export const RECORD_TTL_S = 24 * 60 * 60;
/** Points of a shelf card's curve. */
export const CARD_POINTS = 32;

/** The candle size a record from `from` to `to` is read in: the finest whose count stays under the venue's limit. */
export const candleOf = (from: number, to: number): (typeof CANDLES)[number] => CANDLES.find((c) => (to - from) / c.ms <= CANDLES_MAX) ?? CANDLES[CANDLES.length - 1]!;

/**
 * Whether candles reach a record's ends: the first opens no later than its start (or its candle), the last runs to its
 * end, none missing longer than two candles between. Rows as `candleSnapshot` answers them.
 */
export function candlesCover(rows: unknown, from: number, to: number, ms: number): boolean {
  if (!Array.isArray(rows) || rows.length === 0) return false;
  const times = rows.map((r) => Number((r as { t?: unknown } | null)?.t)).filter(Number.isFinite).sort((a, b) => a - b);
  if (times.length === 0 || times[0]! > from + ms || times[times.length - 1]! + 2 * ms < to) return false;
  for (let i = 1; i < times.length; i += 1) if (times[i]! - times[i - 1]! > 2 * ms) return false;
  return true;
}

/** The dex a market is listed under: `xyz` for `xyz:TSLA`; none for Hyperliquid's own perps. */
const dexOf = (coin: string): string | null => (coin.includes(':') ? coin.slice(0, coin.indexOf(':')) : null);

/** How one read reaches the venue: the history kept between reads, the weight it may spend, the reads it shares. */
export type ReadOptions = Readonly<{
  network?: string;
  /** Where the account's history is kept between reads; none — read whole each time. */
  history?: HistoryStore | null;
  budget?: Budget;
  shared?: KeepRead;
}>;

/* One read of an account's history at a time: a second waits for the first and reads on from it. */
const reading = new Map<string, Promise<unknown>>();
async function oneAtATime<T>(key: string, run: () => Promise<T>): Promise<T> {
  const before = reading.get(key) ?? Promise.resolve();
  const mine = before.catch(() => undefined).then(run);
  reading.set(key, mine);
  try {
    return await mine;
  } finally {
    if (reading.get(key) === mine) reading.delete(key);
  }
}

/**
 * What one bot's account answers now — or null when its state, its orders or a page of its history could not be read.
 * When the weight left does not hold even its state, a read that says only that it is still read (`READING`). Every
 * other answer not read is the record's to say: the marks, the leverage, the candles, the history not read to now yet.
 */
export async function readBot(listing: BotListing, ask: Ask, now: number, opts: ReadOptions = {}): Promise<BotRead | null> {
  const network = opts.network ?? listing.network;
  const budget = opts.budget ?? unlimited;
  const shared: KeepRead = opts.shared ?? ((_key, _ms, read) => read());
  const user = listing.account;
  try {
    return await oneAtATime(`${network}:${user}`, async () => {
      const dex = dexOf(listing.coin);
      const onDex = (d: string | null) => (d ? { dex: d } : {});
      /* The account now: its positions and its orders — no record without them. */
      if (!(await budget.take(weightOf('clearinghouseState') + weightOf('frontendOpenOrders')))) return { fills: [], funding: [], mark: null, gaps: ['READING'] } satisfies BotRead;
      const [state, orders] = await Promise.all([ask({ type: 'clearinghouseState', user, ...onDex(dex) }).catch(() => null), ask({ type: 'frontendOpenOrders', user, ...onDex(dex) }).catch(() => null)]);
      if (state === null || orders === null) return null;
      /* The marks of a dex, or of spot, shared by every bot on it for a while. */
      const sharedRead = (key: string, type: string, body: Record<string, unknown>) =>
        shared(`${key}:${network}`, MARKS_KEEP_MS, async () => {
          if (!(await budget.take(weightOf(type)))) throw new Error('no weight left');
          const answer = await ask({ type, ...body });
          if (!Array.isArray(answer)) throw new Error('not read');
          return answer;
        }).catch(() => null);
      const marksOfDex = (d: string | null) => sharedRead(`arena-marks:${d ?? ''}`, 'metaAndAssetCtxs', onDex(d));
      const [ctx, active] = await Promise.all([
        marksOfDex(dex),
        heldOf(state, listing.coin) === 0 && (await budget.take(weightOf('activeAssetData'))) ? ask({ type: 'activeAssetData', user, coin: listing.coin }).catch(() => null) : Promise.resolve(null),
      ]);
      /* Its history: from where the last read stopped. */
      const h = (opts.history ? await opts.history.load(network, user).catch(() => null) : null) ?? emptyHistory();
      const fillsNow = await advanceFills(h, user, ask, budget);
      const fundingNow = fillsNow ? await advanceFunding(h, user, ask, budget) : false;
      const first = h.fills.rows.reduce((m, r) => Math.min(m, Number(r.time)), Number.POSITIVE_INFINITY);
      const from = Math.min(listing.since, first);
      /* What its fills hold on other dexes: their marks and the account there, to price and check them. */
      const held = new Map<string, number>();
      let spot = false;
      for (const r of h.fills.rows) {
        const coin = String(r.coin);
        const size = Number(r.sz);
        if (isSpot(coin)) spot = true;
        if (coin === listing.coin || !Number.isFinite(size)) continue;
        held.set(coin, (held.get(coin) ?? 0) + (r.side === 'B' ? size : -size));
      }
      const otherDexes = [...new Set([...held].filter(([coin, size]) => Math.abs(size) > 1e-9 && !isSpot(coin) && dexOf(coin) !== dex).map(([coin]) => dexOf(coin)))];
      const [others, spotRead] = await Promise.all([
        Promise.all(
          otherDexes.map(async (d) => {
            const [marks, there] = await Promise.all([marksOfDex(d), (await budget.take(weightOf('clearinghouseState'))) ? ask({ type: 'clearinghouseState', user, ...onDex(d) }).catch(() => null) : null]);
            return { marks: marksOf(marks), state: there };
          }),
        ),
        /* Spot on the account: its pairs, to price a fee taken in the coin bought, and their marks. */
        spot ? sharedRead('arena-spot', 'spotMetaAndAssetCtxs', {}) : Promise.resolve(null),
      ]);
      /* Candles only for a history read to now: until then the weight goes to the history — and an ask the weight left
         does not hold waits for the next read, said as still reading. */
      const candle = candleOf(from, now);
      const read = fillsNow && fundingNow ? await advanceCandles(h, listing.coin, candle.interval, candle.ms, from, now, ask, budget) : 'later';
      const whole = read !== 'later';
      const candles = whole ? read : null;
      if (opts.history) await opts.history.save(network, user, h).catch(() => undefined);
      const gaps: ReadGap[] = [];
      if (!whole) gaps.push('READING');
      if (h.origin === 'cut') gaps.push('FILLS');
      if (h.fundingCut) gaps.push('FUNDING');
      if (whole && !candlesCover(candles, from, now, candle.ms)) gaps.push('PRICES');
      const marks = Object.assign({}, marksOf(ctx), ...others.map((o) => o.marks)) as Record<string, number>;
      return {
        fills: h.fills.rows,
        funding: h.funding.rows,
        mark: markOf(ctx, listing.coin),
        marks,
        state,
        states: others.map((o) => o.state).filter((x) => x !== null),
        active,
        orders,
        ...(spot ? { spot: spotRead } : {}),
        /* Not asked while the history is read: no gap of prices beside the one that says so. */
        candles: whole ? candles : [],
        gaps,
      } satisfies BotRead;
    });
  } catch {
    return null;
  }
}

/** One bot's record now, or null — its account could not be read. */
export async function readRecord(listing: BotListing, ask: Ask, now: number, opts: ReadOptions = {}): Promise<BotRecord | null> {
  const read = await readBot(listing, ask, now, opts);
  return read ? recordOf(listing, read, now) : null;
}

/** What a shelf card says of a bot: its market, rule, author, and the record's figures with a short curve. */
export type ShelfCard = Readonly<{
  id: string;
  coin: string;
  side: 'long' | 'short';
  leverage: number;
  author: string | null;
  netShare: number;
  dropShare: number;
  fills: number;
  /** The orders behind its fills: the page's «Trades». */
  trades: number;
  days: number;
  curve: readonly (readonly [number, number])[];
}>;

/** The shelf from every bot's record: the engine's order, each card with a curve of `CARD_POINTS`. A bot not read is not on it. */
export function shelfCards(entries: readonly Readonly<{ listing: BotListing; record: BotRecord | null }>[]): readonly ShelfCard[] {
  const read = entries.filter((e): e is { listing: BotListing; record: BotRecord } => e.record !== null).map((e) => ({ id: e.listing.id, listing: e.listing, record: e.record }));
  return shelfOf(read).map(({ listing, record }) => ({
    id: listing.id,
    coin: listing.coin,
    side: listing.rule.side,
    leverage: listing.rule.leverage,
    author: listing.author,
    netShare: record.netShare,
    dropShare: record.dropShare,
    fills: record.fills,
    trades: record.trades,
    days: record.days,
    curve: curvePoints(record.curve, CARD_POINTS),
  }));
}

/** A bot's record as its page shows it: the engine's, and when it was read. */
export type ArenaRecord = BotRecord & Readonly<{ readAt: number }>;

/** A record kept: when it was read, and the record. */
export type KeptRecord = Readonly<{ at: number; record: BotRecord }>;

/** Where each bot's last record is kept between reads (`recordStore`). */
export type RecordStore = Readonly<{
  get(key: string): Promise<KeptRecord | null>;
  put(key: string, kept: KeptRecord): Promise<void>;
}>;

/** A kept record read back whole, or null. */
function keptOf(raw: unknown): KeptRecord | null {
  try {
    const v = typeof raw === 'string' ? (JSON.parse(raw) as { at?: unknown; record?: Partial<BotRecord> } | null) : null;
    const r = v?.record;
    if (!v || typeof v.at !== 'number' || !Number.isFinite(v.at) || !r || typeof r.fills !== 'number' || !Array.isArray(r.gaps) || !Array.isArray(r.curve) || typeof r.shown !== 'boolean') return null;
    return { at: v.at, record: r as BotRecord };
  } catch {
    return null;
  }
}

/**
 * Each bot's last record: in this server's memory, and — with the project's Redis — under `<prefix>read:<key>` for
 * every instance, a day at most; the later of the two is the one. A Redis that does not answer is this memory alone.
 */
export function recordStore(call: RedisCall | null, prefix = ''): RecordStore {
  const memory = new Map<string, KeptRecord>();
  return {
    async get(key) {
      const mine = memory.get(key) ?? null;
      if (!call) return mine;
      const theirs = keptOf(await call(['GET', `${prefix}read:${key}`]).catch(() => null));
      return theirs && (!mine || theirs.at > mine.at) ? theirs : mine;
    },
    async put(key, kept) {
      memory.set(key, kept);
      if (call) await call(['SET', `${prefix}read:${key}`, JSON.stringify(kept), 'EX', RECORD_TTL_S]).catch(() => undefined);
    },
  };
}

/** The bots' reads of this deployment: its listings, where each page stands, each bot's record (kept a minute), and the shelf. */
export type ArenaReader = Readonly<{
  listings(): readonly BotListing[];
  bot(id: string): BotListing | null;
  /** Whether its page is public: its author signed for it and has not signed it down (`consent.ts`). */
  status(listing: BotListing): Promise<PageStatus>;
  record(listing: BotListing): Promise<ArenaRecord | null>;
  /** Public pages only. */
  shelf(): Promise<readonly ShelfCard[]>;
}>;

/**
 * A listing's mark: two 32-bit FNV-1a sums of its canonical JSON, as 16 hex digits. A record is kept under it, so a listing
 * changed in any field the record is counted from is never answered with a record of the listing before it.
 */
export function listingMark(listing: BotListing): string {
  const text = canonicalJson(listing);
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ text.length;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c ^ (i & 0xff), 0x01000193) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** How long an author's word is kept for everyone: a takedown shows within seconds. */
export const WORD_KEEP_MS = 5_000;

/**
 * The reader of this deployment: the venue's info API, each account's history kept between reads (`history`) within
 * the bots' share of the venue's weight (`budget`), each bot's record read at most once a minute for every instance
 * (`records`) and its last one standing in while a new one cannot be read — or, on this machine with
 * `RXN_FOLLOW_STORE=fixtures`, the made-up bots' answers, every one of them public, read whole each time. `keepRead`,
 * `ask`, the stores, the listings, the authors' words and the signer's recovery are handed in so this module reaches no
 * network of its own. No store of words — only a consent in the listing counts; no recovery — no author's page is public.
 */
export function arenaReader(
  deps: Readonly<{
    network: BotNetwork;
    env?: Env;
    now?: () => number;
    ask: Ask;
    keepRead: KeepRead;
    history?: HistoryStore | null;
    budget?: Budget;
    records?: RecordStore;
    /** The bots listed for this deployment; absent — those of its environment (`botListingsOf`). */
    listed?: readonly BotListing[];
    words?: ((network: BotNetwork, id: string) => Promise<AuthorWord>) | null;
    recover?: Recover | null;
  }>,
): ArenaReader {
  const env = deps.env ?? process.env;
  const now = deps.now ?? Date.now;
  const records = deps.records ?? recordStore(null);
  /* When this instance last saw each bot's record: the shelf reads the ones seen longest ago first. */
  const seen = new Map<string, number>();
  const listings = () => botListingsOf(deps.network, env, now(), deps.listed);
  const askOf = (): Ask => (fixturesOn(env) ? fixtureInfo(now(), deps.network) : deps.ask);
  const fresh = async (listing: BotListing): Promise<ArenaRecord> => {
    const key = `${deps.network}:${listing.id}:${listing.account}:${listingMark(listing)}`;
    if (fixturesOn(env)) {
      const r = await readRecord(listing, askOf(), now(), { network: deps.network });
      if (!r) throw new Error(`the account of ${listing.id} was not read`);
      return { ...r, readAt: now() };
    }
    const last = await records.get(key);
    const t = now();
    /* Read within the minute on any instance: that read is the one. */
    if (last && t - last.at < READ_KEEP_MS) return { ...last.record, readAt: last.at };
    const r = await readRecord(listing, deps.ask, t, { network: deps.network, history: deps.history ?? null, budget: deps.budget, shared: deps.keepRead });
    if (r && !r.gaps.includes('READING')) {
      await records.put(key, { at: t, record: r });
      return { ...r, readAt: t };
    }
    /* Not read now — no weight left, or the venue did not answer: the last record stands in, said with when it was read. */
    if (last && t - last.at <= RECORD_STALE_MS) return { ...last.record, readAt: last.at };
    if (r) return { ...r, readAt: t };
    throw new Error(`the account of ${listing.id} was not read`);
  };
  const record = (listing: BotListing) =>
    deps
      .keepRead(`arena-bot:${deps.network}:${listing.id}:${listing.account}:${listingMark(listing)}`, READ_KEEP_MS, () => fresh(listing))
      .then((r) => {
        /* Only a record read whole to now counts as seen: one still read asks for the weight first next time. */
        if (!r.gaps.includes('READING')) seen.set(listing.id, r.readAt);
        return r;
      })
      .catch(() => null);
  const status = async (listing: BotListing): Promise<PageStatus> => {
    if (fixturesOn(env)) return fixtureStatus(listing.id);
    if (listing.author === null) return 'public';
    const recover = deps.recover;
    if (!recover) return 'pending';
    const words = deps.words;
    /* A store that does not answer: no word read — a takedown never shows a page it may have taken down. */
    const word = words
      ? await deps.keepRead(`arena-word:${deps.network}:${listing.id}`, WORD_KEEP_MS, () => words(deps.network, listing.id)).catch(() => null)
      : { consent: null, withdrawn: null };
    if (!word) return 'pending';
    return pageStatus(listing, word, recover);
  };
  return {
    listings,
    bot: (id) => listings().find((l) => l.id === id) ?? null,
    status,
    record,
    async shelf() {
      const all = listings();
      const open = await Promise.all(all.map((listing) => status(listing)));
      const shown = all.filter((_, i) => open[i] === 'public');
      /* The ones seen longest ago — never seen first — ask for the weight first. */
      const order = [...shown].sort((a, b) => (seen.get(a.id) ?? Number.NEGATIVE_INFINITY) - (seen.get(b.id) ?? Number.NEGATIVE_INFINITY));
      const read = new Map(await Promise.all(order.map(async (listing) => [listing.id, await record(listing)] as const)));
      return shelfCards(shown.map((listing) => ({ listing, record: read.get(listing.id) ?? null })));
    },
  };
}
