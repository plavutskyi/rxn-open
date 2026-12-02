/**
 * Hyperliquid as its testnet answered, for the tests of RXN's own TWAP and trailing stop: the page's trade tools over a
 * made-up venue that answers in the recorded shapes (`hl-recorded.json`) — and, where a test asks, fails the way the
 * real one does: an answer lost after the order executed (a 5xx, a 429, a timeout), a request that lands late, an order
 * the venue has not heard of yet, an info node frozen behind the venue, reads of its status or its fills that fail, a
 * cancel that does not go.
 *
 * Its clock never goes back: the engine's own waits move it on (`sleep`), and a test or a drive that names an earlier
 * moment finds the clock where it is. The venue refuses an action that comes past its expiry, as Hyperliquid does.
 */

import { readFileSync } from 'node:fs';

import { IntentEngine } from '../../../engine/intent.ts';
import { createTradeTools } from '../../trading/tools/tools.ts';
import { twapRun } from '../runs.ts';
import { toolsPort } from '../tools-port.ts';
import { twapStep } from '../twap-run.ts';

const REC = JSON.parse(readFileSync(new URL('./hl-recorded.json', import.meta.url), 'utf8'));
const USER = '0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7';
const BUILDER = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';
const T0 = 1_800_000_000_000;
const copy = (value) => JSON.parse(JSON.stringify(value));

const META = [
  { universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }, { name: 'ETH', szDecimals: 4, maxLeverage: 25 }] },
  [
    { markPx: '100000', midPx: '100000', oraclePx: '100000', funding: '0.0000125', openInterest: '100', prevDayPx: '99000', dayNtlVlm: '1000000000' },
    { markPx: '2000', midPx: '2000', oraclePx: '2000', funding: '0.0000125', openInterest: '1000', prevDayPx: '1990', dayNtlVlm: '500000000' },
  ],
];

/**
 * Hyperliquid as its testnet answered: an immediate-or-cancel fills at the middle with the recorded answer's shape — or,
 * where `misses` names its turn, the recorded «could not immediately match»; a stop waits for its trigger; a cancel
 * succeeds. Every fill is written to the account's fills in the recorded fill's shape, with its fee and RXN's.
 *
 * The failures a test may ask for, as the real venue has them:
 * - `lose` — turns of immediate-or-cancel orders (or `loseAll`) whose answer is lost after the order executed: the
 *   request throws as a 5xx, a 429 or a timeout does (`lostAs`), the fill is on the account all the same.
 * - `drop` — turns whose request throws and whose order never reached the book (a 429 that refused it).
 * - `late` — turns whose request times out here and lands on the venue that many ms later: executed then, unless its
 *   expiry is past by then — refused, as Hyperliquid refuses an action that comes late. Without an expiry it lands.
 * - `loseStops` — a stop's answer lost after it was placed.
 * - `lateStops` — turns of stops whose request times out here and lands that many ms later: placed then, unless its
 *   expiry is past by then — refused, as Hyperliquid refuses an action that comes late.
 * - `failCancels` — how many cancels throw a 502 and do nothing (`Infinity` — all). A cancel that goes is executed on the
 *   venue as it stands — never on a lagging node's view: an order not standing is answered as Hyperliquid answers it,
 *   «Order was never placed, already canceled, or filled.».
 * - `unheardUntil` — until this clock the venue answers «unknownOid» for every order: its status lags its book.
 * - `frozen` — `{ from, until, clock }`: while the clock is in it, the info node answers as it stood at `from` — an order
 *   placed since is «unknownOid», a fill since is not among the fills; its clock reads `from` too, or — with `clock:
 *   'fresh'` — the time now: the node's orders and fills behind while the clock it says is its server's own.
 * - `statusDown`, `fillsDown`, `clockDown` — the reads of an order's status, of the fills, of the account's state fail.
 * - `fillsLagMs` — a fill shows in the account's fills only this long after it happened.
 * - `chainLagMs` — the blocks an action lands in are this far behind the clock the info node says: an expiry is checked
 *   against the block's time, so a request held on its way may still land after that clock read past its expiry.
 * - `onInfo` — told of every read as it comes in: a test's moment for something to happen meanwhile (a «Panic» elsewhere).
 * - `onSign` — told while the key signs an action: the moment between the engine's preflight and the send.
 * - `engine` — the engine's own options (its grace after an expiry, …), where a test names them.
 */
