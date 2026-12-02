/**
 * A position's close at the market — a row's Close, «⋯»'s shares, a phone's strip — as plain code: what the
 * hook draws (`close-ask.tsx`) and `node --test` drives (`tests/phone-strip.test.mjs`). A close asks once first where it
 * asks; the question's act sends it once, however often it is pressed; the words it leaves are its own market's line,
 * never another's, and a throw on its way is said in the same place, never left unheard.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Profile } from '../../lib/trading/account.ts';
import { FLIP_WAIT_MS, useAlgos } from '../../lib/trading/algo/store.ts';
import { agentReady, type StoredAgent } from '../../lib/trading/key.ts';
import { useTrading } from '../../lib/trading/store.ts';
import type { ToolOutcome } from '../../lib/trading/tools/types.ts';
import { notSentWords, say } from '../../lib/trading/words.ts';

/** How long the words a close left — why it did not go, or what it did — stay where it was asked. */
export const CLOSE_FAILED_MS = 6_000;

/**
 * A position closed at the market, from its row or a phone's strip: a chase there stops first — it would buy the
 * position back — then the close goes. A chase still stopping holds the close back and says so, of the close's market.
 */
export async function closeAfterChase(coin: string, share = 1): Promise<ToolOutcome | null> {
  if (await useAlgos.getState().stopMarket(coin, FLIP_WAIT_MS)) return useTrading.getState().close(coin, share);
  useTrading.getState().tell(say('positions.chaseStoppingClose'), false, coin);
  return null;
}

/**
 * What a phone's strip offers at its end: Close while the RXN key here works (`agentReady` — approved by the
 * account, more than its last two minutes left); the way to turn trading on again where a key is kept here but no longer
 * works — it ran out, or one turned on in another browser took its place; nothing where trading was never turned on in
 * this browser, or while the account is read.
 */
export function stripEnd(agent: StoredAgent | null, profile: Pick<Profile, 'agents'> | null, now: number): 'close' | 'turnOn' | null {
  if (agent === null || profile === null) return null;
  return agentReady(agent, profile.agents, now) ? 'close' : 'turnOn';
}

/** The page's line on a step or a trade, as the trading store keeps it: its words, and the market it speaks of. */
export type Line = Readonly<{ text: string; ok: boolean; coin?: string }>;

export type CloseAsked = Readonly<{ coin: string; share: number }>;

export type CloseState = Readonly<{
  /** The close the question asks about, while it is open. */
  asked: CloseAsked | null;
  /** Closes sent from here and not answered yet. */
  going: number;
  /** Why the last close from here did not go, for a few seconds. */
  failed: string | null;
  /** What the last close from here did once it went — its own line («Closed 0.00123 BTC at …») — for a few seconds. */
  closed: string | null;
}>;

export type CloseDeps = Readonly<{
  /** Whether a close asks first: always on a phone's strip; elsewhere as the gear's «Confirm before a close» says. */
  asks: () => boolean;
  /** The close itself (`closeAfterChase`). */
  close?: (coin: string, share: number) => Promise<ToolOutcome | null>;
  /** The page's line now, and each new line as it is said (the trading store's `note`). */
  line?: () => Line | null;
  lines?: (listener: (line: Line | null) => void) => () => void;
  /** How long the words a close left stay (`CLOSE_FAILED_MS`). */
  saidMs?: number;
}>;

export type CloseFlow = Readonly<{
  state(): CloseState;
  subscribe(listener: () => void): () => void;
  /** Close pressed: asked first where it asks, sent at once where it does not. */
  ask(coin: string, share?: number): void;
  /** The question's act: the close it asked about goes — once. */
  act(): void;
  /** «Back», Escape, or the position gone: the question goes, and nothing is sent. */
  back(): void;
}>;

const storeLines = (listener: (line: Line | null) => void) =>
  useTrading.subscribe((now, was) => {
    if (now.note !== was.note) listener(now.note);
  });

/** One place a close is asked from: its question, the closes it sent, and the words the last of them left. */
export function closeFlow({ asks, close = closeAfterChase, line = () => useTrading.getState().note, lines = storeLines, saidMs = CLOSE_FAILED_MS }: CloseDeps): CloseFlow {
  let state: CloseState = { asked: null, going: 0, failed: null, closed: null };
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const set = (next: Partial<CloseState>) => {
    state = { ...state, ...next };
    for (const listener of [...listeners]) listener();
  };
  /* The words a close left stay a few seconds; the next close's take their place. */
  const said = (failed: string | null, closed: string | null) => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (failed !== null || closed !== null)
      timer = setTimeout(() => {
        timer = null;
        set({ failed: null, closed: null });
      }, saidMs);
    set({ failed, closed });
  };
  const send = async (coin: string, share: number) => {
    /* Only a line said of this close's market once it began is its own: never one said before it, never one of another
       market said meanwhile — and the last of its own stands, whatever another market says after it. */
    const before = line();
    const own: { line: Line | null } = { line: null };
    const hear = (now: Line | null) => {
      if (now !== null && now !== before && now.coin === coin) own.line = now;
    };
    const stop = lines(hear);
    said(null, null);
    set({ going: state.going + 1 });
    try {
      const outcome = await close(coin, share);
      hear(line());
      const words = own.line;
      if (outcome?.ok === true) said(null, words?.ok ? words.text : null);
      else if (words && !words.ok) said(words.text, null);
    } catch {
      /* What throws on the way — stopping the chase — sent nothing, unless the close already said otherwise of its own
         market: said where it was asked, never left unheard. */
      hear(line());
      const words = own.line;
      if (words?.ok) said(null, words.text);
      else said(words?.text ?? notSentWords(), null);
    } finally {
      stop();
      set({ going: state.going - 1 });
    }
  };
  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    ask(coin, share = 1) {
      if (asks()) set({ asked: { coin, share } });
      else void send(coin, share);
    },
    act() {
      const now = state.asked;
      if (now === null) return;
      set({ asked: null });
      void send(now.coin, now.share);
    },
    back() {
      if (state.asked !== null) set({ asked: null });
    },
  };
}
