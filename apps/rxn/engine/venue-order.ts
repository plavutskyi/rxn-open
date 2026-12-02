/**
 * Hyperliquid's own rules on every order the engine sends: the verdict of `venue-rules.ts` taken from one order
 * to the whole action an intent signs — and the reads it needs, behind one gate any path gives the engine
 * (`IntentEngine`, `EngineOptions.venue`). Without the gate nothing here runs and every action is what it always was.
 *
 * - **What changes** (`venueSpec`): an order on a market where Hyperliquid would refuse what it opens. One that can only
 *   open — on the position's own side, or with nothing held — is refused before it is signed, with the rule and its
 *   sentence. One against the position held goes carrying reduce-only where what is past the position may not open, or
 *   where the dex takes nothing that opens from this account: Hyperliquid cuts it at zero, and the note (`VenueNote`) says
 *   that the rest does not open and why. With the position unread, an order on such a market goes carrying reduce-only:
 *   it closes what is held and opens nothing — never refused for a read that failed.
 * - **What never changes**: a cancel, a leverage or a margin change; an order that carries reduce-only; an order on a
 *   market these rules do not touch. Where nothing changes the spec is returned as it came — the same object — so the
 *   action and its signature are byte for byte what they were.
 * - **An action of several orders** is judged order by order, each on the position the orders before it leave (each
 *   counted as filled whole) — but an order against the position the action began with is never refused: it goes carrying
 *   reduce-only. A grid's sells on a long, a close beside an entry: the part that closes always goes.
 * - **A refusal takes only its own order.** Where an action's orders stand apart (`grouping: "na"`), an order the rules
 *   refuse is left out and the rest goes — a reduce-only close, an order against the position, an entry on a market these
 *   rules do not touch; the note of what was left out carries its place in the action as asked (`VenueNote.leg`,
 *   `sentLegs`). Refused whole: an action of one order, one where every order is refused, a move of one order, a trailing
 *   stop — and an entry with its own TP and SL (`normalTpsl`): they fire only after it, so without it nothing of it goes.
 * - **The reads** (`venueGate`): none for what only reduces — a close, «Panic», the Guard, TP and SL, a cancel go without
 *   one (`venueAsks`). For an order that may open: the market's margin rule and whether it is a hyperp
 *   (`metaAndAssetCtxs` of its dex, kept a minute), the account's standing on dexes that keep a list (`userStarState`,
 *   kept half a minute; `perpDexs`, kept ten), and the position held — only on a market where it changes the verdict,
 *   and only where the caller has not read it already (`VenueKnown`). All within a short deadline (`VENUE_DEADLINE_MS`),
 *   through a reader the caller gives that never draws on the reserve kept for the way out. A read that fails or comes
 *   late refuses nothing: an unread rule is «normal», an unread standing is «unread» (`dex-permit.ts`), an unread
 *   position goes reduce-only, and past the deadline the order goes as it came.
 * - **Rules not known** — a read that failed at once and one that never answered are the same: the site sends the order
 *   as it came and Hyperliquid answers it (`venueGate`); the Elysium keeper, which signs with no one watching, opens
 *   nothing on a standing it did not read (`venueUnread`, its `VENUE_UNREAD`). Neither path reads anything for a way out.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { dexPermit, parseUserStarState, permissionedDexes, type StarStates } from "./dex-permit.ts";
import { hyperpMarkets } from "./hyperp.ts";
import { parseAccount } from "./info.ts";
import type { IntentOrder, IntentSpec } from "./intent.ts";
import { marketMargins, type MarginRule } from "./margin-rule.ts";
import { orderReach, venueVerdict, venueWire, type VenueNote, type VenueVerdict } from "./venue-rules.ts";

export type { VenueNote } from "./venue-rules.ts";

/** What the rules read of one market for one account. */
export type VenueFacts = Readonly<{
  rule: MarginRule;
  hyperp: boolean;
  states: StarStates | null;
  /** The dexes `perpDexs` shows to keep a list; null — `perpDexs` was not read (`dexPermit`: «unread», never «open»). */
  permissioned: ReadonlySet<string> | null;
  /** Signed coins held now (above zero long); null — not read. */
  held: number | null;
  /** The margin the position is held on; null — nothing held or not read (no cross refusal is made up). */
  margin: "cross" | "isolated" | null;
}>;

