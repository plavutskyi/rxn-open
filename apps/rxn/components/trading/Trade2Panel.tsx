'use client';

import { useEffect, type ReactNode } from 'react';
import { useMarket } from '@/lib/market/store';
import { isSignerWindow } from '@/lib/trading/key';
import { useTrading } from '@/lib/trading/store';
import { useWallet } from '@/lib/wallet/store';
import { EventLine } from './Events';
import { useAccess } from './parts';
import { StartSteps, useStartShown } from './StartSteps';
import { Connect, Enable, Footer, Note } from './TradePanel';
import { useTradeT } from './hooks';
import { Ticket2 } from './ticket2/Ticket2';
import s from './trading.module.css';

/**
 * The new ticket on a build that trades (`RXN_TICKET2`): the same steps as the professional ticket's —
 * connect, fund, turn trading on — then one form in place of the simple and the professional ones. Before a
 * wallet the form is whole, its line counted, and «Connect wallet» stands where its button will.
 */
export default function Trade2Panel({ facts }: { facts: ReactNode }) {
  const t = useTradeT();
  const coin = useMarket((st) => st.coin);
  const status = useWallet((st) => st.status);
  /* Before a wallet the ticket still counts its order: the venue's list of markets is read for it. */
  useEffect(() => {
    if (status === 'connected') return;
    const read = () => !useTrading.getState().markets?.some((m) => m.coin === coin) && useTrading.getState().list();
    read();
    const timer = setInterval(read, 5_000);
    return () => clearInterval(timer);
  }, [status, coin]);
  const vaultError = useTrading((st) => st.vaultError);
  const { access } = useAccess();
  const steps = useStartShown(access);

  let body: ReactNode;
  if (!isSignerWindow(window)) body = <p className={s.quiet}>{t('store.mainWindow')}</p>;
  else if (status !== 'connected')
    return (
      <div className={s.panel}>
        <Ticket2 coin={coin} send={<Connect />} />
      </div>
    );
  else if (vaultError) body = <p className={s.bad}>{t('panel.vaultError')}</p>;
  /* While the account is read the ticket already stands, and only its button waits: one quiet line in the button's
     place, never a panel emptied down to it. */
  else if (access === 'loading')
    return (
      <div className={s.panel}>
        <Ticket2
          coin={coin}
          send={
            <p className={s.quiet} data-testid="ticket-reading">
              {t('positions.readingAccount')}
            </p>
          }
        />
      </div>
    );
  else if (access === 'listed') body = <p className={s.bad}>{t('panel.listed')}</p>;
  else if (access === 'paused') body = <p className={s.quiet}>{t('store.paused')}</p>;
  else if (steps)
    return (
      <div className={s.panel}>
        <StartSteps step={steps}>{steps === 'enable' && <Enable replaced={access === 'replaced'} />}</StartSteps>
        {facts}
        <EventLine coin={coin} leverage={null} />
      </div>
    );
  else if (access === 'ready')
    return (
      <div className={s.panel}>
        <Ticket2 coin={coin} footer={<Footer />} note={<Note />} />
      </div>
    );
  else body = <Enable replaced={access === 'replaced'} />;

  return (
    <div className={s.panel}>
      {facts}
      <EventLine coin={coin} leverage={null} />
      {body}
    </div>
  );
}
