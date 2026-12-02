import type { Messages } from '../index.ts';

/** Tiếng Việt: trang người tạo — agent, phiên bản mã, lượt chạy và số tiền nhận, dù lãi hay lỗ — cùng dấu mã công khai. */
const creators = {
  metaTitle: 'Người tạo {who}: AI agent trên RXN',
  metaDescription: '{n, plural, other {# agent}} của {who} trên RXN: các phiên bản mã, các lượt chạy, và số tiền người tạo nhận từ phí RXN, dù lãi hay lỗ.',
  missing: 'Không tìm thấy người tạo',
  eyebrow: 'Người tạo',
  sub: 'Các agent mà ví này đã đăng, mã đã ký cho chúng, các lượt chạy, và phần chia phí RXN của ví này, dù lãi hay lỗ.',
  go: 'Xem các agent',
  build: 'Xây dựng agent',
  figures: {
    agents: 'Agent',
    runs: 'Lượt chạy',
    running: 'Đang chạy',
    earned: 'Đã nhận, dù lãi hay lỗ',
  },

  agents: {
    title: 'Agent',
    count: '{n, plural, other {# agent}}',
    runs: '{n, plural, =0 {Chưa có lượt chạy} other {# lượt chạy}}',
    running: '{n} đang chạy',
    lastRun: 'lượt ký gần nhất {day}',
    earned: 'Đã nhận {usd}, dù lãi hay lỗ',
    withdrawn: 'Đã ngừng cung cấp ngày {day}',
    removed: 'Đã bị RXN gỡ',
    partial: 'Hiện chưa đọc được một phần của trang này: trang có thể hiển thị ít hơn thực tế.',
  },

  code: {
    title: 'Mã',
    open: 'Mã công khai',
    none: 'Chưa ký mã',
    noneLine: 'Người tạo chưa cho biết mã của agent nằm ở đâu.',
    commit: 'bản commit {commit}',
    checkedOn: 'Kiểm tra ngày {day}',
    asOf: 'Tính đến {day}',
    cannot: 'RXN không thể kiểm tra một lượt chạy có dùng mã này hay không: lệnh trên Hyperliquid mang nhãn của agent, không bao giờ mang chương trình đã đặt lệnh.',
    versions: '{n, plural, other {# phiên bản}}',
    signed: 'Ký ngày {day}',
    runs: '{n, plural, =0 {không có lượt chạy nào được ký khi đây là bản mới nhất} other {# lượt chạy được ký khi đây là bản mới nhất}}',
    before: '{n, plural, other {# lượt chạy}} được ký trước khi có mã',
    how: 'Cách kiểm tra hoạt động',
  },
  checks: {
    matches: 'Đã kiểm tra',
    mismatch: 'Không khớp',
    missing: 'Không tìm thấy',
    outside: 'Không ở nhánh mặc định',
    dropped: 'Tệp không còn trên nhánh',
    limited: 'Hết hạn mức GitHub',
    unread: 'Chưa kiểm tra',
  },
  checkLines: {
    matches: 'Commit này công khai và nằm trong lịch sử nhánh mặc định của kho mã, và rxn-agent.json của nó, cũng như tệp trên nhánh đó lúc kiểm tra, ghi đúng agent này và ví này.',
    mismatch: 'rxn-agent.json của commit này ghi một agent khác hoặc một ví khác.',
    missing: 'Không có gì ở địa chỉ này: kho mã là riêng tư, đã chuyển đi hoặc đã bị xóa, GitHub không biết commit này trong kho, hoặc rxn-agent.json không nằm ở thư mục gốc.',
    outside: 'rxn-agent.json của nó ghi đúng agent này và ví này, nhưng commit không nằm trong lịch sử nhánh mặc định của kho mã: nó có thể ở nhánh khác, hoặc chỉ có trong một bản fork.',
    dropped: 'Commit này nằm trong lịch sử nhánh mặc định của kho mã và rxn-agent.json của nó ghi đúng agent này và ví này, nhưng tệp trên nhánh đó giờ thì không: nó đã bị xóa, bị thay đổi, hoặc mới được push vài phút trước. Riêng commit không chứng minh được gì.',
    limited: 'Hạn mức GitHub dành cho máy chủ RXN đã hết, nên commit này chưa được kiểm tra. Hãy ký lại sau.',
    unread: 'Nguồn không phản hồi, nên chưa kiểm tra được gì.',
  },

  earned: {
    title: 'Đã nhận',
    line: '{share} phí RXN mà các lượt chạy đã trả, dù lãi hay lỗ: phần chia từ phí, không bao giờ từ lợi nhuận — người chạy các agent này có thể thua lỗ.',
    week: 'Tuần',
    fee: 'Phí RXN',
    share: 'Phần của người tạo',
    total: 'Tổng mọi tuần đã lưu',
    none: 'Chưa nhận được gì: mỗi tuần được tính vào thứ Hai tuần sau, từ lệnh khớp của các lượt chạy.',
    paid: 'Trả vào thứ Hai bằng USDC về ví này khi số tiền đến hạn đạt từ {min} trở lên, từ cùng sổ cái với chương trình giới thiệu; ít hơn sẽ chờ sang tuần sau. Khoản đã trả hiển thị cho chủ ví tại rxn.gg/agents.',
  },

  form: {
    open: 'Mã',
    title: 'Ký nơi đặt mã của agent',
    repo: 'Kho mã GitHub công khai',
    commit: 'Mã commit',
    commitHint: 'Mã hash đầy đủ 40 ký tự',
    file: 'Tại commit đó, trên nhánh mặc định của kho mã, rxn-agent.json ở thư mục gốc ghi agent này và ví của bạn — và vẫn nằm trên nhánh đó:',
    sign: 'Ký',
    badRepo: 'Một kho mã GitHub: github.com/owner/name.',
    badCommit: 'Mã hash đầy đủ của commit: 40 ký tự, 0–9 và a–f.',
    fine: 'Bạn ký một tin nhắn. Không giao dịch on-chain, không tốn gas. RXN đọc tệp đó một lần tại commit và trên nhánh mặc định, rồi hỏi GitHub xem commit có nằm trên nhánh đó không; RXN không thể kiểm tra một lượt chạy đã dùng mã nào.',
    done: 'Đã ký: {check}.',
    page: 'Trang người tạo của bạn',
    latest: 'Mới nhất: {repo} tại {commit} · {check}',
  },

  errors: {
    versions: 'Agent này đã có {n} phiên bản được ký: mức tối đa cho một agent.',
    notYours: 'Chỉ ví đã đăng agent này mới có thể ký nơi đặt mã của agent.',
  },
} satisfies Messages['creators'];

export default creators;
