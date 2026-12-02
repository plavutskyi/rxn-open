/**
 * Alerts: a rule says when to tell the person something about a market or
 * about their own account — conditions joined by «and» inside a group, groups
 * joined by «or» — and how to tell it: in the terminal, by the browser, by
 * Telegram.
 *
 * The open terminal checks every rule in the browser. Rules that must reach
 * Telegram while no tab is open are the notifications server's (the Charts
 * line's); this module is plain data and plain functions, so a server that
 * checks the same rules agrees with the terminal on what holds and when a rule
 * fires.
 *
 * A rule only tells. It never signs, sends or changes an order: from an alert
 * the person gets a ticket filled in and signs it themself.
 *
 * What a rule reads is said with its age: a number older than its limit is
 * not known, and a rule never fires — nor arms again — on what is not known.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { HOUR_MS, basis, hourOf } from "./funding.ts";

/** A level of the book, the shape `engine/book.ts` reads: said here, so what the page reaches of the alerts stops at this file. */
type BookLevel = Readonly<{ price: number; size: number; orders: number }>;

/* -------------------------------------------------------------- rules -- */

export type AlertOp = "above" | "below";
export type PriceSource = "mark" | "mid" | "oracle";
export type OrderEvent = "filled" | "partial" | "canceled" | "rejected" | "triggered";
export type PositionMetric = "pnl" | "roe" | "liqDistance";
export type MarginMetric = "ratio" | "free";
export type FundingShown = "hour" | "8h" | "day" | "year";

export type AlertCondition =
  /** A price, in USD. */
  | Readonly<{ kind: "price"; coin: string; source: PriceSource; op: AlertOp; value: number }>
  /** Funding per hour, as a fraction; shown back in the unit it was written in. */
  | Readonly<{ kind: "funding"; coin: string; op: AlertOp; value: number; unit: FundingShown }>
  /** Hyperliquid pays funding on the hour: this many minutes or fewer are left. */
  | Readonly<{ kind: "fundingDue"; minutes: number }>
  /** Mark against oracle, as a fraction. */
  | Readonly<{ kind: "basis"; coin: string; op: AlertOp; value: number }>
  /**
   * The mark's change over the last `minutes`, a fraction of where it stood then: «above 0.02» — up 2 % or more,
   * «below −0.02» — down 2 % or more. Read from the marks the checker keeps (`AlertWorld.moved`).
   */
  | Readonly<{ kind: "move"; coin: string; minutes: number; op: AlertOp; value: number }>
  /** The bids' share of the money in the book's first levels, 0 … 1. */
  | Readonly<{ kind: "imbalance"; coin: string; op: AlertOp; value: number }>
  /** One visible level of at least this many USD in the book's first levels. */
  | Readonly<{ kind: "wall"; coin: string; side: "bid" | "ask" | "any"; value: number }>
  /** The account's position in a market — or, with no market, any of its positions. */
  | Readonly<{ kind: "position"; coin: string | null; metric: PositionMetric; op: AlertOp; value: number }>
  /** The account as a whole: maintenance against its value (0 … 1), or what is free to withdraw, in USD. */
  | Readonly<{ kind: "margin"; metric: MarginMetric; op: AlertOp; value: number }>
  /** Something that happened to one of the account's orders — in a market, or in any. */
  | Readonly<{ kind: "order"; coin: string | null; event: OrderEvent }>;

export type AlertKind = AlertCondition["kind"];

export type AlertChannels = Readonly<{ browser: boolean; telegram: boolean }>;

/** Hours of quiet: from and to in minutes of the day, in the person's own time zone. */
export type QuietHours = Readonly<{ from: number; to: number; zone: string }>;

/** What a fired rule fills the ticket with — never more than the side and the kind of order. */
export type AlertTicket = Readonly<{ side: "long" | "short"; type: "market" | "limit" }>;

export type AlertRule = Readonly<{
  id: string;
  /** Grows with every edit: what a rule said when it fired is told apart from what it says now. */
  version: number;
  /** «Or» over the groups; «and» inside each. */
  groups: readonly (readonly AlertCondition[])[];
  /** It must hold this long without a break before it fires. */
  holdSeconds: number;
  /** How far back past its line a condition must go before the rule may fire again: a fraction of the line. */
  hysteresis: number;
  /** After it fired, the rule is quiet at least this long. */
  cooldownSeconds: number;
  /** Fire every time it holds again (after the pause), or once — then it turns itself off. */
  repeat: boolean;
  expiresAt: number | null;
  quiet: QuietHours | null;
  /** The terminal always says it; the browser only when chosen. Telegram — once the notifications server takes the rules. */
  channels: AlertChannels;
  ticket: AlertTicket | null;
  /** Whose account the conditions on positions, margin and orders read — the address that wrote them. */
  account: string | null;
  /** The language its words are said in outside the terminal. */
  locale: "en" | "uk";
  on: boolean;
  createdAt: number;
}>;

