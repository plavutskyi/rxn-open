import type { Messages } from '../index.ts';

/**
 * Слова браузерів гаманців: на телефоні, де в браузері немає гаманця, вікно гаманців пропонує застосунки, що відкривають
 * цю сторінку у власному браузері (`components/trading/WalletBrowsers.tsx`, `lib/wallet/browser.ts`). Чотири короткі
 * рядки: вікно читається з одного погляду.
 */
const walletBrowser = {
  line: 'Оберіть гаманець — RXN відкриється в ньому.',
  row: 'Відкрити RXN у своєму гаманці',
  openIn: 'Відкрити RXN у {wallet}',
  other: 'Інший гаманець? Вставте посилання в його браузер.',
} satisfies Messages['walletBrowser'];

export default walletBrowser;
