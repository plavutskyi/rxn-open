/**
 * The overlay's live account, read by RXN's server: the link's record names the account, and only this server
 * ever asks Hyperliquid for it — the page that opens the link is handed the frame (`serve.ts` `frameRoute`), never the
 * address. Public data of one address over Hyperliquid's `/info`, no key; nothing is sent but the asks for it.
 *
 * **Full pace** — what one link reads while it has the room:
 * - **Positions and the book** — every `FAST_MS`: the account's `clearinghouseState` on Hyperliquid's own dex and on
 *   each HIP-3 dex it holds a position on, and the book of the ladder's market (`l2Book`). A position on another market
 *   is drawn from Hyperliquid's own unrealised P/L in that same read (`returnOfPnl`): the middle prices, read as often,
 *   would move it no sooner, so they are not read. The book is the market's, not the account's: one read of it serves
 *   every link this instance draws, for `MARKET_KEEP_MS`.
 * - **Trades** — the fills (`userFills` once, then `userFillsByTime` from the newest kept) whenever a position changed
 *   since they were last read, at most every `SLOW_MS`, and once a `FILLS_IDLE_MS` all the same: a new trade usually
 *   within ten seconds, at the latest within the minute. Fills are merged by their id (`mergeFills`), so a trade made
 *   between two reads comes in once, and none is shown twice.
 * - **Orders** — the open orders of the ladder market's dex (`frontendOpenOrders`, 20 of weight a read) every
 *   `ORDERS_MS`: marks on the ladder, not worth the 120 a minute that every ten seconds would cost.
 * - **HIP-3 dexes** (mainnet, `allDexes`) — every `DEXES_MS` the account's state on each of them, to find a position
 *   opened there; a trade on a dex not read since is read at once (`named`), so a new position there is in within the
 *   fills' minute, not the look's five. The list of dexes is kept as long as `lib/reads/hl.ts` keeps it.
 *
 * **The share and the pace.** Every read is taken from the overlays' own part of Hyperliquid's weight, all instances
 * together, and from the deployment's one budget in the same take (`weight.ts`) — all of one ask's reads in one take:
 * refused, nothing is read. The take answers how many links read now, and a link's share is the part over that count
 * (`shareOf`). Its pace is the least of `PACES` whose regular minute (`regularWeight`: 140 for one position on
 * Hyperliquid's own dex at full pace) fits that share — each interval above that many times longer. Slower at once,
 * faster only once the faster pace has fit for `CALM_MS`; a refused take makes it one step slower and waits as long as
 * the window says. The frame says `busy` while the link reads slower than its full pace or a take was refused within
 * `CALM_MS` — one calm word for a minute at least, never a flicker between live and stale. Within its share the reads
 * that wait first are the dexes, the orders, the book, the fills; the positions never wait for the share, only for the
 * part.
 *
 * **Asked, not running.** Nothing reads on a timer: an ask of the frame reads what is due, and every ask that comes
 * while it reads waits for the same reads. A read that failed is tried again at its own pace, never at every ask. A link
 * not asked for `IDLE_MS` is forgotten.
 *
 * Server only — the page's code never imports it. Relative imports only: `node --test` imports this module directly.
 */

import { dexBody, dexOfCoin, parseDexFills, parsePerpDexs } from '../../engine/dexes.ts';
import { mergeFills, parseAccount, parseOpenOrders, type PerpAccount, type PerpFill, type PerpOrder } from '../../engine/info.ts';
import { ladderCoinOf, parseStreamBook, positionsOf, streamFrame, type StreamBook } from '../../engine/stream.ts';
import { rowsWeightOf, weightOf } from '../reads/hl.ts';
import { FRAME_SIZES, type FrameShape, type FrameState, type FrameView } from './link.ts';
import { shareOf, STREAM_LIMITS, type StreamWeight } from './weight.ts';

