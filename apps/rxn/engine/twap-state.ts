/**
 * Hyperliquid's TWAPs as they stand now: what its history says of each, what its stream of running TWAPs says,
 * and what is left of one to send.
 *
 * - **Two reads.** `twapHistory` is a list of changes — one entry each time a TWAP's status changes, newest first, at
 *   most 2 000 of them. The entry written when a TWAP starts carries what it had sent then, nothing, and stays the
 *   newest word on it until it ends: read alone it says a running TWAP has sent nothing however long it has run, and on
 *   an account with many TWAPs the start of a long one falls off the end of the list. `twapStates` (a WebSocket
 *   subscription, one per dex) is the list of the TWAPs that exist now, each with its id and what it has sent so far.
 * - **A TWAP that may still send** (`twapsStanding`) is one either read names: the history's newest word on it is no
 *   end, or the stream lists it. What it has sent is the stream's; with the stream unread, what is left of it is counted
 *   whole (`sentKnown`: false) — more, never less.
 * - **The words.** «activated» — it runs; «waitingForTrigger» — it waits for the mark to reach its trigger, in no list of
 *   open orders; «finished», «terminated», «error» — it ended; «stopped» — it ended at its price bound, the word until
 *   31.10.2026. Any other word is no end: unknown is never «nothing there».
 * - **A price bound holds a TWAP, it does not end it.** Since 31 October 2026 a TWAP's max price (a buy's) or min price (a
 *   sell's) is a limit on its slices (order types, «Max/Min Price»): past it they do not fill, the TWAP falls behind and
 *   catches up when the price comes back — «activated» all the while — and when its time runs out it ends «finished»
 *   with less than its size sent. `twapHeld` says when a running TWAP stands so. Held is not ended: what is left of it
 *   may still be sent.
 *
 * Pure: no fetch, no socket, no clock. Relative imports only: `node --test` imports this module directly.
 */

/** Where a TWAP stands by Hyperliquid's word: before its trigger, sending, over — or a word this engine does not know. */
export type TwapPhase = "waiting" | "running" | "ended" | "unknown";

/** The words that end a TWAP. «stopped» ended one at its price bound until 31.10.2026; since then the bound only holds it. */
export const TWAP_END_WORDS: readonly string[] = ["finished", "terminated", "error", "stopped"];

/** The most entries `twapHistory` answers with: a list this long may have lost its oldest. */
export const TWAP_HISTORY_ROWS = 2_000;

export function twapPhase(status: string): TwapPhase {
  if (status === "activated") return "running";
  if (status === "waitingForTrigger") return "waiting";
  return TWAP_END_WORDS.includes(status) ? "ended" : "unknown";
}

/** A TWAP as either read gives it: its market, side and size, what it has sent, its bounds. */
export type TwapSeen = Readonly<{
  /** Hyperliquid's id; null on an old history entry that carries none. */
  twapId: number | null;
  coin: string;
  isBuy: boolean;
  size: number;
  /** Coins sent so far — in the history, as of the entry's own moment. */
  executed: number;
  executedUsd: number;
  minutes: number;
  reduceOnly: boolean;
  /** ms: when it began to run — or, while it waits for its trigger, when it was placed. */
  startedAt: number;
  /** Its price bound: a buy's slices never fill above it, a sell's never below. Null — none. */
  stopPx: number | null;
  /** The mark it waits for: at or above `px`, or at or below it. Null — none, or already reached. */
  trigger: Readonly<{ px: number; above: boolean }> | null;
}>;

/** The history's newest word on a TWAP: its status, when it was said (ms), and an error's own words. */
export type TwapWord = TwapSeen & Readonly<{ status: string; at: number; description: string | null }>;

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

function seenOf(state: Record<string, unknown>, twapId: number | null): TwapSeen | null {
  const size = num(state.sz);
  if (typeof state.coin !== "string" || state.coin === "" || (state.side !== "B" && state.side !== "A") || size === null) return null;
  const trigger = record(state.trigger);
  const triggerPx = num(trigger?.px);
  return {
    twapId,
    coin: state.coin,
    isBuy: state.side === "B",
    size,
    executed: num(state.executedSz) ?? 0,
    executedUsd: num(state.executedNtl) ?? 0,
    minutes: num(state.minutes) ?? 0,
    reduceOnly: state.reduceOnly === true,
    startedAt: num(state.timestamp) ?? 0,
    stopPx: num(state.stopPx),
    trigger: trigger && triggerPx !== null ? { px: triggerPx, above: trigger.above === true } : null,
  };
}

