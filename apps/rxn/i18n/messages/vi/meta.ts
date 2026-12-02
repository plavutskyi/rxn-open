import type { Messages } from '../index.ts';

const meta = {
  home: {
    title: 'RXN — Terminal Pro cho mọi thị trường Hyperliquid, 24/7',
    description: 'Hợp đồng vĩnh cửu cổ phiếu, vàng, dầu, ngoại hối và crypto suốt ngày đêm trên mọi thị trường Hyperliquid. Thấy đủ chi phí trước khi bấm. Tiền vẫn là của bạn.',
    alt: 'RXN — Mọi thị trường. Một terminal. NVDA ngày Chủ nhật. BTC lúc 3 giờ sáng. Terminal RXN trên NVDA khi NYSE đóng cửa: biểu đồ, sổ lệnh và khung đặt lệnh.',
  },
  trade: {
    title: 'RXN Terminal | Hợp đồng vĩnh cửu mọi thị trường Hyperliquid',
    description: 'Biểu đồ trực tiếp, sổ lệnh, khung đặt lệnh và vị thế cho mọi thị trường Hyperliquid: crypto, cổ phiếu, chỉ số, vàng, dầu và ngoại hối. Mở không cần ví.',
    alt: 'RXN Terminal — hợp đồng vĩnh cửu trên mọi thị trường Hyperliquid: crypto, cổ phiếu, chỉ số, Pre-IPO, vàng, dầu và ngoại hối. Mở không cần ví.',
    heading: 'RXN Terminal: hợp đồng vĩnh cửu trên mọi thị trường Hyperliquid',
  },
  docs: {
    title: 'Tài liệu RXN | Khóa API, phí, Guard và nạp tiền',
    description: 'Cách RXN hoạt động: khóa giao dịch được nhưng không rút được, các loại phí, địa chỉ builder, Guard, nạp tiền, agent và rủi ro của hợp đồng vĩnh cửu.',
    alt: 'Tài liệu RXN — cách RXN hoạt động: khóa, phí, Guard, nạp tiền và rủi ro của hợp đồng vĩnh cửu.',
  },
  points: {
    title: 'Điểm RXN | Bảng điểm Mùa 1',
    description: 'Điểm RXN Mùa 1: điểm của bạn, thứ hạng và các ví dẫn đầu, tính từ phí builder đã trả trên RXN. Điểm không có giá trị quy đổi thành tiền.',
    alt: 'Điểm RXN — Mùa 1: điểm tính từ phí builder đã trả trên RXN, thứ hạng của bạn và các ví dẫn đầu, 12 tuần. Điểm không có giá trị quy đổi thành tiền.',
  },
  leaderboard: {
    title: 'Bảng xếp hạng RXN | Top trader theo khối lượng và PnL',
    description: 'Top trader RXN Mùa 1 theo khối lượng và PnL — tuần này, bốn tuần gần nhất và cả mùa — từ dữ liệu công khai của Hyperliquid.',
    alt: 'Bảng xếp hạng RXN — top trader RXN Mùa 1 theo khối lượng và PnL: tuần này, bốn tuần gần nhất và cả mùa.',
  },
  referrals: {
    title: 'Giới thiệu RXN | 25% phí RXN, trả mỗi thứ Hai',
    description: 'Chia sẻ link giới thiệu RXN và nhận 25% phí RXN mà trader của bạn trả, trong 12 tháng kể từ giao dịch đầu tiên. Trả mỗi thứ Hai bằng USDC.',
    alt: 'Giới thiệu RXN — chia sẻ link của bạn và nhận 25% phí RXN mà trader của bạn trả, trong 12 tháng kể từ giao dịch đầu tiên, trả mỗi thứ Hai bằng USDC.',
  },
  portfolio: {
    title: 'Danh mục RXN | Tài khoản Hyperliquid trên một trang',
    description: 'Giá trị tài khoản và PnL theo thời gian, số dư, vị thế, lệnh chờ khớp, lịch sử giao dịch, funding, nạp và rút tiền của tài khoản Hyperliquid. Chỉ xem.',
    alt: 'Danh mục RXN — tài khoản Hyperliquid của bạn trên một trang: giá trị và PnL theo thời gian, số dư, vị thế, lệnh và lịch sử. Chỉ xem.',
  },
  markets: {
    title: 'Thị trường RXN | Mọi hợp đồng vĩnh cửu Hyperliquid',
    description: 'Giá trực tiếp, biến động 24h, khối lượng, OI và Funding Rate của mọi hợp đồng vĩnh cửu Hyperliquid: crypto, cổ phiếu, chỉ số, hàng hóa và ngoại hối.',
  },
  agents: {
    title: 'Agent RXN | Chọn một agent giao dịch thay bạn',
    description: 'AI agent giao dịch do trader tạo, xếp hạng theo lệnh khớp thật trên Hyperliquid. Chạy với ngân sách bạn đặt. Người tạo nhận 30% phí RXN, dù lãi hay lỗ.',
    alt: 'Agent RXN — chọn một agent và agent giao dịch thay bạn trên tài khoản Hyperliquid của chính bạn. Xếp hạng theo lệnh khớp thật; người tạo nhận 30% phí RXN, dù lãi hay lỗ.',
  },
  apps: {
    title: 'Tải RXN | Web app, Windows, Android và Telegram',
    description: 'Cài RXN dạng web app trên mọi điện thoại hoặc máy tính. Ứng dụng Windows, Android và bot Telegram sẽ có nút tải tại đây khi ra mắt.',
    alt: 'Tải RXN — web app cài ngay từ trình duyệt hôm nay; ứng dụng Windows, Android và bot Telegram sẽ ra mắt tiếp theo.',
  },
} satisfies Messages['meta'];

export default meta;
