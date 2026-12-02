'use client';

import type { WindowProps } from '@/lib/workspace/contract';
import { PositionsBlock } from '../../blocks/Blocks';
import { PositionsDoor } from '../../trading/door';
import s from './windows.module.css';

/**
 * The account on the desk: the terminal's own positions table — positions, orders, TWAPs, history and «Panic» —
 * opened on positions, or on orders. The whole account, whatever the window's market: one of each a page.
 */
export function PositionsWindow(_: WindowProps) {
  return (
    <div className={s.account}>
      <PositionsBlock />
    </div>
  );
}

export function OrdersWindow(_: WindowProps) {
  return <div className={s.account}>{PositionsDoor ? <PositionsDoor tab="orders" /> : <PositionsBlock />}</div>;
}
