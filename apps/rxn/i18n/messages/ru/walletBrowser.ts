import type { Messages } from '../index.ts';

/**
 * Слова браузеров кошельков: на телефоне, где в браузере нет кошелька, окно кошельков предлагает приложения, которые
 * открывают эту страницу в собственном браузере (`components/trading/WalletBrowsers.tsx`, `lib/wallet/browser.ts`).
 * Четыре короткие строки: окно читается с одного взгляда.
 */
const walletBrowser = {
  line: 'Выберите кошелёк — RXN откроется в нём.',
  row: 'Открыть RXN в своём кошельке',
  openIn: 'Открыть RXN в {wallet}',
  other: 'Другой кошелёк? Вставьте ссылку в его браузер.',
} satisfies Messages['walletBrowser'];

export default walletBrowser;
