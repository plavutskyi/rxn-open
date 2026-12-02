'use client';

import { TradingRoot, WalletDoor } from '../trading/door';

/**
 * The bar's wallet on rxn.gg/portfolio: the terminal's own Connect and account, so a wallet connects right here
 * and the page reads its account in place. Handed to the bar only on a build that trades (`Portfolio.tsx`); elsewhere
 * the bar keeps its own.
 */
export function PortfolioWallet() {
  return WalletDoor ? <WalletDoor /> : null;
}

/** The page's trading started once beside that wallet: the wallets found, the account followed, the wallet window. */
export function PortfolioRoot() {
  return TradingRoot ? <TradingRoot /> : null;
}
