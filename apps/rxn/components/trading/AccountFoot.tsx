'use client';

import { useT } from '@/i18n/client';
import { useDeposit, useWithdraw } from '@/lib/deposit/store';
import { HL } from '@/lib/network';
import { useWallet } from '@/lib/wallet/store';
import { ConnectWallet } from '../ConnectWallet';
import { enterPractice } from '../practice/PracticeFrame';
import { useConnectWindow } from './ConnectWindow';
import { useAccountValue, useTradeT } from './hooks';
import { usd, useAccess } from './parts';
import s from './trading.module.css';

/**
 * The foot of the simple ticket on the desk. Connected: «Account value» — the account window's own figure and
 * words (`useAccountValue`: every dex as one, a unified account's token once, the spot at its prices), never one dex's —
 * and «Deposit», quiet beside Long and Short, with «Withdraw» beside it where the account has a way out: the
 * way out stands where the way in does. The ways are the account's own (`useDeposit`, `useWithdraw`). What this market can use stays the ticket's own «Free». Before a wallet: what to do here —
 * «Connect wallet», the site's one wallet button, and «Try Demo», quiet beside it; no words of explanation. While the
 * account is read, before its first deposit and for a listed address the ticket's panel is that step itself
 * (`TradePanel`): the foot says nothing.
 */
export default function AccountFoot() {
  const say = useTradeT();
  const w = useT('wallet');
  const status = useWallet((st) => st.status);
  const value = useAccountValue();
  const { access } = useAccess();
  const ways = useDeposit((st) => st.ways);
  const out = useWithdraw((st) => st.ways);
  if (status !== 'connected')
    return (
      <div className={s.accountFoot} data-testid="account-foot">
        <ConnectWallet wide className={s.accountFootMain} onClick={() => useConnectWindow.getState().show()} />
        <button type="button" className={s.accountFootAct} onClick={enterPractice}>
          {w('connect.demo')}
        </button>
      </div>
    );
  if (access === 'loading' || access === 'unfunded' || access === 'listed') return null;
  return (
    <div className={s.accountFoot} data-testid="account-foot">
      <span className={s.accountFootLabel}>{say('account.value')}</span>
      <b className={s.accountFootValue} data-testid="account-foot-value">
        {usd(value)}
      </b>
      {ways.length > 0 ? (
        <button type="button" className={s.accountFootAct} onClick={() => useDeposit.getState().show()}>
          {say('panel.deposit')}
        </button>
      ) : (
        <a className={s.accountFootAct} href={HL.network === 'testnet' ? `${HL.app}/drip` : HL.app} target="_blank" rel="noopener noreferrer">
          {HL.network === 'testnet' ? say('panel.testUsdc') : say('panel.deposit')}
        </a>
      )}
      {out.length > 0 && (
        <button type="button" className={s.accountFootAct} data-out="" onClick={() => useWithdraw.getState().show()}>
          {say('panel.withdraw')}
        </button>
      )}
    </div>
  );
}