export const RULE_LIMIT = 30;
export const GROUP_LIMIT = 3;
export const CONDITION_LIMIT = 6;
export const GROUP_CONDITION_LIMIT = 4;
/** Levels of each side a book condition reads. */
export const BOOK_LEVELS = 10;
export const HYSTERESIS_DEFAULT = 0.002;
/** The longest window a move is read over, in minutes. */
export const MOVE_MINUTES = 60;
export const COOLDOWN_DEFAULT = 300;

/** Older than this, a number is not known. */
export const MARKET_FRESH_MS = 90_000;
export const BOOK_FRESH_MS = 15_000;
export const ACCOUNT_FRESH_MS = 3 * 60_000;

const ID = /^[a-z0-9]{4,24}$/;
const COIN = /^[A-Za-z0-9]{1,16}$/;
const ADDRESS = /^0x[0-9a-f]{40}$/;
const UNITS: readonly FundingShown[] = ["hour", "8h", "day", "year"];
const EVENTS: readonly OrderEvent[] = ["filled", "partial", "canceled", "rejected", "triggered"];

/** The kinds that read an account: a rule with one of them needs an address. */
export function readsAccount(condition: AlertCondition): boolean {
  return condition.kind === "position" || condition.kind === "margin" || condition.kind === "order";
}

/** The market a rule is about: the first market any of its conditions names. */
export function ruleCoin(rule: Pick<AlertRule, "groups">): string | null {
  for (const group of rule.groups) for (const condition of group) if ("coin" in condition && condition.coin) return condition.coin;
  return null;
}

/* ------------------------------------------------------------ checked -- */

const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const isOp = (value: unknown): value is AlertOp => value === "above" || value === "below";
const coinOf = (value: unknown): string | null => (typeof value === "string" && COIN.test(value) ? value : null);
const within = (value: unknown, min: number, max: number): number | null => {
  const n = num(value);
  return n !== null && n >= min && n <= max ? n : null;
};

/** One condition as data from anywhere — storage, a request — checked; anything else is dropped. */
export function sanitizeCondition(raw: unknown): AlertCondition | null {
  const c = record(raw);
  if (!c) return null;
  switch (c.kind) {
    case "price": {
      const coin = coinOf(c.coin);
      const value = within(c.value, 1e-12, 1e12);
      const source = c.source === "mid" || c.source === "oracle" ? c.source : c.source === "mark" ? "mark" : null;
      return coin && source && isOp(c.op) && value !== null ? { kind: "price", coin, source, op: c.op, value } : null;
    }
    case "funding": {
      const coin = coinOf(c.coin);
      const value = within(c.value, -1, 1);
      const unit = UNITS.includes(c.unit as FundingShown) ? (c.unit as FundingShown) : "hour";
      return coin && isOp(c.op) && value !== null ? { kind: "funding", coin, op: c.op, value, unit } : null;
    }
    case "fundingDue": {
      const minutes = within(c.minutes, 1, 59);
      return minutes !== null && Number.isInteger(minutes) ? { kind: "fundingDue", minutes } : null;
    }
    case "basis": {
      const coin = coinOf(c.coin);
      const value = within(c.value, -1, 1);
      return coin && isOp(c.op) && value !== null ? { kind: "basis", coin, op: c.op, value } : null;
    }
    case "move": {
      const coin = coinOf(c.coin);
      const minutes = within(c.minutes, 1, MOVE_MINUTES);
      /* Up means a rise, down a fall: «above −2 %» would hold on a quiet market and say nothing. */
      const value = c.op === "above" ? within(c.value, 0.0001, 0.5) : c.op === "below" ? within(c.value, -0.5, -0.0001) : null;
      return coin && minutes !== null && Number.isInteger(minutes) && isOp(c.op) && value !== null ? { kind: "move", coin, minutes, op: c.op, value } : null;
    }
    case "imbalance": {
      const coin = coinOf(c.coin);
      const value = within(c.value, 0.01, 0.99);
      return coin && isOp(c.op) && value !== null ? { kind: "imbalance", coin, op: c.op, value } : null;
    }
    case "wall": {
      const coin = coinOf(c.coin);
      const value = within(c.value, 1, 1e10);
      const side = c.side === "bid" || c.side === "ask" || c.side === "any" ? c.side : null;
      return coin && side && value !== null ? { kind: "wall", coin, side, value } : null;
    }
    case "position": {
      const coin = c.coin === null || c.coin === undefined ? null : coinOf(c.coin);
      if (coin === null && c.coin !== null && c.coin !== undefined) return null;
      const metric = c.metric === "pnl" || c.metric === "roe" || c.metric === "liqDistance" ? c.metric : null;
      const value = metric === "pnl" ? within(c.value, -1e9, 1e9) : metric === "roe" ? within(c.value, -100, 100) : within(c.value, 0.0001, 1);
      return metric && isOp(c.op) && value !== null ? { kind: "position", coin, metric, op: c.op, value } : null;
    }
    case "margin": {
      const metric = c.metric === "ratio" || c.metric === "free" ? c.metric : null;
      const value = metric === "ratio" ? within(c.value, 0.01, 1) : within(c.value, 0, 1e9);
      return metric && isOp(c.op) && value !== null ? { kind: "margin", metric, op: c.op, value } : null;
    }
    case "order": {
      const coin = c.coin === null || c.coin === undefined ? null : coinOf(c.coin);
      if (coin === null && c.coin !== null && c.coin !== undefined) return null;
      return EVENTS.includes(c.event as OrderEvent) ? { kind: "order", coin, event: c.event as OrderEvent } : null;
    }
    default:
      return null;
  }
}

