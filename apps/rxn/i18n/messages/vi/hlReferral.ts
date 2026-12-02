import type { Messages } from '../index.ts';

/** Hyperliquid's referral code on RXN: the first entry's step and the prize fund on the Rewards page. */
const hlReferral = {
  step: {
    label: 'Giảm giá giới thiệu của Hyperliquid',
    title: 'Giảm giá giới thiệu riêng của Hyperliquid',
    line: 'Gán mã {code} để tham gia chương trình giới thiệu của Hyperliquid: theo điều khoản của Hyperliquid, phí giao dịch riêng của sàn được giảm {discount} cho {upTo} khối lượng đầu tiên của bạn. Phí của RXN giữ nguyên.',
    sees: 'Ví của bạn sẽ không mở: khóa giao dịch bạn đã phê duyệt trong trình duyệt này sẽ ký, như khi nó ký lệnh của bạn. Khóa chỉ có thể gán mã này, không mã nào khác.',
    whatLabel: 'Gán mã sẽ làm gì',
    what: 'Đây là chương trình giới thiệu của Hyperliquid, không phải của RXN. Một hành động của Hyperliquid gán mã {code} cho tài khoản của bạn. Hầu hết các ví không ký được loại hành động Hyperliquid này, nên khóa giao dịch bạn đã phê duyệt trong trình duyệt này sẽ ký: chỉ với mã {code}, và chỉ khi bạn nhấn nút. Nó không chuyển tiền và không thể thay đổi sau này. Lệnh nào được giảm giá do quy tắc của Hyperliquid quyết định, không phải RXN; theo điều khoản, Hyperliquid chuyển một phần phí riêng cho chủ sở hữu mã, tức RXN. Phí của RXN trên mỗi lệnh không đổi.',
    set: 'Gán mã',
    later: 'Để sau',
    busy: 'Đang gán mã…',
    done: 'Đã gán mã {code} cho tài khoản Hyperliquid của bạn.',
    errors: {
      KEY: 'Khóa giao dịch trong trình duyệt này không ký. Không có gì thay đổi: hãy bật giao dịch rồi thử lại.',
      REFUSED: 'Hyperliquid từ chối: {detail}',
      SILENT: 'Hyperliquid không phản hồi. Hãy thử lại sau một phút.',
    },
  },
  fund: {
    title: 'Quỹ giải thưởng',
    line: 'Một phần phí riêng của Hyperliquid từ giao dịch của {traders, plural, other {# nhà giao dịch}} đã gán mã {code}, từ chương trình giới thiệu của Hyperliquid. Phí của RXN không nằm trong đó.',
    in: 'Đã vào',
    paid: 'Đã trả',
    left: 'Còn lại',
    atLeast: 'ít nhất {amount}',
    fine: 'Đọc từ Hyperliquid vài phút một lần. Mỗi khoản chi là một lần chuyển khoản do RXN thực hiện, và đều được liệt kê.',
    pageFine: 'Các phần thưởng ở trên đến từ chính phí của RXN; quỹ giải thưởng đến từ một phần phí riêng của Hyperliquid, theo chương trình giới thiệu của sàn. Không gì ở đây là lời hứa lợi nhuận.',
  },
} satisfies Messages['hlReferral'];

export default hlReferral;
