import type { Messages } from '../index.ts';

/**
 * Từ ngữ của giới hạn ngày cho tài khoản: một giới hạn mỗi ngày cho cả tài khoản — mức lỗ tối đa, khối lượng giao
 * dịch tối đa và đòn bẩy cao nhất —, lưu trên thiết bị này và được kiểm tra trước mỗi lệnh mở vị thế, dù từ khung đặt lệnh,
 * thuật toán, grid hay agent. Một giới hạn để kìm lại, không bao giờ là lời hứa: không từ nào ở đây nói nó chặn được mọi
 * khoản lỗ (giá nhảy có thể gây lỗ nhiều hơn) hay có hiệu lực ngoài RXN.
 */
const limit = {
  title: 'Giới hạn ngày',
  off: 'Đang tắt',
  set: 'Đặt',
  edit: 'Sửa',
  reading: 'Đang đọc giao dịch hôm nay…',
  unread: 'Chưa đọc được giao dịch hôm nay: lệnh mở vị thế đang chờ',
  left: {
    loss: 'Hôm nay còn được lỗ {usd}',
    volume: 'Hôm nay còn được giao dịch {usd}',
    leverage: 'tối đa {x}',
  },
  part: {
    loss: 'lỗ tối đa {usd} mỗi ngày',
    volume: 'giao dịch tối đa {usd} mỗi ngày',
  },
  reached: {
    title: 'Đã chạm giới hạn ngày',
    loss: 'Kết quả hôm nay là {result}. Giới hạn của bạn là lỗ {limit}.',
    volume: 'Hôm nay bạn đã giao dịch {volume}. Giới hạn của bạn là {limit}.',
    tomorrow: 'Đến nửa đêm theo giờ của bạn, ngày mới bắt đầu và lệnh lại mở được vị thế. Trước đó, đóng lệnh, hủy lệnh và Panic vẫn hoạt động.',
    resting: 'Lệnh đang chờ khớp và TWAP đang chạy không bị hủy: hãy tự hủy nếu bạn muốn.',
  },
  refused: {
    DAY_LOSS: 'Đã chạm giới hạn ngày: khoản lỗ hôm nay đã tới giới hạn. Không mở thêm gì cho đến nửa đêm; vẫn đóng được vị thế.',
    DAY_VOLUME: 'Đã chạm giới hạn ngày: khối lượng giao dịch hôm nay đã tới giới hạn. Không mở thêm gì cho đến nửa đêm; vẫn đóng được vị thế.',
    DAY_VOLUME_ORDER: 'Lệnh này sẽ đẩy khối lượng giao dịch hôm nay vượt giới hạn ngày. Lệnh nhỏ hơn vẫn có thể đi.',
    DAY_LEVERAGE: 'Giới hạn ngày của bạn không cho phép đòn bẩy cao như vậy. Hạ đòn bẩy để mở.',
    DAY_UNREAD: 'Không đọc được giao dịch hôm nay nên chưa kiểm tra được giới hạn ngày. Thử lại sau giây lát.',
  },
  form: {
    title: 'Giới hạn ngày cho tài khoản này',
    lead: 'Một giới hạn cho mọi thứ RXN gửi từ thiết bị này: khung đặt lệnh, thuật toán, grid và agent của bạn.',
    loss: 'Lỗ tối đa mỗi ngày, $',
    volume: 'Giao dịch tối đa mỗi ngày, $',
    leverage: 'Đòn bẩy tối đa, ×',
    empty: 'Không giới hạn',
    counts: 'Tính các giao dịch đã đóng, phí giao dịch và funding từ nửa đêm trên thiết bị này. Vị thế đang mở được tính khi đóng.',
    only: 'Áp dụng cho lệnh gửi qua RXN, không áp dụng cho ứng dụng riêng của Hyperliquid.',
    later: 'Giới hạn chặt hơn có hiệu lực ngay; giới hạn lỏng hơn, hoặc tắt, có hiệu lực từ ngày mai.',
    waiting: 'Từ ngày mai: {parts}',
    none: 'không giới hạn',
    agent: 'Với agent của bạn (MCP), thêm vào cấu hình của nó:',
    copy: 'Sao chép',
    copied: 'Đã sao chép',
    save: 'Lưu',
    cancel: 'Hủy',
    turnOff: 'Tắt',
  },
} satisfies Messages['limit'];

export default limit;