function sanitizeQuiet(raw: unknown): QuietHours | null {
  const q = record(raw);
  if (!q) return null;
  const from = within(q.from, 0, 1439);
  const to = within(q.to, 0, 1439);
  const zone = typeof q.zone === "string" && q.zone.length <= 64 && /^[A-Za-z0-9_+\-/]+$/.test(q.zone) ? q.zone : null;
  if (from === null || to === null || !Number.isInteger(from) || !Number.isInteger(to) || from === to || !zone || !knownZone(zone)) return null;
  return { from, to, zone };
}

function knownZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** One rule from anywhere, checked whole: a rule with a condition that does not read is not a rule. */
export function sanitizeRule(raw: unknown): AlertRule | null {
  const r = record(raw);
  if (!r || typeof r.id !== "string" || !ID.test(r.id) || !Array.isArray(r.groups)) return null;
  const version = within(r.version, 1, 1e9);
  const createdAt = within(r.createdAt, 0, 1e15);
  if (version === null || !Number.isInteger(version) || createdAt === null) return null;
  if (r.groups.length < 1 || r.groups.length > GROUP_LIMIT) return null;
  const groups: AlertCondition[][] = [];
  let total = 0;
  for (const rawGroup of r.groups) {
    if (!Array.isArray(rawGroup) || rawGroup.length < 1 || rawGroup.length > GROUP_CONDITION_LIMIT) return null;
    const group: AlertCondition[] = [];
    for (const entry of rawGroup) {
      const condition = sanitizeCondition(entry);
      if (!condition) return null;
      group.push(condition);
    }
    total += group.length;
    groups.push(group);
  }
  if (total > CONDITION_LIMIT) return null;
  const account = typeof r.account === "string" && ADDRESS.test(r.account) ? r.account : null;
  /* A condition on an account with no account to read is never known: such a rule is refused, not kept silent. */
  if (!account && groups.some((group) => group.some(readsAccount))) return null;
  const channels = record(r.channels);
  const ticket = record(r.ticket);
  return {
    id: r.id,
    version,
    groups,
    holdSeconds: within(r.holdSeconds, 0, 3600) ?? 0,
    hysteresis: within(r.hysteresis, 0, 0.2) ?? HYSTERESIS_DEFAULT,
    cooldownSeconds: within(r.cooldownSeconds, 0, 86_400) ?? COOLDOWN_DEFAULT,
    repeat: r.repeat === true,
    expiresAt: within(r.expiresAt, 0, 1e15),
    quiet: sanitizeQuiet(r.quiet),
    channels: { browser: channels?.browser === true, telegram: channels?.telegram === true },
    ticket: ticket && (ticket.side === "long" || ticket.side === "short") && (ticket.type === "market" || ticket.type === "limit") ? { side: ticket.side, type: ticket.type } : null,
    account,
    locale: r.locale === "uk" ? "uk" : "en",
    on: r.on !== false,
    createdAt,
  };
}

