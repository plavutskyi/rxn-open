'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/client';
import { loadPartner } from '@/lib/partners/keep';
import { pageOf, WALLET_BROWSERS } from '@/lib/wallet/browser';
import { CopyLink } from './WalletConnect';
import s from './connect.module.css';

/**
 * On a phone whose browser has no wallet: the wallet apps that open this page in their own browser, where the wallet
 * is and the page connects as at a desk (`lib/wallet/browser.ts` — each app's own documented link). One line, the
 * apps' marks, and for any other wallet the page's address to paste into its browser.
 *
 * `folded` — under WalletConnect, which stays the first way: one row that opens the same list.
 */
export function WalletBrowsers({ folded = false }: { folded?: boolean }) {
  const t = useT('walletBrowser');
  const [open, setOpen] = useState(!folded);
  // Read after the first draw: the server knows nothing of the tab. The page the person is on — the market and the
  // page's own words with it — and the partner link they came with, which a wallet's browser would not know.
  const [page, setPage] = useState<URL | null>(null);
  useEffect(() => {
    const partner = loadPartner();
    setPage(pageOf(location.href, partner && !partner.dismissed ? partner.code : null));
  }, []);
  if (!open)
    return (
      <button type="button" className={s.row} aria-expanded={false} onClick={() => setOpen(true)}>
        <span className={s.blank} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="5.5" y="2.75" width="9" height="14.5" rx="2" />
            <path d="M9 14.5h2" />
          </svg>
        </span>
        <span className={s.name}>{t('row')}</span>
        <svg className={s.chev} width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 3.5L10.5 8 6 12.5" />
        </svg>
      </button>
    );
  return (
    <div className={s.wcBox}>
      <p className={s.wbLine}>{t('line')}</p>
      <ul className={s.wcApps}>
        {WALLET_BROWSERS.map((wallet) => (
          <li key={wallet.id}>
            <a className={s.wcApp} href={page ? wallet.link(page) : undefined} aria-disabled={!page} aria-label={t('openIn', { wallet: wallet.name })} rel="noopener noreferrer">
              <img src={wallet.icon} alt="" width={48} height={48} />
              <span>{wallet.name}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className={s.wcFoot}>
        <span>{t('other')}</span>
        <CopyLink uri={page ? page.href : null} />
      </p>
    </div>
  );
}