export type VenueSpec = Readonly<{ ok: true; spec: IntentSpec; notes: readonly VenueNote[] }> | Readonly<{ ok: false; note: VenueNote }>;

/** What the rules need of an order. */
type Asked = Readonly<{ coin: string; isBuy: boolean; size: number; reduceOnly: boolean }>;

const dexOf = (coin: string): string => (coin.includes(":") ? coin.slice(0, coin.indexOf(":")) : "");

/** The coins of a spec the rules look at: its orders' (a cancel, a leverage or a margin change — none). */
export function venueCoins(spec: IntentSpec): readonly string[] {
  if (spec.kind === "place") return [...new Set(spec.orders.map((o) => o.coin))];
  if (spec.kind === "modify") return [spec.order.coin];
  if (spec.kind === "batchModify") return [...new Set(spec.modifies.map((m) => m.order.coin))];
  if (spec.kind === "trailing") return [spec.coin];
  return [];
}

/**
 * The coins whose account standing the rules did not read (`dexPermit` «unread»): `userStarState` failed, or `perpDexs`
 * failed on a dex the account's state does not name. A HIP-3 market only — Hyperliquid's own perps keep no list.
 */
export function venueUnread(facts: ReadonlyMap<string, VenueFacts>): readonly string[] {
  return [...facts].flatMap(([coin, f]) => (dexPermit({ dex: dexOf(coin), states: f.states, permissioned: f.permissioned }).state === "unread" ? [coin] : []));
}

/** Whether the position held changes the verdict on this market: only where something of what opens may be refused. */
export function heldMatters(coin: string, facts: Omit<VenueFacts, "held" | "margin">): boolean {
  const permit = dexPermit({ dex: dexOf(coin), states: facts.states, permissioned: facts.permissioned });
  return !permit.open || facts.rule !== "normal";
}

/**
 * One order on its market: how it goes. `held` — the position as the orders before it in the same action leave it, each
 * counted as filled whole (the most it can move the position).
 */
function verdictOf(order: Asked, facts: VenueFacts, held: number | null): VenueVerdict {
  const reach = orderReach({ held, isBuy: order.isBuy, size: order.size, reduceOnly: order.reduceOnly });
  /* The margin of a position held is the order's own; with nothing held the order's margin was set by the leverage the
     caller sends before it, which Hyperliquid itself refuses on cross where cross is not taken — none is made up here. */
  const margin = facts.margin ?? "isolated";
  return venueVerdict({ coin: order.coin, rule: facts.rule, hyperp: facts.hyperp, states: facts.states, permissioned: facts.permissioned, order: { margin, reduceOnly: order.reduceOnly, opening: reach === "adds" || reach === "flips", reach } });
}

const noteOf = (coin: string, v: VenueVerdict): VenueNote => ({ coin, dex: v.permit.dex, send: v.send === "refuse" ? "refuse" : "reduceOnly", reach: v.reach!, refusal: v.refusal ?? v.rest, permit: v.permit.state });

/** Whether an order stands against the position held when its action began (`start` — signed coins; null — not read). */
function against(start: number | null, o: Asked): boolean {
  return start !== null && Number.isFinite(start) && Math.abs(start) > 0 && start > 0 !== o.isBuy;
}

/** The note of an order against the position the action began with, sent carrying reduce-only: where it stood then, and why the rest does not open. */
function startNote(o: Asked, facts: VenueFacts, v: VenueVerdict): VenueNote {
  const reach = orderReach({ held: facts.held, isBuy: o.isBuy, size: o.size, reduceOnly: false });
  return { coin: o.coin, dex: v.permit.dex, send: "reduceOnly", reach, refusal: v.refusal, permit: v.permit.state };
}

