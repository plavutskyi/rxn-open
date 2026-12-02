'use client';

import { useEffect, useState } from 'react';
import { create } from 'zustand';
import type { ProKind } from '../../engine/prodom.ts';
import { dayBounds } from '../../engine/day-limit.ts';
import { DESK_RISK_OFF, DESK_SENT_MS, deskAction, deskActionCheck, deskDay, deskOrderOf, deskRestingIds, deskRiskCheck, deskRiskOf, deskRiskState, deskTrades, restingBeyond, type DayFill, type DeskAction, type DeskPlan, type DeskRisk, type DeskRiskState, type DeskRiskWhy, type DeskSent } from '../../engine/desk-risk.ts';
import { setOrderGate, type GateMode, type GateOrder, type GateStepWord } from '../order-gate.ts';
import type { T } from '../../i18n/t.ts';
import { NO_HOLDING, targetKey, useProHand, type ProHolding } from './hand.ts';

/**
 * The pro desk's risk limits on this device: the day's loss, trades a day and the largest position — one set
 * for the whole desk, the same in every tab and window of it (the `storage` event), every limit off until the person
 * sets it. Every order the desk's page sends that adds risk asks them before it goes: a book's click or key and the
 * chart's click ask `riskWhy` first, and every order of the page — the terminal's ticket in its window among them — asks
 * the page's gate as it is signed (`startDeskGate`, `lib/trading/order-gate.ts`): the trade tools for the live account,
 * the paper account's own check for Demo. The rule is the engine's (`engine/desk-risk.ts`). A way out always goes.
 *
 * The day is each hand's to tell (`setDaySource`): the live hand tells the account's fills as Hyperliquid gave them —
 * the perpetuals' and spot's — and the open positions' result; Demo's, the paper accounts' journals and their open
 * result. Until a hand tells it, the day is not read — and a day's limit then opens nothing.
 *
 * Trades are counted as the limit must count them (`deskTrades`): every order filled today, every order resting on any
 * market that may still fill, the slices the account's TWAPs have still to send (`DaySource.ahead`), and every order on
 * its way the account does not show yet (`noteSent`) — so a quick hand never slips past the trades limit while its
 * orders are on their way. An action is every order it places (`deskAction`): a scale of twenty rungs is twenty. An
 * order that adds risk is on its way from the moment the gate lets it go (`holdDesk`) — until a later check stops it
 * before it is signed, which lets the hold go; a way out — Close, a stop-loss, a spot sale — from the moment the desk
 * sends it.
 */

export const RISK_STORE = 'rxn.desk.risk.v1';

export type RiskMode = GateMode;

/**
 * What a hand tells of its account's day: its fills (null — not read yet), the open result now — the positions' and
 * spot's of the day, read at the moment it is asked (null — not read: a spot pair's price at the day's start not known
 * yet) — the orders its running algorithms have still to send that may each be a trade, a TWAP's slices (none when
 * not said) — and when it last read its account (`at`; none said — now): older than `DAY_STALE_MS`, the day is not read.
 */
export type DaySource = Readonly<{ fills: readonly DayFill[] | null; open: () => number | null; ahead?: () => number; at?: () => number | null; unreadWhy?: () => DayUnread | null }>;

/** Why the day is not read, where a hand can tell the person: `LEDGER` — the account's ledger shows a move of a kind not known. */
export type DayUnread = 'LEDGER';

/** Where the desk stands, and why the day is not read where a hand can tell (`unread`). */
export type DeskDayState = DeskRiskState & Readonly<{ unread?: DayUnread }>;

/**
 * How old a hand's read of its account (`DaySource.at`: positions, fills) may be before the day is not read: a page whose
 * tab is hidden reads nothing on its clock, and an algorithm stepping there — a TWAP from its worker — must never count
 * on a day of minutes ago: its steps that open wait, its ways out read the account fresh.
 */
export const DAY_STALE_MS = 20_000;

