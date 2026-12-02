import type { Messages } from '../index.ts';

/**
 * 지갑 브라우저의 문구: 브라우저에 지갑이 없는 휴대폰에서 지갑 창은 이 페이지를 자체 브라우저로 여는 지갑 앱을 보여 줍니다
 * (`components/trading/WalletBrowsers.tsx`, `lib/wallet/browser.ts`). 짧은 네 줄: 창은 한눈에 읽힙니다.
 */
const walletBrowser = {
  line: '지갑을 고르면 그 안에서 RXN이 열려요.',
  row: '지갑 안에서 RXN 열기',
  openIn: '{wallet}에서 RXN 열기',
  other: '다른 지갑인가요? 지갑 브라우저에 링크를 붙여넣으세요.',
} satisfies Messages['walletBrowser'];

export default walletBrowser;