/** The position after an order filled whole: one that carries reduce-only stops at zero. */
function after(held: number | null, o: Asked, reduceOnly: boolean): number | null {
  if (held === null) return null;
  const signed = (o.isBuy ? 1 : -1) * o.size;
  if (!reduceOnly) return held + signed;
  if (held === 0 || held > 0 === o.isBuy) return held;
  return Math.abs(signed) >= Math.abs(held) ? 0 : held + signed;
}

/** What one order of an action came to: false — it goes as it is; true — carrying reduce-only; a note — refused. */
type How = VenueNote | boolean;
const isRefused = (how: How): how is VenueNote => typeof how === "object";

/**
 * Orders of one action judged one by one, and what of the action goes: refused whole by the first refusal — where its
 * orders stand together (`apart` false), or where none is left — or every order but the refused, whose notes carry their
 * place as asked (`leg`).
 */
function split(hows: readonly How[], apart: boolean): Readonly<{ ok: false; note: VenueNote }> | Readonly<{ ok: true; left: readonly VenueNote[] }> {
  const left = hows.flatMap((how, leg) => (isRefused(how) ? [{ ...how, leg }] : []));
  const first = hows.find(isRefused);
  if (!first) return { ok: true, left: [] };
  if (!apart || left.length === hows.length) return { ok: false, note: first };
  return { ok: true, left };
}

/**
 * The legs of an action as sent, each by its place in the action as asked: the orders the rules left out of it
 * (`VenueNote.leg`) are not among them. Leg n of Hyperliquid's answer is the order asked at `sentLegs(…)[n]`.
 */
export function sentLegs(count: number, notes: readonly VenueNote[] | null | undefined): readonly number[] {
  const out = new Set((notes ?? []).flatMap((n) => (n.send === "refuse" && n.leg !== undefined ? [n.leg] : [])));
  return Array.from({ length: count }, (_, i) => i).filter((i) => !out.has(i));
}

/**
 * The spec as the rules send it: every order that goes carrying reduce-only marked so; an order the rules refuse left out
 * where the rest stands apart from it (`split`) — or the refusal of the whole. `factsOf` — the market's facts; null —
 * these rules say nothing of it (the order goes as it is). The same spec object comes back when nothing changes.
 */
export function venueSpec(spec: IntentSpec, factsOf: (coin: string) => VenueFacts | null): VenueSpec {
  const notes: VenueNote[] = [];
  const held = new Map<string, number | null>();
  /** One order: false — it goes as it is; true — carrying reduce-only; a note — refused. */
  const one = (o: Asked, chain: boolean): How => {
    const facts = factsOf(o.coin);
    if (!facts || o.reduceOnly) return false;
    const now = held.has(o.coin) ? held.get(o.coin)! : facts.held;
    const v = verdictOf(o, facts, now);
    /* Against the position the action began with, an order is a way out: never refused for what the orders before it
       in the same action may fill — it goes carrying reduce-only, and Hyperliquid cuts it at zero. */
    if (v.send === "refuse" && against(facts.held, o)) {
      notes.push(startNote(o, facts, v));
      if (chain) held.set(o.coin, after(now, o, true));
      return true;
    }
    if (v.send === "refuse") return noteOf(o.coin, v);
    const reduce = v.send === "reduceOnly";
    if (reduce) notes.push(noteOf(o.coin, v));
    if (chain) held.set(o.coin, after(now, o, reduce));
    return reduce;
  };
  const asked = (o: IntentOrder | Readonly<{ coin: string; isBuy: boolean; size: string; reduceOnly: boolean }>): Asked => ({ coin: o.coin, isBuy: o.isBuy, size: Number(o.size), reduceOnly: o.reduceOnly });
  const mark = <O extends { reduceOnly: boolean }>(o: O, how: How): O => (how === true ? { ...o, reduceOnly: true } : o);

  switch (spec.kind) {
    case "place": {
      /* Children of an entry (`normalTpsl`) fire only after it: they carry reduce-only and are left as they are — and an
         entry refused takes them with it. Orders that stand apart (`na`): a refused one is left out, the rest goes. */
      const hows = spec.orders.map((o) => one(asked(o), true));
      const out = split(hows, spec.grouping === "na");
      if (!out.ok) return out;
      if (!hows.some((h) => h !== false)) return { ok: true, spec, notes };
      const orders = spec.orders.flatMap((o, i) => (isRefused(hows[i]!) ? [] : [mark(o, hows[i]!)]));
      return { ok: true, spec: { ...spec, orders }, notes: [...notes, ...out.left] };
    }
    case "modify": {
      const how = one(asked(spec.order), false);
      if (isRefused(how)) return { ok: false, note: how };
      return { ok: true, spec: how === true ? { ...spec, order: mark(spec.order, how) } : spec, notes };
    }
    case "batchModify": {
      /* Each move stands apart: a refused one is left out (its order rests as it was), the rest goes. */
      const hows = spec.modifies.map((m) => one(asked(m.order), false));
      const out = split(hows, true);
      if (!out.ok) return out;
      if (!hows.some((h) => h !== false)) return { ok: true, spec, notes };
      const modifies = spec.modifies.flatMap((m, i) => (isRefused(hows[i]!) ? [] : [hows[i] === true ? { ...m, order: mark(m.order, true) } : m]));
      return { ok: true, spec: { ...spec, modifies }, notes: [...notes, ...out.left] };
    }
    case "trailing": {
      const how = one(asked(spec), false);
      if (isRefused(how)) return { ok: false, note: how };
      return { ok: true, spec: how === true ? { ...spec, reduceOnly: true } : spec, notes };
    }
    default:
      return { ok: true, spec, notes };
  }
}

