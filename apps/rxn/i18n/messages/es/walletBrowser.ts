import type { Messages } from '../index.ts';

/**
 * Palabras de los navegadores de las billeteras: en un teléfono cuyo navegador no tiene billetera, la ventana ofrece las
 * apps que abren esta página en su propio navegador (`components/trading/WalletBrowsers.tsx`, `lib/wallet/browser.ts`).
 * Cuatro líneas cortas: la ventana se entiende de un vistazo.
 */
const walletBrowser = {
  line: 'Elige tu billetera. RXN se abre dentro de ella.',
  row: 'Abrir RXN dentro de tu billetera',
  openIn: 'Abrir RXN en {wallet}',
  other: '¿Otra billetera? Pega el enlace en su navegador.',
} satisfies Messages['walletBrowser'];

export default walletBrowser;
