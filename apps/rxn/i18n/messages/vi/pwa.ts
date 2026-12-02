import type { Messages } from '../index.ts';

const pwa = {
  install: {
    go: 'Cài RXN',
    share: 'Chạm <icon></icon> Chia sẻ, rồi chọn Thêm vào MH chính.',
  },
  alerts: {
    on: 'Cảnh báo',
    blocked: 'Cảnh báo bị chặn',
    allow: 'Hãy cho phép thông báo của trang này trong cài đặt trình duyệt.',
    full: 'Hiện không còn chỗ cho cảnh báo khi RXN đóng. Khi RXN đang mở, cảnh báo vẫn đến.',
    account: 'Tài khoản này đã có số thiết bị tối đa từ mạng này nhận cảnh báo khi RXN đóng. Khi RXN đang mở ở đây, cảnh báo vẫn đến.',
    busy: 'Hôm nay có quá nhiều thiết bị mới từ mạng này. Khi RXN đang mở, cảnh báo vẫn đến.',
  },
  bell: {
    title: 'Cảnh báo giá · {coin}',
    field: 'Giá cảnh báo cho {coin}',
    add: 'Thêm',
    none: 'Chưa có cảnh báo nào cho {coin}. Nhập một mức giá: bạn sẽ nghe báo khi giá vượt qua mức đó.',
    side: '{op, select, above {Trên} other {Dưới}}',
    remove: 'Xóa cảnh báo {op, select, above {trên} other {dưới}} {price}',
  },
  window: {
    full: 'Toàn màn hình',
    exitFull: 'Thoát toàn màn hình',
    close: 'Đóng',
    openWindows: 'Khối đang mở',
    goOut: 'Mở trên màn hình khác',
    backToDesk: 'Quay lại không gian làm việc',
    confirmInWallet: 'Xác nhận trong ví của bạn',
    outTray: 'Khối trên màn hình khác',
    bringBack: 'Đưa {title} về',
    loading: 'Đang tải',
    snap: 'Thả vào đây',
  },
  offline: {
    title: 'Mất kết nối',
    retry: 'Thử lại',
  },
  desktop: {
    title: 'RXN cho máy tính',
    soon: 'Sắp mở giao dịch',
  },
  wayBack: {
    label: 'Rời trang này',
    terminal: 'Mở terminal',
    download: 'Tải RXN cho Windows',
    home: 'Trang chủ',
  },
  aggCheck: {
    wait: 'Chờ một chút: AGG cần kiểm tra nhanh vì đang có nhiều người đăng nhập.',
    wrongWay: 'Hãy mở trang này từ khung đặt lệnh dự đoán trên RXN.',
    done: 'Xong. Quay lại khung đặt lệnh.',
    failed: 'Không tải được bước kiểm tra. Đóng cửa sổ này và thử lại.',
  },
} satisfies Messages['pwa'];

export default pwa;