/** An order's wire as Hyperliquid reads it: asset, side, price, size, reduce-only and the rest. */
type Wire = Readonly<{ a: number; b: boolean; s: string; r: boolean }>;

export type VenueAction<A> = Readonly<{ ok: true; action: A; notes: readonly VenueNote[] }> | Readonly<{ ok: false; note: VenueNote }>;

/**
 * An action already built — for a path that signs actions, not the engine's intents (the keeper): its orders as the rules
 * send them, each wire through `venueWire` (carrying `r: true` where the verdict says so, every other field in its place),
 * a refused one left out where the rest stands apart from it (as `venueSpec`) — or the refusal of the whole. `coinOf` — a
 * market's coin by its asset id; null — not known (the order goes as it is). The same action object comes back when
 * nothing changes. Only `order`, `modify` and `batchModify` carry orders.
 */
export function venueAction<A extends Readonly<{ type: string }>>(action: A, coinOf: (asset: number) => string | null, factsOf: (coin: string) => VenueFacts | null): VenueAction<A> {
  const notes: VenueNote[] = [];
  const held = new Map<string, number | null>();
  /** One wire: the wire it goes as, or a note — refused. */
  const one = <W extends Wire>(wire: W, chain: boolean): W | VenueNote => {
    const coin = coinOf(wire.a);
    const facts = coin ? factsOf(coin) : null;
    if (!coin || !facts || wire.r) return wire;
    const o: Asked = { coin, isBuy: wire.b, size: Number(wire.s), reduceOnly: wire.r };
    const now = held.has(coin) ? held.get(coin)! : facts.held;
    const v = verdictOf(o, facts, now);
    /* Against the position the action began with: a way out, carrying reduce-only (as `venueSpec`). */
    if (v.send === "refuse" && against(facts.held, o)) {
      notes.push(startNote(o, facts, v));
      if (chain) held.set(coin, after(now, o, true));
      return { ...wire, r: true };
    }
    const sent = venueWire(wire, v);
    if (sent === null) return noteOf(coin, v);
    if (v.send === "reduceOnly") notes.push(noteOf(coin, v));
    if (chain) held.set(coin, after(now, o, sent.r));
    return sent;
  };
  const isNote = (x: unknown): x is VenueNote => !!x && typeof x === "object" && "send" in x && "reach" in x;
  const a = action as unknown as Readonly<{ type: string; grouping?: string; orders?: readonly Wire[]; order?: Wire; modifies?: readonly Readonly<{ order: Wire }>[] }>;
  if (a.type === "order" && Array.isArray(a.orders)) {
    const sent = a.orders.map((w) => one(w, true));
    const out = split(sent.map((w) => (isNote(w) ? w : false)), a.grouping === "na");
    if (!out.ok) return out;
    if (sent.every((w, i) => w === a.orders![i])) return { ok: true, action, notes };
    return { ok: true, action: { ...a, orders: sent.filter((w) => !isNote(w)) } as unknown as A, notes: [...notes, ...out.left] };
  }
  if (a.type === "modify" && a.order) {
    const sent = one(a.order, false);
    if (isNote(sent)) return { ok: false, note: sent };
    return { ok: true, action: sent === a.order ? action : ({ ...a, order: sent } as unknown as A), notes };
  }
  if (a.type === "batchModify" && Array.isArray(a.modifies)) {
    const sent = a.modifies.map((m) => one(m.order, false));
    const out = split(sent.map((w) => (isNote(w) ? w : false)), true);
    if (!out.ok) return out;
    if (sent.every((w, i) => w === a.modifies![i]!.order)) return { ok: true, action, notes };
    return { ok: true, action: { ...a, modifies: a.modifies.flatMap((m, i) => (isNote(sent[i]) ? [] : [{ ...m, order: sent[i] }])) } as unknown as A, notes: [...notes, ...out.left] };
  }
  return { ok: true, action, notes };
}

