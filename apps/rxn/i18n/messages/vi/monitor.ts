import type { Messages } from '../index.ts';

/** Nút «Connect Telegram» của Monitor trên rxn.gg/portfolio: ví ký một lần, bot liên kết cuộc trò chuyện. */
const monitor = {
  title: 'Cảnh báo trên Telegram',
  line: 'Guard, rủi ro thanh lý và phí funding bất lợi cho vị thế của bạn, gửi vào chat ngay cả khi đã đóng RXN.',
  // The «i» beside the title: what the signature is, and the quiet hours.
  about: 'Về cảnh báo Telegram',
  connect: 'Kết nối Telegram',
  with: 'Ký bằng {name}',
  signs: 'Ví của bạn chỉ ký một tin nhắn một lần: không giao dịch, không phí.',
  quiet: 'Im lặng từ 23:00 đến 07:00 ({zone}); Guard và thanh lý vẫn đổ chuông.',
  busy: 'Hãy xác nhận trong ví…',
  open: 'Mở Telegram',
  linked: 'Đã sẵn sàng cho {address}. Mở bot và bấm bắt đầu để hoàn tất.',
  plain: 'Kết nối không cần chữ ký',
  plainNote: 'Trình duyệt này không có ví: chat chỉ nhận cảnh báo và không thể tạm dừng bot của bạn.',
  revoke: 'Thu hồi các chat đã ký',
  revoked: 'Đã thu hồi {count} chat đã ký. Các chat này vẫn nhận cảnh báo nhưng không thể tạm dừng bot của bạn nữa.',
  revokedNone: 'Không có chat nào được liên kết với địa chỉ này bằng chữ ký.',
  errors: {
    declined: 'Bạn đã từ chối trong ví.',
    silent: 'Ví không phản hồi. Hãy thử lại.',
    noAnswer: 'Bot không phản hồi. Hãy thử lại sau một phút.',
    busy: 'Quá nhiều lần thử. Hãy thử lại sau vài phút.',
    stale: 'Chữ ký đã hết hạn. Hãy thử lại.',
    signature: 'Chữ ký này không phải của địa chỉ này.',
    off: 'Cảnh báo Telegram chưa được bật ở đây.',
  },
} satisfies Messages['monitor'];

export default monitor;
