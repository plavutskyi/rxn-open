import type { Messages } from '../index.ts';

/**
 * Palavras dos navegadores das carteiras: num celular cujo navegador não tem carteira, a janela das carteiras oferece os
 * apps que abrem esta página no próprio navegador (`components/trading/WalletBrowsers.tsx`, `lib/wallet/browser.ts`).
 * Quatro linhas curtas: a janela se entende num relance.
 */
const walletBrowser = {
  line: 'Escolha sua carteira. A RXN abre dentro dela.',
  row: 'Abrir a RXN dentro da sua carteira',
  openIn: 'Abrir a RXN em {wallet}',
  other: 'Outra carteira? Cole o link no navegador dela.',
} satisfies Messages['walletBrowser'];

export default walletBrowser;
