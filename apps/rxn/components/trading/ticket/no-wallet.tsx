'use client';

import { enterPractice } from '../../practice/PracticeFrame';
import { useConnectWindow } from '../ConnectWindow';
import { useTradeT } from '../hooks';
import n from './no-wallet.module.css';

/**
 * The simple ticket on a phone with no wallet: Long and Short would only open the wallets' window, so their
 * place holds Demo first — the same ticket on live prices, no wallet and no money — and connecting a wallet second.
 * The amount and its lines stay above: what the order would cost is read before either.
 */
export function NoWalletStart() {
  const t = useTradeT();
  return (
    <div className={n.start} data-testid="simple-no-wallet">
      <button type="button" className={n.demo} onClick={enterPractice} data-testid="simple-try-demo">
        <span>{t('noWallet.demo')}</span>
        <span className={n.note}>{t('noWallet.demoNote')}</span>
      </button>
      <button type="button" className={n.connect} onClick={() => useConnectWindow.getState().show()} data-testid="simple-connect">
        {t('noWallet.connect')}
      </button>
    </div>
  );
}
