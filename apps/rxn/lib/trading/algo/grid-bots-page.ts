import { copyHeld } from '../../../engine/copy-held.ts';
import { HYPERLIQUID_BASE_MAKER_RATE } from '../../../engine/ticket.ts';
import { handles, useBotsLive } from '../../bots/live-state.ts';
import type { LiveGridIn } from '../../bots/live-board.ts';
import { accountFor, useTrading } from '../store.ts';
import { algoPassiveTenths } from './fee.ts';
import { GRID_TAG, isGridCloid } from './grid.ts';

/** The grid store as the bots page needs it: its grids and its stop — passed in, so this module never imports the store. */
type GridsLike = Readonly<{
  getState(): Readonly<{ grids: readonly (LiveGridIn & Readonly<{ key: string; oids?: readonly number[] }>)[]; stop(coin: string, end?: 'HAND'): Promise<void> }>;
  subscribe(listener: () => void): () => void;
}>;

/** The account's maker rate on Hyperliquid's own perps, with RXN's algorithm rate: what a live grid's fill pays there. */
function makerRateNow(): number | null {
  const { owner, profile } = useTrading.getState();
  if (!owner) return null;
  const venue = typeof profile?.makerRate === 'number' && Number.isFinite(profile.makerRate) ? profile.makerRate : HYPERLIQUID_BASE_MAKER_RATE;
  return venue + algoPassiveTenths(false) / 100_000;
}

let handed = false;

/**
 * What a grid holds of its own on its market, from Hyperliquid's fills since it began: those of its orders — by the ids
 * the venue named, and by its key in every id it sent them with (its lines and its own closes) — less closes against its
 * side, within what the account holds (`engine/copy-held.ts`). Null — the account or its fills not read.
 */
async function ownOf(coin: string, side: 'long' | 'short', key: string, since: number, oids: readonly number[]): Promise<number | null> {
  if (!/^[0-9a-f]{6}$/.test(key)) return null;
  const st = useTrading.getState();
  const account = accountFor(st.accounts, coin);
  const tools = st.tools();
  if (!account || !tools) return null;
  const fills = await tools.fillsSince(since).catch(() => null);
  if (!fills) return null;
  const held = account.positions.find((p) => p.coin === coin && p.size !== 0)?.size ?? 0;
  return copyHeld(fills.filter((f) => f.coin === coin), { side, oids: new Set(oids), prefix: `0x${GRID_TAG}${key}`, since, held });
}

/**
 * The live grids, handed to the bots' pages (`lib/bots/live-state.ts`) as the grid's store loads — on the bots'
 * pages through the terminal's one door to its live bots (`BotsLiveDoor`), in the terminal by its ticket. What it hands:
 * the grids this browser drives or shows, their stop, and whether one is over by Hyperliquid's list too; and the account
 * they trade for — what is free on Hyperliquid's perps and the maker rate a grid's fill pays — for the new grid's sums.
 * Once a document.
 */
export function handGridsToBotsPage(store: GridsLike): void {
  if (handed) return;
  handed = true;
  handles.grid = {
    stop: (coin) => store.getState().stop(coin, 'HAND'),
    over: (coin) => {
      const g = store.getState().grids.find((x) => x.coin === coin);
      if (g && g.state !== 'stopped') return false;
      const orders = useTrading.getState().orders ?? [];
      return !orders.some((o) => o.coin === coin && isGridCloid(o.cloid, g?.key));
    },
    reread: () => useTrading.getState().reread(),
    /* «Stop» with «Close at market»: asked once the grid is over — its market's position is the grid's own,
       since anyone else's ends it — closed whole as the terminal's own Close does, reduce-only, at the market. */
    close: async (coin) => Boolean((await useTrading.getState().close(coin))?.ok),
    /* What it holds of its own once it is over, from Hyperliquid's fills of its orders — never from their sizes, which the
       venue shrinks under a smaller position with no fill: the most a copy's Stop closes; the person's own coins stay. */
    own: async (coin, key) => {
      const g = store.getState().grids.find((x) => x.coin === coin && (key == null || x.key === key));
      const st = useTrading.getState();
      if (!g || g.state !== 'stopped' || st.owner !== g.owner) return null;
      return ownOf(coin, g.plan.side, g.key, g.startedAt, g.oids ?? []);
    },
    copyOwn: (coin, side, key, since) => ownOf(coin, side, key, since, []),
    closeCoins: async (coin, coins, side) => Boolean((await useTrading.getState().close(coin, 1, { coins, side }))?.ok),
    /* What the account holds on the market as last read — a copy's Stop reads it again after its close. */
    held: (coin) => {
      const account = accountFor(useTrading.getState().accounts, coin);
      if (!account) return null;
      return account.positions.find((p) => p.coin === coin && p.size !== 0)?.size ?? 0;
    },
  };
  const grids = () => useBotsLive.setState({ grids: store.getState().grids });
  const account = () => {
    const st = useTrading.getState();
    const free = st.owner ? (accountFor(st.accounts, 'BTC')?.withdrawable ?? null) : null;
    const makerRate = makerRateNow();
    const was = useBotsLive.getState();
    if (was.owner !== st.owner || was.free !== free || was.makerRate !== makerRate) useBotsLive.setState({ owner: st.owner, free, makerRate });
  };
  useBotsLive.setState((st) => ({ reads: { ...st.reads, grids: true } }));
  grids();
  account();
  store.subscribe(grids);
  useTrading.subscribe(account);
}
