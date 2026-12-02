/** Where a bot runs now in Vietnamese, from `../en/botsWhere.ts`: the same keys, the same placeholders. */
const botsWhere = {
  app: 'Chạy trong ứng dụng RXN trên máy tính này, cả khi đã đóng cửa sổ, miễn là RXN vẫn ở một trang giao dịch.',
  tab: 'Chạy khi thẻ này còn mở.',
  window: 'Chạy khi cửa sổ này còn mở.',
  elsewhere: 'Đang chạy ở một thẻ hoặc cửa sổ khác.',
  trayOpen: 'Mở RXN',
  trayStopAll: 'Dừng mọi bot',
  trayQuit: 'Thoát RXN',
  trayRunning: 'RXN · {n, plural, other {# bot đang chạy}}',
  awayTitle: 'Bot của bạn vẫn đang chạy',
  awayBody: 'RXN chạy bot khi máy tính còn bật. Mở hoặc thoát RXN từ biểu tượng cạnh đồng hồ.',
  stopAllNote: 'Dừng mọi bot ngay — các lượt chạy của autopilot, bản sao, grid và chase — và hủy lệnh của chúng trên Hyperliquid, cùng các TWAP bạn đã bắt đầu trong RXN ở trình duyệt hay ứng dụng này. TWAP bắt đầu ở nơi khác vẫn tiếp tục chạy. Lệnh dừng của các vị thế đang mở vẫn giữ đến khi bạn đóng chúng.',
  stopAllNoteShadow: 'Dừng mọi bot thật ngay — các lượt chạy của autopilot, bản sao, grid và chase — và hủy lệnh của chúng trên Hyperliquid, cùng các TWAP bạn đã bắt đầu trong RXN ở trình duyệt hay ứng dụng này. TWAP bắt đầu ở nơi khác vẫn tiếp tục chạy. Lệnh dừng của các vị thế đang mở vẫn giữ đến khi bạn đóng chúng. Bot ở chế độ bóng vẫn chạy: hãy dừng từng bot trên thẻ của nó.',
  stopAllLine: 'Dừng mọi bot và hủy lệnh của chúng. Stop của các vị thế đang mở vẫn giữ nguyên.',
  stopAllLineShadow: 'Dừng mọi bot thật và hủy lệnh của chúng. Bot ở chế độ bóng vẫn chạy.',
  details: 'Chi tiết',
  leftGrid: 'grid {coin}',
  leftChase: 'chase {coin}',
  leftTwaps: '{n, plural, other {# TWAP}} bắt đầu trong RXN',
  leftTwapsUnread: 'các TWAP bắt đầu trong RXN (Hyperliquid không liệt kê chúng)',
  stopLeft: 'Chưa dừng: {what}. Có thể vẫn đang chạy — bấm Dừng tất cả lần nữa, hoặc dừng chúng trong terminal.',
};

export default botsWhere;
