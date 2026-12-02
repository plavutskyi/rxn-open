import type { Messages } from '../index.ts';

/** The legal pages' own words. The documents themselves: lib/legal/text/. */
const legal = {
  eyebrow: 'Pháp lý',
  titles: { legal: 'Pháp lý', terms: 'Điều khoản sử dụng', privacy: 'Chính sách quyền riêng tư', risk: 'Công bố rủi ro', cookies: 'Chính sách cookie', restricted: 'Khu vực pháp lý bị hạn chế', disclaimer: 'Miễn trừ trách nhiệm', contact: 'Liên hệ' },
  desc: {
    legal: 'Điều khoản của rxn.gg, cách nó xử lý dữ liệu của bạn, rủi ro khi giao dịch qua nó và cách liên hệ đội ngũ.',
    terms: 'Điều khoản sử dụng rxn.gg, một giao diện phi lưu ký cho Hyperliquid và các sàn khác. Tiền của bạn luôn ở trong tài khoản của bạn.',
    privacy: 'rxn.gg thu thập gì và không thu thập gì: không có phân tích bên thứ ba, đếm lượt truy cập không dùng cookie, địa chỉ ví công khai.',
    risk: 'Rủi ro của hợp đồng vĩnh cửu, đòn bẩy, thanh lý, funding, thị trường HIP-3, dự đoán, cầu nối, agent và hợp đồng thông minh.',
    cookies: 'Một vài cookie và bộ nhớ trình duyệt mà rxn.gg dùng, mục đích của từng loại và cách xóa chúng.',
    restricted: 'Những nơi không được dùng rxn.gg: khu vực bị trừng phạt và các khu vực pháp lý bị Hyperliquid và các sàn khác hạn chế.',
    disclaimer: 'Không nội dung nào trên rxn.gg là lời khuyên tài chính, đầu tư, pháp lý hay thuế. Hãy đọc trước khi dựa vào bất cứ điều gì.',
    contact: 'Liên hệ đội ngũ RXN: email, Telegram và X — hỗ trợ, đối tác, báo chí, bảo mật và yêu cầu về quyền riêng tư.',
  },
  hubLead: 'Điều khoản của rxn.gg, cách nó xử lý dữ liệu của bạn, rủi ro của những gì nó cho phép bạn làm và cách liên hệ chúng tôi.',
  contents: 'Mục lục',
  points: 'Điểm chính',
  updated: 'Cập nhật lần cuối {date}',
  translated: 'Bản dịch để tiện theo dõi. Bản tiếng Anh là bản có hiệu lực: <en>đọc bằng tiếng Anh</en>.',
  englishOnly: 'Tài liệu này bằng tiếng Anh, là bản có hiệu lực. <en>Mở trang tiếng Anh</en>.',
  others: 'Tài liệu khác',
  email: 'E-mail',
} satisfies Messages['legal'];

export default legal;
