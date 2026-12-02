import type { Messages } from '../index.ts';

/**
 * Cüzdan tarayıcılarının sözleri: tarayıcısında cüzdan olmayan bir telefonda cüzdan penceresi, bu sayfayı kendi
 * tarayıcısında açan uygulamaları sunar (`components/trading/WalletBrowsers.tsx`, `lib/wallet/browser.ts`). Dört kısa
 * satır: pencere bir bakışta anlaşılır.
 */
const walletBrowser = {
  line: 'Cüzdanınızı seçin. RXN onun içinde açılır.',
  row: 'RXN’i cüzdanınızın içinde açın',
  openIn: 'RXN’i {wallet} içinde aç',
  other: 'Başka cüzdan mı? Bağlantıyı tarayıcısına yapıştırın.',
} satisfies Messages['walletBrowser'];

export default walletBrowser;