/** Positions and the book are read again at most this often at full pace. */
export const FAST_MS = 3_000;
/** The fills while a position changed, at most this often at full pace. */
export const SLOW_MS = 10_000;
/** The open orders of the ladder market's dex, this often at full pace. */
export const ORDERS_MS = 30_000;
/** The fills at least this often at full pace, whatever the positions do: a trade that opened and closed between two reads. */
export const FILLS_IDLE_MS = 60_000;
/** Every HIP-3 dex's state of the account at full pace, to find a position opened there. */
export const DEXES_MS = 5 * 60_000;
/** One read of a market's book serves every link this long. */
export const MARKET_KEEP_MS = 2_500;
/** A frame whose positions were read longer ago than this — times the link's pace — is `stale`. */
export const STALE_MS = 15_000;
/** A link no one asked for this long is forgotten; at most `MOST_LINKS` are kept. */
export const IDLE_MS = 2 * 60_000;
export const MOST_LINKS = 500;
/** How many fills are kept: far more than a frame shows. */
export const FILLS_KEPT = 200;
/** How many times slower than its full pace a link may read: the least whose regular minute fits its share. */
export const PACES = [1, 2, 3, 5, 10] as const;
/** A link reads faster again only once the faster pace has fit this long; a refused take keeps it said `busy` as long. */
export const CALM_MS = 60_000;
/** The list of HIP-3 dexes is asked again at most this often by the reads here. */
const DEX_LIST_MS = 10 * 60_000;
const MINUTE = 60_000;

/** What a link reads every minute whatever its trader does: how many HIP-3 dexes it holds on, whether it has a ladder, and how many dexes are looked over. */
export type Regular = Readonly<{ held: number; book: boolean; orders: boolean; dexes: number }>;

/**
 * A link's regular minute at a pace — the fills of a change aside, which take what the share leaves: its positions (and
 * each HIP-3 dex it holds), the ladder's book, the orders, the fills once a minute and the look over every HIP-3 dex
 * with its list. At full pace, positions on Hyperliquid's own dex: 40 + 40 + 40 + 20 = 140.
 */
export function regularWeight(reads: Regular, pace = 1): number {
  const per = (every: number, weight: number) => (MINUTE / (every * pace)) * weight;
  const look = reads.dexes > 0 ? per(DEXES_MS, 2 * reads.dexes) + (MINUTE / DEX_LIST_MS) * 20 : 0;
  return per(FAST_MS, 2) * (1 + reads.held) + (reads.book ? per(FAST_MS, 2) : 0) + (reads.orders ? per(ORDERS_MS, 20) : 0) + per(FILLS_IDLE_MS, 20) + look;
}

/** The least pace whose regular minute fits a share; past the slowest, the slowest — and the part refuses what does not fit. */
export const paceFor = (reads: Regular, share: number): number => PACES.find((k) => regularWeight(reads, k) <= share) ?? PACES[PACES.length - 1]!;

const slower = (pace: number): number => PACES.find((k) => k > pace) ?? PACES[PACES.length - 1]!;

type Body = Readonly<Record<string, unknown>>;

export type ReadsDeps = Readonly<{
  /** One read of Hyperliquid's `/info` (a reader of `lib/reads/hl.ts`): the answer's JSON, or a throw. */
  info(body: Body): Promise<unknown>;
  /** The overlays' part of the weight (`weight.ts`): one ask's reads taken at once, and how many links read now. None: this link alone, a whole part to itself. */
  weight: StreamWeight | null;
  /** Whether to read the HIP-3 dexes (mainnet): a testnet lists hundreds of test dexes. */
  allDexes: boolean;
  now(): number;
}>;

/** What one ask reads, in the order a link's share gives it room: the positions first. */
type Kind = 'state' | 'heldDex' | 'named' | 'fills' | 'book' | 'orders' | 'dexList' | 'dex';
const ORDER: readonly Kind[] = ['state', 'heldDex', 'named', 'fills', 'book', 'orders', 'dexList', 'dex'];
const ACCOUNT_KINDS: ReadonlySet<Kind> = new Set(['state', 'heldDex', 'named', 'dex']);

/** `market` — how long one read of it serves every link; 0 — the account's own read, never shared. */
type Read = Readonly<{ kind: Kind; body: Body; market: number }>;

type Market = { at: number; keep: number; value: Promise<unknown>; answered: boolean; answer: unknown };

