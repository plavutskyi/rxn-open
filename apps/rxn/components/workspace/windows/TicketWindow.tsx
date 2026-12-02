'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { useMarket } from '@/lib/market/store';
import { usePractice, type Said } from '@/lib/practice/store';
import type { WindowProps } from '@/lib/workspace/contract';
import { useWire } from '@/lib/workspace/market';
import { TradeBlock } from '../../blocks/Blocks';
import { SpotPageDoor } from '../../trading/door';
import { Waiting } from './Waiting';
import s from './windows.module.css';

/** How long Demo's line stays in the ticket's window, ms: as long as at the terminal's foot. */
const SAID_MS = 5_000;

/**
 * Demo's line of the ticket's last order — a refusal among them: the desk's risk limits, the $10, the margin —
 * in the window itself, the desk having no foot of the terminal's to say it. Only what is said while the window stands.
 */
function DemoLine() {
  const t = useT('practice');
  const on = usePractice((st) => st.on);
  const said = usePractice((st) => st.said);
  const since = useRef(Date.now());
  const [shown, setShown] = useState<Said | null>(null);
  useEffect(() => {
    if (!said || said.at < since.current) return;
    setShown(said);
    const timer = setTimeout(() => setShown((now) => (now === said ? null : now)), SAID_MS);
    return () => clearTimeout(timer);
  }, [said]);
  if (!on || !shown) return null;
  return (
    <p className={`${s.ticketSaid} ${s[`tone_${shown.tone}`] ?? ''}`} role="status" data-testid="ticket-demo-said">
      {shown.key ? t(`said.${shown.key}`, shown.values) : shown.text}
    </p>
  );
}

/**
 * The ticket: the terminal's own ticket, on the window's market. The terminal's ticket trades the page's one
 * market, so the window puts its market there as it opens, as its colour moves, and as the person comes back to it — one
 * ticket a page (`registry.ts`). A spot window opens the spot pair's own ticket where the build trades spot. Every
 * order carries the builder code, as every ticket of the terminal does. In Demo, the paper account's line of the ticket's
 * last order stands at the window's foot (`DemoLine`).
 */
export function TicketWindow({ instrument }: WindowProps) {
  const t = useT('workspace');
  const wire = useWire(instrument);
  const perp = instrument.kind === 'perp' ? wire.coin : null;
  useEffect(() => {
    if (perp && useMarket.getState().coin !== perp) useMarket.getState().select(perp);
  }, [perp]);
  const own = () => {
    if (perp && useMarket.getState().coin !== perp) useMarket.getState().select(perp);
  };
  if (instrument.kind === 'spot') {
    if (!wire.coin) return <Waiting reading={wire.reading} line={t('market.noSpot', { coin: instrument.coin })} />;
    return (
      <div className={s.ticket}>
        {SpotPageDoor ? <SpotPageDoor coin={instrument.coin} /> : <TradeBlock />}
        <DemoLine />
      </div>
    );
  }
  if (!wire.coin) return <Waiting reading={wire.reading} line={t('market.noPerp', { coin: instrument.coin })} />;
  return (
    <div className={s.ticket} onPointerDownCapture={own} onFocusCapture={own}>
      <TradeBlock />
      <DemoLine />
    </div>
  );
}
