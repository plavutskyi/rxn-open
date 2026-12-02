import { create } from 'zustand';
import type { TimeResolution } from '../chart/contract.ts';
import type { AccountView } from './account.ts';
import { NOTHING_CARRIED, type Carried, type LedgerEntry } from './ledger.ts';
import { PRACTICE_START } from './rules.ts';
import type { PaperState } from './types.ts';
import type words from '../../i18n/messages/en/practice.ts';

/**
 * What the page draws of practice: whether it is on, the account across every market, each market's paper state, the
 * journal, a replay and its own account, one line said to the person, and «Go live» asked. Written by the practice
 * engine (`engine.ts`) only; read by the blocks, the header and the phone.
 */

/** The account's figures — one definition, with the account itself (`account.ts`). */
export type { AccountView };

export type ReplayView = Readonly<{
  coin: string;
  /** ms: the moment shown. */
  at: number;
  playing: boolean;
  ended: boolean;
  speed: number;
  step: TimeResolution;
  /** Each replay — and each new date — is a stream of its own. */
  generation: number;
  /** The newest price the replay's account was fed. */
  price: number | null;
}>;

/** A line said by its key in the page's words (`said.<key>` of the practice dictionary), or — the core's own refusals — as a text. */
export type SaidKey = keyof (typeof words)['said'];
export type Said = Readonly<{ at: number; tone: 'info' | 'bad' | 'good' } & ({ text: string; key?: undefined; values?: undefined } | { key: SaidKey; values?: Readonly<Record<string, string | number>>; text?: undefined })>;

type State = {
  /** What the browser kept has been read. */
  ready: boolean;
  on: boolean;
  /** Practice runs in another tab of this browser: this one stands by. */
  elsewhere: boolean;
  since: number;
  ledger: readonly LedgerEntry[];
  carried: Carried;
  account: AccountView;
  /** Each market's paper state, live. */
  books: Readonly<Record<string, PaperState>>;
  /** The margin mode of each market that holds something: cross is open on one market at a time. */
  modes: Readonly<Record<string, 'isolated' | 'cross'>>;
  /** Markets whose book is being brought up to now after the page was away. */
  catching: Readonly<Record<string, boolean>>;
  replay: ReplayView | null;
  replayState: PaperState | null;
  said: Said | null;
  /** «Go live» pressed: the market, and when. */
  goLive: Readonly<{ coin: string; at: number }> | null;
  /** Markets whose practice Guard the person turned off: on everywhere else, as live. Kept on the device. */
  guardOff: Readonly<Record<string, true>>;
};

export const EMPTY_ACCOUNT: AccountView = {
  start: PRACTICE_START,
  cash: PRACTICE_START,
  equity: PRACTICE_START,
  unrealised: 0,
  pnl: 0,
  margin: 0,
  available: PRACTICE_START,
  free: PRACTICE_START,
  fees: 0,
  funding: 0,
  liquidations: 0,
  trades: 0,
};

export const usePractice = create<State>(() => ({
  ready: false,
  on: false,
  elsewhere: false,
  since: 0,
  ledger: [],
  carried: NOTHING_CARRIED,
  account: EMPTY_ACCOUNT,
  books: {},
  modes: {},
  catching: {},
  replay: null,
  replayState: null,
  said: null,
  goLive: null,
  guardOff: readGuardOff(),
}));

const GUARD_OFF_KEY = 'rxn.practice.guard-off';

function readGuardOff(): Readonly<Record<string, true>> {
  try {
    const kept = typeof localStorage === 'undefined' ? null : JSON.parse(localStorage.getItem(GUARD_OFF_KEY) ?? 'null');
    return kept && typeof kept === 'object' ? Object.fromEntries(Object.keys(kept).map((coin) => [coin, true as const])) : {};
  } catch {
    return {};
  }
}

/** Turns a market's practice Guard on or off, and keeps the choice on the device. */
export function setPracticeGuard(coin: string, on: boolean): void {
  const next: Record<string, true> = { ...usePractice.getState().guardOff };
  if (on) delete next[coin];
  else next[coin] = true;
  usePractice.setState({ guardOff: next });
  try {
    localStorage.setItem(GUARD_OFF_KEY, JSON.stringify(next));
  } catch {
    /* A device that keeps nothing keeps the choice for this visit. */
  }
}

/** The paper state the page trades now on a market: the replay's while one runs there, else the live account's. */
export function usePaperState(coin: string): PaperState | null {
  return usePractice((st) => (st.replay?.coin === coin ? st.replayState : (st.books[coin] ?? null)));
}