type Link = {
  id: string;
  address: string;
  accounts: Map<string, PerpAccount>;
  leverages: Record<string, number>;
  fills: readonly PerpFill[];
  /** Each dex's open orders, as last read whole. */
  orders: Map<string, readonly PerpOrder[]>;
  ordersAt: Map<string, number>;
  book: StreamBook | null;
  bookAt: number;
  /** The market whose book was last asked for: another one is asked for at once. */
  bookCoin: string | null;
  stateAt: number;
  heldAt: number;
  fillsAt: number;
  /** The positions as they stood when the fills were last read: changed since — the fills are read again. */
  fillsSaw: string;
  fillsLater: boolean;
  dexesAt: number;
  /** When each HIP-3 dex's state was last read: a trade there since — the dex is read at once. */
  dexAt: Map<string, number>;
  /** When each kind of read was last tried, answered or not — and each dex's orders and named dexes. */
  tried: Map<Kind, number>;
  ordersTried: Map<string, number>;
  namedTried: Map<string, number>;
  spent: { at: number; weight: number }[];
  asked: number;
  busy: Promise<void> | null;
  /** How many links read now, and the part they share — as the last take said. */
  live: number;
  limit: number;
  /** How many times slower than full pace this link reads; since when a faster one has fit. */
  pace: number;
  fasterSince: number;
  /** The last refused take, and until when the window said nothing would fit. */
  refusedAt: number;
  waitUntil: number;
};

const fresh = (id: string, address: string, live: number, limit: number): Link => ({
  id,
  address,
  accounts: new Map(),
  leverages: {},
  fills: [],
  orders: new Map(),
  ordersAt: new Map(),
  book: null,
  bookAt: 0,
  bookCoin: null,
  stateAt: 0,
  heldAt: 0,
  fillsAt: 0,
  fillsSaw: '',
  fillsLater: false,
  dexesAt: 0,
  dexAt: new Map(),
  tried: new Map(),
  ordersTried: new Map(),
  namedTried: new Map(),
  spent: [],
  asked: 0,
  busy: null,
  live,
  limit,
  pace: 1,
  fasterSince: 0,
  refusedAt: Number.NEGATIVE_INFINITY,
  waitUntil: 0,
});

/** The positions held, as one line: a fill changes it. */
const sawOf = (link: Link): string =>
  positionsOf([...link.accounts.values()])
    .map((p) => `${p.coin}:${p.size}`)
    .sort()
    .join('|');

export class StreamReads {
  private readonly deps: ReadsDeps;
  private readonly links = new Map<string, Link>();
  /** The market's reads — a book, the prices, the list of dexes — kept for every link, by their body. */
  private readonly markets = new Map<string, Market>();
  /** How many links read, and their part, as this instance last heard: where a new link starts from. */
  private live = 1;
  private limit: number = STREAM_LIMITS.weightPerMinute;

  constructor(deps: ReadsDeps) {
    this.deps = deps;
  }

  /** The frame of a link as it stands after the reads now due: `connecting` until the account was read once. */
  async view(id: string, address: string, hidden: boolean, shape: FrameShape): Promise<FrameView> {
    const now = this.deps.now();
    this.sweep(now);
    let link = this.links.get(id);
    if (!link || link.address !== address) {
      link = fresh(id, address, this.live, this.limit);
      this.links.set(id, link);
    }
    link.asked = now;
    // Refused a moment ago: nothing is asked again — of Hyperliquid or of the part — before the window said it fits.
    if (!link.busy && now >= link.waitUntil) {
      const running = link;
      running.busy = this.refresh(running).finally(() => {
        running.busy = null;
      });
    }
    if (link.busy) await link.busy;
    return this.frameOf(link, hidden, shape, this.deps.now());
  }

  /** A link turned off or replaced: what was read of it goes. */
  forget(id: string): void {
    this.links.delete(id);
  }

  /** Weight a link spent in the last minute — for a test. */
  spentBy(id: string): number {
    const link = this.links.get(id);
    return link ? this.spentOf(link, this.deps.now()) : 0;
  }

  /** How many times slower than full pace a link reads now — for a test and the simulation. */
  paceOf(id: string): number {
    return this.links.get(id)?.pace ?? 1;
  }

