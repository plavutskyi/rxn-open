/**
 * Hyperliquid's `twapStates` read once: the TWAPs of an account that exist now, on each dex asked, with what
 * each has sent so far — what its history cannot say (`engine/twap-state.ts`). A subscription of Hyperliquid's WebSocket:
 * the first frame of each dex is its snapshot; this reader opens a socket, takes those and closes it.
 *
 * It answers the frames as Hyperliquid sent them, one for each dex — or null when the stream could not be read whole (no
 * WebSocket in this runtime, the socket did not open, a dex did not answer in time). Null is «not read», never «none»:
 * the caller counts the history's TWAPs whole then, and signs nothing where the history itself may be cut short.
 *
 * Reading only: nothing here signs or sends an action, and the socket costs none of the info API's weight.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Network } from '../hl.ts';

export const WS: Readonly<Record<Network, string>> = { mainnet: 'wss://api.hyperliquid.xyz/ws', testnet: 'wss://api.hyperliquid-testnet.xyz/ws' };

/** The running TWAPs of an account on these dexes («» — Hyperliquid's own): a frame for each, or null — not read. */
export type TwapStatesRead = (user: string, dexes: readonly string[]) => Promise<readonly unknown[] | null>;

/** The little of a WebSocket this reader uses: the browser's and Node's own both are one. */
export type SocketLike = {
  send(data: string): void;
  close(): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onclose: ((event: unknown) => void) | null;
};

export type TwapStreamOptions = Readonly<{
  network: Network;
  /** How a socket is opened; left out — the runtime's own `WebSocket` (Node 22 and later has one). */
  open?: (url: string) => SocketLike;
  /** How long every dex has to answer, ms. */
  timeoutMs?: number;
}>;

export function twapStatesReader(options: TwapStreamOptions): TwapStatesRead {
  const timeoutMs = options.timeoutMs ?? 5_000;
  const open =
    options.open ??
    ((url: string): SocketLike => {
      const Socket = (globalThis as { WebSocket?: new (url: string) => unknown }).WebSocket;
      if (!Socket) throw new Error('no WebSocket in this runtime');
      return new Socket(url) as SocketLike;
    });
  return (user, dexes) =>
    new Promise((resolve) => {
      const want = [...new Set(dexes)];
      const frames = new Map<string, unknown>();
      let socket: SocketLike | null = null;
      let done = false;
      const end = (answer: readonly unknown[] | null) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try {
          socket?.close();
        } catch {
          /* A socket that will not close is still done with. */
        }
        resolve(answer);
      };
      const timer = setTimeout(() => end(null), timeoutMs);
      if (want.length === 0) return end([]);
      try {
        socket = open(WS[options.network]);
      } catch {
        return end(null);
      }
      socket.onopen = () => {
        try {
          for (const dex of want) socket!.send(JSON.stringify({ method: 'subscribe', subscription: dex === '' ? { type: 'twapStates', user } : { type: 'twapStates', user, dex } }));
        } catch {
          end(null);
        }
      };
      socket.onmessage = (event) => {
        let frame: { channel?: unknown; data?: { dex?: unknown; user?: unknown; states?: unknown } } | null = null;
        try {
          frame = typeof event.data === 'string' ? JSON.parse(event.data) : null;
        } catch {
          frame = null;
        }
        const data = frame?.data;
        if (frame?.channel !== 'twapStates' || !data || typeof data.dex !== 'string' || !Array.isArray(data.states)) return;
        /* Another account's frame is not this one's answer. */
        if (typeof data.user !== 'string' || data.user.toLowerCase() !== user.toLowerCase()) return;
        if (!want.includes(data.dex) || frames.has(data.dex)) return;
        frames.set(data.dex, frame);
        if (frames.size === want.length) end(want.map((dex) => frames.get(dex)));
      };
      socket.onerror = () => end(null);
      socket.onclose = () => end(null);
    });
}