/** A list from anywhere: every rule checked, ids unique, at most `RULE_LIMIT`. */
export function sanitizeRules(raw: unknown): readonly AlertRule[] {
  if (!Array.isArray(raw)) return [];
  const out: AlertRule[] = [];
  for (const entry of raw) {
    if (out.length >= RULE_LIMIT) break;
    const rule = sanitizeRule(entry);
    if (rule && !out.some((kept) => kept.id === rule.id)) out.push(rule);
  }
  return out;
}

export function ruleId(random: () => number = Math.random, now: number = Date.now()): string {
  return `${Math.floor(random() * 36 ** 6).toString(36)}${now.toString(36)}`.replace(/[^a-z0-9]/g, "").slice(0, 24).padEnd(4, "0");
}

/* -------------------------------------------------------------- world -- */

export type MarketView = Readonly<{ mark: number | null; mid: number | null; oracle: number | null; funding: number | null; at: number }>;
export type BookView = Readonly<{ bids: readonly BookLevel[]; asks: readonly BookLevel[]; at: number }>;
export type PositionView = Readonly<{
  coin: string;
  size: number;
  pnl: number | null;
  roe: number | null;
  liquidation: number | null;
  /** The mark as the account's own state implies it (its value over its size): when the market's own numbers are not read. */
  mark?: number | null;
}>;

/** A position's mark from the account's state: Hyperliquid values a position at the mark. */
export function impliedMark(size: number, value: number | null): number | null {
  return value !== null && size !== 0 && value > 0 ? value / Math.abs(size) : null;
}
export type AccountView = Readonly<{ positions: readonly PositionView[]; accountValue: number | null; maintenance: number | null; free: number | null; at: number }>;
/** One thing that happened to an order; `id` is the venue's order id with what happened, so it is counted once. */
export type OrderHappening = Readonly<{ id: string; coin: string; event: OrderEvent; at: number }>;

/** Everything a rule may read, as one check sees it. */
export type AlertWorld = Readonly<{
  now: number;
  market(coin: string): MarketView | null;
  book(coin: string): BookView | null;
  account(address: string): AccountView | null;
  /** What happened to the address's orders since the last check. */
  happened(address: string): readonly OrderHappening[];
  /** The mark's change over the last `minutes`, a fraction; null when the marks kept do not reach back that far. */
  moved?(coin: string, minutes: number): number | null;
}>;

const fresh = <T extends { at: number }>(view: T | null, now: number, limit: number): T | null => (view && now - view.at <= limit && view.at <= now + 5_000 ? view : null);

/** The bids' share of the money in the first levels of both sides; null for an empty book. */
export function bookImbalance(book: Pick<BookView, "bids" | "asks">, levels = BOOK_LEVELS): number | null {
  const side = (rows: readonly BookLevel[]) => rows.slice(0, levels).reduce((sum, row) => sum + row.price * row.size, 0);
  const bids = side(book.bids);
  const asks = side(book.asks);
  return bids + asks > 0 ? bids / (bids + asks) : null;
}

/** The largest single level, in USD, among the first levels of a side (or of both). */
export function bookWall(book: Pick<BookView, "bids" | "asks">, side: "bid" | "ask" | "any", levels = BOOK_LEVELS): number | null {
  const rows = side === "bid" ? book.bids.slice(0, levels) : side === "ask" ? book.asks.slice(0, levels) : [...book.bids.slice(0, levels), ...book.asks.slice(0, levels)];
  return rows.length ? Math.max(...rows.map((row) => row.price * row.size)) : null;
}

/** Minutes until Hyperliquid pays funding next: the next full hour. */
export function minutesToFunding(now: number): number {
  return (hourOf(now) + HOUR_MS - now) / 60_000;
}

/** How far the liquidation price is from the mark, as a fraction of the mark; a position with none — never. */
export function liquidationDistance(position: PositionView, mark: number | null): number | null {
  if (position.liquidation === null) return Number.POSITIVE_INFINITY;
  if (mark === null || mark <= 0) return null;
  return Math.abs(mark - position.liquidation) / mark;
}