type State = {
  limits: DeskRisk;
  loaded: boolean;
  sources: Readonly<Record<RiskMode, DaySource | null>>;
  sent: Readonly<Record<RiskMode, readonly DeskSent[]>>;
  /** Grows with every change of a source or a limit: the hooks read again. */
  version: number;
  load: () => void;
  set: (patch: Partial<DeskRisk>) => void;
};

function read(): DeskRisk {
  try {
    return deskRiskOf(JSON.parse(localStorage.getItem(RISK_STORE) ?? 'null'));
  } catch {
    return DESK_RISK_OFF;
  }
}

export const useDeskRisk = create<State>((set, get) => ({
  limits: DESK_RISK_OFF,
  loaded: false,
  sources: { live: null, paper: null },
  sent: { live: [], paper: [] },
  version: 0,
  load: () => {
    if (get().loaded) return;
    set({ limits: read(), loaded: true, version: get().version + 1 });
    try {
      window.addEventListener('storage', (event) => event.key === RISK_STORE && set({ limits: read(), version: get().version + 1 }));
    } catch {
      /* One tab only. */
    }
  },
  set: (patch) => {
    const limits = deskRiskOf({ ...get().limits, ...patch });
    set({ limits, version: get().version + 1 });
    try {
      localStorage.setItem(RISK_STORE, JSON.stringify(limits));
    } catch {
      /* Kept for this page only. */
    }
  },
}));

/** A hand tells its account's day, or takes it back (null) as it goes. */
export function setDaySource(mode: RiskMode, source: DaySource | null): void {
  useDeskRisk.setState((now) => ({ sources: { ...now.sources, [mode]: source }, version: now.version + 1 }));
}

/** The device's offset from UTC at a moment, for the local day. */
const offsetAt = (t: number): number => new Date(t).getTimezoneOffset();

/** What the person holds on every market in a mode, as the hands told it. */
const holdingsOf = (mode: RiskMode): Readonly<Record<string, ProHolding>> => {
  const hands = useProHand.getState();
  return mode === 'live' ? hands.liveHoldings : hands.paperHoldings;
};

/** Where the desk stands against its limits in a mode now: the day counted, what blocks it, what is left. */
export function riskState(mode: RiskMode, now: number = Date.now()): DeskDayState {
  const st = useDeskRisk.getState();
  const source = st.sources[mode];
  const empty = deskRiskState(st.limits, null, now, offsetAt);
  if (!source || !source.fills) return empty;
  /* A read of the account too old to tell the day now: not read. */
  let at: number | null = null;
  try {
    at = source.at ? source.at() : now;
  } catch {
    at = null;
  }
  if (at === null || !Number.isFinite(at) || now - at > DAY_STALE_MS) return empty;
  let open: number | null;
  try {
    open = source.open();
  } catch {
    open = null;
  }
  /* Not read is not zero: an open result that cannot be told leaves the day unread — with its reason, where told. */
  if (open === null || !Number.isFinite(open)) {
    let why: DayUnread | null = null;
    try {
      why = source.unreadWhy?.() ?? null;
    } catch {
      why = null;
    }
    return why ? { ...empty, unread: why } : empty;
  }
  const since = dayBounds(now, offsetAt).since;
  const day = deskDay(source.fills, since, open);
  let ahead = 0;
  try {
    ahead = Math.max(0, source.ahead?.() ?? 0) || 0;
  } catch {
    ahead = 0;
  }
  /* Every order that may still be a trade, each once: filled, resting on any market (one filled in part counted with its
     fills), a running TWAP's slices still to come, and on its way. */
  const resting = restingBeyond(deskRestingIds(holdingsOf(mode)), source.fills, since) + ahead;
  const trades = deskTrades(day.trades, resting, st.sent[mode], now);
  return deskRiskState(st.limits, { ...day, trades }, now, offsetAt);
}

/**
 * Whether the limits let a plan go on a market in a mode: null — it goes; else why not. The market's position and the
 * person's other orders on the plan's side come from its holding: resting limits, and stops that open.
 */
export function riskWhy(mode: RiskMode, plan: DeskPlan, kind: ProKind, holding: ProHolding): DeskRiskWhy | null {
  return deskRiskCheck(useDeskRisk.getState().limits, riskState(mode), deskOrderOf(plan, kind, holding));
}

