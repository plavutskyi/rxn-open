import type { Messages } from '../index.ts';

/**
 * ウォレット内ブラウザの文言：ブラウザにウォレットがないスマートフォンでは、ウォレットのウィンドウが、このページを
 * 自身のブラウザで開くウォレットアプリを示します（`components/trading/WalletBrowsers.tsx`、`lib/wallet/browser.ts`）。
 * 短い4行：ひと目でわかるウィンドウです。
 */
const walletBrowser = {
  line: 'ウォレットを選ぶと、その中でRXNが開きます。',
  row: 'ウォレット内でRXNを開く',
  openIn: '{wallet}でRXNを開く',
  other: '他のウォレットは、リンクをそのブラウザに貼り付けてください。',
} satisfies Messages['walletBrowser'];

export default walletBrowser;
