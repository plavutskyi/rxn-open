import type { Messages } from '../index.ts';

/**
 * Từ ngữ của sàn tốt nhất: trên tab Thị trường của phiếu lệnh, với thị trường có trên nhiều sàn, một dòng cho biết
 * vào lệnh theo giá thị trường với khối lượng này rẻ nhất ở đâu tính trọn gói, kèm funding bên dưới, phần so sánh chỉ một
 * chạm. Chỉ so sánh lúc vào lệnh. Đây là so sánh, không phải lời khuyên hay lời hứa.
 */
const venue = {
  line: {
    cheaper: 'Vào lệnh trên {venue} rẻ hơn {bps}',
    here: 'Vào lệnh ở đây rẻ nhất cho khối lượng này',
    hereOf: 'Vào lệnh ở đây rẻ nhất: đã so sánh {n}/{m} sàn',
    thinHere: 'Sổ lệnh ở đây quá mỏng; {venue} đáp ứng được khối lượng này',
    thinAll: 'Sổ lệnh quá mỏng trên mọi sàn cho khối lượng này',
    reading: 'Đang so sánh các sàn…',
    noRate: 'Chưa đọc được phí ở đây: không có so sánh',
    alone: 'Không có sàn khác cùng điều kiện',
    staleAll: 'Sổ lệnh của các sàn khác không cập nhật: không có gì để so sánh',
    funding: 'Funding hiện tại: {there} ở đó, {here} ở đây',
    fundingHere: 'Funding hiện tại: {here}',
  },
  why: {
    price: 'giá tốt hơn',
    book: 'sổ lệnh sâu hơn',
    fees: 'phí thấp hơn',
    growth: 'chế độ tăng trưởng',
  },
  fund: {
    pays: 'bạn trả {bps}/giờ',
    gets: 'bạn nhận {bps}/giờ',
    zero: 'không',
    unknown: 'chưa đọc được',
  },
  compare: 'So sánh',
  hide: 'Ẩn',
  region: 'Các sàn được so sánh cho khối lượng này',
  head: 'Cho {usd} theo giá thị trường bây giờ, so với giá tham chiếu',
  headSize: 'Cho khối lượng của bạn',
  about: 'Cách so sánh các sàn',
  aboutText: 'Mỗi sàn được tính cho cùng số đô la, vào lệnh theo giá thị trường lúc này, từ một mức giá chung: giá oracle của sàn mà phiếu lệnh của bạn đang mở. Giá trọn gói gồm chênh lệch giá và độ sâu sổ lệnh (trượt giá so với giá giữa của sàn), phí Hyperliquid ở đó — gồm phần của sàn HIP-3 và chế độ tăng trưởng — và phí RXN, cộng với khoảng cách giữa giá của sàn và giá oracle đó. Giá lệch hơn {apart} là hợp đồng khác, còn sàn giữ ký quỹ bằng token khác sẽ khiến token của bạn nằm không: cả hai đều không được gọi là rẻ hơn. Cách khớp bạn chọn chỉ hiển thị để tham khảo; phần so sánh dùng lệnh thị trường. Funding là mức của giờ này trên mỗi sàn và thay đổi mỗi giờ. Độ sâu là lượng chờ ở phía lệnh của bạn khớp vào, trong phạm vi {slip} so với giá giữa. Đây là so sánh, không phải lời khuyên: sổ lệnh, phí và funding luôn thay đổi. RXN không bao giờ chuyển lệnh của bạn: chuyển sàn là đổi thị trường, và bạn xem lại lệnh như thường lệ.',
  aboutSign: 'Mỗi con số là chi phí vào lệnh so với giá tham chiếu: dưới 0 nghĩa là giá của sàn tốt hơn mức tham chiếu nhiều hơn chi phí của nó. Phí vẫn phải trả, và dòng bên dưới cho biết bao nhiêu.',
  tag: {
    here: 'Ở đây',
    cheapest: 'Rẻ nhất',
    margin: 'Ký quỹ bằng {token}',
    marginUnknown: 'Chưa đọc được token ký quỹ',
    apart: 'Hợp đồng khác · lệch {pct}',
  },
  anotherToken: 'token khác',
  fees: 'Phí {price}',
  slip: 'Chênh lệch giá và độ sâu {bps} · {gap}',
  slipOnly: 'Chênh lệch giá và độ sâu {bps}',
  thin: 'Sổ lệnh quá mỏng',
  reading: 'Đang đọc sổ lệnh…',
  stale: 'Sổ lệnh không cập nhật',
  noRate: 'Chưa đọc được phí',
  gap: {
    same: 'giá bằng mức tham chiếu',
    dearer: 'giá đắt hơn {bps}',
    better: 'giá tốt hơn {bps}',
  },
  wayRef: '{way}, để tham khảo: {price}',
  funding: {
    pays: 'Funding hiện tại: bạn trả {bps} · {usd} mỗi giờ',
    gets: 'Funding hiện tại: bạn nhận {bps} · {usd} mỗi giờ',
    zero: 'Funding hiện tại: không',
    unknown: 'Chưa đọc được funding',
  },
  depth: {
    usd: 'Độ sâu {usd}',
    none: 'Độ sâu —',
  },
  switch: 'Chuyển',
  switchTo: 'Giao dịch trên {venue}',
} satisfies Messages['venue'];

export default venue;
