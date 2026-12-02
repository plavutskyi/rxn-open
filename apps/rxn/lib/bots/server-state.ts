import { create } from 'zustand';
import type { ServerDcaTerms, ServerGridTerms, ServerMmTerms } from '../../engine/server-bots.ts';
import { serverReadOf, type OffStep, type ServerBotView, type ServerMode, type ServerRead, type ServerSaid, type StartStep, type StepState } from './server.ts';

/**
 * What the bots' pages know of the account's bots on RXN's server, in one light store with no trading code of
 * its own — as `live-state.ts` keeps the browser's bots: the page's mode (`server-mode.ts`, handed down by the server),
 * the connected account (handed in by the trading code), the server's public answer (`GET /api/bots`, read here) and the
 * acts, whose signatures are the wallet's: the trading code hands them here (`serverHands`) as it loads, through the
 * one door (`components/trading/BotsLive.tsx`). A build that does not trade has no hands: nothing is signed here.
 */

/** A refusal as the page says it: its code, and the server's or Hyperliquid's own words where the page has none of its own. */
export type Said = Readonly<{ code: ServerSaid; words: string | null }>;

export type ServerOutcome<T = undefined> = Readonly<{ ok: true; value: T }> | Readonly<{ ok: false; said: Said }>;

export type ServerStart = Readonly<{
  /** What starts: a grid, a DCA or a market maker — one of them. */
  grid?: ServerGridTerms;
  dca?: ServerDcaTerms;
  mm?: ServerMmTerms;
  /** The approval's days, when one is asked. */
  days: number;
  /** A change of this bot instead of a start. */
  bot?: string;
  read: ServerRead | null;
  onStep: (step: StartStep, state: StepState) => void;
}>;

export type ServerOff = Readonly<{
  /** The live bots to stop first, and whether what they hold closes at the market. */
  bots: readonly string[];
  close: boolean;
  /** The server holds a key to delete. */
  key: boolean;
  onStep: (step: OffStep, state: StepState) => void;
}>;

/** The acts the wallet signs, handed in by the trading code. */
export type ServerHands = Readonly<{
  start(input: ServerStart): Promise<ServerOutcome<ServerBotView | null>>;
  act(bot: string, op: 'pause' | 'resume' | 'stop', close?: boolean): Promise<ServerOutcome<ServerBotView | null>>;
  turnOff(input: ServerOff): Promise<ServerOutcome>;
}>;

export const serverHands: { current: ServerHands | null } = { current: null };

type State = Readonly<{
  mode: ServerMode;
  /** The market maker's page is served here (`RXN_MM`, `switch.ts` `mmPageOn`): the bots page offers it. */
  mm: boolean;
  /** The connected account; null — none. */
  account: string | null;
  /** The server's answer for `account`; null — not read yet. */
  read: ServerRead | null;
  /** The last read failed: what was read before stands. */
  failed: boolean;
  /** A bot whose act the wallet or the server is answering now. */
  busy: string | null;
  /** The last act refused, said under the board. */
  said: Said | null;
  /** «Turn off 24/7»'s window is open: kept here, so it outlives the key's line it was opened from. */
  turningOff: boolean;
}>;

export const useServerBots = create<State>(() => ({ mode: 'off', mm: false, account: null, read: null, failed: false, busy: null, said: null, turningOff: false }));

/** The server's public answer for the account: its key, its bots, whether it is in the beta. Null — not read. */
export async function fetchServer(account: string, fetchImpl: typeof fetch = fetch): Promise<ServerRead | null> {
  try {
    const response = await fetchImpl(`/api/bots?account=${account.toLowerCase()}`, { cache: 'no-store', headers: { accept: 'application/json' } });
    if (!response.ok) return null;
    return serverReadOf(await response.json());
  } catch {
    return null;
  }
}

/** Read the server again for the connected account — after an act, and on the page's own pace. */
export async function rereadServer(): Promise<ServerRead | null> {
  const { mode, account } = useServerBots.getState();
  if (mode === 'off' || !account) return null;
  const read = await fetchServer(account);
  /* Another account connected meanwhile: this answer is not its. */
  if (useServerBots.getState().account !== account) return null;
  useServerBots.setState(read ? { read, failed: false } : { failed: true });
  return read;
}

/** One bot's act — pause, resume, stop — through the wallet's hands, the board read again after it. */
export async function serverAct(bot: string, op: 'pause' | 'resume' | 'stop', close = false): Promise<ServerOutcome<ServerBotView | null>> {
  const hands = serverHands.current;
  if (!hands) return { ok: false, said: { code: 'WALLET', words: null } };
  useServerBots.setState({ busy: bot, said: null });
  try {
    const out = await hands.act(bot, op, close);
    if (!out.ok) useServerBots.setState({ said: out.said });
    return out;
  } finally {
    useServerBots.setState({ busy: null });
    await rereadServer();
  }
}
