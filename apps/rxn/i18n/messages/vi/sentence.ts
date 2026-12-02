/** Words of «one sentence → a bot» in Vietnamese, from `../en/sentence.ts`: the same keys, the same placeholders. */
const sentence = {
  /** rxn.gg/autopilot's line under its title where this is the page's only part. */
  pageSub: 'Nói bằng một câu. RXN tạo bot, kiểm thử trên 30 ngày qua và chạy nó trong Demo, không dùng tiền.',
  title: 'Hãy nói bot của bạn nên làm gì',
  placeholder: 'Mua $50 BTC mỗi ngày cho đến khi giá giảm 10%',
  build: 'Tạo bot',
  reading: 'Đang đọc…',
  /** Three sentences to tap; the grid's two prices come from the price now. */
  examples: 'Thử',
  example: {
    dca: 'Mua $50 BTC mỗi ngày cho đến khi giá giảm 10%',
    trend: 'Theo xu hướng trên SOL, rủi ro $5 mỗi giao dịch',
    grid: 'Chạy grid trên ETH từ {lower} đến {upper}',
  },
  note: 'Câu của bạn do một mô hình AI của Anthropic đọc. Mô hình chỉ nhận câu đó, không nhận ví của bạn. RXN không lưu câu này. Bộ máy của RXN kiểm tra từng con số, và không có gì bắt đầu cho đến khi bạn bấm nút.',
  /** Under the note: the way to the Privacy Policy's row on who reads the sentence. */
  privacy: 'Câu của bạn được xử lý thế nào',
  /** The card. */
  understood: 'Đây là điều tôi hiểu',
  bot: '{template, select, dca {DCA trên {coin}} trend {Xu hướng trên {coin}} other {Grid trên {coin}}}',
  about: '{template, select, dca {Mua một số tiền cố định theo lịch và bán hết ở giá stop.} trend {Mở một giao dịch khi giá phá vỡ và đóng nó ở mức stop.} other {Mua thấp, bán cao trên các đường lưới giữa hai mức giá.}}',
  rows: {
    buys: 'Mua',
    buysValue: '{amount} {coin} {every, select, 1 {mỗi giờ} 4 {mỗi 4 giờ} 8 {mỗi 8 giờ} 24 {mỗi ngày} other {mỗi tuần}}, {buys, plural, other {# lần}}: tổng cộng {budget}',
    stop: 'Dừng tại',
    stopValue: '{price}. Bot bán hết tại đó.',
    cap: 'Không mua trên',
    trades: 'Giao dịch',
    tradesValue: '{sides, select, long {Chỉ Long} short {Chỉ Short} other {Long và Short}}, nến {frame}, {signal, select, cross {khi hai đường trung bình giao cắt} other {khi giá phá vỡ 20 nến gần nhất}}',
    perTrade: 'Rủi ro mỗi giao dịch',
    leverage: 'Đòn bẩy',
    leverageValue: '{leverage}×, Isolated',
    range: 'Khoảng giá',
    rangeValue: '{lower} đến {upper}, {lines} đường lưới',
    order: 'Mỗi lệnh',
    orderValue: '{amount}. {side, select, short {Bán trước.} other {Mua trước.}}',
    gridStop: 'Dừng tại',
    gridStopValue: '{price}. Bot đóng hết tại đó.',
    loss: 'Lỗ tối đa',
    lossValue: '{loss}. Có thể nhiều hơn khi giá nhảy hoặc khi gián đoạn.',
  },
  assumed: 'Bạn chưa nói {fields}. {count, plural, other {Mẫu đã tự đặt phần đó.}}',
  field: {
    amount: 'số tiền',
    every: 'bao lâu mua một lần',
    buys: 'số lần mua',
    cap: 'giá trần',
    stop: 'giá stop',
    maxLoss: 'giới hạn lỗ',
    range: 'khoảng giá',
    lines: 'số đường lưới',
    leverage: 'đòn bẩy',
    side: 'chiều',
    perTrade: 'rủi ro mỗi giao dịch',
    frame: 'khung nến',
    signal: 'tín hiệu',
  },
  /** A number the person wrote in words was not taken. */
  digits: 'Hãy viết số bằng chữ số: “$30”, không phải “ba mươi đô”.',
  test: {
    reading: 'Đang kiểm thử trên 30 ngày qua…',
    line: '{days} ngày qua: {net} sau {fees} phí. Mức sụt sâu nhất: {drawdown}.',
    badge: 'Mô phỏng, không phải kết quả thực',
    limit: 'Bot sẽ chạm giới hạn lỗ vào {date} và dừng tại đó.',
    anchored: 'Bài kiểm thử đặt các mức giá cách giá của 30 ngày trước đúng bằng khoảng cách của chúng với giá hiện tại.',
    idle: 'Không có giao dịch nào trong 30 ngày này.',
    failed: 'Không đọc được bài kiểm thử trên lịch sử.',
    again: 'Kiểm thử lại',
  },
  startDemo: 'Bắt đầu trong Demo',
  demoNote: 'Demo giao dịch trên giấy với giá thật. Không dùng tiền.',
  change: 'Thay đổi',
  goLive: 'Chạy thật: năm bước và chữ ký của bạn',
  /** One question back to the person. */
  ask: '{ask, select, MARKET {Thị trường nào? Hãy nêu một, như BTC hoặc ETH.} TEMPLATE {Bot nên làm gì: mua theo lịch, theo xu hướng, hay chạy grid giữa hai mức giá?} other {Tôi chưa hiểu. Hãy nói giao dịch gì, trên thị trường nào và bao nhiêu tiền.}}',
  error: '{code, select, limit {Quá nhiều lần thử. Hãy thử lại sau {minutes, plural, other {# phút}}.} unavailable {Hiện chưa thể đọc câu. Hãy thử lại sau.} markets {Không đọc được các thị trường của Hyperliquid. Hãy thử lại sau giây lát.} other {Không thành công. Hãy thử lại.}}',
  /** The engine's refusals, one a line. */
  refused: 'RXN không thể tạo bot này',
  refusal:
    '{code, select, MARKET_UNKNOWN {{market} không phải thị trường trên Hyperliquid mà bot có thể giao dịch.} MARKET_DEX {{market} không phải hợp đồng vĩnh cửu riêng của Hyperliquid. Các bot này chỉ giao dịch những hợp đồng đó.} MARKET_THIN {{market} quá mỏng cho một bot: quá ít giao dịch và hợp đồng mở.} NO_PRICE {Không đọc được giá của {market}. Hãy thử lại sau giây lát.} LEVERAGE {{asked}× vượt quá giới hạn. {bot, select, dca {Bot DCA chạy ở {max}×.} trend {Bot Xu hướng chạy tối đa {max}× trên thị trường này.} other {Grid chạy tối đa {max}× trên thị trường này.}}} BELOW_MINIMUM {{asked} thấp hơn mức tối thiểu {min} mỗi lệnh của Hyperliquid.} BUYS {Bot DCA mua từ 1 đến {max} lần.} TOTAL {{total} không đủ cho một lần mua {amount}.} HORIZON {Đó là {asked} ngày mua. Một bot chạy tối đa {days} ngày.} CAP {Giá trần phải là một mức giá lớn hơn 0.} STOP_LINE {Giá stop ({stop}) phải thấp hơn giá hiện tại ({price}) và thấp hơn giá trần.} STOP_DROP {Giảm {asked}% không phải là stop. Mức này phải dưới 100%.} PER_TRADE {Rủi ro mỗi giao dịch ({risk}) vượt giới hạn lỗ ({limit}).} LOSS_SMALL {Giới hạn lỗ {limit} quá nhỏ để đặt một lệnh. Hãy dùng ít nhất {min}.} RANGE {Grid cần hai mức giá: đáy và đỉnh của khoảng giá.} OUTSIDE {Giá hiện tại ({price}) nằm ngoài khoảng {lower} đến {upper}. Grid bắt đầu khi giá nằm trong khoảng của nó.} LINES {Grid có từ {min} đến {max} đường lưới. Bạn đã yêu cầu {asked}.} TOO_DENSE {Các đường lưới này gần nhau hơn bước giá của thị trường. Hãy dùng ít đường lưới hơn hoặc khoảng giá rộng hơn.} FEES {Mỗi bước sẽ lãi ít hơn phí của nó. Hãy dùng ít đường lưới hơn hoặc khoảng giá rộng hơn.} WORST_CASE {Trường hợp xấu nhất là {worst}, vượt giới hạn lỗ {limit} của bạn. Hãy nâng giới hạn hoặc thu nhỏ bot.} HOLDS {Bot sẽ nắm giữ {holds}. Một bot giữ tối đa 20 lần giới hạn lỗ của nó, nên {limit} là quá thấp. Hãy dùng ít nhất {need}.} ACCOUNT {Bot có thể lỗ {limit}, nhiều hơn số tiền trong tài khoản ({account}).} MARKET_TAKEN {Đã có một bot khác chạy trên {market}. Mỗi thị trường một bot.} other {Bộ máy đã từ chối ({code}).}}',
  /** In the terminal, when «Start in Demo» could not start it there. */
  demoRefused:
    '{code, select, NOT_FLAT {Demo đang có vị thế hoặc lệnh trên {coin}. Hãy đóng nó, rồi bắt đầu bot trong Algo.} RUNNING {Đã có một bot chạy trên {coin} trong Demo. Hãy dừng nó trước.} ELSEWHERE {Demo đang mở ở một tab khác. Hãy bắt đầu bot ở đó.} LOST {Một phần của bot chưa đến nơi: {fields}. Chưa có gì bắt đầu. Hãy thiết lập nó trong Algo.} LATE {Bot đã chờ quá lâu nên chưa bắt đầu. Hãy tạo lại hoặc thiết lập nó trong Algo.} TIMEOUT {Demo chưa mở {coin} kịp lúc. Hãy bắt đầu bot trong Algo.} other {Bot chưa bắt đầu trong Demo. Hãy thiết lập nó trong Algo.}}',
};

export default sentence;