/**
 * An action of `n` orders on its way from now: trades until the account shows them, counted with what the desk counts
 * now. The returned release takes it back — an action that stopped before it was signed is no order on its way.
 */
export function noteSent(mode: RiskMode, n = 1): () => void {
  const now = Date.now();
  const base = riskState(mode, now).day?.trades ?? 0;
  const entry: DeskSent = n > 1 ? { at: now, base, n } : { at: now, base };
  useDeskRisk.setState((st) => ({ sent: { ...st.sent, [mode]: [...st.sent[mode].filter((s) => now - s.at < DESK_SENT_MS), entry] }, version: st.version + 1 }));
  return () => useDeskRisk.setState((st) => (st.sent[mode].includes(entry) ? { sent: { ...st.sent, [mode]: st.sent[mode].filter((s) => s !== entry) }, version: st.version + 1 } : st));
}

/**
 * A plan a book or a chart is about to send: a way out — a reduce-only order, a spot sale — is on its way from now, as no
 * gate sees it. An order that adds risk is noted by the gate as it lets it go.
 */
export function noteExit(mode: RiskMode, plan: DeskPlan, kind: ProKind): void {
  if (deskOrderOf(plan, kind, NO_HOLDING).reduceOnly) noteSent(mode);
}

/** An action the page sends, as the limits weigh it: each of its orders on its market's holding as the hands tell it. */
function actionOf(mode: RiskMode, orders: readonly GateOrder[] | null): DeskAction {
  if (!orders) return { orders: [], trades: 0 };
  const holdings = holdingsOf(mode);
  return deskAction(
    orders.map((o) => ({ market: targetKey(o.kind, o.coin), kind: o.kind, side: o.side, size: o.size, price: o.price, reduceOnly: false, ...(o.count !== undefined ? { count: o.count } : {}) })),
    (market) => holdings[market] ?? NO_HOLDING,
  );
}

/**
 * The page's gate over every action that adds risk (`order-gate.ts`): the same rule as a book's click, for whatever the
 * desk's page sends any way — the ticket's order, a scale's rungs, a grid's batch, a TWAP with its slices — every order of
 * it weighed, on its market's holding as the hands tell it. Asks only: the gate holds an action it lets go (`holdDesk`).
 */
export function askDesk(mode: RiskMode, orders: readonly GateOrder[] | null): DeskRiskWhy | null {
  return deskActionCheck(useDeskRisk.getState().limits, riskState(mode), actionOf(mode, orders));
}

/** An action the gate let go, on its way from now — each of its orders — until the release, or its time is up. */
export function holdDesk(mode: RiskMode, orders: readonly GateOrder[] | null): () => void {
  return noteSent(mode, Math.max(1, actionOf(mode, orders).trades));
}

/**
 * What stops an algorithm's step that adds risk — a TWAP's next slice, a chase's next order — weighed whole as it began:
 * the day's loss reached, or the day not read. Never the trades limit: the step was counted with the algorithm, and its
 * own slices ahead may be what fills the count.
 *
 * While the day is stopped, a step on a perpetual goes only as a way out (`exitOnly`): reduce-only — so the venue itself
 * never lets it turn the position over, whatever else is on its way — and at most the room toward nothing, which the one
 * that places it reads fresh (`deskExitRoom`: a long of 10 with a sale of 6 resting that would open, room to sell 4; none
 * on the side that adds). The hands' holdings are not asked: a hidden tab's are a moment old, and an order the step just
 * took off may still stand there. A spot sale only reduces and goes as it is; a spot buy is stopped.
 */
export function stopsDesk(mode: RiskMode, orders: readonly GateOrder[] | null = null): GateStepWord {
  const block = riskState(mode).block;
  if (block !== 'DAY_LOSS' && block !== 'UNREAD') return null;
  if (!orders || orders.length === 0) return block;
  if (orders.every((o) => o.kind === 'spot' && o.side === 'sell')) return null;
  if (orders.some((o) => o.kind === 'spot')) return block;
  return { code: block, exitOnly: true };
}

