import { dcaFill } from '../../engine/bots/dca.ts';
import { legsFill } from '../../engine/bots/legs.ts';
import { trendEntered, trendExited } from '../../engine/bots/trend.ts';
import { withLine, type BotEnd, type PracticeBot, type PracticeDca, type PracticeLegs, type PracticeTrend } from './bot-store.ts';
import type { PaperTrade } from './types.ts';

/**
 * What a market's paper trades did to its bot — those not counted yet and none from before it began. Every fill
 * pays its fee into the run's rows (what the mandate counts), funding too. A DCA's buy is its resting order's; its stop
 * line on the book closing it ends it. A trend's entry is its order at the market, its stop closing it is a trade done and
 * it goes on. A close the bot asked for is its own; any other close, a TP, a liquidation end it: the market was its own.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */
export function botAfterTrades(
  bot: PracticeBot,
  trades: readonly PaperTrade[],
  book: Readonly<{ generation: number; seen: Set<string>; isMarket: (order: string | null) => boolean }>,
): Readonly<{ bot: PracticeBot; end: BotEnd | null; changed: boolean; filled: boolean }> {
  /* Earnings Guard holds no book; two legs read theirs leg by leg (`legsAfterTrades`). */
  if (bot.kind === 'earnings' || bot.kind === 'legs') return { bot, end: null, changed: false, filled: false };
  let next: PracticeDca | PracticeTrend = bot;
  let end: BotEnd | null = null;
  let changed = false;
  let filled = false;
  for (const t of trades) {
    const key = `${book.generation}:${t.id}`;
    if (book.seen.has(key)) continue;
    book.seen.add(key);
    if (t.t < bot.startedAt) continue;
    changed = true;
    const realised = Number(t.realised);
    if (t.cause === 'funding') {
      next = { ...next, funding: next.funding + realised, rows: [...next.rows, { time: t.t, pnl: realised, key: `f:${key}` }] };
      continue;
    }
    if (t.cause === 'rejected') {
      end ??= 'REJECTED';
      next = withLine(next, t.t, 'rejected', { price: t.price });
      continue;
    }
    const price = Number(t.price);
    const size = Number(t.size);
    const fee = Number(t.fee);
    next = { ...next, fees: next.fees + fee, realised: next.realised + realised, fills: next.fills + 1, rows: [...next.rows, { time: t.t, pnl: realised - fee, key: `t:${key}` }] };
    next = withLine(next, t.t, 'fill', { cause: t.cause, side: t.side, price: t.price, size: t.size, fee: t.fee, realised: t.realised });
    filled = true;
    if (t.cause === 'liquidation') {
      end = 'LIQUIDATED';
      continue;
    }
    if (next.kind === 'dca') {
      if (t.cause === 'limit' && !book.isMarket(t.order) && t.side === 'buy' && next.state.resting) {
        next = { ...next, state: dcaFill(next.params, next.state, { key: next.state.resting.key, price, size }) };
        continue;
      }
      if (t.cause === 'stop_loss') end ??= 'STOP_LINE';
      else if ((t.cause === 'close' || t.cause === 'market') && next.expect === 'close') end ??= 'STOP_LINE';
      else end ??= 'CLOSED';
      continue;
    }
    const pending = next.pending;
    if (book.isMarket(t.order) && t.cause !== 'close' && pending && !next.state.position) {
      next = { ...next, pending: null, entryFee: fee, state: trendEntered(next.state, { side: pending.side, price, size, stop: pending.stop }) };
      continue;
    }
    if (next.state.position && (t.cause === 'stop_loss' || ((t.cause === 'close' || t.cause === 'market') && next.expect === 'close'))) {
      const flat = Math.abs(Number(t.position_after)) <= 1e-12;
      if (flat) next = { ...next, expect: null, state: trendExited(next.state, realised - fee - (next.entryFee ?? 0)), entryFee: 0 };
      continue;
    }
    end ??= 'CLOSED';
  }
  return { bot: next, end, changed, filled };
}

/**
 * What one leg's paper trades did to two legs: every fill pays its fee into the run's rows, funding too. The
 * thin leg's post-only fill is its resting order's; a fill at the market is the IOC out on that leg — its second leg, or
 * an exit. A fill the unit did not ask for — a close by hand, the Guard, a liquidation — ends it: the pair is broken, and
 * the runner closes what is left of it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */
export function legsAfterTrades(
  bot: PracticeLegs,
  coin: string,
  trades: readonly PaperTrade[],
  book: Readonly<{ generation: number; seen: Set<string>; isMarket: (order: string | null) => boolean }>,
): Readonly<{ bot: PracticeLegs; end: BotEnd | null; changed: boolean }> {
  const leg = coin === bot.coin ? 'a' : coin === bot.other ? 'b' : null;
  if (!leg) return { bot, end: null, changed: false };
  let next: PracticeLegs = bot;
  let end: BotEnd | null = null;
  let changed = false;
  for (const t of trades) {
    const key = `${coin}:${book.generation}:${t.id}`;
    if (book.seen.has(key)) continue;
    book.seen.add(key);
    if (t.t < bot.startedAt) continue;
    changed = true;
    const realised = Number(t.realised);
    if (t.cause === 'funding') {
      next = { ...next, funding: next.funding + realised, rows: [...next.rows, { time: t.t, pnl: realised, key: `f:${key}` }] };
      continue;
    }
    if (t.cause === 'rejected') {
      end ??= 'REJECTED';
      next = withLine(next, t.t, 'rejected', { price: t.price, coin });
      continue;
    }
    const price = Number(t.price);
    const size = Number(t.size);
    const fee = Number(t.fee);
    next = { ...next, fees: next.fees + fee, realised: next.realised + realised, fills: next.fills + 1, rows: [...next.rows, { time: t.t, pnl: realised - fee, key: `t:${key}` }] };
    next = withLine(next, t.t, 'fill', { coin, cause: t.cause, side: t.side, price: t.price, size: t.size, fee: t.fee, realised: t.realised });
    if (t.cause === 'liquidation') {
      end = 'LIQUIDATED';
      continue;
    }
    const s = next.state;
    const resting = s.resting && s.resting.leg === leg ? s.resting : null;
    if (t.cause === 'limit' && !book.isMarket(t.order) && resting) {
      next = { ...next, state: legsFill(next.params, s, { key: resting.key, size, price }) };
      continue;
    }
    const ioc = s.ioc.find((o) => o.leg === leg && (o.side === 'buy') === (t.side === 'buy'));
    if (ioc && (book.isMarket(t.order) || t.cause === 'close' || t.cause === 'market')) {
      next = { ...next, state: legsFill(next.params, s, { key: ioc.key, size, price }) };
      continue;
    }
    end ??= 'CLOSED';
  }
  return { bot: next, end, changed };
}
