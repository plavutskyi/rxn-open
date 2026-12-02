import type { Messages } from '../index.ts';

/** Words of Hyperliquid's own rules on a market, as English's `venueRules.ts` says them. */
const venueRules = {
  // The marks beside a market's name: short, one or two words.
  mark: {
    hyperp: 'Hyperp',
    isolated: 'Chỉ Isolated',
    reduceOnly: 'Chỉ giảm',
    notPermitted: 'Không được phép',
  },
  // One sentence behind each mark.
  about: {
    hyperp: 'Không bám theo giá bên ngoài: oracle là trung bình 8 giờ của chính giá đánh dấu, nên funding có thể đi rất mạnh ngược phía đông người.',
    hyperpTerms: 'Chỉ ký quỹ Isolated, đòn bẩy tối đa {lev}.',
    isolated: 'Ở thị trường này Hyperliquid chỉ nhận ký quỹ Isolated.',
    strict: 'Chỉ ký quỹ Isolated, và không rút được ký quỹ cho đến khi đóng vị thế.',
    reduceOnly: 'Trên {dex}, tài khoản này chỉ được giảm vị thế: các lệnh khác sẽ không qua.',
    removed: '{dex} chỉ nhận lệnh từ tài khoản được bên triển khai chấp thuận, và tài khoản này đã bị gỡ chấp thuận.',
    notApproved: '{dex} chỉ nhận lệnh từ tài khoản được bên triển khai chấp thuận, và tài khoản này không có trong danh sách.',
  },
  // Why an order is not sent: what Hyperliquid itself would refuse.
  refusal: {
    cross: 'Thị trường này không hỗ trợ ký quỹ Cross: Hyperliquid chỉ nhận Isolated ở đây.',
    marginStays: 'Không rút được ký quỹ khỏi vị thế này: ký quỹ trả lại dần khi vị thế đóng.',
  },
  send: {
    reduceOnly: 'Gửi dưới dạng «Chỉ giảm»: trên {dex} tài khoản này chỉ được giảm, nên lệnh không mở vượt quá vị thế.',
    rest: 'Gửi dưới dạng «Chỉ giảm»: lệnh đóng vị thế đang có, phần vượt quá vị thế không được mở.',
    unread: 'Gửi dưới dạng «Chỉ giảm»: chưa đọc được vị thế, nên lệnh chỉ đóng phần đang có.',
  },
  // An action that went without one of its orders: which order did not go, and why — one sentence.
  dropped: {
    reduceOnly: 'Lệnh mở {coin} không được gửi vì trên {dex} tài khoản này chỉ được giảm; phần còn lại của thao tác đã được gửi.',
    notApproved: 'Lệnh mở {coin} không được gửi vì {dex} chưa chấp thuận tài khoản này; phần còn lại của thao tác đã được gửi.',
    removed: 'Lệnh mở {coin} không được gửi vì {dex} đã gỡ chấp thuận của tài khoản này; phần còn lại của thao tác đã được gửi.',
    cross: 'Lệnh mở {coin} không được gửi vì Hyperliquid chỉ nhận ký quỹ Isolated trên thị trường này; phần còn lại của thao tác đã được gửi.',
    other: 'Lệnh mở {coin} không được gửi vì quy tắc của chính Hyperliquid không nhận nó ở đó; phần còn lại của thao tác đã được gửi.',
  },
  // A HIP-3 venue's page: where cross margin is open.
  dex: {
    label: 'Ký quỹ',
    cross: 'Cross trên mọi thị trường',
    isolated: 'Chỉ Isolated',
    mixed: 'Cross trên {cross}/{n} thị trường',
    rest: 'còn lại chỉ Isolated',
    about: 'Trên sàn HIP-3, bên triển khai mở ký quỹ Cross cho từng thị trường.',
  },
  // Hyperliquid's TWAP while it is not sending.
  twap: {
    held: 'Đang dừng ở giới hạn giá',
    heldNote: 'Ngoài giới hạn, lệnh không khớp; TWAP chạy tiếp khi giá quay lại.',
    waiting: 'Đang chờ giá kích hoạt',
  },
} satisfies Messages['venueRules'];

export default venueRules;
