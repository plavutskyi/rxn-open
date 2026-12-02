/**
 * One executor: the same bots are never driven by two tabs, a tab and the desktop app,
 * or two windows of the app at once. Three locks, each where it holds:
 *
 * - **In one browser or app** — a Web Lock on the account (`rxn.pilot.<account>`), held while the page drives: another
 *   tab or window shows the runs and can stop them, and takes over when the driving one closes.
 * - **In the desktop app** — and the shell's own lease on the account (`__RXN_DESKTOP__.pilot`, `apps/rxn-desktop`), which
 *   the shell lets go when its window closes: the app's windows never drive one account twice even where their web
 *   storage does not share locks.
 * - **Across devices** — the key: a mandate names the RXN key that signs for it (`engine/mandate.ts`, `venueProblem`), a
 *   key lives in one place, and Hyperliquid's own list of orders shows an order of the run the executor did not write
 *   (`engine/pilot.ts`, `fenceProblem`): then the run stops.
 *
 * Where it is: the desktop app's desk window, or a tab — DCA and Trend run only in the app (`engine/pilot.ts`, `hostProblem`).
 * With the terminal closed: an app with the tray keeps the page that drives running off the screen while it
 * drives a bot (`desktopLiveOf`, `desktop-wire.ts`) — the same page, so the leases above never change hands for it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { PilotHost } from '../../engine/pilot.ts';

/** What the desktop app hands a desk window for the autopilot (`apps/rxn-desktop/bridge/bridge.js`). */
export type DesktopPilot = Readonly<{
  lease(account: string): Promise<Readonly<{ held: boolean; token: number }>>;
  release(account: string): Promise<void>;
}>;

/**
 * And an app with the tray: how many bots this window drives, the tray's words with it, and the tray's «Stop
 * all bots». An app before it has neither: there closing the window closes the app, and the bots with it.
 */
export type DesktopLive = Readonly<{
  live(count: number, words: Readonly<Record<string, string>>): Promise<void>;
  onStopAll(listener: () => void): () => void;
}>;

type DesktopLike = { v?: unknown; role?: unknown; pilot?: Record<string, unknown> };
const desktopOf = (win: unknown): DesktopLike | null => {
  try {
    const desktop = (win as { __RXN_DESKTOP__?: DesktopLike } | null)?.__RXN_DESKTOP__;
    return desktop && desktop.v === 1 && desktop.role === 'desk' ? desktop : null;
  } catch {
    return null;
  }
};

/** Where this page runs: the desktop app's desk window, or a tab (a browser, or a block's window of the app). */
export function hostOf(win: unknown): PilotHost {
  return desktopOf(win) ? 'desktop' : 'tab';
}

/** The desktop app's lease for this window, or null: a browser, a block's window, an app without it. */
export function desktopPilotOf(win: unknown): DesktopPilot | null {
  const pilot = desktopOf(win)?.pilot;
  if (!pilot || typeof pilot.lease !== 'function' || typeof pilot.release !== 'function') return null;
  return pilot as unknown as DesktopPilot;
}

/** The app's tray for this window — or null: a browser, a block's window, an app without it. */
export function desktopLiveOf(win: unknown): DesktopLive | null {
  const pilot = desktopOf(win)?.pilot;
  if (!pilot || typeof pilot.live !== 'function' || typeof pilot.onStopAll !== 'function') return null;
  return pilot as unknown as DesktopLive;
}

/** The part of the Web Locks API the lease takes. */
export type LocksLike = Readonly<{
  request(name: string, options: Readonly<{ ifAvailable: boolean }>, callback: (lock: unknown) => Promise<void> | undefined): Promise<unknown>;
}>;

export type Executor = Readonly<{ owner: string; host: PilotHost; token: number; release(): void }>;

export const lockName = (owner: string) => `rxn.pilot.${owner.toLowerCase()}`;

/**
 * This page becomes the one executor of an account's runs — or null while another holds them. Without Web Locks (a very
 * old browser) a page never drives: one executor cannot be promised there.
 */
export async function claimExecutor(owner: string, deps: Readonly<{ locks: LocksLike | null; desktop: DesktopPilot | null; host: PilotHost }>): Promise<Executor | null> {
  if (!deps.locks) return null;
  const account = owner.toLowerCase();
  let letGo: (() => void) | null = null;
  const held = await new Promise<boolean>((done) => {
    deps.locks!
      .request(lockName(account), { ifAvailable: true }, (lock) => {
        if (!lock) {
          done(false);
          return undefined;
        }
        return new Promise<void>((release) => {
          letGo = release;
          done(true);
        });
      })
      .catch(() => done(false));
  });
  if (!held) return null;
  const releaseLock = () => {
    const go = letGo;
    letGo = null;
    go?.();
  };
  if (deps.host === 'desktop') {
    /* In the app the shell's lease is the word: a window it does not grant never drives, even with the page's lock. */
    const lease = deps.desktop ? await deps.desktop.lease(account).catch(() => null) : null;
    if (!lease?.held) {
      releaseLock();
      return null;
    }
    return {
      owner: account,
      host: 'desktop',
      token: lease.token,
      release: () => {
        releaseLock();
        void deps.desktop!.release(account).catch(() => undefined);
      },
    };
  }
  return { owner: account, host: deps.host, token: 0, release: releaseLock };
}