/** What names a TWAP across entries: its id — or, on an entry without one, its market, side, size, minutes and start. */
const keyOf = (t: TwapSeen): string => (t.twapId !== null ? `id:${t.twapId}` : `${t.coin}|${t.isBuy ? "B" : "A"}|${t.size}|${t.minutes}|${t.startedAt}`);

/**
 * `twapHistory`: the newest word on each TWAP, newest start first. An entry's time is in seconds. Of two words said in
 * the same second the end stands. Null — not a list.
 */
export function parseTwapHistory(body: unknown): readonly TwapWord[] | null {
  if (!Array.isArray(body)) return null;
  const latest = new Map<string, TwapWord>();
  for (const raw of body) {
    const entry = record(raw);
    const state = record(entry?.state);
    if (!entry || !state) continue;
    const seen = seenOf(state, num(entry.twapId) ?? num(state.twapId));
    if (!seen) continue;
    const said = record(entry.status);
    const status = typeof said?.status === "string" ? said.status : typeof entry.status === "string" ? entry.status : "unknown";
    const seconds = num(entry.time);
    const word: TwapWord = { ...seen, status, at: seconds !== null ? seconds * 1_000 : seen.startedAt, description: typeof said?.description === "string" && said.description !== "" ? said.description : null };
    const key = keyOf(seen);
    const kept = latest.get(key);
    if (!kept || word.at > kept.at || (word.at === kept.at && twapPhase(kept.status) !== "ended" && twapPhase(word.status) === "ended")) latest.set(key, word);
  }
  return [...latest.values()].sort((a, b) => b.startedAt - a.startedAt);
}

/** Whether the history is as long as Hyperliquid answers with: its oldest entries — a long TWAP's start — may be missing. */
export function twapHistoryCut(body: unknown): boolean {
  return Array.isArray(body) && body.length >= TWAP_HISTORY_ROWS;
}

/**
 * `twapStates`: the TWAPs of one dex that exist now. Takes the WebSocket's frame (`{ channel, data }`), its `data`
 * (`{ dex, user, states }`) or the bare list of `[id, state]` pairs. Null — none of these.
 */
export function parseTwapStates(body: unknown): Readonly<{ dex: string | null; twaps: readonly TwapSeen[] }> | null {
  const frame = record(body);
  const data = frame && "data" in frame && !("states" in frame) ? record(frame.data) : frame;
  const list = Array.isArray(body) ? body : data?.states;
  if (!Array.isArray(list)) return null;
  const twaps: TwapSeen[] = [];
  for (const pair of list) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const id = num(pair[0]);
    const state = record(pair[1]);
    const seen = state && id !== null ? seenOf(state, id) : null;
    if (seen) twaps.push(seen);
  }
  return { dex: typeof data?.dex === "string" ? data.dex : null, twaps };
}

/** What is left of a TWAP to send, never under zero, without the dust two decimals leave when subtracted. */
export function twapLeft(size: number, executed: number): number {
  const left = size - executed;
  return left > 0 ? Math.round(left * 1e8) / 1e8 : 0;
}

/** A TWAP that may still send: where it stands, what is left of it, and which read names it. */
export type TwapStanding = TwapSeen &
  Readonly<{
    phase: Exclude<TwapPhase, "ended">;
    /** What is left to send — its whole size less what the history's own entry had when the stream was not read. */
    left: number;
    /** Whether what it has sent is the stream's count of now; false — the history's entry alone, written at its start. */
    sentKnown: boolean;
    /**
     * «both»; «history» — the stream was not read, or does not list it; «stream» — the history has no live word on it:
     * its start fell off the list, or it began between the two reads.
     */
    from: "both" | "history" | "stream";
  }>;

