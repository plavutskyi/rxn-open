'use client';

import { figure } from '@/lib/bar/display';
import { useMarket } from '@/lib/market/store';
import { holdingOf } from '@/lib/trading/holding';
import { useTrading } from '@/lib/trading/store';
import { PositionStrip } from '../phone/PositionStrip';
import { useCloseAsk } from './close-ask';
import { stripEnd } from './close-flow';
import { useDexAccount } from './hooks';
import { usd, useAccess } from './parts';
import { signedPercent, signedSum } from './positions-view';

/**
 * The live account's position on the market on screen, as a phone's strip over Long and Short: its size and
 * leverage, and its P/L with its percent as Positions' row says them — at the mark now (`holding.ts`), the same numbers, the same writing;
 * Hyperliquid's own, as the account was last read, until a mark. Behind the trading door (`./door.tsx`).
 *
 * Its Close is the position card's own: a chase there stops first, then the whole position at the market — and
 * always asked first, whatever the gear says, for it stands under the thumb on the first screen. Only while the RXN key
 * here works (`stripEnd`, on the minute's clock — as «Panic»): a key that ran out, or one trading in another browser
 * took the place of, offers «Turn on trading» in Close's place (`onTurnOn`: the ticket at that step), and a question open
 * then goes. Closing while the position's market closes or the panic runs, it waits. What a close leaves — why it did not
 * go, or what it did — is its own market's line; once it took the position, the focus goes to `onClosed`.
 */
export default function PhonePosition({ onTurnOn, ...props }: { coin: string; market: string; szDecimals: number; onOpen: () => void; onTurnOn?: () => void; onClosed?: () => void }) {
  const account = useDexAccount(props.coin);
  const mark = useMarket((st) => st.ctx[props.coin]?.markPx ?? null);
  const agent = useTrading((st) => st.agent);
  const profile = useTrading((st) => st.profile);
  const { now } = useAccess();
  const end = stripEnd(agent, profile, now);
  const working = useTrading((st) => st.working[`close:${props.coin}`] === true);
  const panic = useTrading((st) => st.busy === 'panic');
  const p = account?.positions.find((x) => x.coin === props.coin && x.size !== 0) ?? null;
  const h = p ? holdingOf(p, mark) : null;
  const closer = useCloseAsk({ always: true, offered: p !== null && end === 'close' });
  const closing = closer.going || working;
  return (
    <>
      <PositionStrip
        held={p && h ? { size: p.size, leverage: h.leverage, pnl: h.pnl, pnlText: signedSum(h.pnl, (v) => usd(v)), roeText: h.roe === null ? undefined : figure(signedPercent(h.roe)) } : null}
        close={end === 'close' ? { onClose: () => closer.ask(props.coin), closing, off: closing || panic, failed: closer.failed, done: closer.closed } : null}
        turnOn={end === 'turnOn' ? (onTurnOn ?? null) : null}
        {...props}
      />
      {closer.dialog}
    </>
  );
}
