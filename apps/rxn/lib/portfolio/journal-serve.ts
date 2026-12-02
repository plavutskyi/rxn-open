/**
 * The trader journal's answers on RXN's side: a device's key opened by one signature of the account's wallet,
 * the account's kept trades and notes read and written with that key, and the daily keeping that saves what the venue is
 * about to forget for every account with a journal.
 *
 * - `POST /api/journal/key` — `{ address, key, signedAt, signature }`: the server writes the words again from the fields
 *   (`keyMessageOf`, its own host), takes the key only when the signature recovers that very account and the words are
 *   fresh, and keeps the key's hash, never the key.
 * - `GET /api/journal/trades` — with `X-Journal-Key`: every kept trade without its bars, and every note; `?id=` — one kept
 *   trade whole, or `kept: null` when it is not kept here.
 * - `PUT /api/journal/trades` — `{ kept: [...] }`: trades kept or kept again, at most `PUT_MOST` a call; never a Demo
 *   trade — Demo stays in its browser.
 * - `PUT /api/journal/note` — `{ id, note }`: the person's note on a trade; an empty one takes it away; a new one past
 *   the account's `NOTES_MOST` is 409.
 * - the keeping (`keepRun`, Vercel Cron every few minutes): the accounts in turn from where the last run stopped, each one's
 *   fills of the last days read once; each trade closed then that has no minute bars kept gets its candles, its funding
 *   and its stop and take-profit read and kept, and each kept without its funding read whole gets it — within
 *   `RUN_WEIGHT` of the venue's weight a run, within the public REST's window of 600 the replays read from too; the next
 *   run goes on where this one stopped.
 *
 * A key that opens nothing is 401; a pace past its window is 429; a store that is not there is 503; the flag off is 404.
 * A device's tries at a key count by where it asks from, before the signature is checked; the keys an account opens
 * count only after it — no one can spend another's.
 * Server only.
 */

import { createHash, randomBytes } from 'node:crypto';
import { builderFeesOf, closedTradesOf, keptIdOf, keptOf, keptSpanOf, venuePnlOf } from './journal-build.ts';
import { mergeCloudExtra, parseCloudExtra } from './journal-extra-wire.ts';
import { FUNDING_SETTLE_MS, fundingBodyOf, fundingParts, fundingReadFor, NO_FUNDING, readTradesFunding } from './journal-funding.ts';
import { DEVICE_KEY, keyMessageOf, keySignedFresh, KEPT_ID, lightKept, noteSaysSomething, parseKept, parseNote, type JournalKept } from './journal-kept.ts';
import { readWeight } from './journal-pace.ts';
import type { JournalStore } from './journal-store.ts';
import { ownFundingKnown } from '../../engine/trade-journal.ts';
import type { ReplayTrade } from '../../engine/replay.ts';

export type JournalDeps = Readonly<{
  on: boolean;
  store: JournalStore | null;
  /** Who signed the words (EIP-191), or null. */
  recover: (message: string, signature: `0x${string}`) => Promise<string | null>;
  /** The host the words name: the one the page was on. */
  host: string;
  /** Where the request came from, as the edge names it, hashed: the pace of a device's tries at a key. */
  caller: string;
  now: number;
}>;

/** A call writes at most this many trades; a body at most this many characters. */
export const PUT_MOST = 25;
export const BODY_MOST = 900_000;
/** A device's pace: writes and reads a minute; tries at a key an hour from one place, keys an hour an account opens. */
/**
 * An address as a pace counts it: IPv4 whole; IPv6 by its /64 — the first four groups, a compressed `::` written out; an
 * IPv4 written as IPv6 (`::ffff:1.2.3.4`, `::ffff:102:304`) as the IPv4 it is. Of a list, the first; brackets, a port and a
 * zone left off — however the edge writes it, one client is one bucket.
 */
