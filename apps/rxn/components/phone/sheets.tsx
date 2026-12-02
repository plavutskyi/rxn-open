'use client';

import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';
import type { T } from '@/i18n/t';
import { BLOCK_MIN, BLOCK_SIZE } from '@/lib/blocks';
import { closeWindow, type WindowSpec } from '@/lib/window/store';
import { BlockGlyph } from '../blocks/glyphs';
import { TicketSkeleton } from './TicketSkeleton';

/**
 * The phone's three sheets — the ticket, the markets and the account — as specs for the sheet frame, their
 * contents fetched only when a sheet opens (or once the first screen is idle: `warmSheets`). The phone's first screen is
 * the market, its chart and Long and Short: the desk's blocks (`../blocks/Blocks`, with the scalper's desk and the
 * dictionary of `../blocks/specs`) never ride in it.
 */
export type PhoneSheet = 'markets' | 'positions' | 'trade';
export const PHONE_SHEETS: readonly PhoneSheet[] = ['markets', 'positions', 'trade'];

const blocks = () => import('../blocks/Blocks');
const markets = () => import('../markets/MarketList');

/** The ticket's shape stands in the sheet while its code comes: never an empty sheet. */
const TradeSheet = dynamic(() => blocks().then((m) => m.TradeBlock), { ssr: false, loading: () => <TicketSkeleton /> });
const AccountSheet = dynamic(() => blocks().then((m) => m.PositionsBlock), { ssr: false });
const MarketList = dynamic(() => markets().then((m) => m.MarketList), { ssr: false });

const pickedMarket = () => closeWindow('markets');

/** One drawing function per sheet, made once: a new title never draws a sheet's contents again. */
const RENDERS: Readonly<Record<PhoneSheet, () => ReactNode>> = {
  trade: () => <TradeSheet />,
  positions: () => <AccountSheet account />,
  markets: () => <MarketList onPicked={pickedMarket} />,
};

/** The account on a phone, under the wallet's glyph. */
const ACCOUNT_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <rect x="3" y="6" width="18" height="13" rx="2" />
    <path d="M16 12h2" />
  </svg>
);

const ICONS: Readonly<Record<PhoneSheet, ReactNode>> = {
  trade: <BlockGlyph id="trade" />,
  positions: ACCOUNT_ICON,
  markets: <BlockGlyph id="markets" />,
};

/** A sheet as the frame takes it, for the market on screen; `t` — the page's words (`useT('desk')`). */
export function phoneSheet(id: PhoneSheet, coin: string, t: T<'desk'>): WindowSpec {
  const title = id === 'positions' ? t('phone.account') : t(`blocks.${id}`);
  return { id, title, icon: ICONS[id], render: RENDERS[id], min: BLOCK_MIN[id], size: BLOCK_SIZE[id], detach: { market: coin } };
}

/**
 * The sheets' code, fetched while the first screen stands idle: Long, Short and Portfolio then open at once, and a weak
 * phone's first screen never waited for them.
 */
export function warmSheets(): () => void {
  const go = () => void Promise.all([blocks(), markets()]).catch(() => undefined);
  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(go, { timeout: 6_000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(go, 3_000);
  return () => clearTimeout(id);
}
