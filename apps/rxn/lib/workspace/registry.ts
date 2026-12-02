import { AlertsGlyph, ChartGlyph, ClustersGlyph, DomGlyph, OrdersGlyph, PositionsGlyph, QuotesGlyph, ScreenerGlyph, TapeGlyph, TicketGlyph } from '@/components/workspace/glyphs';
import { AlertsWindow, ChartWindow, ClustersWindow, DomWindow, OrdersWindow, PositionsWindow, QuotesWindow, ScreenerWindow, TapeWindow, TicketWindow } from '@/components/workspace/windows/lazy';
import type { WindowDef, WindowType } from './contract.ts';

/**
 * Every kind of desk window, one line each, by id: `{ id, title, icon, defaultSize, component }` —
 * the contract is `contract.ts`, and every component takes its props and nothing else: the order book (`dom`), the
 * chart, the tape, the clusters, the quotes, the screener, the alerts, the ticket, positions and orders. `single` — one
 * per page: it trades or shows the one account.
 */
export const WINDOWS: readonly WindowDef[] = [
  { id: 'dom', title: 'windows.dom', icon: DomGlyph, defaultSize: { w: 460, h: 720 }, component: DomWindow },
  { id: 'chart', title: 'windows.chart', icon: ChartGlyph, defaultSize: { w: 720, h: 460 }, component: ChartWindow },
  { id: 'tape', title: 'windows.tape', icon: TapeGlyph, defaultSize: { w: 560, h: 420 }, component: TapeWindow },
  { id: 'clusters', title: 'windows.clusters', icon: ClustersGlyph, defaultSize: { w: 760, h: 520 }, component: ClustersWindow },
  { id: 'quotes', title: 'windows.quotes', icon: QuotesGlyph, defaultSize: { w: 320, h: 560 }, component: QuotesWindow },
  { id: 'screener', title: 'windows.screener', icon: ScreenerGlyph, defaultSize: { w: 460, h: 360 }, component: ScreenerWindow },
  { id: 'alerts', title: 'windows.alerts', icon: AlertsGlyph, defaultSize: { w: 400, h: 340 }, component: AlertsWindow },
  { id: 'ticket', title: 'windows.ticket', icon: TicketGlyph, defaultSize: { w: 320, h: 620 }, component: TicketWindow, single: true },
  { id: 'positions', title: 'windows.positions', icon: PositionsGlyph, defaultSize: { w: 860, h: 260 }, component: PositionsWindow, single: true },
  { id: 'orders', title: 'windows.orders', icon: OrdersGlyph, defaultSize: { w: 760, h: 240 }, component: OrdersWindow, single: true },
];

const BY_TYPE = new Map<WindowType, WindowDef>(WINDOWS.map((w) => [w.id, w]));

/** A window type's line; every type of `contract.ts` has one. */
export const windowDef = (type: WindowType): WindowDef => BY_TYPE.get(type)!;
