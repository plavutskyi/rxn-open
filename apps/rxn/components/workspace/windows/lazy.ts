import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { WindowProps } from '@/lib/workspace/contract';

/**
 * The desk's windows, each loaded the first time a page shows one: a desk without clusters never
 * fetches the clusters' code. Every one takes the window contract's props (`contract.ts`) and nothing else.
 */

const lazy = (load: () => Promise<ComponentType<WindowProps>>): ComponentType<WindowProps> => dynamic(load, { ssr: false });

export const DomWindow = lazy(() => import('../../prodom/ProDom').then((m) => m.ProDom));
export const ChartWindow = lazy(() => import('./ChartWindow').then((m) => m.ChartWindow));
export const TapeWindow = lazy(() => import('../../tape/TapeWindow').then((m) => m.TapeWindow));
export const ClustersWindow = lazy(() => import('../../clusters/ClustersWindow').then((m) => m.ClustersWindow));
export const QuotesWindow = lazy(() => import('../../quotes/Quotes').then((m) => m.Quotes));
export const ScreenerWindow = lazy(() => import('../../deskscreener/DeskScreener').then((m) => m.DeskScreener));
export const AlertsWindow = lazy(() => import('../../deskalerts/DeskAlerts').then((m) => m.DeskAlerts));
export const TicketWindow = lazy(() => import('./TicketWindow').then((m) => m.TicketWindow));
export const PositionsWindow = lazy(() => import('./AccountWindow').then((m) => m.PositionsWindow));
export const OrdersWindow = lazy(() => import('./AccountWindow').then((m) => m.OrdersWindow));