  private frameOf(link: Link, hidden: boolean, shape: FrameShape, now: number): FrameView {
    if (!link.stateAt || !link.fillsAt) return { state: 'connecting', frame: null };
    const accounts = [...link.accounts.values()];
    const coin = ladderCoinOf(positionsOf(accounts), link.fills);
    // Only what is fresh for the pace: an old book would draw a price that is no longer there.
    const keep = STALE_MS * link.pace;
    const book = link.book && link.book.coin === coin && now - link.bookAt <= keep ? link.book : null;
    // Orders the share has not had room to read again for two of their intervals are not drawn: marks long gone from the
    // book would be worse than none.
    const orders = [...link.orders.entries()].filter(([dex]) => now - (link.ordersAt.get(dex) ?? 0) <= 2 * ORDERS_MS * link.pace).flatMap(([, list]) => list);
    const frame = streamFrame({ hidden, address: link.address, accounts, mids: {}, fills: link.fills, orders, book, leverages: link.leverages, ...FRAME_SIZES[shape] });
    // Refused by the part, or reading slower to fit it: busy — RXN's own pace, said as one calm word. Late without
    // that: Hyperliquid has not answered.
    const refused = now - link.refusedAt < CALM_MS;
    const late = now - link.stateAt > keep;
    const state: FrameState = refused ? 'busy' : late ? 'stale' : link.pace > 1 ? 'busy' : 'live';
    return { state, frame };
  }

  private sweep(now: number): void {
    for (const [id, link] of this.links) if (now - link.asked > IDLE_MS && !link.busy) this.links.delete(id);
    if (this.links.size > MOST_LINKS) {
      const oldest = [...this.links.entries()].sort((a, b) => a[1].asked - b[1].asked).slice(0, this.links.size - MOST_LINKS);
      for (const [id] of oldest) this.links.delete(id);
    }
    for (const [key, kept] of this.markets) if (now - kept.at > kept.keep) this.markets.delete(key);
  }

  private spentOf(link: Link, now: number): number {
    while (link.spent.length > 0 && link.spent[0]!.at <= now - MINUTE) link.spent.shift();
    return link.spent.reduce((sum, s) => sum + s.weight, 0);
  }

  /** What the link reads every minute at whatever pace, by what is known of the account. */
  private regularOf(link: Link): Regular {
    const positions = positionsOf([...link.accounts.values()]);
    const coin = ladderCoinOf(positions, link.fills);
    const held = new Set(positions.map((p) => dexOfCoin(p.coin)).filter((dex) => dex !== '')).size;
    const dexes = this.deps.allDexes ? (this.kept({ type: 'perpDexs' })?.length ?? 0) : 0;
    return { held, book: coin !== null, orders: coin !== null, dexes };
  }

  /** The pace the link's share asks for: slower at once; faster only once that has fit for `CALM_MS`, and not within `CALM_MS` of a refusal. */
  private pace(link: Link, now: number): number {
    const need = paceFor(this.regularOf(link), shareOf(link.live, link.limit));
    if (need >= link.pace) {
      link.pace = need;
      link.fasterSince = 0;
    } else if (!link.fasterSince) {
      link.fasterSince = now;
    } else if (now - link.fasterSince >= CALM_MS && now - link.refusedAt >= CALM_MS) {
      link.pace = need;
      link.fasterSince = 0;
    }
    return link.pace;
  }

  /** What is due now, by what is known of the account: two passes — the second reads what the first made known (the ladder's market, the dexes). */
  private async refresh(link: Link): Promise<void> {
    for (let pass = 0; pass < 2; pass += 1) {
      const plan = this.planOf(link, this.deps.now());
      if (!plan.length) return;
      if (!(await this.run(link, plan))) return;
    }
  }

