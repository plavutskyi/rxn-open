import type { Messages } from '../index.ts';

/** rxn.gg/agents/connect: kết nối agent của bạn. Khóa agent, giới hạn, phê duyệt, thu hồi — theo bảng thuật ngữ. */
const connect = {
  metaTitle: 'Kết nối agent của bạn với Hyperliquid | RXN',
  metaDescription: 'Kết nối agent AI của chính bạn với tài khoản Hyperliquid. Khóa của nó nằm trên máy tính của bạn và không bao giờ rút được tiền; bạn đặt mức lỗ tối đa, thị trường, đòn bẩy và số ngày, chương trình của agent sẽ tuân theo. Xóa khóa của nó trên Hyperliquid bất cứ lúc nào.',
  eyebrow: 'Agent',
  title: 'Kết nối agent của bạn',
  sub: 'Agent của bạn giao dịch trên tài khoản Hyperliquid của bạn; chương trình của nó tuân theo giới hạn bạn ký. Khóa nằm trên máy tính của bạn và không bao giờ rút được tiền.',

  agent: {
    title: 'Agent của bạn',
    lead: 'Agent tự tạo khóa trên máy tính của nó và in ra một liên kết tới trang này. Chỉ địa chỉ của khóa được gửi tới đây.',
    label: 'Địa chỉ khóa agent',
    placeholder: '0x… do agent in ra',
    use: 'Dùng địa chỉ này',
    change: 'Đổi',
    empty: 'Dán địa chỉ mà agent đã in ra.',
    key: 'Đó là khóa riêng tư — đừng bao giờ dán nó ở bất cứ đâu. Ở đây chỉ nhập địa chỉ: 0x và 40 ký tự. Hãy tạo khóa mới cho agent.',
    keyInLink: 'Liên kết này chứa một khóa riêng tư. Hãy coi khóa đó đã bị lộ: tạo khóa mới cho agent.',
    bad: 'Đó không phải địa chỉ: 0x và 40 ký tự.',
    self: 'Đó là địa chỉ ví của chính bạn. Agent cần một khóa riêng.',
    check: 'Đối chiếu {n} ký tự cuối với những gì terminal của bạn đã in:',
    mine: 'Tôi tự tạo khóa này trên máy tính của mình',
    warn: 'Chương trình của agent tuân theo giới hạn, không phải Hyperliquid. Ai giữ khóa bạn phê duyệt đều có thể giao dịch tài khoản này mà không bị giới hạn: đừng bao giờ phê duyệt địa chỉ người khác gửi cho bạn.',
    network: 'Liên kết này dành cho {network}; trang này giao dịch trên {here}. Hãy tạo lại liên kết cho {here}.',
  },

  wallet: {
    title: 'Ví của bạn',
    lead: 'Ví của tài khoản Hyperliquid mà agent sẽ giao dịch.',
  },

  approve: {
    title: 'Phê duyệt khóa',
    lead: 'Trên trang API của Hyperliquid: dán địa chỉ, đặt bất kỳ tên nào trừ RXN (ví dụ Claude) rồi ủy quyền. Ví của bạn ký một lần.',
    open: 'Mở Hyperliquid',
    copy: 'Sao chép địa chỉ',
    copied: 'Đã sao chép',
    waiting: 'Đang chờ Hyperliquid hiển thị khóa…',
    check: 'Kiểm tra lại',
    done: 'Đã phê duyệt với tên "{name}" đến {until}.',
    doneUnnamed: 'Đã phê duyệt, không có tên, đến {until}.',
    doneNoEnd: 'Đã phê duyệt với tên "{name}".',
    slots: 'Khóa có tên trên tài khoản: {n}/{max}.',
    full: 'Cả {max} khóa có tên đều đã dùng. Trên Hyperliquid, đặt cho khóa này tên của khóa nó thay thế — hoặc xóa một khóa bên dưới trước.',
    rxnName: 'Khóa này được phê duyệt với tên RXN — tên khóa của chính terminal. Nó đã thay thế khóa của terminal, và bật giao dịch ở terminal sẽ thay thế lại nó. Trên Hyperliquid, hãy phê duyệt lại với tên khác.',
  },

  limits: {
    title: 'Giới hạn',
    loss: 'Lỗ tối đa',
    other: 'Khác',
    lossBad: 'Từ {min} đến {max}.',
    markets: 'Thị trường',
    marketsHint: 'Tối đa {max}. Hợp đồng vĩnh cửu của chính Hyperliquid.',
    leverage: 'Đòn bẩy tối đa',
    days: 'Thời hạn',
    daysN: '{n, plural, other {# ngày}}',
    summary: 'Lỗ tối đa {loss} — hơn nữa nếu giá nhảy hoặc sự cố. Giữ tối đa {held}, đòn bẩy tối đa {lev}×, trên {markets}, đến {until}.',
    sign: 'Ký giới hạn',
    busy: 'Đang chờ ví của bạn…',
    fine: 'Ví của bạn chỉ ký nội dung: không có tiền di chuyển, không mất phí.',
    needsApproval: 'Hãy phê duyệt khóa trước: giới hạn kết thúc cùng với phê duyệt.',
    fromLink: 'Giới hạn được điền từ liên kết — hãy kiểm tra từng mục trước khi ký.',
    refused: 'Không lấy từ liên kết vì ở đây không có lựa chọn này: {what, select, loss {lỗ tối đa} leverage {đòn bẩy tối đa} markets {thị trường} other {thời hạn}}. Thay bằng: {value}.',
  },

  errors: {
    DECLINED: 'Bạn đã từ chối trong ví.',
    ACCOUNT: 'Ví đang mở một tài khoản khác. Hãy chuyển sang {account}.',
    CONTRACT_SIGNER: 'Ví này ký như một hợp đồng, agent sẽ không chấp nhận. Hãy ký bằng chính ví của tài khoản.',
    WALLET: 'Ví không phản hồi. Hãy thử lại.',
    RULES: 'Không thể ký các giới hạn này. Hãy kiểm tra và thử lại.',
    READ: 'Hyperliquid không phản hồi. Đang thử lại…',
  },

  done: {
    title: 'Giao cho agent',
    lead: 'Đã ký. Dán nội dung này vào nơi agent đang chạy: agent sẽ kiểm tra chữ ký và lưu lại.',
    command: 'Với máy chủ MCP của RXN',
    code: 'Mã',
    copy: 'Sao chép',
    copied: 'Đã sao chép',
    download: 'Tải {file}',
    file: 'Hoặc đặt tệp tại ~/.rxn/mandate.json trên máy tính của agent.',
    again: 'Ký giới hạn khác',
  },

  list: {
    title: 'Khóa trên tài khoản của bạn',
    lead: 'Mọi khóa có thể giao dịch cho tài khoản này. Không khóa nào rút được tiền.',
    empty: 'Chưa có khóa nào.',
    connectFirst: 'Kết nối ví để xem.',
    unnamed: 'Không có tên',
    mine: 'Agent này',
    rxn: 'RXN trên trình duyệt',
    until: 'đến {date}',
    noEnd: 'không có hạn',
    revoke: 'Xóa trên Hyperliquid',
    revokeHow: 'Xóa khóa trên trang API của Hyperliquid — địa chỉ đã được sao chép. Ví của bạn ký một lần; danh sách này tự cập nhật.',
    rxnOff: 'Tắt khóa này trong terminal.',
  },
} satisfies Messages['connect'];

export default connect;
