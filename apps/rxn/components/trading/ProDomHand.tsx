'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { problemWords } from '@/lib/trading/words';
import { spotProblemWords, spotTradeWords, type SpotNames } from '@/lib/trading/spot-words';
import { leverageOf, marginOf, tradeLeverage } from '@/lib/trading/form';
import { useForm } from '@/lib/trading/form-store';
import { accountFor, liveMarket, useTrading } from '@/lib/trading/store';
import { warmWriteSocket } from '@/lib/trading/venue';
import { heldTerms, type DepthBook } from '@/lib/trading/tools/quote';
import type { OrderRequest, ToolOutcome } from '@/lib/trading/tools/types';
import { useMarket } from '@/lib/market/store';
import { chartFeed } from '@/lib/chart/feed';
import { SPOT_TRADE } from '@/lib/network';
import { proFeeds } from '@/lib/prodom/feed';
import { lendProHand, setProHoldings, type ProAnswer, type ProHand, type ProTarget } from '@/lib/prodom/hand';
import { freshRefusal, liveHoldings, spotRest, type StoreNote } from '@/lib/prodom/live';
import { setDaySource } from '@/lib/prodom/risk';
import { lendLiveTerms } from '@/lib/prodom/terms';
import { DAY_STABLES, dayBounds } from '@/engine/day-limit';
import { deskOpenResult, liveSpotDay, perpDayFills, spotDayFills, spotDayResult, twapAhead } from '@/engine/desk-risk';
import { dayStart, spotMidNow } from '@/lib/prodom/day-start';
import { dayMoves, type DayBalances } from '@/lib/prodom/day-moves';
import { freshBid } from '@/lib/prodom/spot-price';
import { ownAhead } from '@/lib/prodom/own-ahead';
import { useSpot } from '@/lib/spot/store';
import { SAFETY } from '@/lib/network';
import { dropSent } from '@/lib/plan/safety-read';
import { deskSafety, flipRequest, type DeskSafety } from '../plan/safety-desk';
import { takerRateOn, useTradeT } from './hooks';
import { useAccess } from './parts';

/**
 * The pro order books' live hand (`RXN_PRO_DESK`): what a book places, moves and cancels goes through the
 * trading store — the trade tools underneath, the RXN key's signature, the builder's code on every order that carries
 * RXN's fee — the same way the terminal's own orders go. The book asks the person itself when its settings say so; this
 * hand only sends.
 *
 * - **Perpetuals** (HIP-3 markets among them): a press is a post-only limit (`Alo`, which the venue cancels rather than
 *   let it take) or an order at the market, at the ticket's leverage and margin — a held position's own where there is
 *   one; the middle button a stop at the market, or the position's stop-loss; a drag a modify; Close and Reverse the
 *   store's own close and flip; a right press or «cancel all» one cancel of every order named.
 * - **Spot**: a post-only limit or an order at the market through the spot ticket's own path (`placeSpot`), with the
 *   age of the book the person clicked (`BOOK_QUIET_MS` refuses an old one); a drag is a cancel and a new limit (spot has
 *   no modify) for what was left of the old order, read from Hyperliquid after the cancel — never the size a list read
 *   before it — and when the new limit does not stand, the book is told that the old one is gone; Close sells the free
 *   coins at the market. Spot has no stops and no shorts, and trades only where the build names it (`RXN_SPOT_TRADE`).
 * - **Each order holds a lock of its own** (`alone`): a second limit never waits for the first; Panic and an open wallet
 *   still stop every one.
 * - **Nothing is refused without a reason**: a market the trading list does not hold yet, a pair with no order id, a
 *   close with no free coins, spot off in this build — each comes back as a reason the book says in the person's language
 *   (`why:` codes). A call the store answered with nothing is said by the line it wrote for that call alone: never an old
 *   line of another order.
 * - **One hand while it stands**: whether it may trade now is read at the press, so «Turn on trading» does not make a
 *   new hand — the books keep the account's orders and position through it.
 *
 * It draws nothing; it tells the books what the account holds on every market — spot's coins held with or without an
 * order on the pair.
 */

