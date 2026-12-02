import type { Messages } from '../index.ts';

/** Chế độ tài khoản trên Hyperliquid, nói dễ hiểu: một thẻ trên rxn.gg/portfolio và một dòng dưới phiếu lệnh. Chỉ dữ kiện từ tài liệu Hyperliquid: không khuyên chuyển, không đánh giá chế độ nào tốt hơn. */
const mode = {
  title: 'Chế độ tài khoản',
  name: {
    standard: 'Tiêu chuẩn',
    unified: 'Tài khoản hợp nhất',
    portfolio: 'Ký quỹ danh mục',
  },
  means: {
    standard: 'Mỗi sàn hợp đồng vĩnh cửu có số dư riêng, tách khỏi spot: một vị thế chỉ lấy ký quỹ từ số dư của sàn đó.',
    unified: 'Mỗi token một số dư, nằm ở spot: USDC trong đó là ký quỹ cho hợp đồng vĩnh cửu của Hyperliquid và mọi sàn thanh toán bằng USDC.',
    portfolio: 'Spot và hợp đồng vĩnh cửu được tính ký quỹ như một danh mục: các token như HYPE và BTC cũng được tính vào ký quỹ theo một phần giá trị.',
    other: 'Hyperliquid gọi chế độ này là “{name}”. RXN tính ký quỹ của nó như tài khoản tiêu chuẩn, theo từng sàn.',
  },
  fact: {
    venues: 'HIP-3 và dự đoán',
    venuesApart: 'Mỗi sàn HIP-3 có số dư riêng; dự đoán được mua từ spot.',
    venuesShared: 'Các sàn và dự đoán bằng USDC dùng chung một số dư USDC; sàn bằng token khác dùng token đó.',
    liquidation: 'Thanh lý',
    byVenue: 'Các vị thế ký quỹ chéo trên một sàn dùng chung số dư của sàn và bị thanh lý cùng nhau; vị thế cô lập dựa trên ký quỹ riêng của nó.',
    byAccount: 'Từng phần, khi tỷ lệ ký quỹ vượt {ratio}',
    actions: 'Thao tác mỗi ngày',
    upTo: 'Tối đa {n}',
    noCap: 'Không có trần mỗi ngày',
    limits: 'Giới hạn',
    capped: 'Khi chạm các mức trần của Hyperliquid, tài khoản quay về tính ký quỹ không dùng ký quỹ danh mục.',
  },
  others: 'Các chế độ khác nhau thế nào',
  this: 'tài khoản này',
  change: {
    money: {
      venue: 'Mỗi sàn hợp đồng vĩnh cửu có số dư riêng, tách khỏi spot.',
      token: 'Mỗi token một số dư ở spot, cho mọi sàn dùng token đó.',
      portfolio: 'Spot và hợp đồng vĩnh cửu được tính ký quỹ như một danh mục.',
    },
    collateral: {
      none: 'Chỉ token riêng của sàn được tính vào ký quỹ của sàn đó.',
      some: 'Các token như HYPE và BTC được tính vào ký quỹ theo một phần giá trị.',
    },
    liquidation: {
      venue: 'Các vị thế ký quỹ chéo trên một sàn dùng chung số dư của sàn và bị thanh lý cùng nhau; vị thế cô lập dựa trên ký quỹ riêng của nó.',
      account: 'Khi tỷ lệ ký quỹ vượt {ratio}, tài khoản có thể bị thanh lý từng phần.',
    },
    actions: {
      none: 'Không có trần thao tác mỗi ngày.',
      limit: 'Tối đa {n} thao tác mỗi ngày.',
    },
  },
  set: 'Đây là cài đặt của tài khoản trên Hyperliquid, ở đây chỉ hiển thị. Khóa RXN không bao giờ thay đổi nó.',
  docs: 'Tài liệu Hyperliquid',
  about: 'Chế độ này nghĩa là gì',
  more: 'Chế độ của bạn trong Danh mục',
} satisfies Messages['mode'];

export default mode;
