import { panelCancelOids, panelPlan, type PanelOrder } from '../../engine/prodom-panel.ts';
import { closePlan, reversePlan, type ProBook, type ProMarket, type ProPlan, type ProRefusal, type QuickSize } from '../../engine/prodom.ts';
import type { ProHolding } from './hand.ts';

/**
 * The trade panel's buttons, each one step for the order book window to take: an order to place (asked first
 * when the settings say so, weighed by the desk's risk limits), orders to cancel, or the position closed or reversed by
 * the hand's own close and reverse — one order each. The rules are the engine's (`engine/prodom-panel.ts`,
 * `engine/prodom.ts`); this only names which.
 *
 * Pure: relative imports only.
 */

export const PANEL_BUTTONS = ['buyMarket', 'sellMarket', 'buyLimit', 'sellLimit', 'cancelBuy', 'cancelSell', 'cancelAll', 'reverse', 'close'] as const;
export type PanelButton = (typeof PANEL_BUTTONS)[number];

export type PanelStep =
  | Readonly<{ do: 'place'; plan: Exclude<ProPlan, { kind: 'refuse' }> }>
  | Readonly<{ do: 'cancel'; oids: readonly number[] }>
  | Readonly<{ do: 'close' | 'reverse'; plan: Exclude<ProPlan, { kind: 'refuse' }> }>
  | Readonly<{ do: 'refuse'; reason: ProRefusal }>;

/**
 * A panel button's key for «one press, one order» (`isRepeat` in `engine/dom.ts`): the button itself, never the price it
 * places at — a BUY at the best bid pressed twice while the bid moved is still one press, not two limits.
 */
export const panelPressKey = (button: PanelButton): string => `panel:${button}`;

export type PanelInput = Readonly<{ book: ProBook | null; quick: QuickSize; market: ProMarket; holding: ProHolding }>;

/** What a press on a panel button does now: its plan by the engine's rules, or why nothing goes. */
export function panelStep(button: PanelButton, input: PanelInput): PanelStep {
  switch (button) {
    case 'cancelBuy':
    case 'cancelSell':
    case 'cancelAll': {
      const side = button === 'cancelBuy' ? 'buy' : button === 'cancelSell' ? 'sell' : null;
      const oids = panelCancelOids(input.holding.orders, input.holding.stops, side);
      return oids.length ? { do: 'cancel', oids } : { do: 'refuse', reason: 'NOTHING' };
    }
    case 'close':
    case 'reverse': {
      const plan = button === 'close' ? closePlan(input.holding.position, input.book, input.market) : reversePlan(input.holding.position, input.book, input.market);
      return plan.kind === 'refuse' ? { do: 'refuse', reason: plan.reason } : { do: button, plan };
    }
    default: {
      const plan = panelPlan(button as PanelOrder, input);
      return plan.kind === 'refuse' ? { do: 'refuse', reason: plan.reason } : { do: 'place', plan };
    }
  }
}
