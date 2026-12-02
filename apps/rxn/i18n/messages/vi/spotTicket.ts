import type { Messages } from '../index.ts';

/**
 * Từ ngữ spot trong phiếu lệnh: mua và bán cặp spot của một hợp đồng vĩnh cửu trên Hyperliquid (UBTC/USDC cạnh BTC) bằng cùng khóa RXN. Spot mua chính token: không đòn bẩy, không thanh lý — nói rõ, không hứa hẹn. Phí RXN chỉ áp dụng khi bán.
 */
const spotTicket = {
  market: { label: 'Vĩnh cửu hay spot', perp: 'Vĩnh cửu', spot: 'Spot' },
  head: { about: 'Về {pair}' },
  about: 'Spot: bạn mua chính {base}, trả đủ bằng {quote} trong ví spot. Không đòn bẩy, không thanh lý, không phí funding. Muốn bán, bạn cần có {base}. Hyperliquid lấy phí spot từ phần bạn nhận; phí RXN chỉ áp dụng khi bán.',
  side: { label: 'Mua hay bán', buy: 'Mua', sell: 'Bán' },
  unit: { label: 'Số tiền tính bằng', coins: '{base}', usd: 'USD' },
  amount: 'Số lượng',
  held: 'Trong spot: {coins} {base} · {usd} {quote}',
  reading: 'Đang đọc số dư spot của bạn…',
  lines: { pay: 'Bạn trả', get: 'Bạn nhận', hyperliquid: 'Phí Hyperliquid', hyperliquidUpTo: 'Phí Hyperliquid, tối đa', rxn: 'Phí RXN', rxnNone: 'không có khi mua', slippage: 'Trượt giá', total: 'Giá đầy đủ', feeAt: '{rate} · {usd}', inCoins: '{rate} · {usd} bằng {base}', worst: 'Khớp không tệ hơn {price}' },
  linesAbout: 'Lệnh này tốn bao nhiêu',
  linesAboutText: 'Hyperliquid lấy phí spot từ phần lệnh nhận được: {base} khi mua, {quote} khi bán. Phí RXN là {rate} trên lệnh bán có thể lấy thanh khoản, 0 với Post only và không có khi mua. Trượt giá là phần đi qua sổ lệnh trên màn hình so với giá giữa. Lệnh thị trường khớp ngay với giá không tệ hơn giá hiển thị, hoặc không khớp.',
  act: { buy: 'Mua {base}', sell: 'Bán {base}', buyFor: 'Mua {base} với {usd}', sellFor: 'Bán {usd} {base}' },
  simple: { cost: 'Phí và trượt giá tối đa {usd}', none: 'Bạn không có {base} để bán' },
  problem: { NO_AMOUNT: 'Nhập số tiền', NO_PRICE: 'Chưa có giá {pair}', NO_TOKEN: 'Bạn không có {base} để bán', NOT_ENOUGH_TOKEN: 'Bạn có ít {base} hơn lệnh bán này', NOT_ENOUGH: 'Không đủ {quote} trong spot cho lệnh mua này', BELOW_MINIMUM: 'Hyperliquid nhận lệnh từ $10 trở lên', POST_ONLY_CROSSES: 'Ở giá này, lệnh Post only sẽ lấy thanh khoản: lệnh sẽ bị hủy', DEPTH: 'Sổ lệnh hiện có ít hơn khối lượng này', NOT_ENABLED: 'Giao dịch spot chưa bật trong bản dựng này', NO_BOOK: 'Hiện không có sổ lệnh trực tiếp cho {pair}: không gửi gì', STALE: 'Sổ lệnh {pair} đã không cập nhật vài giây: không gửi gì' },
  move: { needed: 'Spot của bạn có ít {quote} hơn lệnh mua này. Hãy chuyển {usd} từ vĩnh cửu trước.', act: 'Chuyển {usd} sang spot', confirm: 'Xác nhận trong ví', after: 'Đã chuyển. Số dư sẽ cập nhật trong giây lát.' },
  done: { bought: 'Đã mua {size} {base} giá {price}', sold: 'Đã bán {size} {base} giá {price}', boughtSize: 'Đã mua {size} {base}', soldSize: 'Đã bán {size} {base}', resting: 'Lệnh của bạn đang chờ ở {price}', unmatched: 'Không có gì khớp: sổ lệnh không có lệnh đối ứng trong mức giá', silent: 'Hyperliquid chưa trả lời. Hãy xem số dư spot trước khi thử lại', expired: 'Hyperliquid từ chối vì đến muộn. Không có giao dịch nào', cancelled: 'Đã hủy lệnh' },
  orders: { title: 'Lệnh spot đang mở', cancel: 'Hủy', cancelLabel: 'Hủy lệnh: {side} {size} giá {price}', side: { buy: 'Mua', sell: 'Bán' } },
  confirm: { title: '{act}?', send: 'Gửi' },
  // rxn.gg/spot: the spot's own page — a pair, its book, and the ticket.
  page: {
    title: 'Spot',
    sub: 'Mua và nắm giữ token trên Hyperliquid. Không đòn bẩy, không thanh lý.',
    metaTitle: 'Spot: mua bán token trên Hyperliquid | RXN',
    metaDescription: 'Mua bán token trên thị trường spot của Hyperliquid ngay từ ví của bạn. Không đòn bẩy, không thanh lý, thấy rõ phí trước khi bấm.',
    pairs: 'Cặp giao dịch',
    noLeverage: 'Không đòn bẩy',
    available: 'Khả dụng {amount}',
    shares: 'Tỷ lệ số bạn đang nắm giữ',
    unit: 'Số tiền tính bằng {unit}. Đổi',
    youGet: 'Bạn nhận',
    fee: 'Phí',
    details: 'Chi tiết',
    hide: 'Ẩn',
    go: '{side, select, buy {Mua} other {Bán}} {base} · {amount}',
    reading: 'Đang đọc các cặp spot của Hyperliquid…',
    none: 'Hiện chưa có cặp spot nào để hiển thị. Hãy thử lại sau một phút.',
    perp: 'Giao dịch {coin} với đòn bẩy →',
  },
} satisfies Messages['spotTicket'];

export default spotTicket;
