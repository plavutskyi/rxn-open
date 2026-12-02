import { create } from 'zustand';
import { canonicalJson } from '../../engine/canonical-json.ts';
import { mandateProblem, paramsHash, type MandateV2, type PnlRow } from '../../engine/mandate.ts';
import { sha256Hex } from '../../engine/sha256.ts';
import type { DcaParams, DcaState } from '../../engine/bots/dca.ts';
import type { TrendParams, TrendState } from '../../engine/bots/trend.ts';
import type { GuardParams, GuardState } from '../../engine/bots/earnings-guard.ts';
import type { LegsParams, LegsState } from '../../engine/bots/legs.ts';

/**
 * Practice's DCA and Trend, Earnings Guard and two legs, one bot a market at most and never on a
 * grid's market — two legs hold both their markets: what each holds and did,
 * under the mandate it would sign live (unsigned here: practice has no wallet), kept in this browser beside the account
 * (`rxn.practice.bots.v1`). Written by the tab that practises (`bots.ts`); read by the engine (the bot's own rules on
 * its market), the ticket and the account.
 *
 * Its journal is append-only with a chain of hashes: each line names the sha256 of the one before it, so a
 * line taken out or changed shows. In the browser that is a check, not a proof — the paper book's trades are the truth.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const PRACTICE_BOTS_KEY = 'rxn.practice.bots.v1';
/** Journal lines kept a bot: the newest; the chain's head stays. */
export const JOURNAL_KEPT = 300;

export type BotKind = 'dca' | 'trend' | 'earnings' | 'legs';

/**
 * Why a bot ended: its own end (`DONE` — a DCA's buys done; `STOP_LINE`), the mandate (`MANDATE` — the loss limit; a day's
 * loss only pauses), «Stop» (`HAND`), the position closed outside it (`CLOSED`) or liquidated, the Guard turned off, an
 * order the paper account refused.
 */
export type BotEnd = 'DONE' | 'STOP_LINE' | 'MANDATE' | 'EXPIRED' | 'HAND' | 'CLOSED' | 'LIQUIDATED' | 'GUARD_OFF' | 'REFUSED' | 'REJECTED' | 'PASSED' | 'GONE' | 'UNWOUND' | 'SPREAD' | 'MARGIN' | 'EVENT' | 'HORIZON' | 'FUNDING';

export type JournalLine = Readonly<{ t: number; what: string; detail: Readonly<Record<string, string | number | null>>; prev: string; hash: string }>;

type Common = {
  id: string;
  runId: string;
  coin: string;
  mandate: MandateV2;
  leverage: number;
  startedAt: number;
  /** `paused` — a day's loss reached: no new entry to the next UTC day; its way out stays. */
  status: 'running' | 'paused' | 'stopping' | 'stopped';
  end: BotEnd | null;
  endedAt: number | null;
  /** Realised changes of its dollars: fills' PnL less fees, funding — what the mandate counts. */
  rows: readonly PnlRow[];
  fees: number;
  funding: number;
  realised: number;
  fills: number;
  /** Times of its opening orders: the mandate's pace. */
  opens: readonly number[];
  /** What it held at the end, and the mark then. */
  final: Readonly<{ mark: number; coins: number; unrealised: number }> | null;
  journal: readonly JournalLine[];
  /** The chain's head: the newest line's hash (also when older lines were let go). */
  head: string;
  /** A close it asked for is on its way: that close is its own. */
  expect?: 'close' | null;
  /** When a day's loss paused it. */
  pausedAt?: number | null;
  /** A trend's entry on its way (an order at the market with its stop), and the fee its open paid. */
  pending?: Readonly<{ side: 'long' | 'short'; size: number; stop: number; at: number }> | null;
  entryFee?: number;
};

export type PracticeDca = Readonly<Common & { kind: 'dca'; params: DcaParams; state: DcaState }>;
export type PracticeTrend = Readonly<Common & { kind: 'trend'; params: TrendParams; state: TrendState }>;

/**
 * Earnings Guard's rehearsal: the practice account trades Hyperliquid's own perps, a stock's perp is HIP-3 — so
 * the position the guard guards is its own, set at the start (a side, dollars, a leverage) and marked at the live price.
 * What the guard closes of it pays the fee and the slippage a close would; nothing of it is on the practice account.
 */
export type GuardRehearsal = Readonly<{
  side: 'long' | 'short';
  usd: number;
  leverage: number;
  /** Coins held now, the entry, the margin behind it (dollars ÷ leverage). */
  size: number;
  entry: number;
  backing: number;
  /** The guard's stop, when it put one («protect»). */
  stop: number | null;
  /** The last mark seen, and when. */
  mark: number | null;
  markAt: number | null;
}>;
export type PracticeGuard = Readonly<Common & { kind: 'earnings'; params: GuardParams; state: GuardState; rehearsal: GuardRehearsal }>;

/** Two legs on two markets' live paper books, kept under the first leg's market; `other` — the second. */
export type PracticeLegs = Readonly<Common & { kind: 'legs'; params: LegsParams; state: LegsState; other: string; sentAt?: number | null }>;
export type PracticeBot = PracticeDca | PracticeTrend | PracticeGuard | PracticeLegs;

const GENESIS = `0x${'0'.repeat(64)}`;

/** A journal line's hash: the one before it and the line itself, by canonical JSON. */
export function lineHash(prev: string, t: number, what: string, detail: Readonly<Record<string, string | number | null>>): string {
  return sha256Hex(`RXN bot journal v1\n${prev}\n${canonicalJson({ t, what, detail })}`);
}

