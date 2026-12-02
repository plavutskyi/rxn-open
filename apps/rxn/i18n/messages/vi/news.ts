/**
 * Words of rxn.gg/news: the list, the sections, an article's frame, the author, how the desk works and its
 * method, written whole by the server (lib/news/pages.ts). An article's own words are its file's (content/news), and
 * its translations' (content/news/<lang>/). The titles and descriptions for search are `meta`; English's are the same
 * as `lib/site.ts` PAGES (a test keeps them so).
 */
const news = {
  skip: 'Bỏ qua đến nội dung',
  blog: 'Blog',
  sub: 'Bài học, thị trường và những gì chúng tôi xây dựng. Mọi số liệu đều được đọc từ dữ liệu.',
  howWeWork: 'Cách chúng tôi làm việc',
  methodology: 'Phương pháp',
  rss: 'Kênh RSS',
  sections: 'Chuyên mục',
  all: 'Tất cả',
  empty: {
    title: 'Những bài viết đầu tiên sắp ra mắt.',
    text: 'Dữ liệu thị trường, được kiểm tra và duyệt trước khi đăng.',
  },
  // The blog's sections (lib/news/article.ts CATEGORIES): a name, and a line under it on its page.
  category: {
    news: { name: 'Tin tức', line: 'Những gì vừa diễn ra trên các thị trường của Hyperliquid, qua các con số.' },
    learn: { name: 'Kiến thức', line: 'RXN và hợp đồng vĩnh cửu hoạt động ra sao: phí, lệnh, rủi ro và terminal, giải thích dễ hiểu.' },
    'stocks-indices': { name: 'Cổ phiếu & chỉ số', line: 'Hợp đồng vĩnh cửu cổ phiếu và chỉ số trên Hyperliquid: báo cáo lợi nhuận, hồ sơ công bố và giao dịch khi sàn đóng cửa.' },
    crypto: { name: 'Crypto', line: 'Bitcoin, Ether và phần còn lại của thị trường crypto trên Hyperliquid, qua các con số.' },
    'commodities-fx': { name: 'Vàng, dầu & ngoại hối', line: 'Vàng, bạc, dầu và tiền tệ dưới dạng hợp đồng vĩnh cửu trên Hyperliquid, qua các con số.' },
    predictions: { name: 'Dự đoán', line: 'Thị trường dự đoán trên RXN và Hyperliquid: chúng là gì, tất toán ra sao, những gì đã được giao dịch.' },
    'rxn-updates': { name: 'Cập nhật RXN', line: 'Những gì mới trong terminal RXN, và cách chúng hoạt động.' },
  },
  categoryEmpty: {
    title: 'Chuyên mục này chưa có bài viết.',
    text: 'Mỗi bài đều được một người duyệt trước khi đăng.',
  },
  chip: {
    draft: 'Bản nháp · chưa duyệt',
    sample: 'Bản mẫu · không có trên rxn.gg',
    corrected: 'Đã đính chính',
    english: 'Bằng tiếng Anh',
  },
  // {when}: a day and a time, «2 Nov 2026, 10:00 UTC».
  published: 'Đăng lúc {when}',
  notPublished: 'Chưa đăng',
  updated: 'Cập nhật lúc {when}',
  seeCorrections: 'Xem đính chính',
  corrections: 'Đính chính',
  // {ticker}: the market's ticker without the «$», «NVDA».
  trade: 'Giao dịch {ticker} trên RXN',
  tradeAny: 'Giao dịch trên RXN',
  made: {
    guide: 'Mọi số liệu đều lấy từ rxn.gg/docs và được kiểm tra bằng code.',
    data: 'Soạn từ dữ liệu. Mọi con số đều được kiểm tra bằng code.',
    approved: 'Được một người duyệt trước khi đăng.',
    notApproved: 'Chưa được người duyệt.',
  },
  sources: 'Nguồn',
  // {n}: whole minutes. The contents of a long article; the lessons at the top of the blog.
  minRead: '{n} phút đọc',
  onThisPage: 'Trên trang này',
  keepLearning: 'Học tiếp',
  startHere: 'Bắt đầu từ đây',
  startHereLine: 'Từng bước, trên màn hình thật của terminal.',
  latest: 'Mới nhất',
  // An article read in another language: one translated, and one not yet translated (shown in English).
  // {language}: the language's own name, «Українська».
  translated: 'Dịch từ tiếng Anh. Mọi con số đều giữ nguyên theo bản gốc, được kiểm tra bằng code.',
  readEnglish: 'Đọc bằng tiếng Anh',
  untranslated: 'Bài viết này chưa được dịch sang {language}. Dưới đây là bản tiếng Anh.',
  breadcrumb: 'Đường dẫn trang',
  author: {
    line: 'Thị trường Hyperliquid qua các con số. Do một mô hình soạn, mọi con số được kiểm tra bằng code, mọi bài viết được một người duyệt.',
    articles: 'Bài viết',
    none: 'Chưa có bài viết.',
    noneText: 'Mỗi bài đều được một người duyệt trước khi đăng.',
  },
  steps: {
    title: 'Cách hoạt động',
    read: 'Đọc',
    readText: 'Code đọc dữ liệu công khai của Hyperliquid. Không mô hình nào đoán con số.',
    draft: 'Soạn',
    draftText: 'Một mô hình viết bài từ những con số đó bằng tiếng Anh, rồi dịch sang các ngôn ngữ của trang.',
    check: 'Kiểm tra',
    checkText: 'Code đối chiếu từng con số trong bài và trong mỗi bản dịch với dữ liệu, và đối chiếu câu chữ với quy tắc của chúng tôi.',
    approve: 'Duyệt',
    approveText: 'Một người đọc bài tiếng Anh và duyệt. Không có gì được đăng nếu thiếu bước này.',
  },
  how: {
    sub: 'Mô hình soạn bài. Code kiểm tra từng con số. Một người duyệt từng bài viết.',
    rules: 'Quy tắc của chúng tôi',
    rule1: 'Sự kiện và con số, kèm nguồn và thời gian theo UTC.',
    rule2: 'Không dự báo, không khuyến nghị, không hứa hẹn lợi nhuận.',
    rule3: 'Không đăng lại bài của trang khác: chỉ một sự kiện, một con số và link tới nguồn gốc.',
    rule4: 'Đính chính được ghi ngay trên bài viết, kèm ngày, ở đầu và cuối bài.',
    model: 'Mô hình làm gì và không làm gì',
    model1: 'Mô hình viết câu quanh những con số mà code đã đọc. Nó không có quyền quyết định một con số là bao nhiêu: nếu bài có một con số không nằm trong dữ liệu của bài, bài viết bị dừng trước khi đến tay người duyệt.',
    model2: 'Một người đọc mọi bài viết trước khi đăng và có thể sửa hoặc bỏ bài. Không có gì được đăng tự động.',
    languages: 'Ngôn ngữ khác',
    languages1: 'Mỗi bài viết được viết bằng tiếng Anh và dịch sang các ngôn ngữ khác của trang sau khi được một người duyệt. Code kiểm tra để mọi con số, ticker và link trong bản dịch đều là của bản gốc; bản dịch không đạt sẽ không được hiển thị, và trang hiện bản tiếng Anh thay thế.',
    mistakes: 'Sai sót',
    mistakes1: 'Nếu chúng tôi sai, chúng tôi sửa và ghi rõ trên bài viết: thay đổi gì và khi nào. Ngày sửa hiển thị bên cạnh ngày đăng.',
  },
  method: {
    sub: 'Các con số của chúng tôi đến từ đâu, và được làm tròn ra sao.',
    data: 'Dữ liệu',
    source: 'Nguồn.',
    sourceText: 'API công khai của Hyperliquid: thị trường, giá, nến, funding và hợp đồng mở.',
    time: 'Thời gian.',
    timeText: 'UTC. Một ngày tính từ 00:00 đến 24:00 UTC; cuối tuần là thứ Bảy và Chủ nhật, theo UTC.',
    volume: 'Khối lượng.',
    volumeText: 'Giá trị danh nghĩa, tính bằng đô la Mỹ. Khi chúng tôi ước tính từ nến, bài viết sẽ ghi rõ.',
    rounding: 'Làm tròn.',
    roundingText: 'Hai hoặc ba chữ số có nghĩa. Mỗi con số của bài được lưu trong dữ liệu của bài cùng với nguồn, và code đối chiếu bài viết với dữ liệu đó.',
    weekend: 'Giá cuối tuần và ngày lễ',
    weekendText: 'Thị trường HIP-3 giao dịch suốt ngày đêm, kể cả khi các sàn niêm yết tài sản gốc đóng cửa. Giá cuối tuần lấy từ sổ lệnh cho đến giờ mở cửa, nên có thể lệch khỏi giá mở cửa của tài sản gốc.',
    dont: 'Những gì chúng tôi không làm',
    dontText: 'Chúng tôi không dự báo giá hay bảo ai nên giao dịch gì. Mỗi con số trên rxn.gg/news mô tả những gì đã diễn ra trên Hyperliquid, tại thời điểm được ghi.',
  },
  lost: {
    title: 'Không có ở đây',
    text: 'Bài viết này không có trên rxn.gg.',
    all: 'Tất cả bài viết',
  },
  unavailable: {
    title: 'Sẽ quay lại sớm',
    text: 'Blog hiện không khả dụng.',
    open: 'Mở terminal',
  },
  // A search result's words for each page; {name}: a section's name.
  meta: {
    list: { title: 'Blog RXN | Thị trường Hyperliquid qua các con số', description: 'Bài viết dữ liệu về thị trường Hyperliquid: cổ phiếu, chỉ số và hàng hóa HIP-3, funding, niêm yết và cuối tuần. Mọi con số đều được đọc từ dữ liệu.' },
    howWeWork: { title: 'Cách chúng tôi làm việc | Blog RXN', description: 'Cách Blog RXN được làm: mô hình soạn bài từ dữ liệu Hyperliquid, code kiểm tra từng con số, và một người duyệt mọi bài viết.' },
    methodology: { title: 'Phương pháp | Blog RXN', description: 'Nguồn các con số của Blog RXN: API công khai của Hyperliquid, ngày theo UTC, khối lượng danh nghĩa, cách làm tròn và giá cuối tuần.' },
    author: { title: 'RXN Data Desk | Blog RXN', description: 'RXN Data Desk viết về thị trường Hyperliquid qua các con số: mô hình soạn bài, code kiểm tra từng con số, một người duyệt.' },
    category: '{name} | Blog RXN',
    article: '{title} | Blog RXN',
    lost: 'Không tìm thấy | Blog RXN',
    lostText: 'Trang này không có trên rxn.gg.',
    unavailable: 'Tạm không khả dụng | Blog RXN',
    previewAlt: 'RXN — Mọi thị trường. Một terminal. Crypto, cổ phiếu, chỉ số, pre-IPO, vàng, dầu và ngoại hối. Hợp đồng vĩnh cửu 24/7, xây trên Hyperliquid.',
  },
};

export default news;