  private planOf(link: Link, now: number): Read[] {
    const user = link.address;
    const k = this.pace(link, now);
    const fast = FAST_MS * k;
    // Due by the last answer — and by the last try: a read that failed is tried again at its own pace, never at every
    // ask, so a silent Hyperliquid spends no more of the link's share than one that answers.
    const tried = (kind: Kind) => link.tried.get(kind) ?? 0;
    const due = (kind: Kind, at: number, every: number) => now - Math.max(at, tried(kind)) >= every;
    const plan: Read[] = [];
    const add = (kind: Kind, body: Body, market = 0) => plan.push({ kind, body, market });
    const positions = positionsOf([...link.accounts.values()]);
    const coin = ladderCoinOf(positions, link.fills);
    if (due('state', link.stateAt, fast)) add('state', { type: 'clearinghouseState', user });
    const held = new Set(positions.map((p) => dexOfCoin(p.coin)).filter((dex) => dex !== ''));
    if (held.size && due('heldDex', link.heldAt, fast)) for (const dex of held) add('heldDex', dexBody({ type: 'clearinghouseState', user }, dex));
    if (this.deps.allDexes) {
      // A trade on a HIP-3 dex not read since: that dex now, not at the next look over every dex.
      const named = new Set<string>();
      for (const f of link.fills) {
        const dex = dexOfCoin(f.coin);
        if (dex !== '' && !held.has(dex) && f.time > (link.dexAt.get(dex) ?? 0)) named.add(dex);
      }
      for (const dex of named) if (now - (link.namedTried.get(dex) ?? 0) >= fast) add('named', dexBody({ type: 'clearinghouseState', user }, dex));
    }
    const changed = sawOf(link) !== link.fillsSaw;
    // Never read: tried again as often as the positions, the frame waits for them.
    if (link.fillsAt ? due('fills', link.fillsAt, SLOW_MS * k) && (changed || due('fills', link.fillsAt, FILLS_IDLE_MS * k)) : due('fills', 0, fast)) {
      const newest = link.fills[0]?.time;
      add('fills', newest === undefined ? { type: 'userFills', user } : { type: 'userFillsByTime', user, startTime: newest });
    }
    if (coin && (link.book?.coin !== coin ? due('book', 0, fast) || link.bookCoin !== coin : due('book', link.bookAt, fast))) add('book', { type: 'l2Book', coin }, MARKET_KEEP_MS);
    if (coin) {
      const dex = dexOfCoin(coin);
      if (now - Math.max(link.ordersAt.get(dex) ?? 0, link.ordersTried.get(dex) ?? 0) >= ORDERS_MS * k) add('orders', dexBody({ type: 'frontendOpenOrders', user }, dex));
    }
    if (this.deps.allDexes && due('dex', link.dexesAt, DEXES_MS * k)) {
      const list = this.kept({ type: 'perpDexs' });
      if (!list) {
        if (due('dexList', 0, DEXES_MS)) add('dexList', { type: 'perpDexs' }, DEX_LIST_MS);
      } else {
        const asked = new Set(plan.map((r) => (r.kind === 'heldDex' || r.kind === 'named' ? String(r.body.dex) : '')));
        for (const dex of list) if (!asked.has(dex)) add('dex', dexBody({ type: 'clearinghouseState', user }, dex));
        if (!list.length) link.dexesAt = now;
      }
    }
    return plan;
  }

  /** The HIP-3 dexes' names, when a read of their list is kept and answered; null — not read yet. */
  private kept(body: Body): string[] | null {
    const hit = this.markets.get(JSON.stringify(body));
    if (!hit?.answered) return null;
    return (parsePerpDexs(hit.answer) ?? []).map((d) => d.name).filter((name) => name !== '');
  }

  /** A market's read for every link: in flight or answered within its keep, the same promise. */
  private market(body: Body, keep: number, now: number): Promise<unknown> {
    const key = JSON.stringify(body);
    const hit = this.markets.get(key);
    if (hit && now - hit.at <= hit.keep) return hit.value;
    const entry: Market = { at: now, keep, value: this.deps.info(body), answered: false, answer: null };
    this.markets.set(key, entry);
    entry.value.then(
      (answer) => {
        entry.answered = true;
        entry.answer = answer;
      },
      () => {
        // A failed read is not kept: the next ask reads again.
        if (this.markets.get(key) === entry) this.markets.delete(key);
      },
    );
    return entry.value;
  }

  private marketFresh(body: Body, now: number): boolean {
    const hit = this.markets.get(JSON.stringify(body));
    return Boolean(hit && now - hit.at <= hit.keep);
  }

