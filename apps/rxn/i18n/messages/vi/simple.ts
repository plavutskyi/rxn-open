import type { Messages } from '../index.ts';

/** The simple ticket's words — the source is English, `../en/simple.ts`. */
const simple = {
  view: {
    label: 'Lệnh',
    simple: 'Đơn giản',
    pro: 'Nâng cao',
  },
  terms: '1× · ký quỹ riêng',
  guard: '{on, select, yes {Guard bật} other {Guard tắt}}',
  noLiquidation: 'không thanh lý',
  guardTurnOn: 'Bật',
  amount: 'Số tiền',
  free: 'Còn trống {usd}',
  act: '{way, select, buy {Mua {coin}} sell {Bán {coin}} long {Long {coin}} close {Đóng {coin}} other {Short {coin}}}',
  actFor: '{way, select, buy {Mua {coin} với {usd}} sell {Bán {coin} với {usd}} long {Long {coin} · {usd}} other {Short {coin} · {usd}}}',
  close: 'Đóng {coin} · {usd}',
  lines: {
    lose: 'Lỗ tối đa ≈ {usd}',
    loseAbout: 'Với 1× và ký quỹ riêng, bạn mất nhiều nhất là số tiền đã bỏ vào: {usd} cùng phí mở lệnh.',
    noLiquidation: 'Lệnh {way, select, buy {mua} sell {bán} long {Long} other {Short}} ở 1× không có giá thanh lý, nên không có stop tự động nào được đặt.',
    guardAbout: 'Với lệnh {way, select, buy {mua} sell {bán} long {Long} other {Short}}, Guard đóng vị thế trước khi bị thanh lý, nhưng giá nhảy vọt — lúc mở cửa, khi có tin — có thể khớp vượt qua nó.',
    pay: 'Bạn trả ≈ {usd}',
    payAbout: 'Để mở ngay bây giờ, trên sổ lệnh trực tiếp: phí Hyperliquid, phí RXN và phần độ sâu sổ lệnh cộng thêm cho khối lượng này. Đóng lệnh tốn khoảng như vậy; giữ lệnh tốn phí funding.',
    counting: 'Đang tính trên sổ lệnh trực tiếp…',
    open: 'Sàn mở cửa đến {time}',
    closed: 'Sàn đóng cửa đến {time}: giá đi theo sổ lệnh, chênh lệch rộng hơn',
    hoursAbout: 'Hyperliquid giao dịch {coin} suốt ngày đêm. Khi sàn Mỹ của nó đóng cửa, giá chỉ đi theo sổ lệnh Hyperliquid: chênh lệch rộng hơn và lúc mở cửa giá có thể nhảy qua mức stop.',
  },
  held: 'Bạn đang giữ {coin} với {leverage}× {mode, select, cross {ký quỹ chéo} other {ký quỹ riêng}}: vị thế này giao dịch ở chế độ Nâng cao.',
  passport: {
    about: 'Về {coin}',
    what: 'Đây là gì',
    future: '{stock, select, yes {Hợp đồng vĩnh cửu, không phải cổ phiếu: không sở hữu, không cổ tức} other {Hợp đồng vĩnh cửu: bạn không nắm giữ chính đồng coin}}',
    listed: 'Niêm yết bởi',
    price: 'Nguồn giá',
    oracleDeployer: 'Oracle của bên triển khai',
    oracleHyperliquid: 'Oracle của Hyperliquid: trung vị của các sàn lớn',
    growth: 'Chế độ tăng trưởng',
    growthYes: 'Bật: phí thấp hơn trên thị trường này',
    holding: 'Một ngày giữ {usd}',
    holdingPays: '{stock, select, yes {lệnh mua trả ≈ {fee}, lệnh bán nhận khoản đó} other {long trả ≈ {fee}, short nhận khoản đó}}',
    holdingGets: '{stock, select, yes {lệnh mua nhận ≈ {fee}, lệnh bán trả khoản đó} other {long nhận ≈ {fee}, short trả khoản đó}}',
  },
} satisfies Messages['simple'];

export default simple;
