import type { DcaParams } from '../../engine/bots/dca.ts';
import type { LaunchRisk } from '../../engine/mandate.ts';
import type { GridPlan, GridSpacing } from '../trading/algo/grid.ts';

/**
 * A live grid as the new grid's screen counted it, handed to its start window through the trading door
 * (`components/trading/GridLiveStart.tsx`).
 *
 * Types only. Relative imports only: `node --test` imports this module directly.
 */
export type LiveStartGrid = Readonly<{
  coin: string;
  name: string;
  plan: GridPlan;
  leverage: number;
  maxLeverage: number;
  maxLoss: number;
  spacing: GridSpacing;
  perOrderUsd: number;
  investment: number;
  liquidation: number | null;
  follow: boolean;
}>;

/**
 * A live DCA as the new DCA screen counted it, handed to its start window through the trading door
 * (`components/trading/DcaLiveStart.tsx`) to sign the mandate and start via the live self-custody runner.
 */
export type LiveStartDca = Readonly<{
  coin: string;
  name: string;
  params: DcaParams;
  budget: number;
  holds: number;
  days: number;
  maxLoss: number;
  risk: LaunchRisk | null;
}>;
