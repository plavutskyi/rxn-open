import type { Messages } from '../index.ts';

/** Khung của rxn.gg/docs. Nội dung — `lib/docs/content/vi.ts`. */
const docs = {
  name: "Tài liệu",
  groups: { basics: "Cơ bản", use: "Dùng RXN", auto: "Tự động hóa và agent", reference: "Tra cứu", company: "Công ty" },
  menu: "Các chương",
  menuButton: "Các chương",
  search: {
    label: "Tìm trong tài liệu",
    placeholder: "Tìm trong tài liệu",
    empty: "Không tìm thấy kết quả cho “{query}”",
    keys: "Nhấn / để tìm",
    count: "{n, plural, other {# kết quả}}",
  },
  onThisPage: "Trong trang này",
  prev: "Trước",
  next: "Tiếp",
  updated: "Cập nhật {date}",
  readTime: "{n} phút đọc",
  fallback: "Chương này chưa có bằng {language}. Đây là bản tiếng Anh.",
  anchor: "Liên kết đến phần này",
  notes: { info: "Nên biết", warn: "Rủi ro", off: "Chưa bật" },
  stateLabel: "Trạng thái",
  states: { live: "Đang chạy", early: "Truy cập sớm", practice: "Trong Demo", building: "Đang xây dựng", planned: "Dự kiến" },
  stateHints: { live: "Đã hoạt động trên rxn.gg", early: "Mở cho những người đầu tiên; vẫn có thể thay đổi", practice: "Hoạt động trong Demo, bằng tiền ảo", building: "Đang được xây dựng; chưa có trên rxn.gg", planned: "Đã mô tả đầy đủ; chưa bắt đầu làm" },
  mapEmpty: "Hiện trang này không có tính năng nào ở trạng thái này.",
  mapCount: "{n, plural, other {# tính năng}}",
  mapFeature: "Tính năng",
  mapWhere: "Chương",
  copy: "Sao chép",
  copied: "Đã sao chép",
  copyLabel: "Sao chép địa chỉ",
  copyCommand: "Sao chép lệnh",
  copyPage: "Sao chép trang",
  copyPageLabel: "Sao chép trang này dạng Markdown, cho AI hoặc ghi chú của bạn",
  markdown: "Markdown",
  markdownLabel: "Mở trang này dạng Markdown",
  foot: "RXN là phần mềm, không phải lời khuyên đầu tư. Không nội dung nào ở đây hứa hẹn lợi nhuận. Giao dịch hợp đồng vĩnh cửu có thể khiến bạn lỗ nhiều hơn bạn nghĩ.",
} satisfies Messages['docs'];

export default docs;