  /** The reads that fit the link's share, taken from the overlays' part at once, then made; false — none was made. */
  private async run(link: Link, plan: Read[]): Promise<boolean> {
    const now = this.deps.now();
    // The positions the fills are read against: as known before these reads — or, never read yet, as these reads find them.
    const before = link.stateAt ? sawOf(link) : null;
    let room = shareOf(link.live, link.limit) - this.spentOf(link, now);
    const chosen: Read[] = [];
    let weight = 0;
    for (const kind of ORDER) {
      for (const read of plan.filter((r) => r.kind === kind)) {
        const cost = read.market && this.marketFresh(read.body, now) ? 0 : weightOf(read.body);
        // The positions never wait for the share — a link whose share just shrank still shows them; the part decides.
        if (cost > room && kind !== 'state') continue;
        room -= cost;
        weight += cost;
        chosen.push(read);
      }
    }
    if (!chosen.length) return false;
    if (weight > 0 && this.deps.weight) {
      const taken = await this.deps.weight.take(link.id, weight).catch(() => null);
      if (taken) {
        link.live = this.live = taken.live;
        link.limit = this.limit = taken.limit;
      }
      if (!taken?.ok) {
        // Nothing read: the frame stands, said busy, one step slower — and nothing asked again before it would fit.
        link.refusedAt = now;
        link.pace = slower(link.pace);
        link.fasterSince = 0;
        link.waitUntil = now + Math.max(1_000, taken?.waitMs ?? FAST_MS);
        return false;
      }
    }
    if (weight > 0) link.spent.push({ at: now, weight });
    for (const read of chosen) {
      if (read.kind === 'orders') link.ordersTried.set(typeof read.body.dex === 'string' ? read.body.dex : '', now);
      else if (read.kind === 'named') link.namedTried.set(String(read.body.dex), now);
      else link.tried.set(read.kind, now);
      if (read.kind === 'book') link.bookCoin = String(read.body.coin);
    }
    const answers = await Promise.allSettled(chosen.map((read) => (read.market ? this.market(read.body, read.market, now) : this.deps.info(read.body))));
    const at = this.deps.now();
    let rows = 0;
    answers.forEach((answer, i) => {
      if (answer.status !== 'fulfilled') return;
      const read = chosen[i]!;
      rows += rowsWeightOf(read.body, answer.value);
      this.apply(link, read, answer.value, at, before);
    });
    if (chosen.some((r) => r.kind === 'heldDex') && answers.every((a, i) => chosen[i]!.kind !== 'heldDex' || a.status === 'fulfilled')) link.heldAt = at;
    if (chosen.some((r) => r.kind === 'dex') && answers.every((a, i) => chosen[i]!.kind !== 'dex' || a.status === 'fulfilled')) link.dexesAt = at;
    // Read with the account's first state: the fills are read against what that state found.
    if (link.fillsLater) {
      link.fillsSaw = sawOf(link);
      link.fillsLater = false;
    }
    if (rows > 0) {
      link.spent.push({ at, weight: rows });
      // Weight already spent: counted, never refused.
      await this.deps.weight?.take(link.id, rows, true).catch(() => null);
    }
    return true;
  }

  private apply(link: Link, read: Read, answer: unknown, at: number, before: string | null): void {
    if (ACCOUNT_KINDS.has(read.kind)) {
      const account = parseAccount(answer);
      if (!account) return;
      const dex = typeof read.body.dex === 'string' ? read.body.dex : '';
      link.accounts.set(dex, account);
      for (const p of account.positions) if (p.leverage && p.leverage.value > 0) link.leverages[p.coin] = p.leverage.value;
      if (read.kind === 'state') link.stateAt = at;
      // Read now: a trade there up to the newest kept is in this state — never a reason to read it again.
      if (dex !== '') link.dexAt.set(dex, Math.max(at, link.fills[0]?.time ?? 0));
      return;
    }
    switch (read.kind) {
      case 'fills': {
        const fills = parseDexFills(answer);
        if (!fills) return;
        link.fills = mergeFills(link.fills, fills, FILLS_KEPT);
        link.fillsAt = at;
        link.fillsSaw = before ?? '';
        if (before === null) link.fillsLater = true;
        return;
      }
      case 'orders': {
        const orders = parseOpenOrders(answer);
        if (!orders) return;
        const dex = typeof read.body.dex === 'string' ? read.body.dex : '';
        link.orders.set(dex, orders.filter((o) => dexOfCoin(o.coin) === dex));
        link.ordersAt.set(dex, at);
        return;
      }
      case 'book': {
        const book = parseStreamBook(answer);
        if (!book || book.coin !== read.body.coin) return;
        link.book = book;
        link.bookAt = at;
        return;
      }
      default:
        return;
    }
  }
}