/** How often, while the day's loss holds, the account is swept again for orders that could open — set elsewhere meanwhile. */
export const DAY_LOSS_SWEEP_MS = 30_000;
/** A sweep that could not be done is tried again after this long — twice as long each time in a row, a minute at most. */
const DAY_LOSS_RETRY_MS = 5_000;
const DAY_LOSS_RETRY_MAX_MS = 60_000;

/**
 * The day's loss reached in a mode: nothing already resting may fill past it on its own. From the moment the desk is at
 * its loss limit — and again every `DAY_LOSS_SWEEP_MS` while it holds — every order of the account that could open a
 * position or turn one over is taken off (`take`: the hand's `takeOff`; null — not done, tried again shortly). After it,
 * every way out is reduce-only and within the room toward nothing. Until the returned release.
 */
export function watchDayLoss(mode: RiskMode, take: () => Promise<number | null>): () => void {
  let busy = false;
  let next = 0;
  let fails = 0;
  const tick = async (): Promise<void> => {
    if (busy) return;
    if (riskState(mode).block !== 'DAY_LOSS') {
      next = 0;
      fails = 0;
      return;
    }
    if (Date.now() < next) return;
    busy = true;
    const again = () => Math.min(DAY_LOSS_RETRY_MAX_MS, DAY_LOSS_RETRY_MS * 2 ** fails++);
    try {
      const n = await take();
      if (n === null) next = Date.now() + again();
      else {
        fails = 0;
        next = Date.now() + DAY_LOSS_SWEEP_MS;
      }
    } catch {
      next = Date.now() + again();
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(() => void tick(), 1_000);
  void tick();
  return () => clearInterval(timer);
}

/** The desk's gate set on this page until the returned release: the limits' refusals in the page's words (`words`). */
export function startDeskGate(words: (why: DeskRiskWhy) => string): () => void {
  useDeskRisk.getState().load();
  return setOrderGate({ ask: askDesk, hold: holdDesk, stops: stopsDesk, words: (code) => words(code as DeskRiskWhy) });
}

/** Why the limits stopped an order, in the desk's words: the limit it reached, with its figure. */
export function riskWords(t: T<'prodom'>, usd: (value: number) => string, why: DeskRiskWhy | 'WAIT', limits: DeskRisk): string {
  if (why === 'WAIT') return t('risk.why.WAIT');
  if (why === 'MAX_SIZE') return t('risk.why.MAX_SIZE', { usd: usd(limits.maxPositionUsd ?? 0) });
  if (why === 'DAY_LOSS') return t('risk.why.DAY_LOSS', { usd: usd(limits.dayLossUsd ?? 0) });
  if (why === 'TRADES') return t('risk.why.TRADES', { n: limits.tradesPerDay ?? 0 });
  return t('risk.why.UNREAD');
}

/** The desk's limits and where it stands in a mode, read again every second and at every change. */
export function useRisk(mode: RiskMode): Readonly<{ limits: DeskRisk; state: DeskDayState }> {
  const limits = useDeskRisk((st) => st.limits);
  const version = useDeskRisk((st) => st.version);
  useEffect(() => useDeskRisk.getState().load(), []);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 1_000);
    return () => clearInterval(timer);
  }, []);
  const [state, setState] = useState<DeskDayState>(() => riskState(mode));
  useEffect(() => setState(riskState(mode)), [mode, limits, version, tick]);
  return { limits, state };
}

/**
 * The day's fills that closed something of a position (`DayFill.closes`), newest first: what a book's panel lists under
 * «Trades» — each with its result, every fee off; a fill that only opened is its fee alone and is not listed. None while the hand has not read its account.
 */
export function dayClosed(mode: RiskMode, now: number = Date.now(), most = 8): readonly DayFill[] {
  const source = useDeskRisk.getState().sources[mode];
  if (!source?.fills) return [];
  const since = dayBounds(now, offsetAt).since;
  return source.fills
    .filter((fill) => fill.time >= since && fill.closes === true)
    .sort((a, b) => b.time - a.time)
    .slice(0, Math.max(0, most));
}
