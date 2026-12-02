'use client';

import { useT } from '@/i18n/client';
import { TRADING } from '@/lib/network';
import s from './connect-wallet.module.css';

/**
 * The words of the site's one wallet button. A build that trades says the wallet's own (`wallet.button.connect`, behind
 * the door like every word of the wallet, tests/door.test.mjs); one that does not, the bar's plain «Connect». The bar
 * says the same (`barParts`'s `connectWord`), so the bar and the page never ask in two ways.
 */
export function useConnectWord(): string {
  const w = useT('wallet');
  const c = useT('chrome');
  return TRADING ? w('button.connect') : c('connect');
}

/**
 * The site's one wallet button: the bar's own violet and words wherever a page asks for a wallet —
 * the ticket, the bridge, Portfolio, Referrals, the phone's first steps — so a screen asks once, in one way. What a press
 * does is the page's: the terminal opens its wallet window, a page without one asks the bar's (`askConnect`). `wide` —
 * in the place of a form's own button, the whole row.
 */
export function ConnectWallet({ onClick, wide = false, className = '' }: { onClick: () => void; wide?: boolean; className?: string }) {
  const word = useConnectWord();
  return (
    <button type="button" className={`${s.connect} ${wide ? s.wide : ''} ${className}`.trim()} onClick={onClick} data-connect-wallet="">
      {word}
    </button>
  );
}