const sameTwap = (a: TwapSeen, b: TwapSeen): boolean =>
  a.twapId !== null && b.twapId !== null ? a.twapId === b.twapId : a.coin === b.coin && a.isBuy === b.isBuy && a.minutes === b.minutes && Math.abs(a.size - b.size) < 1e-9 && a.startedAt === b.startedAt;

/**
 * Every TWAP that may still send, from both reads: each the history's newest word does not end, and each the stream
 * lists — one that both name is one. `states` null — the stream was not read: the history alone, each counted whole.
 * A TWAP the history ends and the stream still lists counts: the two are read a moment apart, and one more is the safe
 * side for whoever asks what could still open.
 *
 * `statesAt` (ms) — when the stream's list was read, given when it is a kept one, older than the history: a TWAP the
 * history ended at or after that moment is over, whatever the older list says. What is left of one the older list names
 * is more than now, never less.
 */
export function twapsStanding(input: Readonly<{ history: readonly TwapWord[]; states: readonly TwapSeen[] | null; statesAt?: number }>): readonly TwapStanding[] {
  const states = input.states ?? [];
  const taken = new Set<number>();
  const out: TwapStanding[] = [];
  for (const word of input.history) {
    const phase = twapPhase(word.status);
    if (phase === "ended") {
      /* Ended since a kept list was read: that list's word on it is out of date. */
      if (input.statesAt !== undefined && word.at >= input.statesAt) {
        const at = states.findIndex((s, i) => !taken.has(i) && sameTwap(s, word));
        if (at >= 0) taken.add(at);
      }
      continue;
    }
    const at = states.findIndex((s, i) => !taken.has(i) && sameTwap(s, word));
    if (at < 0) {
      out.push({ ...seenPart(word), phase, left: twapLeft(word.size, word.executed), sentKnown: false, from: "history" });
      continue;
    }
    taken.add(at);
    const live = states[at]!;
    out.push({ ...live, phase, left: twapLeft(live.size, live.executed), sentKnown: true, from: "both" });
  }
  states.forEach((live, i) => {
    if (taken.has(i)) return;
    out.push({ ...live, phase: live.trigger !== null ? "waiting" : "running", left: twapLeft(live.size, live.executed), sentKnown: true, from: "stream" });
  });
  return out;
}

function seenPart(word: TwapWord): TwapSeen {
  const { status: _status, at: _at, description: _description, ...seen } = word;
  return seen;
}

/**
 * How completely the account's TWAPs were read. «complete» — every TWAP that may still send is named: the history was
 * read and either the stream was read too (now, or a kept list with the history newer than it) or the history is whole
 * (shorter than Hyperliquid's cut). Not complete — the history is cut and the stream unread: a long TWAP whose start fell
 * off the history could be missing; or the history itself was not read (`history: false`): only the stream names a TWAP,
 * and one that began since its list could be missing. `sent` — where what each has sent comes from: «live», the stream
 * now; «kept», a list read `ageMs` ago; «unread», the history's own entries (each counted whole).
 */
export type TwapsRead = Readonly<{ complete: boolean; sent: "live" | "kept" | "unread"; historyCut: boolean; ageMs: number | null; history: boolean }>;

export function twapsRead(input: Readonly<{ historyCut: boolean; stream: "live" | "kept" | "unread"; ageMs?: number | null; history?: boolean }>): TwapsRead {
  const history = input.history !== false;
  return { complete: history && (input.stream !== "unread" || !input.historyCut), sent: input.stream, historyCut: input.historyCut, ageMs: input.stream === "kept" ? (input.ageMs ?? null) : input.stream === "live" ? 0 : null, history };
}

/** How long a kept stream list stands in for a fresh one, ms: past it the stream is unread. */
export const TWAP_KEPT_MS = 5 * 60_000;

/**
 * Whether a running TWAP is held at its price bound now: a buy with the mark above its max price, a sell with the mark
 * below its min — its slices do not fill there, and go again when the price comes back. No bound, or no mark read — not
 * held, as far as anyone can say.
 */
export function twapHeld(twap: Pick<TwapSeen, "isBuy" | "stopPx">, mark: number | null): boolean {
  if (twap.stopPx === null || mark === null || !(mark > 0)) return false;
  return twap.isBuy ? mark > twap.stopPx : mark < twap.stopPx;
}
