import { heldByRun, runRows } from '@/engine/pilot';
import type { DcaParams } from '@/engine/bots/dca';
import type { LiveCopyIn, LiveRunIn } from '@/lib/bots/live-board';
import { handles, useBotsLive } from '@/lib/bots/live-state';
import { followCardOf, type FollowRun } from '@/lib/pilot/follow';
import type { PilotRun } from '@/lib/pilot/runner';
import { usePilot } from '@/lib/pilot/store';

/** A run as the bots page reads it: its rules, what it realised, what it holds by its own count, its realised rows. */
function runOf(run: PilotRun): LiveRunIn {
  const held = heldByRun({ dca: run.dca, stopLine: run.bot === 'dca' ? (run.params as DcaParams).stopLine : null, trend: run.trend });
  return {
    runId: run.runId,
    bot: run.bot,
    coin: run.coin,
    params: run.params,
    leverage: run.leverage,
    status: run.status,
    startedAt: run.startedAt,
    maxLossUsd: run.mandate.maxLossUsd,
    realised: run.realised,
    held: { coins: held.coins, entry: held.entry },
    rows: runRows(run.fills, run.funding).map((x) => ({ t: x.time, pnl: x.pnl })),
  };
}

/** A copy as the bots page reads it: its run's times, its own card's figures (`followCardOf`) and its realised rows. */
function copyOf(run: FollowRun): LiveCopyIn {
  const card = followCardOf(run);
  return {
    runId: run.runId,
    leader: run.leader,
    name: run.name,
    status: run.status,
    closing: card.closing,
    startedAt: run.startedAt,
    coins: run.markets.map((m) => m.coin),
    budgetUsd: card.budgetUsd,
    maxLossUsd: card.maxLossUsd,
    netUsd: card.netUsd,
    /* What it closed, after every fee and with the funding: of its books, the rest is what is open at the mark. */
    realisedUsd: run.books.realizedMicro / 1e6,
    rows: runRows(run.fills, run.funding).map((x) => ({ t: x.time, pnl: x.pnl })),
  };
}

let pilotHanded = false;

/**
 * The autopilot's live runs, handed to the bots' pages (`lib/bots/live-state.ts`) by its executor
 * (`Runner.tsx`, wherever the trading code runs in a build with `RXN_PILOT`): each run — never a shadow, which is paper —
 * its stop, and the autopilot's own «Stop all». Once a document.
 */
export function handRunsToBotsPage(): void {
  if (pilotHanded) return;
  pilotHanded = true;
  handles.pilot = {
    stop: (runId) => usePilot.getState().stop(runId),
    stopAll: async () => {
      const answer = await usePilot.getState().stopAll(false);
      return { ok: answer.ok, kept: answer.kept + answer.left, detail: answer.detail };
    },
    over: (runId) => {
      const run = usePilot.getState().runs.find((r) => r.runId === runId);
      return !run || run.status === 'stopped';
    },
  };
  let was: readonly PilotRun[] | null = null;
  const put = () => {
    const runs = usePilot.getState().runs;
    if (runs === was) return;
    was = runs;
    useBotsLive.setState({ runs: runs.filter((r) => !r.shadow).map(runOf) });
  };
  useBotsLive.setState((st) => ({ reads: { ...st.reads, runs: true } }));
  put();
  usePilot.subscribe(put);
}

type FollowLike = Readonly<{
  getState(): Readonly<{ runs: readonly FollowRun[]; stop(runId: string): void }>;
  subscribe(listener: () => void): () => void;
}>;

let copiesHanded = false;

/** The copies of «Follow», handed to the bots' pages once their store is loaded beside the executor. Once a document. */
export function handCopiesToBotsPage(store: FollowLike): void {
  if (copiesHanded) return;
  copiesHanded = true;
  handles.copy = {
    stop: (runId) => store.getState().stop(runId),
    over: (runId) => {
      const run = store.getState().runs.find((r) => r.runId === runId);
      return !run || (run.status === 'stopped' && !followCardOf(run).closing);
    },
  };
  let was: readonly FollowRun[] | null = null;
  const put = () => {
    const runs = store.getState().runs;
    if (runs === was) return;
    was = runs;
    useBotsLive.setState({ copies: runs.map(copyOf) });
  };
  useBotsLive.setState((st) => ({ reads: { ...st.reads, copies: true } }));
  put();
  store.subscribe(put);
}
