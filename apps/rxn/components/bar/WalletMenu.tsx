'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import { useT } from '@/i18n/client';
import { figure } from '@/lib/bar/display';
import { WALLET_GLYPH } from '@/lib/bar/html';
import { loadMe, setMe, useMe } from '@/lib/points/me';
import { shortAddress } from '@/lib/points/view';

const GLYPH = { __html: WALLET_GLYPH };

/**
 * The wallet's store, for Disconnect alone, in a build that trades only — the condition written out in place, as the
 * door's are — and loaded on the press: the menu reads nothing of the wallet but the address this browser keeps.
 */
const walletStore = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? () => import('@/lib/wallet/store') : null;
const CHEVRON = { __html: '<svg class="rb-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 6.5L8 10l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' };

/**
 * The account's menu beside a wallet that is not the bar's own, as the markup has it (`lib/bar/html.ts`
 * `accountMenuHtml`): the same on the pages the server writes and on the Next pages.
 */
export function AccountMenu({ markup }: { markup: string }) {
  const [html] = useState(() => ({ __html: markup }));
  return <span style={{ display: 'contents' }} dangerouslySetInnerHTML={html} />;
}

/**
 * The wallet's place in the bar by sections, on a page with no wallet of its own, in a build that trades:
 * Connect, which opens the terminal's wallet window, with the account's menu beside it; once a wallet has connected in
 * this browser, its address with the whole menu — the account's value on Hyperliquid at its head (read when the menu
 * first opens, `lib/bar/balance.ts`), then the rows of `lib/bar/html.ts` (`accountRowsHtml`): Portfolio, Deposit,
 * Withdraw, Move to Elysium (where its section is served), History, Alerts and Disconnect, which lets the wallet go in
 * this browser as the terminal's own does. On a phone the address stays in the slim row, and its menu opens from the
 * bottom edge.
 */
export function WalletMenu({ connect, account, rows }: { connect: string; account: string; rows: string }) {
  const t = useT('chrome');
  const address = useMe((st) => st.address);
  const [markup] = useState(() => ({ connect: { __html: connect }, rows: { __html: rows } }));
  // The value as the bar writes it: undefined while it is read, null where Hyperliquid did not say it.
  const [value, setValue] = useState<string | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  useEffect(loadMe, []);

  // The value, once the menu is first opened for this address: nothing is read for a menu never opened.
  useEffect(() => {
    if (!open || !address) return;
    let live = true;
    void import('@/lib/bar/balance').then(({ valueOf, dollars }) =>
      valueOf(address).then((v) => {
        if (live) setValue(v === null ? null : dollars(v));
      }),
    );
    return () => {
      live = false;
    };
  }, [open, address]);

  if (!address)
    return (
      <>
        <span className="rb-slot" dangerouslySetInnerHTML={markup.connect} />
        <AccountMenu markup={account} />
      </>
    );

  // Disconnect: the wallet is let go as the terminal's own Disconnect does — this browser no longer opens it by itself.
  const out = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target as Element).closest?.('[data-wallet-out]')) return;
    setMe(null);
    void walletStore?.().then(({ useWallet }) => useWallet.getState().disconnect());
  };

  return (
    <details className="rb-pop rb-wm" data-pop="" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="rb-chip" title={address} aria-label={`${t('menu.wallet.label')}: ${shortAddress(address)}`}>
        <span className="rb-dot" aria-hidden="true" />
        <span className="rb-cw">{shortAddress(address)}</span>
        <span className="rb-cf" dangerouslySetInnerHTML={GLYPH} />
        <span style={{ display: 'contents' }} dangerouslySetInnerHTML={CHEVRON} />
      </summary>
      <div className="rb-panel rb-panel-end rb-dd" onClick={out}>
        <div className="rb-wm-head">
          <small>{t('menu.wallet.value')}</small>
          <b>{value === undefined ? '…' : value === null ? '—' : figure(value)}</b>
          <span translate="no">{shortAddress(address)} · Hyperliquid</span>
        </div>
        <div style={{ display: 'contents' }} dangerouslySetInnerHTML={markup.rows} />
      </div>
    </details>
  );
}
