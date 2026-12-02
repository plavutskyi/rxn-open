import type { Messages } from '../index.ts';

/**
 * 钱包内置浏览器的用语：手机浏览器里没有钱包时，钱包窗口列出能在自带浏览器中打开本页面的钱包应用
 *（`components/trading/WalletBrowsers.tsx`、`lib/wallet/browser.ts`）。四行短句：窗口一眼就能看懂。
 */
const walletBrowser = {
  line: '选择您的钱包，RXN 会在其中打开。',
  row: '在钱包内打开 RXN',
  openIn: '在 {wallet} 中打开 RXN',
  other: '其他钱包？将链接粘贴到其内置浏览器。',
} satisfies Messages['walletBrowser'];

export default walletBrowser;
