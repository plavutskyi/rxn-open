'use client';

import { useDeposit, useWithdraw } from '@/lib/deposit/store';
import { HL } from '@/lib/network';
import { useWallet } from '@/lib/wallet/store';
import { useAccountValue, useTradeT } from './hooks';
import { usd, useAccess } from './parts';
import s from '../phone/phone.module.css';

/**
 * The account's money at the top of a phone's Me: its value as the account's window says it (`useAccountValue`
 * — the perps and the spot at its prices), «Deposit» and «Withdraw» beside it. It stood on the first screen over Long and
 * Short, and crowded the trade: now the way in and out is a tap away in two places — the window
 * behind the address in the bar (`AccountFacts`) and this, in Me's sheet, which the phone's terminal gives the bar
 * (`Bar`'s `money`). A press closes the sheet as its own tab does, then opens the window over the trade page alone.
 * The ways are this account's own (`useDeposit`, `useWithdraw`: an account opened with a Solana wallet has its own); the
 * windows open as the account window's buttons open them, the Seeker's check before a first deposit included. Nothing
 * before a wallet, while the account is read, or for an address that cannot trade on RXN; «Withdraw» once Hyperliquid
 * knows the account — before its first deposit there is nothing to take out. Behind the trading door (`./door.tsx`).
 */
export default function PhoneMoney() {
  const t = useTradeT();
  const status = useWallet((st) => st.status);
  const value = useAccountValue();
  const { access } = useAccess();
  const ways = useDeposit((st) => st.ways);
  const out = useWithdraw((st) => st.ways);
  if (status !== 'connected' || access === 'loading' || access === 'listed') return null;
  return (
    <div className={s.money} data-money-row="">
      <p className={s.moneyValue}>
        <b data-testid="money-value">{usd(value)}</b>
        <small>{t('account.value')}</small>
      </p>
      {ways.length > 0 ? (
        <button
          type="button"
          className={s.moneyIn}
          onClick={() => {
            closeMe();
            useDeposit.getState().show();
          }}
        >
          {t('panel.deposit')}
        </button>
      ) : (
        // A link in the sheet closes it by itself (`lib/bar/script.ts`).
        <a className={s.moneyIn} href={HL.network === 'testnet' ? `${HL.app}/drip` : HL.app} target="_blank" rel="noopener noreferrer">
          {HL.network === 'testnet' ? t('panel.testUsdc') : t('panel.deposit')}
        </a>
      )}
      {out.length > 0 && access !== 'unfunded' && (
        <button
          type="button"
          className={s.moneyOut}
          onClick={() => {
            closeMe();
            useWithdraw.getState().show();
          }}
        >
          {t('panel.withdraw')}
        </button>
      )}
    </div>
  );
}

/** Me's sheet closes as its own tab closes it — the bar's script (`lib/bar/script.ts`) hears the press, Android's Back with it. */
function closeMe() {
  document.querySelector<HTMLElement>('[data-sheet][aria-expanded="true"]')?.click();
}