function bookOf(coin: string): DepthBook | null {
  try {
    return chartFeed().peekBook?.(coin, 'full')?.book ?? null;
  } catch {
    return null;
  }
}

/** A refusal the book words itself: `why:<code>` (`prodom.why.<code>` in the person's language). */
const refused = (code: 'NO_MARKET' | 'NO_ASSET' | 'NO_FREE' | 'SPOT_STOP' | 'SPOT_REVERSE' | 'SPOT_OFF' | 'MOVE_FILLED' | 'UNKNOWN'): ProAnswer => ({ ok: false, ms: null, said: `why:${code}` });

/**
 * The venue's or the store's answer as the book says it — a refusal always with its reason, never an empty one. With no
 * outcome, only the store's line written for this call counts (`freshRefusal`): `before` is the line standing when the
 * call began, `coin` the market the store writes it on.
 */
function answerOf(outcome: ToolOutcome | null, before: StoreNote, coin: string): ProAnswer | null {
  const fresh = () => freshRefusal(before, useTrading.getState().note, coin);
  if (!outcome) {
    const said = fresh();
    return said ? { ok: false, ms: null, said } : null;
  }
  if (outcome.ok) return { ok: true, ms: null, said: null };
  const text = outcome.problems[0] ? problemWords(outcome.problems[0]) : (fresh() ?? '');
  return { ok: false, ms: null, said: text.trim() ? text : 'why:UNKNOWN' };
}

/** A store call answered as the book says it: the store's line standing before it is kept, so an old one is never this call's. */
function asked(coin: string, call: () => Promise<ToolOutcome | null>): Promise<ProAnswer | null> {
  const before = useTrading.getState().note;
  return call().then((outcome) => answerOf(outcome, before, coin));
}

/**
 * A perpetual's order the safety catch let go, sent: refused, it is no longer counted among the orders sent; gone with
 * a warning, the book says it beside the order. With nothing to count or say, the store's answer as it is.
 */
function sentSafely(safe: DeskSafety, send: () => Promise<ProAnswer | null>): Promise<ProAnswer | null> {
  if (safe.sent === null && !safe.note) return send();
  return send().then((answer) => {
    if (!answer?.ok) dropSent(safe.sent);
    return answer?.ok && safe.note ? { ...answer, warn: safe.note } : answer;
  });
}

/**
 * Reverse: the store's own flip. With the safety catch a flip is asked first as the order it is — twice the position, the
 * other way, at the market — since it opens a trade the other way; a build without it sends the flip as before.
 */
function reverseLive(coin: string, words: Parameters<typeof deskSafety>[2]): Promise<ProAnswer | null> {
  const send = () => asked(coin, () => useTrading.getState().flip(coin));
  if (!SAFETY) return send();
  const request = flipRequest(coin);
  const safe = request ? deskSafety(request, bookOf(coin), words) : null;
  if (safe && !safe.ok) return Promise.resolve({ ok: false, ms: null, said: safe.why ?? 'why:UNKNOWN' });
  return safe ? sentSafely(safe, send) : send();
}

/** The request for a perpetual's press: the ticket's leverage and margin, a held position's where there is one. */
function perpRequest(target: ProTarget, base: Pick<OrderRequest, 'side' | 'type' | 'tif' | 'price' | 'trigger' | 'stopMarket' | 'reduceOnly'> & { size: number }): OrderRequest | null {
  const st = useTrading.getState();
  const listed = st.markets?.find((m) => m.coin === target.coin);
  if (!listed) return null;
  const market = liveMarket(listed, useMarket.getState().ctx[target.coin]);
  const held = heldTerms(accountFor(st.accounts, target.coin), target.coin);
  const form = useForm.getState().form;
  return { coin: target.coin, side: base.side, type: base.type, ...(base.tif ? { tif: base.tif } : {}), ...(base.price != null ? { price: base.price } : {}), ...(base.trigger != null ? { trigger: base.trigger, stopMarket: true } : {}), size: { coins: base.size }, leverage: tradeLeverage(form, market, held), margin: marginOf(form, market, held), reduceOnly: base.reduceOnly ?? false };
}