/** Whether an action already built carries an order that may open (one without `r`): an action that only reduces needs no read of the rules. */
export function actionMayOpen(action: Readonly<{ type: string }>): boolean {
  const a = action as unknown as Readonly<{ type: string; orders?: readonly Wire[]; order?: Wire; modifies?: readonly Readonly<{ order: Wire }>[] }>;
  const wires = a.type === "order" ? (a.orders ?? []) : a.type === "modify" ? (a.order ? [a.order] : []) : a.type === "batchModify" ? (a.modifies ?? []).map((m) => m.order) : [];
  return wires.some((w) => w.r !== true);
}

/* ------------------------------------------------------------ the gate -- */

/** The position as the caller already read it for this action: signed coins and its margin; null — nothing held there. */
export type VenueHeld = Readonly<{ size: number; margin: "cross" | "isolated" | null }> | null;
/** Where the caller already knows the position (the account it read for this order): `undefined` — not known, read it. */
export type VenueKnown = (coin: string) => VenueHeld | undefined;

/** What the engine asks before it signs: the spec as the rules send it. `known` — the positions the caller already holds. */
export type VenueGate = (spec: IntentSpec, known?: VenueKnown) => Promise<VenueSpec>;

export type VenueGateIo = Readonly<{
  user: string;
  /** A read for the rules — never one out of the reserve kept for the way out (the caller gives such a reader). */
  info(body: unknown, signal?: AbortSignal): Promise<unknown>;
  now(): number;
  /** How long the rules may read before an order that may open, ms (`VENUE_DEADLINE_MS`); past it they say nothing. */
  deadlineMs?: number;
}>;

/** How long each read is kept, ms. */
export const VENUE_KEEP_MS = { meta: 60_000, star: 30_000, dexes: 600_000 } as const;

/**
 * How long the rules may read before an order that may open: past it the order goes as it came, and Hyperliquid's own
 * rules answer it — an order is never held up for long by a read.
 */
export const VENUE_DEADLINE_MS = 1_500;

/**
 * The coins the rules read for: those of the orders that may open — not one that carries reduce-only. An action that only
 * reduces (a close, Panic, the Guard, TP and SL, a cancel) has none, and the gate reads nothing for it.
 */
export function venueAsks(spec: IntentSpec): readonly string[] {
  if (spec.kind === "place") return [...new Set(spec.orders.filter((o) => !o.reduceOnly).map((o) => o.coin))];
  if (spec.kind === "modify") return spec.order.reduceOnly ? [] : [spec.order.coin];
  if (spec.kind === "batchModify") return [...new Set(spec.modifies.filter((m) => !m.order.reduceOnly).map((m) => m.order.coin))];
  if (spec.kind === "trailing") return spec.reduceOnly ? [] : [spec.coin];
  return [];
}