function replay(state = {}) {
  const s = {
    mid: 2_000,
    position: 0,
    misses: new Set(),
    lose: new Set(),
    loseAll: false,
    lostAs: '502 Bad Gateway',
    drop: new Set(),
    late: new Map(),
    loseStops: false,
    lateStops: new Map(),
    failCancels: 0,
    unheardUntil: -Infinity,
    frozen: null,
    statusDown: false,
    fillsDown: false,
    clockDown: false,
    fillsLagMs: 0,
    chainLagMs: 0,
    orders: new Map(),
    fills: [],
    sent: [],
    posts: [],
    landing: [],
    refusedLate: 0,
    cancelled: [],
    ...state,
  };
  let oid = 70_000_000_000;
  let nonce = 0;
  let clock = T0;
  let orderTurn = 0;
  let stopTurn = 0;
  /** The moment the info node answers as of: now, or the moment it froze at. */
  const asOf = () => (s.frozen && clock >= s.frozen.from && clock < s.frozen.until ? s.frozen.from : clock);
  /** The clock the info node says (`clearinghouseState.time`): as of its state, or its server's own time now. */
  const saidClock = () => (s.frozen?.clock === 'fresh' ? clock : asOf());
  /** The time of the block an action lands in, which its expiry is checked against: the clock, or behind it (`chainLagMs`). */
  const chainAt = (at) => at - s.chainLagMs;

  /** An immediate-or-cancel order executed now: filled at the middle, unless its turn finds nothing — then its status says so. */
  function execute(o, turn) {
    if (s.misses.has(turn)) {
      s.orders.set(o.c, { coin: 'ETH', side: o.b ? 'B' : 'A', limitPx: o.p, sz: o.s, origSz: o.s, status: 'iocCancelRejected', oid: ++oid, placedAt: clock });
      return copy(REC.orderNoMatch);
    }
    const answer = copy(REC.orderFilled);
    const px = String(s.mid);
    answer.response.data.statuses[0].filled = { totalSz: o.s, avgPx: px, oid: ++oid, cloid: o.c };
    /* Hyperliquid's fee and RXN's 2 bps, in the recorded fill's shape. */
    const notional = Number(o.s) * s.mid;
    const fill = { ...copy(REC.fill), coin: 'ETH', px, sz: o.s, side: o.b ? 'B' : 'A', oid, cloid: o.c, fee: String(notional * 0.00045 + notional * 0.0002), builderFee: String(notional * 0.0002), time: clock };
    s.fills.push(fill);
    s.position += (o.b ? 1 : -1) * Number(o.s);
    s.orders.set(o.c, { coin: 'ETH', side: o.b ? 'B' : 'A', limitPx: o.p, sz: '0.0', origSz: o.s, status: 'filled', oid, placedAt: clock });
    return answer;
  }

  /** A stop placed on the venue: waiting for its trigger. */
  function placeStop(o, at) {
    s.orders.set(o.c, { coin: 'ETH', side: o.b ? 'B' : 'A', limitPx: o.p, sz: o.s, origSz: o.s, triggerPx: o.t.trigger.triggerPx, status: 'open', oid: ++oid, placedAt: at, trigger: true });
  }

  /** Requests on their way that reach the venue by now: each executed, or refused past its expiry. */
  function land() {
    for (const item of [...s.landing]) {
      if (item.at > clock) continue;
      s.landing.splice(s.landing.indexOf(item), 1);
      if (item.expiresAfter !== undefined && item.expiresAfter !== null && chainAt(item.at) > item.expiresAfter) {
        s.refusedLate += 1;
        continue;
      }
      if (item.stop) placeStop(item.order, item.at);
      else execute(item.order, item.turn);
    }
  }

  const io = {
    user: USER,
    async sign(action, expiresAfter) {
      await s.onSign?.(action);
      return { nonce: ++nonce, signature: { r: '0x1', s: '0x2', v: 27 }, expiresAfter };
    },
    async post(body) {
      land();
      const a = body.action;
      s.sent.push(copy(a));
      s.posts.push({ action: copy(a), expiresAfter: body.expiresAfter, at: clock });
      /* Hyperliquid refuses an action that reaches it past its expiry. */
      if (body.expiresAfter !== undefined && chainAt(clock) > body.expiresAfter) return { status: 'err', response: 'Action expired' };
      if (a.type === 'order') {
        const o = a.orders[0];
        if ('trigger' in o.t) {
          const turn = stopTurn++;
          if (s.lateStops.has(turn)) {
            s.landing.push({ order: o, turn, at: clock + s.lateStops.get(turn), expiresAfter: body.expiresAfter, stop: true });
            throw new Error('The operation timed out');
          }
          placeStop(o, clock);
          if (s.loseStops) throw new Error(s.lostAs);
          return copy(REC.orderWaiting);
        }
        const turn = orderTurn++;
        if (s.drop.has(turn)) throw new Error('429 Too Many Requests');
        if (s.late.has(turn)) {
          s.landing.push({ order: o, turn, at: clock + s.late.get(turn), expiresAfter: body.expiresAfter });
          throw new Error('The operation timed out');
        }
        const answer = execute(o, turn);
        /* Executed, and the answer never came back. */
        if (s.loseAll || s.lose.has(turn)) throw new Error(s.lostAs);
        return answer;
      }
      if (a.type === 'cancelByCloid') {
        if (s.failCancels > 0) {
          s.failCancels -= 1;
          throw new Error('502 Bad Gateway');
        }
        /* Executed on the venue as it stands: an order that stands comes off; one that does not is said so. */
        const statuses = a.cancels.map((c) => {
          const kept = s.orders.get(c.cloid);
          if (!kept || kept.status !== 'open') return { error: 'Order was never placed, already canceled, or filled.' };
          kept.status = 'canceled';
          return 'success';
        });
        s.cancelled.push(...a.cancels.map((c, i) => ({ cloid: c.cloid, at: clock, said: statuses[i] })));
        return statuses.every((x) => x === 'success') ? copy(REC.cancelSuccess) : { status: 'ok', response: { type: 'cancel', data: { statuses } } };
      }
      if (a.type === 'updateLeverage') return { status: 'ok', response: { type: 'default' } };
      return { status: 'err', response: `unknown ${a.type}` };
    },
    async info(body) {
      land();
      s.onInfo?.(body);
      switch (body.type) {
        case 'metaAndAssetCtxs': {
          const meta = copy(META);
          meta[1][1] = { ...meta[1][1], markPx: String(s.mid), midPx: String(s.mid) };
          return meta;
        }
        case 'clearinghouseState': {
          if (s.clockDown) throw new Error('503 Service Unavailable');
          const positions = s.position === 0 ? [] : [{ position: { coin: 'ETH', szi: String(s.position), entryPx: '2000', positionValue: String(Math.abs(s.position) * s.mid), unrealizedPnl: '0', liquidationPx: s.position > 0 ? '1500' : '2500', marginUsed: '100', leverage: { type: 'cross', value: 5 }, returnOnEquity: '0', cumFunding: { sinceOpen: '0' } } }];
          return { marginSummary: { accountValue: '1000' }, crossMarginSummary: { accountValue: '1000' }, crossMaintenanceMarginUsed: '0', withdrawable: '1000', assetPositions: positions, time: saidClock() };
        }
        case 'frontendOpenOrders':
          return [...s.orders.entries()]
            .filter(([, o]) => o.status === 'open' && o.placedAt <= asOf())
            .map(([cloid, o]) => ({ coin: o.coin, side: o.side, limitPx: o.limitPx, sz: o.sz, oid: o.oid, timestamp: o.placedAt, origSz: o.origSz, cloid, orderType: o.trigger ? 'Stop Market' : 'Limit', isTrigger: Boolean(o.trigger), triggerPx: o.triggerPx ?? '0.0', reduceOnly: Boolean(o.trigger) }));
        case 'l2Book': {
          const level = (px) => ({ px: String(px), sz: '50', n: 3 });
          return { coin: body.coin, time: clock, levels: [Array.from({ length: 10 }, (_, i) => level(s.mid - 0.1 * (i + 1))), Array.from({ length: 10 }, (_, i) => level(s.mid + 0.1 * (i + 1)))] };
        }
        case 'orderStatus': {
          if (s.statusDown) throw new Error('503 Service Unavailable');
          if (clock < s.unheardUntil) return { status: 'unknownOid' };
          const kept = s.orders.get(body.oid);
          if (!kept || kept.placedAt > asOf()) return { status: 'unknownOid' };
          const answer = copy(REC.orderStatus);
          Object.assign(answer.order.order, { coin: kept.coin, side: kept.side, limitPx: kept.limitPx, sz: kept.sz, origSz: kept.origSz, oid: kept.oid, cloid: body.oid, isTrigger: kept.triggerPx !== undefined, triggerPx: kept.triggerPx ?? '0.0' });
          answer.order.status = kept.status;
          return answer;
        }
        case 'userFillsByTime':
          if (s.fillsDown) throw new Error('503 Service Unavailable');
          return copy(s.fills.filter((f) => f.time + s.fillsLagMs <= clock && f.time <= asOf()));
        case 'userRateLimit':
          return copy(REC.rateLimit);
        case 'userAbstraction':
          return 'default';
        default:
          return null;
      }
    },
    now: () => clock,
    async sleep(ms) {
      clock += ms;
    },
  };
  const tools = createTradeTools({ io, ...(s.engine ? { engine: new IntentEngine(io, s.engine) } : {}), builder: () => ({ address: BUILDER, approvedTenths: 50 }), rates: () => ({ taker: 0.00045, maker: 0.00015 }) });
  const port = toolsPort({ tools: () => tools, owner: () => USER, mid: () => s.mid, mark: () => s.mid, terms: () => ({ leverage: 5, margin: 'cross' }), now: () => clock });
  /* The clock never goes back: an earlier moment named finds it where it is. */
  return { s, tools, port, setClock: (at) => (clock = Math.max(clock, at)), clock: () => clock };
}

