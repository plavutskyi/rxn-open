import type { Messages } from '../index.ts';

const apps = {
  title: 'Tải RXN',
  sub: 'Cùng một terminal và tài khoản trên mọi màn hình bạn giao dịch.',
  ready: 'Sẵn sàng',
  web: {
    title: 'Lối tắt trên điện thoại hoặc Mac',
    line: 'Không cần tải bộ cài: thêm biểu tượng rxn.gg vào màn hình chính iPhone, iPad, Android hoặc thanh Dock trên Mac để mở cửa sổ riêng.',
  },
  ships: {
    desktop: {
      line: 'Terminal trong cửa sổ riêng, trải trên nhiều màn hình. Ví của bạn vẫn ký trong trình duyệt. Chưa có chữ ký số: Windows có thể yêu cầu bạn xác nhận.',
      action: 'Tải cho Windows',
    },
    android: {
      line: "Đã có trên cửa hàng Solana Seeker — ứng dụng RXN toàn màn hình cho Solana Seeker và Android.",
      action: 'Tải cho Android',
    },
    bot: {
      line: 'Cảnh báo giá, funding và thanh lý, xem vị thế bằng lệnh /status, và link giao dịch mở thẳng trong RXN.',
      action: 'Mở trong Telegram',
      actionNamed: 'Mở {bot}',
    },
  },
  more: 'Giao dịch bằng AI agent? <docs>Agent trong tài liệu</docs> · hoặc chỉ cần <terminal>mở terminal</terminal>',
  install: {
    go: 'Thêm lối tắt',
    installed: 'Đã cài trên thiết bị này. Mở RXN từ màn hình chính hoặc danh sách ứng dụng.',
    share: 'Chạm <icon></icon> <b>Chia sẻ</b>, rồi chọn <b>Thêm vào MH chính</b>.',
    elsewhere: 'Chrome và Edge: nút Cài đặt trên thanh địa chỉ hoặc trong menu. Safari trên Mac: Tệp → Thêm vào Dock.',
    apple: 'Trên iPhone hoặc iPad: Chia sẻ, rồi Thêm vào MH chính.',
  },
} satisfies Messages['apps'];

export default apps;