function spotNames(target: ProTarget): SpotNames {
  return { base: target.base, quote: target.quote, pair: `${target.base}/${target.quote}` };
}

/** `moved` — a resting order placed again at a new price: the page's own limits weighed it when it first went. */
function spotSend(target: ProTarget, side: 'buy' | 'sell', type: 'limit' | 'market', coins: number, price: number | null, moved = false): Promise<ProAnswer | null> {
  /* Spot trades open only where the build names it: the store would answer nothing, the book says why. */
  if (!SPOT_TRADE) return Promise.resolve(refused('SPOT_OFF'));
  if (target.asset === null) return Promise.resolve(refused('NO_ASSET'));
  const feeds = proFeeds();
  const view = feeds.read(target.coin);
  const book = view ? { bids: view.bids, asks: view.asks } : null;
  /* How long ago the book the person clicked last spoke: past `BOOK_QUIET_MS` the engine sends nothing. */
  const priceAgeMs = feeds.fresh(target.coin).ageMs;
  const mid = target.bid !== null && target.ask !== null ? (target.bid + target.ask) / 2 : (target.bid ?? target.ask);
  const names = spotNames(target);
  const before = useTrading.getState().note;
  return useTrading
    .getState()
    .placeSpot({ side, type, ...(type === 'limit' ? { tif: 'Alo' as const, price } : {}), amount: { coins } }, { pair: { asset: target.asset, coin: target.coin, base: target.base, quote: target.quote, szDecimals: target.szDecimals }, mid, book, priceAgeMs, perp: target.perp, alone: true, ...(moved ? { moved: true } : {}), words: (o) => spotTradeWords(o, side, names) })
    .then((outcome) => {
      if (!outcome) return answerOf(null, before, target.perp);
      if (outcome.ok) return { ok: true, ms: null, said: null };
      const text = outcome.problems[0] ? spotProblemWords(outcome.problems[0], names) : '';
      return { ok: false, ms: null, said: text.trim() ? text : 'why:UNKNOWN' };
    });
}

/** How long spot's day as last read stands while the ledger is read again after the balances moved, ms. */
const SPOT_KEPT_MS = 5_000;

