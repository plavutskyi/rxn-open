'use client';

import { useFormat, useHref } from '@/i18n/client';
import type { AccountState } from '../account/useAccount';
import type { Balance as BalanceData, Move } from './types';
import type { ReadState } from './useRead';
import { useWords } from './words';
import s from './hub.module.css';

/** rxn.gg/bridge from Hyperliquid's account into Elysium: the bridge reads the two chains from its link (no token, no amount). */
export const INTO_ELYSIUM = '/bridge?from=1337&to=99901';
export const OUT_OF_ELYSIUM = '/bridge?from=99901&to=hyperliquid';

/**
 * The connected wallet's money on Elysium beside the tabs: its total, what it is made of on a tap, and «Move»
 * — RXN's bridge into Elysium, where the wallet signs. Before the bridge serves Elysium «Move» says when it opens.
 *
 * The balance is read when the wallet is known, again on «Read again» and after a swap lands — never on a timer: each
 * read is RPC calls of the person's own share. A total with a token not read or not priced is said as «at least».
 */
export function BalanceStrip({ move, account, read }: { move: Move; account: AccountState; read: ReadState<BalanceData> }) {
  const t = useWords();
  const f = useFormat();
  const href = useHref();
  const address = account.whose?.address ?? null;
  const data = read.data;
  const total = data?.totalUsd ?? null;
  const totalText = total === null ? '—' : data?.complete ? f.usd(total) : t('balance.atLeast', { usd: f.usd(total) });
  return (
    <div className={s.balance}>
      <span>{t('balance.label')}</span>
      {!address ? (
        account.wallets.length > 0 ? (
          <button type="button" className={s.link} onClick={() => void account.connect(account.wallets[0]!)} disabled={account.busy}>
            {t('balance.connect')}
          </button>
        ) : (
          <b>—</b>
        )
      ) : (
        <details className={s.holdings}>
          <summary>
            <b>{data ? totalText : read.refusal || read.failed ? '—' : '…'}</b> <span aria-hidden="true">▾</span>
          </summary>
          <div className={s.holdingsBox}>
            {data ? (
              <>
                <table>
                  <tbody>
                    {data.holdings.map((h) => (
                      <tr key={h.address}>
                        <td>{h.symbol}</td>
                        <td className={s.num} style={{ textAlign: 'right' }}>
                          {h.amount === null ? '—' : f.number(Number(h.amount), { maximumFractionDigits: 6 })}
                        </td>
                        <td className={`${s.num} ${s.dim}`} style={{ textAlign: 'right', paddingLeft: 12 }}>
                          {h.usd === null ? '—' : f.usd(h.usd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className={s.note}>{t('balance.counted', { list: data.holdings.map((h) => h.symbol).join(', ') })}</p>
                {data.unpriced.length > 0 && <p className={s.note}>{t('balance.unpriced', { list: data.unpriced.join(', ') })}</p>}
                {!data.complete && data.holdings.some((h) => h.amount === null) && <p className={s.note}>{t('balance.partial', { list: data.holdings.filter((h) => h.amount === null).map((h) => h.symbol).join(', ') })}</p>}
                <button type="button" className={`${s.ghost} ${s.small}`} onClick={read.reload} disabled={read.loading}>
                  {t('balance.reload')}
                </button>
              </>
            ) : (
              <>
                <p className={s.note} style={{ margin: 0 }}>
                  {read.refusal?.code === 'off' ? t('state.off') : t('balance.notRead')}
                </p>
                {read.refusal?.code !== 'off' && (
                  <button type="button" className={`${s.ghost} ${s.small}`} onClick={read.reload} disabled={read.loading}>
                    {t('balance.reload')}
                  </button>
                )}
              </>
            )}
          </div>
        </details>
      )}
      <span aria-hidden="true">·</span>
      {move.on ? (
        <a className={s.link} href={href(INTO_ELYSIUM)}>
          {t('balance.move')}
        </a>
      ) : (
        <span className={s.link} aria-disabled="true" title={t('balance.moveSoon')}>
          {t('balance.move')} <span className={s.soon}>{t('tabs.soon')}</span>
        </span>
      )}
    </div>
  );
}
