import type { Messages } from '../index.ts';

/** Nơi không mua được dự đoán, như `predictCountries.ts` tiếng Anh. */
const predictCountries = {
  ticket: 'Không khả dụng ở một số quốc gia',
  head: {
    venue: 'Sàn',
    where: 'Không khả dụng tại',
    source: 'Nguồn',
  },
  rows: {
    rxn: 'Mọi dự đoán trên RXN',
    hyperliquid: 'Hyperliquid (perps, spot, HIP-3, thị trường kết quả HIP-4)',
    agg: 'AGG và mọi sàn bên dưới',
  },
  places: {
    usTerritories: 'các vùng lãnh thổ của Mỹ',
    ontario: 'tỉnh bang Ontario (Canada)',
    crimea: 'bán đảo Krym',
    donetsk: 'vùng Donetsk',
    luhansk: 'vùng Luhansk',
    occupied: 'các vùng của Ukraine bị Nga chiếm đóng',
    russiaBelarus: 'Nga và Belarus (trong phạm vi áp dụng trừng phạt)',
    sanctioned: 'bất kỳ ai bị trừng phạt',
    exportControls: 'nơi chịu trừng phạt hoặc kiểm soát xuất khẩu',
  },
  placeNote: '{places}: {note}',
  factJoin: '. ',
  notes: {
    uaRegulator: 'truy cập bị hạn chế theo quyết định ngày {date} của cơ quan quản lý viễn thông điện tử quốc gia (NKEK)',
    hlCitizens: 'Cả công dân của những nơi chịu trừng phạt hoặc kiểm soát xuất khẩu, dù sống ở đâu',
    hip4More: 'Thị trường kết quả (HIP-4) cũng có thể bị đóng ở những nơi khác do Hyperliquid chỉ định',
    venueList: 'Các nơi trong danh sách riêng của {venue}',
    venueTerms: 'Các nơi trong điều khoản riêng của {venue}',
    eachTerms: 'Các nơi trong điều khoản riêng của từng sàn',
  },
  source: {
    rxn: 'Khu vực pháp lý bị hạn chế',
    sanctioned: 'Khu vực pháp lý bị trừng phạt',
    terms: 'Điều khoản {venue}',
    list: 'Danh sách {venue}',
    site: 'Trang {venue}',
    decision: {
      nkek: 'Quyết định số {number} của NKEK ngày {date}',
    },
    others: 'Điều khoản của từng sàn',
    checked: 'Đã đối chiếu {date}',
  },
  prevail: 'Điều khoản hiện hành của từng sàn được ưu tiên hơn bảng này.',
  yours: 'Chỉ bạn chịu trách nhiệm kiểm tra dự đoán có được phép ở nơi bạn đang ở hay không.',
} satisfies Messages['predictCountries'];

export default predictCountries;