/** A bot with one more journal line, chained to its head. */
export function withLine<B extends PracticeBot>(bot: B, t: number, what: string, detail: Readonly<Record<string, string | number | null>> = {}): B {
  const prev = bot.head || GENESIS;
  const line: JournalLine = { t, what, detail, prev, hash: lineHash(prev, t, what, detail) };
  const journal = [...bot.journal, line];
  return { ...bot, journal: journal.length > JOURNAL_KEPT ? journal.slice(-JOURNAL_KEPT) : journal, head: line.hash };
}

/** Whether the kept journal is whole: every line hashes to itself and names the one before it. */
export function journalWhole(bot: Pick<PracticeBot, 'journal' | 'head'>): boolean {
  let prev: string | null = null;
  for (const line of bot.journal) {
    if (prev !== null && line.prev !== prev) return false;
    if (lineHash(line.prev, line.t, line.what, line.detail) !== line.hash) return false;
    prev = line.hash;
  }
  return bot.journal.length === 0 ? bot.head === '' || bot.head === GENESIS : prev === bot.head;
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const COIN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}(:[A-Za-z0-9][A-Za-z0-9._-]{0,23})?$/;
const KINDS: readonly string[] = ['dca', 'trend', 'earnings', 'legs'];
/** The market a bot's parameters name first: a two legs' first leg. */
const paramsCoin = (kind: unknown, params: object): unknown => (kind === 'legs' ? (params as { a?: { coin?: unknown } }).a?.coin : (params as { coin?: unknown }).coin);

/**
 * A kept bot, or null when it is not one: the figures checked, its limits the engine's own rules, its parameters the
 * ones its limits name (by their hash), its market the one its limits and parameters name, the journal whole.
 */
export function parseBot(raw: unknown): PracticeBot | null {
  const b = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!b || !KINDS.includes(String(b.kind)) || typeof b.id !== 'string' || typeof b.coin !== 'string' || !COIN.test(b.coin) || typeof b.runId !== 'string') return null;
  if (!b.params || typeof b.params !== 'object' || !b.state || typeof b.state !== 'object' || !b.mandate || typeof b.mandate !== 'object') return null;
  const m = b.mandate as MandateV2;
  const markets = b.kind === 'legs' ? [b.coin, b.other] : [b.coin];
  if (mandateProblem(m) || m.strategy.id !== b.kind || m.runId !== b.runId || m.markets.length !== markets.length || m.markets.some((c, i) => c !== markets[i])) return null;
  if (b.kind === 'legs' && (b.params as { b?: { coin?: unknown } }).b?.coin !== b.other) return null;
  if (b.kind === 'earnings' && (!b.rehearsal || typeof b.rehearsal !== 'object')) return null;
  if (paramsCoin(b.kind, b.params) !== b.coin || paramsHash(b.params) !== m.strategy.paramsHash) return null;
  if (b.status !== 'running' && b.status !== 'paused' && b.status !== 'stopping' && b.status !== 'stopped') return null;
  if (![b.leverage, b.startedAt, b.fees, b.funding, b.realised, b.fills].every(finite)) return null;
  if (!Array.isArray(b.rows) || !Array.isArray(b.opens) || !Array.isArray(b.journal) || typeof b.head !== 'string') return null;
  const bot = raw as PracticeBot;
  return journalWhole(bot) ? bot : null;
}

type State = { bots: Readonly<Record<string, PracticeBot>> };

function readBots(): Record<string, PracticeBot> {
  try {
    const kept = typeof localStorage === 'undefined' ? null : (JSON.parse(localStorage.getItem(PRACTICE_BOTS_KEY) ?? 'null') as unknown);
    if (!kept || typeof kept !== 'object') return {};
    const out: Record<string, PracticeBot> = {};
    for (const raw of Object.values(kept as Record<string, unknown>)) {
      const b = parseBot(raw);
      if (b && !Object.hasOwn(out, b.coin)) out[b.coin] = b;
    }
    return out;
  } catch {
    return {};
  }
}

export const usePracticeBots = create<State>(() => ({ bots: readBots() }));

let writes: () => boolean = () => false;
/** Whether this tab writes what the browser keeps: the runner says so (the tab that practises). */
export function botWriter(may: () => boolean): void {
  writes = may;
}

function keep(): void {
  if (!writes()) return;
  try {
    localStorage.setItem(PRACTICE_BOTS_KEY, JSON.stringify(usePracticeBots.getState().bots));
  } catch {
    /* A full or closed storage: the bot lives on in the page. */
  }
}

/** The bot running on a market — paused or taking its orders off too, two legs on either of theirs — or null. */
export function botOn(coin: string): PracticeBot | null {
  const bots = usePracticeBots.getState().bots;
  const b = Object.hasOwn(bots, coin) ? bots[coin] : undefined;
  if (b && b.status !== 'stopped') return b;
  return Object.values(bots).find((x) => x.kind === 'legs' && x.other === coin && x.status !== 'stopped') ?? null;
}

export function putBot(bot: PracticeBot): void {
  usePracticeBots.setState((st) => ({ bots: { ...st.bots, [bot.coin]: bot } }));
  keep();
}

/** A stopped bot's summary put away. */
export function dropBot(coin: string): void {
  const b = usePracticeBots.getState().bots[coin];
  if (!b || b.status !== 'stopped') return;
  usePracticeBots.setState((st) => {
    const bots = { ...st.bots };
    delete bots[coin];
    return { bots };
  });
  keep();
}

export function resetBots(): void {
  usePracticeBots.setState({ bots: {} });
  keep();
}

export function rereadBots(): void {
  usePracticeBots.setState({ bots: readBots() });
}
