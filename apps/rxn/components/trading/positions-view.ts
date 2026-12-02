/**
 * The positions band's words that are pure : what a row's Guard chip says,
 * and a sum or a percent with its sign. Relative imports only: `node --test` imports this module directly
 * (`lib/trading/positions-band.test.mjs`).
 */

/** What the row knows of its Guard: the person's switch, whether this browser keeps it, its view (`guardViews`), a word said. */
export type GuardInput = Readonly<{
  /** The switch: on for every position until the person turns it off. */
  wanted: boolean;
  /** The RXN key is on in this browser: only then is the Guard placed, moved and taken off. */
  kept: boolean;
  /** The keeper said something of this market (a refusal, a wait) — `guardWords`. */
  said: boolean;
  view: Readonly<{ on: boolean; trigger: number | null; problem: string | null; stale: boolean; beforeLiquidation: number | null }> | null;
}>;

export type GuardChipWord = 'on' | 'moving' | 'placing' | 'turningOff' | 'off' | 'paused' | 'notKept' | 'inside' | 'past' | 'waiting' | 'blocked' | 'idle' | 'said';

/** `on` — green, the stop stands where it should; `warn` — amber; `bad` — red; `off` — quiet. */
export type GuardTone = 'on' | 'warn' | 'bad' | 'off';

export type GuardChip = Readonly<{ word: GuardChipWord; tone: GuardTone; at: number | null }>;

const TONE: Readonly<Record<GuardChipWord, GuardTone>> = {
  on: 'on',
  moving: 'warn',
  placing: 'warn',
  turningOff: 'warn',
  paused: 'warn',
  notKept: 'warn',
  waiting: 'warn',
  said: 'warn',
  inside: 'bad',
  past: 'bad',
  blocked: 'bad',
  off: 'off',
  idle: 'off',
};

const chip = (word: GuardChipWord, at: number | null = null): GuardChip => ({ word, tone: TONE[word], at });

/**
 * A row's Guard in a word, as the Guard's own line says it (`Guard.tsx` `useGuardLine`): green only while a stop stands on
 * Hyperliquid where it should and this browser keeps it; every other state its word — amber while it waits, moves or is
 * not kept, red where it cannot protect (the price inside its room, a stop past the liquidation, no market to place it).
 */
export function guardChipOf({ wanted, kept, said, view }: GuardInput): GuardChip {
  if (!view) return chip(wanted ? 'placing' : 'off');
  const standing = view.on && view.trigger !== null;
  const at = view.trigger;
  /* Trading off here: nothing places, moves or takes it off — said, never shown as kept. */
  if (!kept) return standing ? chip('notKept', at) : chip(wanted ? 'paused' : 'off');
  if (standing) {
    if (!wanted) return chip('turningOff', at);
    if (said) return chip('said', at);
    if ((view.beforeLiquidation ?? 1) <= 0) return chip('past', at);
    if (view.problem === 'INSIDE') return chip('inside', at);
    if (view.stale) return chip('moving', at);
    return chip('on', at);
  }
  if (!wanted) return chip('off');
  if (said) return chip('said');
  if (view.problem === 'NO_LIQUIDATION' || view.problem === 'NO_POSITION') return chip('idle');
  if (view.problem === 'NO_PRICE') return chip('waiting');
  if (view.problem) return chip('blocked');
  return chip('placing');
}

/**
 * A sum with its sign in front, as PnL reads on every desk: «+$81.30», «−$12.00», «$0.00». The plus stands only where the
 * figure shown is not zero — decided on the cents, never on the written text, which follows the person's number format
 * (`1.234,56` writes zero as «$0,00»).
 */
export function signedSum(value: number | null, written: (value: number) => string): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const cents = Math.round(Math.abs(value) * 100);
  return `${value > 0 && cents !== 0 ? '+' : ''}${written(value)}`;
}

/** A percent with its sign, in RXN's own writing (`+15.03%`, `−2.10%`); the page puts it in the person's number format. */
export function signedPercent(value: number, digits = 2): string {
  const shown = Math.abs(value).toFixed(digits);
  const zero = Number(shown) === 0;
  return `${!zero && value > 0 ? '+' : !zero && value < 0 ? '−' : ''}${shown}%`;
}
