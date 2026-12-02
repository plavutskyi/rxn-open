import type { Messages } from '../index.ts';

const common = {
  notFound: {
    title: 'Không tìm thấy trang | RXN',
    heading: 'Không tìm thấy trang',
    line: 'Địa chỉ này không có trên rxn.gg. Hãy thử một trong các trang dưới đây.',
    terminal: 'Mở terminal',
    markets: 'Thị trường',
    docs: 'Tài liệu',
    home: 'Trang chủ',
  },
  wallet: {
    declined: 'Bạn đã từ chối trong ví.',
    silent: 'Ví của bạn không phản hồi.',
  },
} satisfies Messages['common'];

export default common;