/** What one condition reads now: a number, or null when it is not known. Order conditions are read by `happenedNow`. */
export function reading(condition: AlertCondition, world: AlertWorld, account: string | null): number | null {
  const now = world.now;
  switch (condition.kind) {
    case "price": {
      const market = fresh(world.market(condition.coin), now, MARKET_FRESH_MS);
      return market ? market[condition.source] : null;
    }
    case "funding":
      return fresh(world.market(condition.coin), now, MARKET_FRESH_MS)?.funding ?? null;
    case "basis": {
      const market = fresh(world.market(condition.coin), now, MARKET_FRESH_MS);
      return market ? basis(market.mark, market.oracle) : null;
    }
    case "fundingDue":
      return minutesToFunding(now);
    case "move":
      return world.moved?.(condition.coin, condition.minutes) ?? null;
    case "imbalance": {
      const book = fresh(world.book(condition.coin), now, BOOK_FRESH_MS);
      return book ? bookImbalance(book) : null;
    }
    case "wall": {
      const book = fresh(world.book(condition.coin), now, BOOK_FRESH_MS);
      return book ? bookWall(book, condition.side) : null;
    }
    case "position": {
      const view = account ? fresh(world.account(account), now, ACCOUNT_FRESH_MS) : null;
      if (!view) return null;
      const rows = view.positions.filter((row) => row.size !== 0 && (condition.coin === null || row.coin === condition.coin));
      const values: number[] = [];
      for (const row of rows) {
        const value =
          condition.metric === "pnl" ? row.pnl : condition.metric === "roe" ? row.roe : liquidationDistance(row, fresh(world.market(row.coin), now, MARKET_FRESH_MS)?.mark ?? row.mark ?? null);
        /* One position whose number is not known makes «any position» not known. */
        if (value === null) return null;
        values.push(value);
      }
      /* No position: a condition on one never holds — it is known, and false. */
      if (!values.length) return Number.NaN;
      /* «Any position below» is the lowest; «above» — the highest. */
      return condition.op === "below" ? Math.min(...values) : Math.max(...values);
    }
    case "margin": {
      const view = account ? fresh(world.account(account), now, ACCOUNT_FRESH_MS) : null;
      if (!view) return null;
      if (condition.metric === "free") return view.free;
      return view.maintenance !== null && view.accountValue !== null && view.accountValue > 0 ? view.maintenance / view.accountValue : view.accountValue === 0 ? Number.NaN : null;
    }
    case "order":
      return null;
  }
}

/** The order happenings that match a condition since the last check. */
export function happenedNow(condition: Extract<AlertCondition, { kind: "order" }>, world: AlertWorld, account: string | null): readonly OrderHappening[] {
  if (!account) return [];
  return world.happened(account).filter((entry) => entry.event === condition.event && (condition.coin === null || entry.coin === condition.coin));
}

/**
 * What happened to orders, from Hyperliquid's order statuses — the socket's
 * `orderUpdates` and the read `historicalOrders` write them the same way:
 * `{ order: { coin, oid, sz, origSz }, status, statusTimestamp }`. Every kind
 * of «…Canceled» is a cancel, every «…Rejected» a reject; an order still open
 * with less left than before was partly filled. Statuses older than `since`
 * are the past, not news. `seen` remembers what was said, so a status read
 * twice is one happening; `left` remembers each open order's size.
 */
