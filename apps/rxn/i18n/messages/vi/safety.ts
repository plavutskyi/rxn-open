import type { Messages } from '../index.ts';

/**
 * Văn bản chốt an toàn bằng tiếng Việt; bản gốc là `en/safety.ts`. Giới hạn kìm lại, không hứa hẹn.
 */
const safety = {
  group: 'Chốt an toàn',
  strict: {
    label: 'Chế độ nghiêm',
    hint: 'Vượt giới hạn thì lệnh mới bị chặn',
  },
  trades: {
    label: 'Giao dịch mỗi ngày',
    hint: 'Số giao dịch mới tối đa từ nửa đêm',
    empty: 'Không giới hạn',
  },
  streak: {
    label: 'Lỗ liên tiếp',
    hint: 'Sau đó tạm nghỉ, không giao dịch mới',
    off: 'Tắt',
    pause: 'Tạm nghỉ',
    hours: '{h} giờ',
  },
  honest: 'Giới hạn không chặn được chính khoản lỗ: trượt giá và thanh lý có thể lấy nhiều hơn mức dừng lỗ. Nó chỉ giữ các lệnh gửi qua RXN.',
  warns: 'Luôn nhắc: giao dịch lớn hơn sau một lần lỗ, và nhồi thêm vào vị thế đang lỗ.',
  glance: {
    strict: 'nghiêm',
    trades: '{n, plural, other {# giao dịch}} mỗi ngày',
    streak: 'nghỉ sau {n, plural, other {# lần lỗ}}',
  },
  find: {
    RISK_OVER: 'Rủi ro {risk}: vượt mức {limit} mỗi giao dịch của bạn',
    RISK_OVER_MARGIN: 'Không có dừng lỗ: {risk} ký quỹ chịu rủi ro, vượt mức {limit} mỗi giao dịch',
    RISK_OVER_ACCOUNT: 'Không có dừng lỗ: cả tài khoản chịu rủi ro; giới hạn của bạn là {limit} mỗi giao dịch',
    TRADES_DAY: 'Giao dịch hôm nay: {n} trên {limit}; giao dịch mới từ {when}',
    LOSS_STREAK: '{n, plural, other {# lần lỗ}} liên tiếp: tạm nghỉ đến {when}',
    SIZE_UP: 'Lớn hơn giao dịch vừa lỗ: {usd} so với {last}',
    ADD_TO_LOSER: 'Nhồi thêm vào lệnh {side, select, long {long} other {short}} đang lỗ: hiện {usd}',
    UNREAD: 'Đang đọc giao dịch hôm nay…',
    UNREAD_POSITION: 'Đang đọc vị thế…',
    UNREAD_PRICE: 'Đang tính giá lệnh…',
  },
  held: 'Chế độ nghiêm: {say}. Vẫn đóng vị thế được.',
  open: 'Quy tắc của tôi',
  // The journal's «Make it a rule»: the period's longest run of losing trades, and the press that makes a pause of it.
  journal: {
    say: 'Chuỗi lỗ dài nhất: {n, plural, other {# giao dịch}} liên tiếp, {usd}',
    make: 'Đặt thành quy tắc',
  },
} satisfies Messages['safety'];

export default safety;
