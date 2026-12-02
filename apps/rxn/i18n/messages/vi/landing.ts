import type { Messages } from '../index.ts';

const landing = {
  nav: {
    label: 'Chính',
    brand: 'RXN, về đầu trang',
    x: 'RXN trên X',
    menu: 'Mở menu',
    leaderboard: 'Bảng xếp hạng',
  },
  cta: {
    open: 'Mở terminal',
    start: 'Bắt đầu giao dịch',
    demo: 'Dùng thử Demo',
    openFull: 'Mở terminal',
    practice: 'Giao dịch Demo với giá thật',
    more: 'Xem thêm',
  },
  invite: {
    line: 'Lời mời từ {code}. Hãy thử Demo trước: Bitcoin với giá trực tiếp, không cần ví.',
  },
  hero: {
    title: '<line>{market} {when, select, sat {ngày Thứ bảy} sun {ngày Chủ nhật} other {mọi lúc}}.</line> <line>Không nghỉ.</line>',
    titlePlain: 'NVDA mọi lúc. Không nghỉ.',
    rotate: 'NVDA · Vàng · Tesla · Dầu · S&P 500',
    sub: 'Mọi thị trường Hyperliquid trong một terminal. Guard trước mức thanh lý, toàn bộ chi phí trước khi bấm.',
  },
  status: {
    nyse: 'NYSE <b>{state}</b>',
    state: '{state, select, open {mở cửa} other {đóng cửa}}',
    newYork: 'New York {time}',
    timeFallback: 'T2 09:30',
    rxn: 'RXN mở cửa',
  },
  ticker: {
    label: 'Thị trường, trực tiếp từ Hyperliquid',
  },
  safety: {
    title: 'Terminal.\nKhông lưu ký.',
    link: 'Cách khóa giao dịch hoạt động',
    wallet: { tag: 'Ví của bạn', title: 'Bạn ký mọi thứ', line: 'Nạp và rút chỉ diễn ra trên Hyperliquid, do chính bạn ký. Một chữ ký để bật khóa giao dịch.' },
    terminal: { tag: 'Terminal RXN', title: 'Giao dịch, không bao giờ rút', line: 'Biểu đồ, sổ lệnh, khung đặt lệnh và Guard. Terminal giữ một khóa chỉ để giao dịch, có hiệu lực từ {min} đến {max} ngày, sau đó bạn ký lại.' },
    account: { tag: 'Tài khoản Hyperliquid', title: 'Tiền của bạn nằm ở đây', line: 'Ký quỹ và vị thế nằm trong chính tài khoản Hyperliquid của bạn, đứng tên bạn. Khớp lệnh và tất toán diễn ra tại đó.' },
    signs: 'Ký khóa',
    sends: 'Gửi lệnh',
    fine: 'Giao dịch có rủi ro: khi thị trường chạy nhanh, Guard có thể khớp ở giá tệ hơn.',
    can: {
      title: 'Khóa RXN có thể',
      orders: 'Đặt và hủy lệnh của bạn',
      guard: 'Đặt lệnh dừng Guard',
      close: 'Đóng vị thế',
    },
    never: {
      title: 'Không bao giờ có thể',
      withdraw: 'Rút tiền',
      transfer: 'Chuyển tiền',
      outlive: 'Hiệu lực quá {max, plural, other {# ngày}}',
    },
  },
  markets: {
    title: 'Mọi thị trường.\nChung một bộ lọc.',
    shares: 'Cổ phiếu và chỉ số ở đây là hợp đồng vĩnh cửu bám theo giá, không phải cổ phần thật.',
    seeAll: 'Xem mọi thị trường',
    live: 'Trực tiếp từ Hyperliquid',
  },
  screener: {
    counts: {
      all: '{n, plural, other {thị trường}}',
      stocks: '{n, plural, other {cổ phiếu Mỹ, 24/7}}',
      crypto: '{n, plural, other {hợp đồng vĩnh cửu crypto}}',
      other: '{n, plural, other {chỉ số, hàng hóa, ngoại hối và các loại khác}}',
    },
    label: 'Thị trường, trực tiếp từ Hyperliquid',
    kinds: 'Loại thị trường',
    tabs: { all: 'Tất cả', crypto: 'Crypto', stocks: 'Cổ phiếu', indices: 'Chỉ số', commodities: 'Hàng hóa', fx: 'Ngoại hối' },
    kind: { crypto: 'Crypto', stocks: 'Cổ phiếu', indices: 'Chỉ số', commodities: 'Hàng hóa', fx: 'Ngoại hối', preipo: 'Pre-IPO', rates: 'Lãi suất' },
    market: 'Thị trường',
    price: 'Giá',
    change: '24h',
    volume: 'Khối lượng',
    funding: 'Funding / giờ',
    loading: 'Đang tải thị trường…',
    // The screener's markets by the names a reader of this language knows them.
    names: { btc: 'Bitcoin', nvda: 'NVIDIA', gold: 'Vàng', sp500: 'S&P 500', eth: 'Ether', oil: 'Dầu thô WTI', tsla: 'Tesla', eur: 'EUR/USD' },
  },
  weekend: {
    title: 'Cuối tuần\nvẫn mở.',
    hours: 'giờ từ lúc đóng cửa thứ Sáu đến chuông thứ Hai. Cổ phiếu, vàng và dầu vẫn giao dịch.',
  },
  clock: {
    dayShort: '{day, select, fri {T6} sat {T7} sun {CN} other {T2}}',
    when: '{day} {time}',
  },
  moments: {
    closed: {
      tag: '24/7',
      title: 'Phố Wall đóng cửa. RXN thì không.',
      line: 'Cổ phiếu, vàng và dầu vẫn giao dịch suốt đêm và cả cuối tuần. Khung đặt lệnh cho bạn biết khi nào phiên Mỹ mở lại.',
    },
    scalp: {
      tag: 'Scalp',
      title: 'Nến một giây lúc 3 giờ sáng.',
      line: 'Biểu đồ tick và nến một giây, sổ lệnh và lệnh khớp — chạy trực tiếp khi cả thành phố đã ngủ.',
    },
    guard: {
      tag: 'Guard',
      title: 'Lệnh dừng luôn canh chừng.',
      line: 'Ở mọi vị thế có thể bị thanh lý, Guard nằm giữa giá vào lệnh và giá thanh lý. Bật sẵn mặc định.',
    },
    practice: {
      tag: 'Demo',
      title: 'Tập dượt bằng tiền demo.',
      line: 'Hợp đồng vĩnh cửu của chính Hyperliquid với giá thật, cùng khung đặt lệnh và mức phí của terminal, trước khi bạn bỏ tiền thật.',
    },
    bell: {
      tag: 'Tài khoản của bạn',
      title: 'Chuông reo. Bạn đã vào lệnh sẵn.',
      line: 'Cùng biểu đồ, cùng sổ lệnh, cùng tài khoản, từ giờ đóng cửa thứ Sáu đến giờ mở cửa thứ Hai.',
    },
  },
  figure: {
    times: '{n}×',
    upTo: 'tối đa {n}×',
    days: '{n, plural, other {# ngày}}',
    daysShort: '{n} ngày',
  },
  tools: {
    title: 'Dành cho\ntừng tick.',
    scalp: {
      tag: 'Chế độ Scalp',
      title: 'Nến một giây. Khớp lệnh ở từng mức giá.',
      alt: 'Chế độ Scalp của RXN: sổ lệnh theo bước giá của sàn, kèm giao dịch ở từng mức giá',
    },
    risk: {
      tag: 'Khối lượng theo rủi ro',
      title: 'Chọn mức rủi ro. Khung đặt lệnh tự tính khối lượng.',
      result: '= {size}',
      stop: 'dừng lỗ {stop}',
    },
    guard: {
      tag: 'Guard',
      title: 'Lệnh dừng ở {share} quãng đường đến thanh lý.',
      line: 'Đặt ngay trên Hyperliquid, cho mọi vị thế có thể bị thanh lý. Bật sẵn mặc định.',
      entry: 'Giá vào',
      liq: 'Thanh lý',
    },
    chase: {
      tag: 'Chase và Scale',
      title: 'Lệnh Post only bám theo giá.',
      alt: 'Chase trong Thêm tùy chọn của phiếu lệnh RXN: lệnh post-only bám theo giá đến một giới hạn',
    },
    desk: {
      tag: 'Bố cục của bạn',
      title: 'Sắp xếp một lần. Dùng mãi.',
      alt: 'Terminal RXN trên máy tính: biểu đồ, sổ lệnh, giao dịch và phiếu lệnh trên một màn hình',
    },
  },
  predictions: {
    eyebrow: 'Dự đoán',
    title: 'Giao dịch cả sự kiện.',
    open: 'Mở Dự đoán',
    // The card's live event: over it while it is live; while the list is read; with nothing to show.
    live: 'Trực tiếp',
    loading: 'Đang đọc các thị trường…',
    none: 'Hiện chưa có giá trực tiếp để hiển thị. Danh sách đầy đủ chỉ cách một chạm.',
  },
  cost: {
    title: 'Biết rõ phí\ntrước khi bấm.',
    cap: 'Phí RXN cộng thêm vào phí của chính Hyperliquid. Lệnh TWAP không chịu phí RXN.',
    more: 'Cách tính phí',
  },
  fees: {
    what: {
      standard: 'crypto và các thị trường tiêu chuẩn',
      growth: 'thị trường ở chế độ tăng trưởng, gồm phần lớn cổ phiếu',
      postOnly: 'lệnh Limit Post only bạn đặt',
      algo: 'lệnh Post only của Chase hoặc Scale',
    },
  },
  calc: {
    title: 'RXN sẽ thu bao nhiêu?',
    size: 'Quy mô vị thế',
    kind: 'Loại lệnh',
    kinds: { standard: 'Thị trường tiêu chuẩn', growth: 'Chế độ tăng trưởng', algo: 'Chase / Scale', postOnly: 'Limit Post only của bạn' },
    fee: 'Phí RXN',
    of: '{rate} trên {size}',
  },
  agents: {
    eyebrow: 'Agent',
    early: 'Truy cập sớm',
    readOnly: 'Tạm thời chỉ đọc',
    title: 'Cấp ngân sách.\nGiữ chìa khóa.',
    figures: {
      tools: 'công cụ đọc thị trường',
      days: 'ủy quyền dài nhất',
      withdraw: 'cách rút tiền',
    },
    mandate: {
      label: 'Ví dụ về giới hạn bạn ký cho một agent',
      head: 'Giới hạn của agent',
      tag: 'Ví dụ',
      loss: 'Hạn mức lỗ',
      size: 'Vị thế tối đa',
      guard: 'Guard',
      guardValue: 'Trước mọi lần thanh lý',
      note: 'Ví của bạn ký một lần. Lệnh đóng luôn được thực hiện.',
    },
    board: {
      title: 'Hoặc chọn một agent trên bảng xếp hạng',
      ranked: 'Xếp hạng sau {n} lệnh khớp thật',
      fresh: 'Mới',
      'funding-harvest': 'Mọi thị trường',
      'trend-rider': 'BTC và ETH',
      'earnings-guard': 'Hợp đồng vĩnh cửu cổ phiếu Mỹ',
      'weekend-index': 'Hợp đồng vĩnh cửu S&P 500',
    },
    link: 'Xem các agent',
  },
  practice: {
    eyebrow: 'Demo',
    title: 'Tập trước khi giao dịch thật.',
    line: '{balance} tiền demo trên hợp đồng vĩnh cửu của chính Hyperliquid. Không cần ví.',
    figures: {
      balance: 'số dư demo',
      replay: 'tốc độ phát lại tối đa của thị trường hôm qua',
    },
  },
  partners: {
    title: 'Mời trader.\nNhận {share} phí.',
    line: 'phí RXN mà các trader bạn giới thiệu trả, trong {months, plural, other {# tháng}} kể từ giao dịch đầu tiên của họ.',
    fine: 'Chỉ tính trader mới. Ví của chính bạn không được tính.',
    steps: {
      share: { title: 'Chia sẻ link' },
      trade: { title: 'Họ giao dịch trên RXN' },
      paid: { title: 'Bạn nhận USDC' },
    },
    go: 'Mở trang Giới thiệu',
    creators: {
      tag: 'Người tạo agent',
      line: 'phí RXN từ các giao dịch của agent bạn tạo, dù lãi hay lỗ. Xếp hạng theo lệnh khớp thật.',
      go: 'Tạo agent',
    },
  },
  blog: {
    eyebrow: 'Blog',
    title: 'Thị trường qua những con số.',
    all: 'Tất cả bài viết',
    english: 'Tiếng Anh',
    day: '{day} {month} {year}',
  },
  start: {
    title: 'Bốn bước đến\nlệnh đầu tiên.',
    connect: { title: 'Kết nối', line: 'Ví EVM bạn đang dùng — Rabby, MetaMask hay bất kỳ ví nào khác.' },
    fund: { title: 'Nạp tiền', line: 'Từ bất kỳ mạng nào, mất khoảng một phút. Tiền vẫn nằm trong chính tài khoản Hyperliquid của bạn.' },
    enable: { title: 'Bật giao dịch', line: 'Một chữ ký. Một khóa giao dịch được nhưng không rút được.' },
    trade: { title: 'Giao dịch', line: 'Khối lượng theo mức rủi ro bạn chọn. Guard trước mức thanh lý, theo mặc định.' },
    paused: 'Sắp mở giao dịch',
    pausedLine: 'Mọi thị trường đã chạy trực tiếp trong terminal. Xem thử, không cần ví.',
  },
  faq: {
    title: 'Câu hỏi',
    docs: 'Đọc tài liệu',
    money: {
      q: 'Tiền của tôi nằm ở đâu?',
      a: 'Trong chính tài khoản Hyperliquid của bạn, đứng tên bạn. RXN không bao giờ giữ tiền. Nạp và rút chỉ diễn ra trên Hyperliquid, do ví của bạn ký.',
    },
    key: {
      q: 'Khóa RXN có rút tiền được không?',
      a: 'Không. Khóa giao dịch được; không rút hay chuyển tiền được, và chỉ có hiệu lực từ {min} đến {max} ngày. Các lệnh do khóa đặt vẫn có thể làm mất ký quỹ.',
    },
    wallet: {
      q: 'Tôi có cần ví để xem không?',
      a: 'Không. Mọi thị trường, biểu đồ và sổ lệnh đều mở mà không cần ví, và Demo cho bạn {balance} với giá thật. Chỉ kết nối ví khi bạn muốn giao dịch thật.',
    },
    cost: {
      q: 'Chi phí là bao nhiêu?',
      a: 'Phí Hyperliquid cộng phí RXN: {standard} cho crypto và thị trường tiêu chuẩn, {growth} cho thị trường ở chế độ tăng trưởng, gồm phần lớn cổ phiếu, {algo} cho lệnh Post only của Chase hoặc Scale, {postOnly} cho lệnh Limit Post only bạn đặt. Khung đặt lệnh hiện tổng chi phí trước khi bạn ký.',
    },
    stocks: {
      q: 'Cổ phiếu ở đây có phải cổ phần thật không?',
      a: 'Không. Đây là hợp đồng vĩnh cửu bám theo giá: không có quyền sở hữu, cổ tức hay quyền biểu quyết.',
    },
    sunday: {
      q: 'Cổ phiếu giao dịch ngày Chủ nhật bằng cách nào?',
      a: 'Hợp đồng vĩnh cửu cổ phiếu trên các sàn xây trên Hyperliquid giao dịch suốt ngày đêm. Ngoài giờ giao dịch Mỹ, giá đến từ sổ lệnh riêng của các sàn này, nên biến động và spread có thể rộng hơn. Khung đặt lệnh cho bạn biết khi nào phiên Mỹ mở lại.',
    },
    guard: {
      q: 'Guard có chắc chắn giúp thoát lệnh không?',
      a: 'Không. Guard là lệnh dừng trên Hyperliquid, đặt ở {share} quãng đường từ giá vào lệnh đến giá thanh lý. Khi thị trường chạy nhanh, lệnh dừng có thể khớp ở giá tệ hơn.',
    },
    independent: {
      q: 'RXN có thuộc Hyperliquid không?',
      a: 'Không. RXN là terminal độc lập, xây trên API công khai của Hyperliquid. Lệnh được gửi đến Hyperliquid và tất toán tại đó.',
    },
  },
  final: {
    closed: 'Sàn Mỹ nghỉ.\nRXN vẫn mở.',
    open: 'Sàn Mỹ mở cửa.\nRXN luôn mở.',
  },
} satisfies Messages['landing'];

export default landing;
