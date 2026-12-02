import type { Messages } from '../index.ts';

/**
 * Lời của trình duyệt trong ví: trên điện thoại mà trình duyệt không có ví, cửa sổ ví đưa ra các ứng dụng ví mở trang này
 * trong trình duyệt riêng của chúng (`components/trading/WalletBrowsers.tsx`, `lib/wallet/browser.ts`). Bốn dòng ngắn:
 * nhìn một lần là hiểu.
 */
const walletBrowser = {
  line: 'Chọn ví của bạn. RXN sẽ mở ngay trong ví.',
  row: 'Mở RXN ngay trong ví của bạn',
  openIn: 'Mở RXN trong {wallet}',
  other: 'Ví khác? Dán link vào trình duyệt của ví.',
} satisfies Messages['walletBrowser'];

export default walletBrowser;