export function happeningsFrom(raw: unknown, since: number, seen: Set<string>, left: Map<number, number>): readonly OrderHappening[] {
  const rows = Array.isArray(raw) ? raw : [];
  const out: OrderHappening[] = [];
  for (const entry of rows) {
    const row = record(entry);
    const order = record(row?.order);
    const oid = num(order?.oid);
    const at = num(row?.statusTimestamp) ?? num(order?.timestamp);
    const coin = typeof order?.coin === "string" ? order.coin : null;
    const status = typeof row?.status === "string" ? row.status : null;
    if (oid === null || at === null || !coin || !status) continue;
    const size = num(typeof order?.sz === "string" ? Number(order.sz) : order?.sz);
    const original = num(typeof order?.origSz === "string" ? Number(order.origSz) : order?.origSz);
    let event: OrderEvent | null = null;
    let id = "";
    if (status === "filled") event = "filled";
    else if (status === "triggered") event = "triggered";
    else if (status === "rejected" || status.endsWith("Rejected")) event = "rejected";
    else if (status === "canceled" || status.endsWith("Canceled") || status === "scheduledCancel") event = "canceled";
    else if (status === "open" && size !== null) {
      const before = left.get(oid) ?? original;
      left.set(oid, size);
      if (before !== null && size > 0 && size < before) {
        event = "partial";
        id = `${oid}:partial:${size}`;
      }
    }
    if (event && event !== "partial") left.delete(oid);
    if (!event || at < since) continue;
    id ||= `${oid}:${event}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, coin, event, at });
  }
  /* What was said is remembered for a while, not for ever. */
  if (seen.size > 2_000) for (const key of [...seen].slice(0, seen.size - 1_000)) seen.delete(key);
  if (left.size > 2_000) for (const key of [...left.keys()].slice(0, left.size - 1_000)) left.delete(key);
  return out;
}

/* -------------------------------------------------------------- truth -- */

type Truth = boolean | null;

/** The least a line moves back by before a rule may fire again, per kind: its own units. */
const SLACK_FLOOR: Readonly<Record<Exclude<AlertKind, "order" | "fundingDue">, number>> = {
  price: 0,
  funding: 0.000_000_5,
  basis: 0.000_05,
  move: 0.000_5,
  imbalance: 0.01,
  wall: 0,
  position: 0,
  margin: 0,
};

function slackOf(condition: AlertCondition, hysteresis: number): number {
  if (condition.kind === "order" || condition.kind === "fundingDue") return 0;
  const line = condition.value;
  const floor = condition.kind === "position" ? (condition.metric === "pnl" ? 0.5 : 0.001) : condition.kind === "margin" ? (condition.metric === "free" ? 1 : 0.005) : SLACK_FLOOR[condition.kind];
  return Math.max(Math.abs(line) * hysteresis, floor);
}

/**
 * Whether a condition holds. `loose` moves its line back by its slack: a rule
 * that fired arms again only once it no longer holds even loosely — it went
 * back past its line by more than the slack, so a price that hovers on the
 * line does not fire again and again.
 */
function conditionTruth(condition: AlertCondition, world: AlertWorld, rule: AlertRule, loose: boolean): Truth {
  if (condition.kind === "order") return loose ? false : happenedNow(condition, world, rule.account).length > 0;
  const value = reading(condition, world, rule.account);
  if (value === null) return null;
  if (Number.isNaN(value)) return false;
  if (condition.kind === "fundingDue") return value <= condition.minutes;
  const slack = loose ? slackOf(condition, rule.hysteresis) : 0;
  if (condition.kind === "wall") return value >= condition.value - slack;
  return condition.op === "above" ? value > condition.value - slack : value < condition.value + slack;
}

function ruleTruth(rule: AlertRule, world: AlertWorld, loose: boolean): Truth {
  let unknown = false;
  for (const group of rule.groups) {
    let groupTruth: Truth = true;
    for (const condition of group) {
      const truth = conditionTruth(condition, world, rule, loose);
      if (truth === false) {
        groupTruth = false;
        break;
      }
      if (truth === null) groupTruth = null;
    }
    if (groupTruth === true) return true;
    if (groupTruth === null) unknown = true;
  }
  return unknown ? null : false;
}

/* --------------------------------------------------------------- step -- */

export type RuleState = Readonly<{
  /** It may fire: it was seen not holding — past its slack — since it last fired. */
  armed: boolean;
  /** Since when it has held without a break. */
  since: number | null;
  firedAt: number | null;
  /** It has been looked at once with everything known. */
  seen: boolean;
}>;

export const FRESH_STATE: RuleState = Object.freeze({ armed: false, since: null, firedAt: null, seen: false });

export type RuleStatus = "off" | "expired" | "unknown" | "waiting" | "holding" | "armed";

export type Step = Readonly<{ state: RuleState; fire: boolean; status: RuleStatus }>;

export function expired(rule: Pick<AlertRule, "expiresAt">, now: number): boolean {
  return rule.expiresAt !== null && now >= rule.expiresAt;
}

type LevelStep = Readonly<{ armed: boolean; since: number | null; seen: boolean; ready: boolean; status: RuleStatus }>;

/** The groups on levels (a price, a rate, the book, the account): they fire on a crossing, held for the rule's time. */
function levelStep(rule: AlertRule, state: RuleState, world: AlertWorld): LevelStep {
  const now = world.now;
  const truth = ruleTruth(rule, world, false);
  /* Not known: nothing changes but the hold, which starts over. */
  if (truth === null) return { armed: state.armed, since: null, seen: state.seen, ready: false, status: "unknown" };
  /* First look: not holding — it may fire on the crossing; holding already — it waits for the next one. */
  if (!state.seen) return { armed: !truth, since: null, seen: true, ready: false, status: truth ? "holding" : "armed" };
  const armed = state.armed || ruleTruth(rule, world, true) === false;
  if (!truth) return { armed, since: null, seen: true, ready: false, status: armed ? "armed" : "waiting" };
  const since = state.since ?? now;
  return { armed, since, seen: true, ready: armed && now - since >= rule.holdSeconds * 1000, status: armed ? "armed" : "holding" };
}

/**
 * One check of one rule. Groups on levels fire when they start to hold — a
 * rule that already holds when it is first seen waits for the next crossing —
 * and only after they have held for the rule's time and armed again since the
 * rule last fired. Groups with an order happening fire on the happening. Either
 * way, never inside the rule's pause. Turning a rule off after it fired once is
 * the caller's.
 */
export function stepRule(rule: AlertRule, state: RuleState, world: AlertWorld): Step {
  const now = world.now;
  if (!rule.on) return { state: { ...state, since: null }, fire: false, status: "off" };
  if (expired(rule, now)) return { state: { ...state, since: null }, fire: false, status: "expired" };
  const cooled = state.firedAt === null || now - state.firedAt >= rule.cooldownSeconds * 1000;
  const eventGroups = rule.groups.filter((group) => group.some((condition) => condition.kind === "order"));
  const levelGroups = rule.groups.filter((group) => !group.some((condition) => condition.kind === "order"));
  /* A level beside a happening never fires on its own while it merely holds: the two are told apart. */
  const happened = eventGroups.length ? ruleTruth({ ...rule, groups: eventGroups }, world, false) : false;
  const level = levelGroups.length ? levelStep({ ...rule, groups: levelGroups }, state, world) : null;
  if (cooled && (happened === true || level?.ready)) {
    const crossed = Boolean(level?.ready);
    return { state: { armed: crossed ? false : (level?.armed ?? true), since: crossed ? null : (level?.since ?? null), firedAt: now, seen: true }, fire: true, status: crossed ? "holding" : "armed" };
  }
  if (!level) return { state: { armed: true, since: null, firedAt: state.firedAt, seen: true }, fire: false, status: happened === null ? "unknown" : "armed" };
  return { state: { armed: level.armed, since: level.since, firedAt: state.firedAt, seen: level.seen }, fire: false, status: level.status };
}

/** The key one firing is known by everywhere — a tab, another tab, the server — so it is told once per channel. */
export function firingKey(rule: Pick<AlertRule, "id" | "version">, firedAt: number): string {
  return `${rule.id}:${rule.version}:${firedAt}`;
}

/** Inside the person's hours of quiet: the terminal still keeps it, the browser does not say it. */
export function inQuiet(quiet: QuietHours | null, now: number): boolean {
  if (!quiet) return false;
  let minutes: number;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: quiet.zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
    const hour = Number(parts.find((part) => part.type === "hour")?.value);
    const minute = Number(parts.find((part) => part.type === "minute")?.value);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return false;
    minutes = hour * 60 + minute;
  } catch {
    return false;
  }
  return quiet.from < quiet.to ? minutes >= quiet.from && minutes < quiet.to : minutes >= quiet.from || minutes < quiet.to;
}

/* ------------------------------------------------------------ streams -- */

export type RuleNeeds = Readonly<{
  /** Markets whose price, funding and basis are read. */
  markets: ReadonlySet<string>;
  /** Markets whose book is read. */
  books: ReadonlySet<string>;
  /** Addresses whose positions and margin are read. */
  accounts: ReadonlySet<string>;
  /** Addresses whose orders are watched. */
  orders: ReadonlySet<string>;
}>;

/** What a set of rules reads: one stream per market and one read per address, however many rules share them. */
export function ruleNeeds(rules: readonly AlertRule[], now: number): RuleNeeds {
  const markets = new Set<string>();
  const books = new Set<string>();
  const accounts = new Set<string>();
  const orders = new Set<string>();
  for (const rule of rules) {
    if (!rule.on || expired(rule, now)) continue;
    for (const group of rule.groups) {
      for (const condition of group) {
        switch (condition.kind) {
          case "price":
          case "funding":
          case "basis":
          case "move":
            markets.add(condition.coin);
            break;
          case "imbalance":
          case "wall":
            books.add(condition.coin);
            break;
          case "position":
            if (rule.account) accounts.add(rule.account);
            /* A distance to liquidation reads the mark of the position's market. */
            if (condition.coin && condition.metric === "liqDistance") markets.add(condition.coin);
            break;
          case "margin":
            if (rule.account) accounts.add(rule.account);
            break;
          case "order":
            if (rule.account) orders.add(rule.account);
            break;
          case "fundingDue":
            break;
        }
      }
    }
  }
  return { markets, books, accounts, orders };
}

/* ------------------------------------------------------------- ticket -- */

export type TicketFill = Readonly<{ coin: string; side: "long" | "short"; type: "market" | "limit"; price: number | null }>;

/**
 * What a fired rule fills the ticket with: its market, side and kind of order,
 * and for a limit the price it was about — its one price line. With none, or
 * with several (which one crossed is not said), the ticket takes the market's
 * price when the person presses, never a price from when it fired. The person
 * checks it and signs; nothing is sent from here.
 */
export function ticketFrom(rule: AlertRule): TicketFill | null {
  const coin = ruleCoin(rule);
  if (!rule.ticket || !coin) return null;
  const lines = rule.groups.flatMap((group) => group.filter((condition) => condition.kind === "price" && condition.coin === coin).map((condition) => (condition as Extract<AlertCondition, { kind: "price" }>).value));
  return { coin, side: rule.ticket.side, type: rule.ticket.type, price: rule.ticket.type === "limit" && lines.length === 1 ? lines[0] : null };
}

/**
 * Where a fired rule opens from outside the terminal (a message of the
 * notifications server): the terminal's address with the market and, when the
 * rule fills a ticket, its side, kind and price — the page fills the ticket
 * from them, the person signs.
 */
export function ticketLink(origin: string, coin: string | null, fill: TicketFill | null): string {
  const url = new URL("/", origin);
  const market = fill?.coin ?? coin;
  if (market) url.searchParams.set("market", market);
  if (fill) {
    url.searchParams.set("side", fill.side);
    url.searchParams.set("order", fill.type);
    /* Written out in full: a tiny price in exponent form would not read back. */
    if (fill.type === "limit" && fill.price !== null) url.searchParams.set("price", new Intl.NumberFormat("en-US", { useGrouping: false, maximumSignificantDigits: 10 }).format(fill.price));
  }
  return url.toString();
}

/** The ticket a link asks for, checked; anything else in the address is ignored. */
export function ticketFromLink(params: Readonly<Record<string, unknown>>): TicketFill | null {
  const coin = typeof params.market === "string" && COIN.test(params.market) ? params.market : null;
  const side = params.side === "long" || params.side === "short" ? params.side : null;
  const type = params.order === "limit" ? "limit" : params.order === "market" ? "market" : null;
  if (!coin || !side || !type) return null;
  const price = typeof params.price === "string" && /^\d{1,12}(\.\d{1,16})?$/.test(params.price) ? Number(params.price) : null;
  return { coin, side, type, price: type === "limit" && price !== null && price > 0 ? price : null };
}

/* ---------------------------------------------------------- the past -- */

/** The «tell me when» of funding that came before: one condition on a market's funding or basis, said once. */
export type LegacyFundingAlert = Readonly<{ id: string; coin: string; metric: "funding" | "basis"; op: AlertOp; value: number; unit: FundingShown; createdAt: number }>;

export function fromFundingAlert(alert: LegacyFundingAlert, locale: "en" | "uk"): AlertRule | null {
  const condition: AlertCondition =
    alert.metric === "funding" ? { kind: "funding", coin: alert.coin, op: alert.op, value: alert.value, unit: alert.unit } : { kind: "basis", coin: alert.coin, op: alert.op, value: alert.value };
  return sanitizeRule({
    id: alert.id,
    version: 1,
    groups: [[condition]],
    holdSeconds: 0,
    hysteresis: HYSTERESIS_DEFAULT,
    cooldownSeconds: 0,
    repeat: false,
    expiresAt: null,
    quiet: null,
    channels: { browser: true, telegram: false },
    ticket: null,
    account: null,
    locale,
    on: true,
    createdAt: alert.createdAt,
  });
}
