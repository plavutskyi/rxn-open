import type { Messages } from '../index.ts';

/**
 * Kata-kata browser wallet: di ponsel yang browsernya tidak punya wallet, jendela wallet menawarkan aplikasi wallet yang
 * membuka halaman ini di browsernya sendiri (`components/trading/WalletBrowsers.tsx`, `lib/wallet/browser.ts`). Empat
 * baris pendek: jendela dipahami sekali lihat.
 */
const walletBrowser = {
  line: 'Pilih wallet Anda. RXN terbuka di dalamnya.',
  row: 'Buka RXN di dalam wallet Anda',
  openIn: 'Buka RXN di {wallet}',
  other: 'Wallet lain? Tempel tautan di browsernya.',
} satisfies Messages['walletBrowser'];

export default walletBrowser;
