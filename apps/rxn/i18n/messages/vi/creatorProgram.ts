import type { Messages } from '../index.ts';

/** rxn.gg/creators: chương trình nhà sáng tạo — trả theo trader, không theo bài đăng; đăng ký trong trang quản lý đối tác. «Paid Partnership» là tên nhãn của chính X, giữ nguyên. */
const creatorProgram = {
  kicker: 'Chương trình nhà sáng tạo',
  title: 'Trả theo trader, không theo bài đăng',
  description: 'Chương trình nhà sáng tạo của RXN: tự làm video và bài đăng về giao dịch, và nhận tiền cho mỗi trader tham gia qua link của bạn và giao dịch trong 2 ngày khác nhau. Không bao giờ trả cho bài đăng, lượt xem hay lượt thích.',
  lead: 'Tự làm video, livestream và bài đăng về giao dịch. RXN trả cho mỗi trader tham gia qua link của bạn và giao dịch trong 2 ngày khác nhau.',
  apply: 'Đăng ký trong trang quản lý đối tác',
  applyLine: 'Mở “Giới thiệu”, đăng nhập bằng ví của liên kết đối tác và mở “Chương trình nhà sáng tạo”.',
  who: {
    title: 'Ai có thể là nhà sáng tạo',
    own: 'Bạn tự làm video, livestream, bài đăng hoặc bản tin về giao dịch, ít nhất mỗi tháng một lần.',
    age: 'Bạn từ 18 tuổi trở lên và sống ở nơi RXN được cung cấp.',
    honest: 'Bạn thể hiện giao dịch trung thực đến đâu quan trọng hơn số người theo dõi: lỗ cũng rõ ràng như lãi.',
  },
  get: {
    title: 'Bạn nhận được gì',
    perTrader: 'Cho mỗi trader tham gia qua link của bạn và giao dịch trong 2 ngày khác nhau: {amount} bằng USDC.',
    perTraderSoon: 'Cho mỗi trader tham gia qua link của bạn và giao dịch trong 2 ngày khác nhau: một khoản cố định bằng USDC, ghi trong thỏa thuận của bạn.',
    share: 'Link của bạn vẫn là liên kết đối tác: phần chia đối tác từ phí RXN của các trader của bạn, {share} trong {months} tháng, như mọi đối tác.',
    never: 'Không bao giờ trả cho bài đăng, lượt xem hay lượt thích. Trả bằng USDC từ phí của RXN, thủ công, mỗi tháng một lần, sau khi kiểm tra.',
  },
  steps: {
    title: 'Cách hoạt động',
    link: 'Lấy liên kết đối tác',
    linkLine: 'Trên trang “Giới thiệu”, bằng ví của bạn.',
    apply: 'Đăng ký trong trang quản lý',
    applyLine: 'Kênh chính, quốc gia của bạn và cách liên hệ, được ký bằng ví. Không giao dịch.',
    agree: 'Ký thỏa thuận',
    agreeLine: 'RXN trả lời trong trang quản lý của bạn. Khi được chấp nhận, trang quản lý đếm các trader được tính.',
  },
  rules: {
    title: 'Quy định cho nhà sáng tạo',
    label: 'Trên X, mọi bài đăng có link của bạn đều gắn nhãn Paid Partnership của chính X.',
    euAu: 'Trên X, chương trình không mở cho nhà sáng tạo ở Liên minh châu Âu hoặc Úc. Các kênh khác thì có.',
    own: 'TikTok và YouTube Shorts: chỉ video của chính bạn, không bao giờ dùng clip của người khác.',
    honest: 'Không hứa lợi nhuận, không “đảm bảo”, không “không rủi ro”. Thể hiện khoản lỗ rõ ràng như khoản lãi.',
    fake: 'Không mua người theo dõi, lượt xem hay tương tác, và không tự tổ chức giveaway nhân danh RXN.',
    self: 'Giao dịch của chính bạn, qua link của bạn hay từ ví của bạn, không bao giờ được tính.',
  },
  closed: {
    title: 'Nơi không áp dụng',
    line: 'Chương trình không mở cho nhà sáng tạo sống ở, hoặc là cư dân của:',
    ukraine: 'các vùng của Ukraine bị Nga chiếm đóng',
    law: 'Danh sách theo trang',
    link: 'Khu vực pháp lý bị hạn chế',
  },
  fine: 'RXN có thể chấm dứt thỏa thuận khi quy định bị vi phạm. Quy định của chương trình đối tác áp dụng cho link của bạn như với mọi đối tác.',
} satisfies Messages['creatorProgram'];

export default creatorProgram;