export function networkOf(ip: string): string {
  let raw = (ip.split(',')[0] ?? '').trim().toLowerCase();
  if (raw.startsWith('[')) raw = raw.slice(1, raw.includes(']') ? raw.indexOf(']') : undefined);
  raw = raw.split('%')[0]!;
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(raw)) return raw.split(':')[0]!;
  if (!raw.includes(':')) return raw;
  /* A dotted IPv4 at the end of an IPv6 is its last two groups. */
  const dotted = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(raw);
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number) as [number, number, number, number];
    raw = `${raw.slice(0, dotted.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head = '', tail = ''] = raw.split('::');
  const left = head ? head.split(':') : [];
  const right = raw.includes('::') ? (tail ? tail.split(':') : []) : [];
  const groups = (raw.includes('::') ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left).map((g) => g.replace(/^0+(?=.)/, '') || '0');
  if (groups.length === 8 && groups.slice(0, 5).every((g) => g === '0') && groups[5] === 'ffff') {
    const [hi, lo] = [parseInt(groups[6]!, 16), parseInt(groups[7]!, 16)];
    return [hi >> 8, hi & 255, lo >> 8, lo & 255].join('.');
  }
  return groups.slice(0, 4).join(':');
}

export const PACE = { write: 240, read: 120, tries: 30, keys: 12 } as const;

const ADDRESS = /^0x[0-9a-f]{40}$/;
const SIGNATURE = /^0x[0-9a-fA-F]{130}$/;

export const hashOf = (text: string): string => createHash('sha256').update(text).digest('hex');
/** A new device key (tests and tools; a page makes its own). */
export const newDeviceKey = (): string => randomBytes(32).toString('base64url');

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

async function bodyOf(request: Request): Promise<unknown> {
  const text = await request.text().catch(() => '');
  if (!text || text.length > BODY_MOST) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The account a request's key opens, or the answer that says why there is none. */
async function ownerOf(deps: JournalDeps, request: Request): Promise<{ account: string; keyHash: string } | Response> {
  if (!deps.on) return answer(404, { error: 'off' });
  if (!deps.store) return answer(503, { error: 'store' });
  const key = request.headers.get('x-journal-key')?.trim() ?? '';
  if (!DEVICE_KEY.test(key)) return answer(401, { error: 'key' });
  const keyHash = hashOf(key);
  const account = await deps.store.owner(keyHash);
  return account ? { account, keyHash } : answer(401, { error: 'key' });
}

export async function keyRoute(deps: JournalDeps, request: Request): Promise<Response> {
  if (!deps.on) return answer(404, { error: 'off' });
  if (!deps.store) return answer(503, { error: 'store' });
  const raw = (await bodyOf(request)) as Record<string, unknown> | null;
  const address = typeof raw?.address === 'string' ? raw.address.toLowerCase() : '';
  const key = typeof raw?.key === 'string' ? raw.key : '';
  const signedAt = typeof raw?.signedAt === 'string' ? raw.signedAt : '';
  const signature = typeof raw?.signature === 'string' ? raw.signature : '';
  if (!ADDRESS.test(address) || !DEVICE_KEY.test(key) || !SIGNATURE.test(signature)) return answer(400, { error: 'bad' });
  if (!keySignedFresh(signedAt, deps.now)) return answer(400, { error: 'stale' });
  /* The tries of one place first: someone else's tries can never close an account's door. */
  if (!(await deps.store.hit(`tries:${deps.caller}`, PACE.tries, 3_600_000, deps.now))) return answer(429, { error: 'busy' });
  const keyHash = hashOf(key);
  const words = keyMessageOf({ host: deps.host, address, keyId: keyHash.slice(0, 16), signedAt });
  const signer = await deps.recover(words, signature as `0x${string}`);
  if (!signer || signer.toLowerCase() !== address) return answer(401, { error: 'signature' });
  /* Only the account's own signature counts towards the keys it opens. */
  if (!(await deps.store.hit(`keys:${address}`, PACE.keys, 3_600_000, deps.now))) return answer(429, { error: 'busy' });
  await deps.store.open(keyHash, address);
  return answer(201, { ok: true, account: address });
}

export async function tradesGetRoute(deps: JournalDeps, request: Request): Promise<Response> {
  const who = await ownerOf(deps, request);
  if (who instanceof Response) return who;
  if (!(await deps.store!.hit(`read:${who.keyHash}`, PACE.read, 60_000, deps.now))) return answer(429, { error: 'busy' });
  const id = new URL(request.url).searchParams.get('id');
  if (id !== null) {
    if (!KEPT_ID.test(id)) return answer(400, { error: 'bad' });
    const kept = await deps.store!.one(who.account, id);
    /* A trade not kept here is an answer, not a failure: the card reads it from the venue (a 404 would mark every such card in the console). */
    return answer(200, { account: who.account, kept: kept ?? null });
  }
  const { kept, notes } = await deps.store!.all(who.account);
  return answer(200, { account: who.account, kept: kept.map(lightKept), notes });
}

export async function tradesPutRoute(deps: JournalDeps, request: Request): Promise<Response> {
  const who = await ownerOf(deps, request);
  if (who instanceof Response) return who;
  if (!(await deps.store!.hit(`write:${who.keyHash}`, PACE.write, 60_000, deps.now))) return answer(429, { error: 'busy' });
  const raw = (await bodyOf(request)) as Record<string, unknown> | null;
  const given = Array.isArray(raw?.kept) ? raw.kept : null;
  if (!given || given.length > PUT_MOST) return answer(400, { error: 'bad' });
  const kept = given.map(parseKept).filter((k): k is JournalKept => k !== null && !k.demo);
  if (kept.length !== given.length) return answer(400, { error: 'bad' });
  await deps.store!.keep(who.account, kept.map((k) => ({ ...k, savedAt: deps.now })));
  return answer(200, { ok: true, kept: kept.length });
}

export async function notePutRoute(deps: JournalDeps, request: Request): Promise<Response> {
  const who = await ownerOf(deps, request);
  if (who instanceof Response) return who;
  if (!(await deps.store!.hit(`write:${who.keyHash}`, PACE.write, 60_000, deps.now))) return answer(429, { error: 'busy' });
  const raw = (await bodyOf(request)) as Record<string, unknown> | null;
  const id = typeof raw?.id === 'string' ? raw.id : '';
  if (!KEPT_ID.test(id)) return answer(400, { error: 'bad' });
  const note = raw?.note === null ? null : parseNote(raw?.note);
  if (raw?.note !== null && !note) return answer(400, { error: 'bad' });
  const kept = note && noteSaysSomething(note) ? { ...note, at: deps.now } : null;
  if (!(await deps.store!.note(who.account, id, kept))) return answer(409, { error: 'full' });
  return answer(200, { ok: true, note: kept });
}

export async function extraGetRoute(deps: JournalDeps, request: Request): Promise<Response> {
  const who = await ownerOf(deps, request);
  if (who instanceof Response) return who;
  if (!(await deps.store!.hit(`read:${who.keyHash}`, PACE.read, 60_000, deps.now))) return answer(429, { error: 'busy' });
  const extra = await deps.store!.extra(who.account);
  return answer(200, { account: who.account, extra });
}

export async function extraPutRoute(deps: JournalDeps, request: Request): Promise<Response> {
  const who = await ownerOf(deps, request);
  if (who instanceof Response) return who;
  if (!(await deps.store!.hit(`write:${who.keyHash}`, PACE.write, 60_000, deps.now))) return answer(429, { error: 'busy' });
  const raw = (await bodyOf(request)) as Record<string, unknown> | null;
  const parsed = parseCloudExtra(raw?.extra ?? raw);
  if (!parsed) return answer(400, { error: 'bad' });
  const current = await deps.store!.extra(who.account);
  const merged = mergeCloudExtra(current, { ...parsed, updatedAt: Math.max(parsed.updatedAt, deps.now) });
  await deps.store!.saveExtra(who.account, merged);
  return answer(200, { ok: true, extra: merged });
}

/* ------------------------------------------------------ daily keeping -- */

/** The venue's `/info` within the project's budget of its weight: throws when the budget is spent or the venue is silent. */
export type JournalInfo = (body: Readonly<Record<string, unknown>>) => Promise<unknown>;

/** How far back the keeping looks: the minute candles the venue still serves, and a day to spare. */
export const KEEP_DAYS = 4;
/** At most this many accounts a run. */
export const KEEP_ACCOUNTS = 60;
/**
 * The venue's weight one run spends at most, within the public REST's window of 600 a minute (`journal-deps.ts`) — and
 * less when the window has less left (`keepRun`'s `ceiling`). A third of the window: the heaviest replay may take the
 * other two (`lib/replay/read.ts`), so a run beside it never leaves it refused. Room for a quiet account's week of fills,
 * its orders at their heaviest (120) and a trade's candles; its funding beside them or on its next turn.
 */
export const RUN_WEIGHT = 200;
/** How far back an account's fills are read: the trades the keeping keeps, and the positions they stood on. */
export const FILLS_DAYS = 7;
/** A page of `userFillsByTime` at its fullest: an account that fills it within `FILLS_DAYS` trades past what a run can read. */
const FILLS_PAGE = 2_000;
/** Pages of an account's funding a run reads at most. */
export const KEEP_FUNDING_PAGES = 3;
/** The most a trade's candles weigh (`keptSpanOf`: a replay's span, about 160 bars, and its history): what the orders leave room for. */
const CANDLES_MOST = 30;
/** A page of funding at its heaviest. */
const FUNDING_PAGE = readWeight({ type: 'userFunding' });
/** The account's orders at their heaviest. */
const ORDERS_MOST = readWeight({ type: 'historicalOrders' });
/** How often an account's funding may take a run from its new trades: a busy account's turns go mostly to its trades. */
export const FUND_ALONE_MS = 3_600_000;

export type KeepReport = Readonly<{ accounts: number; kept: number; funded: number; passed: number; stopped: boolean; weight: number }>;

/** The run's own weight is spent: it stops where it is, keeps what it made, and the next run goes on from there. */
class RunSpent extends Error {}
/** An account this run cannot hold: its turn ends, the run goes on with the next one. */
class PassOver extends Error {}

/**
 * A kept trade with its funding read whole, and nothing else of it: written over what is kept (`mergeKept`), the bars,
 * the lines, the plan and the market left as they are there — a device's newer writes are never taken back. Its fills
 * and stops are the list's own copy: they do not change once the trade closed.
 */
function fundingOnly(was: JournalKept, made: JournalKept, now: number): JournalKept {
  const { books: _books, ...rest } = was;
  return { ...rest, funding: made.funding, fundingRead: true, sums: made.sums, minutes: null, seconds: null, drawn: null, plan: null, market: null, slippageUsd: null, way: null, savedAt: now };
}

/** A long list weighs one more each 20 rows it answers, up to 100 more (`journal-pace.ts`). */
const LISTS = new Set(['userFills', 'userFillsByTime', 'historicalOrders', 'userFunding']);

/** A trade as the funding reads name it: its market and opening moment. */
const tradeKey = (t: Readonly<{ coin: string; openedAt: number }>) => `${t.coin}@${t.openedAt}`;

/**
 * The kept trades whose funding is not read whole that `pages` reads can fund, the newest closed first: each taken only
 * while the pieces of all taken still fit in them — a trade held for weeks, whose hours need more, is left to a visit of
 * the page, so it never holds the account's other work back run after run.
 */
function fundable(fills: unknown, account: string, trades: readonly ReplayTrade[], pages: number, now: number): readonly ReplayTrade[] {
  const taken: ReplayTrade[] = [];
  const keys = new Set<string>();
  for (const t of [...trades].sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0))) {
    const next = new Set([...keys, tradeKey(t)]);
    if (fundingParts(fills, account, NO_FUNDING, now, (h) => next.has(tradeKey(h))).length > pages) continue;
    taken.push(t);
    keys.add(tradeKey(t));
  }
  return taken;
}

/**
 * The keeping: the accounts with a journal in turn, from where the last run stopped (`store.turn`). For each, its newest
 * fills (`userFills` — little for an account that did not trade, a busy one's 2 000 weigh 120), and then:
 *
 * - **trades kept without their funding read whole** (by an earlier run that had no weight left for it, or by a device
 *   that left before it was read): their funding first — with what is left past the orders and one trade's candles, or,
 *   when that leaves no page (a busy account), with the whole rest of the run — at most once in `FUND_ALONE_MS` while it
 *   has new trades too, which then wait for its next turn. Only what the pages can cover (`fundable`); each trade whose
 *   every hour was read is kept again with it.
 * - **trades closed within `KEEP_DAYS` with no minute bars kept**: the account's orders at once (`historicalOrders`) — a
 *   trade kept without them would keep no stop and no target for good — then its funding with what is left past one
 *   trade's candles, then each trade's candles.
 *
 * A run spends at most `ceiling` of the venue's weight — `RUN_WEIGHT`, or less when the address has less left — each read
 * asked only when even its heaviest answer fits and counted as it came; past it, or with the venue silent, it stops where
 * it is and keeps what it made. An account whose orders did not fit after its fills, with no funding to read instead, is
 * not begun: the next run starts with it, its whole weight before it. Else the next run starts after the account it
 * began: the trades kept are not read again, so an account goes on where it stopped when its turn comes.
 */
export async function keepRun(store: JournalStore, info: JournalInfo, now: number, ceiling: number = RUN_WEIGHT): Promise<KeepReport> {
  const most = Math.max(0, Math.min(RUN_WEIGHT, ceiling));
  const all = await store.accounts();
  if (!all.length) return { accounts: 0, kept: 0, funded: 0, passed: 0, stopped: false, weight: 0 };
  const start = (await store.turn()) % all.length;
  let spent = 0;
  const ask = async (body: Readonly<Record<string, unknown>>): Promise<unknown> => {
    const type = String(body.type);
    if (spent + readWeight(body) > most) throw new RunSpent();
    const answer = await info(body);
    spent += LISTS.has(type) ? 20 + (Array.isArray(answer) ? Math.min(100, Math.floor(answer.length / 20)) : 0) : readWeight(body);
    return answer;
  };
  const pagesIn = (weight: number) => Math.max(0, Math.min(KEEP_FUNDING_PAGES, Math.floor(weight / FUNDING_PAGE)));
  let kept = 0;
  let funded = 0;
  let passed = 0;
  let visited = 0;
  let stopped = false;
  const since = now - KEEP_DAYS * 86_400_000;
  for (let n = 0; n < Math.min(all.length, KEEP_ACCOUNTS) && !stopped; n += 1) {
    const account = all[(start + n) % all.length]!;
    const out: JournalKept[] = [];
    let begun = false;
    const before = spent;
    try {
      const fills = await ask({ type: 'userFillsByTime', user: account, startTime: now - FILLS_DAYS * 86_400_000, endTime: now, aggregateByTime: false });
      const fillsWeight = spent - before;
      /* A full page holds the oldest of the days, not the newest: an account that busy is kept by its own visits of the page. */
      if (Array.isArray(fills) && fills.length >= FILLS_PAGE) throw new PassOver();
      const trades = closedTradesOf(fills, account).filter((t) => (t.closedAt ?? 0) >= since);
      const list = trades.length ? await store.all(account) : { kept: [], barred: new Set<string>() };
      const unread = new Set(list.kept.filter((k) => !k.fundingRead && ownFundingKnown(k.coin)).map((k) => k.id));
      const wanted = trades.filter((t) => !list.barred.has(keptIdOf(t)));
      const kin = trades.filter((t) => list.barred.has(keptIdOf(t)) && unread.has(keptIdOf(t)) && (t.closedAt ?? now) <= now - FUNDING_SETTLE_MS);
      const fees = builderFeesOf(fills);
      const venuePnl = venuePnlOf(fills);
      /* The funding beside the new trades' orders and one trade's candles; with no page left for it, the funding alone. */
      const beside = pagesIn(most - spent - (wanted.length ? ORDERS_MOST + CANDLES_MOST : 0));
      let pages = beside;
      let topUp = beside && kin.length ? fundable(fills, account, kin, beside, now) : [];
      let alone = false;
      if (!beside && kin.length) {
        const rest = pagesIn(most - spent);
        const these = rest ? fundable(fills, account, kin, rest, now) : [];
        /* At most once in `FUND_ALONE_MS` an account's funding takes the run from its new trades: neither waits for ever. */
        if (these.length && (!wanted.length || (await store.hit(`fund:${account}`, 1, FUND_ALONE_MS, now)))) {
          alone = true;
          pages = rest;
          topUp = these;
        }
      }
      if (!wanted.length && !topUp.length) begun = true;
      else {
        let funding = { kept: NO_FUNDING, whole: false, reads: 0 };
        if (topUp.length) {
          /* The trades kept without their funding: read now, kept again with it. */
          const keys = new Set([...topUp, ...(alone ? [] : wanted)].map(tradeKey));
          funding = await readTradesFunding(ask, account, fills, NO_FUNDING, now, pages, (t) => keys.has(tradeKey(t))).catch(() => funding);
          begun = true;
          const body = fundingBodyOf(funding.kept.rows);
          for (const trade of topUp) {
            const closedAt = trade.closedAt ?? now;
            if (!fundingReadFor({ coin: trade.coin, openedAt: trade.openedAt, closedAt }, funding.kept, now)) continue;
            const was = list.kept.find((k) => k.id === keptIdOf(trade));
            const made = keptOf({ trade, funding: body, fundingRead: true, builderFees: fees, venuePnl, now });
            if (!was || !made) continue;
            await store.keep(account, [fundingOnly(was, made, now)]);
            funded += 1;
          }
        }
        if (wanted.length && !alone) {
          /* The orders right after the fills, with a trade's candles after them; else the account waits for the next run. */
          if (spent + ORDERS_MOST + CANDLES_MOST > most) {
            /* Not even a whole run would hold it: passed over, to the end of the queue — it never holds the others back. */
            if (fillsWeight + ORDERS_MOST + CANDLES_MOST > RUN_WEIGHT || before === 0) throw new PassOver();
            throw new RunSpent();
          }
          const orders = await ask({ type: 'historicalOrders', user: account });
          begun = true;
          /* The funding with what is left past one trade's candles, never at their cost — read above with the top-up. */
          if (!topUp.length) {
            const left = pagesIn(most - spent - CANDLES_MOST);
            const keys = new Set(wanted.map(tradeKey));
            if (left > 0) funding = await readTradesFunding(ask, account, fills, NO_FUNDING, now, left, (t) => keys.has(tradeKey(t))).catch(() => funding);
          }
          const fundingBody = fundingBodyOf(funding.kept.rows);
          for (const trade of wanted) {
            const span = keptSpanOf(trade, now);
            const candles = await ask({ type: 'candleSnapshot', req: { coin: trade.coin, interval: span.interval, startTime: span.start, endTime: span.end } });
            const closedAt = trade.closedAt ?? now;
            const made = keptOf({ trade, orders, funding: fundingBody, fundingRead: fundingReadFor({ coin: trade.coin, openedAt: trade.openedAt, closedAt }, funding.kept, now), candles, span, builderFees: fees, venuePnl, now });
            if (made) out.push(made);
          }
        }
      }
    } catch (error) {
      if (error instanceof PassOver) {
        /* Its turn is over: the run goes on with the next account. */
        passed += 1;
        begun = true;
      } else {
        /* Spent, or the venue silent: what was made of this account is kept below; the next run goes on. */
        stopped = true;
      }
    }
    if (out.length) {
      await store.keep(account, out);
      kept += out.length;
    }
    if (begun) visited += 1;
  }
  await store.setTurn((start + visited) % all.length);
  return { accounts: visited, kept, funded, passed, stopped, weight: spent };
}