/** Coins of the orders sent, by kind: what went to the venue, whatever it answered. */
const sentCoins = (s) => s.sent.filter((a) => a.type === 'order' && !('trigger' in a.orders[0].t)).reduce((sum, a) => sum + Number(a.orders[0].s), 0);
/** Coins the account bought: the fills. */
const filledCoins = (s) => s.fills.reduce((sum, f) => sum + Number(f.sz), 0);

const ETH_PLAN = { side: 'long', total: 0.1, durationMs: 300_000, stepMs: 30_000, bandBps: 30, mid: 2_000, szDecimals: 4, startAt: T0 };
const newTwap = (plan) => twapRun({ id: 'own-test', place: 'live', owner: USER, coin: 'ETH', szDecimals: 4, side: plan.side, reduceOnly: false, plan, now: T0 });

/**
 * Steps a run every half second until it ends or `until`, as the tab's loop does. A step's own waits (the engine asking
 * after a lost answer) move the venue's clock on: the next step is half a second after where the clock stands, never
 * back at a moment already past.
 */
async function drive(run, port, setClock, from, until, step = twapStep) {
  let r = run;
  let at = setClock(from);
  while (at <= until && r.state === 'running') {
    r = await step(r, port, at);
    at = setClock(at + 500);
  }
  return r;
}


export { BUILDER, drive, ETH_PLAN, filledCoins, newTwap, REC, replay, sentCoins, T0, USER };
