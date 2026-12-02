/**
 * The bots with the terminal closed, the light part every autopilot page loads: whether «Stop all» is on its way
 * from this page, what the last one could not stop (and its words), and the way to the wire to the desktop app (`desktop-wire.ts`).
 *
 * The wire is asked for only in a build with its flag (`RXN_BOTS_AWAY`), in a browser: the condition is the build's own
 * word written out, so a build without the flag leaves the wire — and everything it would load — out of the bundle. The
 * corner's executor (`components/pilot/Runner.tsx`) and rxn.gg/autopilot (`components/pilot/Pilot.tsx`) load this module
 * and nothing more of it; without the flag they run exactly what they ran before it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { create } from 'zustand';

/**
 * What the last «Stop all» from this page could not stop: the grids and the chases still running when its wait was over
 * (their markets), the TWAPs RXN started here whose cancel Hyperliquid refused, and whether Hyperliquid's list of TWAPs
 * could not be read — none of them was cancelled then.
 */
export type StopLeft = Readonly<{ grids: readonly string[]; chases: readonly string[]; twaps: number; twapsUnread: boolean }>;

export type DeskState = Readonly<{
  /** «Stop all» on its way from this page, from the press: the buttons wait for it, and it counts as a bot. */
  stopping: boolean;
  /** What the last «Stop all» from this page left running; null — it stopped everything it was asked to, or none was pressed. */
  left: StopLeft | null;
}>;

export const useDesk = create<DeskState>(() => ({ stopping: false, left: null }));

/** A market as a person reads it: a HIP-3 market's own symbol, without its dex. */
const coinName = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/**
 * What the last «Stop all» could not stop, one line in the page's language (`t` says a key of `botsWhere`): each grid and
 * chase by its market, the TWAPs whose cancel was refused, the TWAPs not read.
 */
export function stopLeftWords(left: StopLeft, t: (key: string, vars?: Readonly<Record<string, string | number>>) => string): string {
  const what = [
    ...left.grids.map((coin) => t('leftGrid', { coin: coinName(coin) })),
    ...left.chases.map((coin) => t('leftChase', { coin: coinName(coin) })),
    ...(left.twaps > 0 ? [t('leftTwaps', { n: left.twaps })] : []),
    ...(left.twapsUnread ? [t('leftTwapsUnread')] : []),
  ];
  return t('stopLeft', { what: what.join(', ') });
}

export type DeskWire = typeof import('./desktop-wire.ts');

/**
 * The wire to the desktop app, loading — it wires itself once for the whole document as it loads — or null: a build
 * without `RXN_BOTS_AWAY`, or the server's render.
 */
export const deskWire: Promise<DeskWire> | null = process.env.NEXT_PUBLIC_RXN_BOTS_AWAY === 'on' && typeof window !== 'undefined' ? import('./desktop-wire.ts') : null;