export default function ProDomHand() {
  const t = useTradeT();
  /* The safety catch's words, read at the press through a ref as the hand's other words are. */
  const ts = useT('safety');
  const format = useFormat();
  const safetyWords = useRef({ ts, f: format });
  safetyWords.current = { ts, f: format };
  const { access } = useAccess();
  const busy = useTrading((st) => st.busy);
  const orders = useTrading((st) => st.orders);
  const accounts = useTrading((st) => st.accounts);
  const spot = useTrading((st) => st.spot);
  const pending = useTrading((st) => st.pending);
  const markets = useTrading((st) => st.markets);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const read = useSpot((st) => st.read);
  const fills = useTrading((st) => st.fills);
  const spotFills = useTrading((st) => st.spotFills);
  const twaps = useTrading((st) => st.twaps);
  const owner = useTrading((st) => st.owner);

  // What a new position goes with and what backs an order, for the books' panels (`lib/prodom/terms.ts`): the ticket's
  // leverage and the person's word on liquidation, the account's free dollars, each position's own leverage — lent
  // while this hand stands, as its orders and its day are.
  const ticket = useForm((st) => st.form);
  const consent = useForm((st) => st.consent);
  const account = useTrading((st) => st.account);
  useEffect(() => {
    lendLiveTerms({
      leverageOf: (coin, maxLeverage) => leverageOf(ticket, { coin, maxLeverage }),
      heldAt: (coin) => {
        const held = account?.positions.find((p) => p.coin === coin);
        return held && Number(held.leverage) > 0 ? Number(held.leverage) : null;
      },
      free: account && Number.isFinite(account.withdrawable) ? account.withdrawable : null,
      consent,
      set: (leverage) => useForm.getState().set({ leverage }),
      agree: () => useForm.getState().agree(),
    });
  }, [ticket, consent, account]);
  useEffect(() => () => lendLiveTerms(null), []);

  // What the account holds on each market, for the books' rows: spot's coins held whether or not an order rests on the pair.
  useEffect(() => {
    const byKey = liveHoldings({
      orders,
      positions: Object.values(accounts ?? {}).flatMap((account) => account.positions),
      spotPairs: read?.markets ?? [],
      balances: spot?.balances ?? null,
      pending,
      exitRate: (coin) => takerRateOn(markets?.find((m) => m.coin === coin) ?? null, profile, config),
    });
    setProHoldings('live', null, byKey);
  }, [orders, accounts, spot, pending, markets, profile, config, read]);

  /* When the spot balances came, on Hyperliquid's clock: a ledger row later than them is not in them yet. */
  const spotAt = useRef<number | null>(null);
  /* Spot's day as last read, kept while the ledger catches up with a change of the balances. */
  const lastSpot = useRef<Readonly<{ result: number; at: number; since: number; owner: string | null }> | null>(null);
  useEffect(() => {
    spotAt.current = useTrading.getState().tools()?.engine.venueNow() ?? null;
  }, [spot]);

  /* The account's day for the desk's risk limits: every fill Hyperliquid gave — the perpetuals' with what each closed
     less its fees, spot's as trades (`engine/desk-risk.ts`) — and the open result, counted as Demo's is
     (`deskOpenResult`): the positions' result, and spot's day from its start (`spotDayResult`) — each coin held at
     midnight at its price then (`dayStart`), today's buys and sales at their prices, today's moves with no trade (sent,
     staked, bridged) at what they were worth (`dayMoves`), all valued now at the best bid of a fresh book, or at the
     pair's middle now where none shows one (`spotMidNow`). Midnight, today's spot trades and every price are read as the
     limits ask, never kept from when this ran. Not read until the fills are, nor while a spot fill of today cannot be
     said in dollars, nor while a price is not read, nor while the ledger is not: not read is not zero. TWAPs that open —
     Hyperliquid's and RXN's own — have the slices they have still to send counted as orders that may still fill
     (`twapAhead`, `ownAhead`). */
  useEffect(() => {
    const perps = Object.values(accounts ?? {}).flatMap((account) => account.positions.map((p) => p.pnl));
    const markets = read?.markets ?? [];
    const pairs = new Map(markets.map((m) => [m.coin, { base: m.base, quote: m.quote }]));
    const offset = (at: number) => new Date(at).getTimezoneOffset();
    const spotDayOf = (since: number) => (spotFills ? spotDayFills(spotFills, (coin) => pairs.get(coin) ?? null, since) : null);
    const first = spotDayOf(dayBounds(Date.now(), offset).since);
    const day = fills && first && first.foreign.length === 0 ? [...perpDayFills(fills), ...first.fills] : null;
    const balances = [...(spot?.balances.values() ?? [])];
    /* The coins held in spot as one key, dollars aside, and when they came on Hyperliquid's clock: the ledger is told with them. */
    const coinsHeld: DayBalances = {
      key: balances
        .filter((b) => b.total > 0 && !DAY_STABLES.has((b.coin ?? '').toUpperCase()))
        .map((b) => `${b.token}:${b.total}`)
        .sort()
        .join('|'),
      at: spotAt.current,
    };
    /* Whether the last read found a move of a kind the ledger's list does not know: said to the person as the reason. */
    let unknownKind = false;
    const open = (): number | null => {
      const now = Date.now();
      unknownKind = false;
      const since = dayBounds(now, offset).since;
      const spotDay = spotDayOf(since);
      if (spotFills && (!spotDay || spotDay.foreign.length > 0)) return null;
      const moves = dayMoves(owner, since, coinsHeld);
      /* The balances moved and the ledger is read again (a moment): spot's day as last read, the positions' now — kept
         `SPOT_KEPT_MS` at most, the same day only; never a loss or a gain the ledger has not caught up with. */
      if (moves === 'behind') {
        const last = lastSpot.current;
        return last && last.since === since && last.owner === owner && now - last.at < SPOT_KEPT_MS ? deskOpenResult(perps, last.result) : null;
      }
      if (!moves) return null;
      /* The best bid of a book that still speaks: a silent or dropped one tells nothing of the price now. */
      const bidOf = (coin: string): number | null => freshBid(coin, now);
      const priceOf = (coin: string) => spotMidNow(coin, now);
      const held = liveSpotDay(balances, markets, spotDay?.trades ?? [], { bidOf, priceOf, startOf: (coin) => dayStart(coin, since, () => bidOf(coin) ?? priceOf(coin) ?? null) }, moves.moves, moves.unknown);
      unknownKind = held.unread.some((u) => u.startsWith('?'));
      if (held.unread.length > 0) return null;
      const result = spotDayResult(held.coins, held.trades, held.moves);
      if (result.unread.length > 0) return null;
      lastSpot.current = { result: result.result, at: now, since, owner };
      return deskOpenResult(perps, result.result);
    };
    /* When the account was last read, as the trading store says it — not when this ran: a socket's word about a TWAP runs it
       in a hidden tab too, while the page's clock reads nothing. */
    setDaySource('live', { fills: day, open, ahead: () => twapAhead(twaps ?? [], Date.now()) + ownAhead('live'), at: () => useTrading.getState().accountsAt, unreadWhy: () => (unknownKind ? 'LEDGER' : null) });
  }, [fills, spotFills, accounts, read, spot, twaps, owner]);
  useEffect(() => () => setDaySource('live', null), []);

  /* Why the books cannot trade live now, in the ticket's own words: trading not turned on yet, or Panic running. Read at
     the press through a ref: the hand stays one while it stands, and «Turn on trading» never wipes what it told the books. */
  const blockedRef = useRef<string | null>(null);
  blockedRef.current = access !== 'ready' ? t('review.turnOn') : busy === 'panic' ? t('review.panic') : null;
  const hand: ProHand = useMemo(
    () => ({
      kind: 'live',
      /* The day's loss reached: every order that could open taken off, read fresh by the trade tools; said once there were any. */
      takeOff: async (words) => {
        const tools = useTrading.getState().tools();
        if (!tools) return null;
        const out = await tools.cancelOpening().catch(() => null);
        if (!out) return null;
        /* Those taken off are said even when some could not be: the rest is tried again shortly. */
        if (out.cancelled > 0) useTrading.getState().tell(words(out.cancelled), true);
        return out.ok ? out.cancelled : null;
      },
      blocked: () => blockedRef.current,
      prepare: (target) => {
        /* A HIP-3 market trades once its dex is in the trading list: the book asks for it as it opens. */
        const dex = target.kind === 'perp' && target.coin.includes(':') ? target.coin.slice(0, target.coin.indexOf(':')) : '';
        if (dex && !useTrading.getState().markets?.some((m) => m.coin === target.coin)) useTrading.getState().watch(dex);
      },
      place: (target, plan) => {
        if (target.kind === 'spot') {
          if (plan.kind === 'stop') return Promise.resolve(refused('SPOT_STOP'));
          return spotSend(target, plan.side, plan.kind, Number(plan.size), plan.kind === 'limit' ? Number(plan.price) : null);
        }
        const side = plan.side === 'buy' ? ('long' as const) : ('short' as const);
        const request =
          plan.kind === 'limit'
            ? perpRequest(target, { side, type: 'limit', tif: 'Alo', price: Number(plan.price), size: Number(plan.size), reduceOnly: plan.reduceOnly ?? false })
            : plan.kind === 'market'
              ? perpRequest(target, { side, type: 'market', size: Number(plan.size), reduceOnly: plan.reduceOnly })
              : perpRequest(target, { side, type: 'stop', trigger: Number(plan.trigger), size: Number(plan.size), reduceOnly: plan.reduceOnly });
        if (!request) return Promise.resolve(refused('NO_MARKET'));
        const send = () => asked(target.coin, () => useTrading.getState().place(request, { book: bookOf(target.coin), alone: true }));
        if (!SAFETY) return send();
        /* The safety catch, at once and on this device: «Strict» holds an order that adds risk; off it, what it
           found is said beside the order once it has gone. A close, a reduce and a stop never wait. */
        const safe = deskSafety(request, bookOf(target.coin), safetyWords.current);
        if (!safe.ok) return Promise.resolve({ ok: false, ms: null, said: safe.why ?? 'why:UNKNOWN' });
        return sentSafely(safe, send);
      },
      move: (target, oids, price) => {
        if (target.kind === 'perp') {
          const before = useTrading.getState().note;
          return Promise.all(oids.map((oid) => useTrading.getState().modify(target.coin, oid, Number(price)))).then((all) => answerOf(all.find((o) => o && !o.ok) ?? all[0] ?? null, before, target.coin));
        }
        /* Spot has no modify: each order cancelled, then what was left of it — read from Hyperliquid after the cancel, as
           a perpetual's modify reads its order fresh — placed again at the new price. Nothing left: nothing placed, and
           said. A new limit that does not stand is said as such: the old one is gone, the book must not look as if it moved. */
        if (!SPOT_TRADE) return Promise.resolve(refused('SPOT_OFF'));
        const listed = (useTrading.getState().orders ?? []).filter((o) => oids.includes(o.oid));
        return listed.reduce<Promise<ProAnswer | null>>(
          (chain, o) =>
            chain.then(async (last) => {
              if (last && !last.ok) return last;
              const gone = await asked(target.perp, () => useTrading.getState().cancelSpot({ coin: target.coin, asset: target.asset ?? 0, oid: o.oid, perp: target.perp }));
              /* Not cancelled — nothing placed: a new limit beside the old one would be two. */
              if (!gone || !gone.ok) return gone ?? refused('UNKNOWN');
              const left = await (useTrading.getState().tools()?.orderByOid(o.oid) ?? Promise.resolve(undefined)).catch(() => undefined);
              const rest = spotRest(left, o.size);
              if ('refuse' in rest) return rest.refuse === 'MOVE_FILLED' ? refused('MOVE_FILLED') : { ok: false, ms: null, said: `lost:why:${rest.refuse}` };
              const placed = await spotSend(target, o.side, 'limit', rest.place, Number(price), true);
              if (placed && !placed.ok) return { ok: false, ms: null, said: `lost:${placed.said ?? 'why:UNKNOWN'}` };
              return placed;
            }),
          Promise.resolve(null),
        );
      },
      cancel: (target, oids) => {
        if (oids.length === 0) return Promise.resolve(null);
        /* One action for every order named: a right press on a row with three orders, or «cancel all», is one cancel. */
        if (target.kind === 'spot') return asked(target.perp, () => useTrading.getState().cancelSpot({ coin: target.coin, asset: target.asset ?? 0, oid: oids[0]!, perp: target.perp, more: oids.slice(1) }));
        return asked(target.coin, () => useTrading.getState().cancelMarket(target.coin, false, oids));
      },
      close: (target) => {
        if (target.kind === 'perp') return asked(target.coin, () => useTrading.getState().close(target.coin));
        if (!SPOT_TRADE) return Promise.resolve(refused('SPOT_OFF'));
        const m = useSpot.getState().read?.markets.find((x) => x.coin === target.coin);
        const held = m ? useTrading.getState().spot?.balances.get(m.baseToken) : undefined;
        const free = held ? held.total - held.hold : 0;
        return free > 0 ? spotSend(target, 'sell', 'market', free, null) : Promise.resolve(refused('NO_FREE'));
      },
      reverse: (target) => (target.kind === 'perp' ? reverseLive(target.coin, safetyWords.current) : Promise.resolve(refused('SPOT_REVERSE'))),
    }),
    [],
  );
  useEffect(() => lendProHand('live', hand), [hand]);
  useEffect(() => warmWriteSocket(), []);
  return null;
}