/**
 * The facts of the rules for one account, read as they are needed: the slow-changing answers kept a while; the position
 * only where it changes the verdict, and only where the caller does not already hold it (`known`). A read that fails
 * refuses nothing.
 */
export function venueFacts(io: VenueGateIo): (coins: readonly string[], known?: VenueKnown, signal?: AbortSignal) => Promise<ReadonlyMap<string, VenueFacts>> {
  const kept = new Map<string, { at: number; value: Promise<unknown> }>();
  const keep = (key: string, ms: number, read: () => Promise<unknown>): Promise<unknown> => {
    const old = kept.get(key);
    if (old && io.now() - old.at < ms) return old.value;
    const value = read().catch(() => {
      kept.delete(key);
      return null;
    });
    kept.set(key, { at: io.now(), value });
    return value;
  };
  const user = () => io.user.toLowerCase();
  return async (coins, known, signal) => {
    const meta = (dex: string) => keep(`meta:${dex}`, VENUE_KEEP_MS.meta, () => io.info({ type: "metaAndAssetCtxs", ...(dex ? { dex } : {}) }, signal));
    const star = () => keep(`star:${user()}`, VENUE_KEEP_MS.star, () => io.info({ type: "userStarState", user: user() }, signal));
    const dexes = () => keep("perpDexs", VENUE_KEEP_MS.dexes, () => io.info({ type: "perpDexs" }, signal));
    const position = async (coin: string): Promise<Pick<VenueFacts, "held" | "margin">> => {
      const given = known?.(coin);
      if (given !== undefined) return given === null || given.size === 0 ? { held: 0, margin: null } : { held: given.size, margin: given.margin };
      const dex = dexOf(coin);
      const body = await io.info({ type: "clearinghouseState", user: user(), ...(dex ? { dex } : {}) }, signal).catch(() => null);
      const account = parseAccount(body);
      if (!account) return { held: null, margin: null };
      const p = account.positions.find((x) => x.coin === coin);
      if (!p || p.size === 0) return { held: 0, margin: null };
      return { held: p.size, margin: p.leverage ? (p.leverage.type === "cross" ? "cross" : "isolated") : null };
    };
    const facts = new Map<string, VenueFacts>();
    if (coins.length === 0) return facts;
    const hip3 = coins.some((c) => dexOf(c) !== "");
    const [states, permissioned] = hip3 ? await Promise.all([star().then((b) => (b === null ? null : parseUserStarState(b))), dexes().then((b) => (b === null ? null : permissionedDexes(b)))]) : [null, new Set<string>()];
    for (const coin of coins) {
      const body = await meta(dexOf(coin));
      const market = marketMargins(body)?.find((m) => m.coin === coin);
      const rule: MarginRule = market?.rule ?? "normal";
      const hyperp = hyperpMarkets(body)?.find((m) => m.coin === coin)?.hyperp ?? false;
      const base = { rule, hyperp, states, permissioned };
      facts.set(coin, { ...base, ...(heldMatters(coin, base) ? await position(coin) : { held: null, margin: null }) });
    }
    return facts;
  };
}

/**
 * The gate for one account (`EngineOptions.venue`): nothing read for what only reduces; for what may open, the facts of
 * its markets within the deadline (`VENUE_DEADLINE_MS`), then `venueSpec`. Past the deadline it refuses nothing: the
 * order goes as it came (the engine takes a gate that fails for one that says nothing).
 */
export function venueGate(io: VenueGateIo): VenueGate {
  const read = venueFacts(io);
  return async (spec, known) => {
    const coins = venueAsks(spec);
    if (coins.length === 0) return { ok: true, spec, notes: [] };
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        stop.abort();
        reject(new Error("venue rules: past the deadline"));
      }, io.deadlineMs ?? VENUE_DEADLINE_MS);
    });
    try {
      const facts = await Promise.race([read(coins, known, stop.signal), late]);
      return venueSpec(spec, (coin) => facts.get(coin) ?? null);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
}
