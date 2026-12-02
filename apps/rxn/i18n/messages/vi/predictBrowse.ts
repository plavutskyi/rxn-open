/** Từ ngữ của khu trưng bày dự đoán, khớp từng khóa với tiếng Anh. */
const predictBrowse = {
  names: {
    draw: 'Hòa',
    tie: 'Hòa',
    other: 'Khác',
    none: 'Không ai trong số này',
    yes: 'Có',
    no: 'Không',
    over: 'Trên',
    under: 'Dưới',
    up: 'Tăng',
    down: 'Giảm',
  },
  lines: {
    over: 'Trên {line}',
    under: 'Dưới {line}',
    higher: 'Cao hơn',
    lower: 'Thấp hơn',
  },
  viewOnly: 'Chỉ xem',
  viewOnlyTitle: 'Chỉ giao dịch trên {venues}: RXN không thể mua ở đó thay bạn',
  fastAll: 'Tất cả',
  embed: {
    action: 'Nhúng',
    title: 'Nhúng sự kiện này',
    line: 'Một dòng cho mọi trang web hay blog: xác suất, biểu đồ nhỏ và nút giao dịch trên RXN.',
    code: 'Mã đối tác',
    optional: 'không bắt buộc',
    copy: 'Sao chép',
    copied: 'Đã sao chép',
  },
  widget: {
    chance: 'xác suất',
    week: '7 ngày',
    ends: 'Kết thúc {date}',
    thin: 'Thanh khoản mỏng',
    none: 'Chưa có giá',
    lost: 'Sự kiện này hiện không có trên RXN.',
    down: 'Sàn không phản hồi. Hãy thử lại sau một phút.',
    open: 'Mở trên RXN',
    sourceAgg: '{venues} qua AGG · {time} UTC',
    title: '{title} — xác suất trên RXN',
  },
};

export default predictBrowse;
