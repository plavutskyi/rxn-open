import type { Messages } from '../index.ts';

/**
 * Mots des navigateurs des wallets : sur un téléphone dont le navigateur n’a pas de wallet, la fenêtre des wallets propose
 * les applications qui ouvrent cette page dans leur propre navigateur (`components/trading/WalletBrowsers.tsx`,
 * `lib/wallet/browser.ts`). Quatre lignes courtes : la fenêtre se comprend d’un coup d’œil.
 */
const walletBrowser = {
  line: 'Choisissez votre wallet. RXN s’ouvre dedans.',
  row: 'Ouvrir RXN dans votre wallet',
  openIn: 'Ouvrir RXN dans {wallet}',
  other: 'Autre wallet ? Collez le lien dans son navigateur.',
} satisfies Messages['walletBrowser'];

export default walletBrowser;
