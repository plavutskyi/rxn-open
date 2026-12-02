import type { DocsTranslation } from '../model.ts';

/**
 * rxn.gg/docs in Vietnamese (bạn): each chapter is the English one block for block (`lib/docs/docs.test.mjs`),
 * the words follow the glossary and the vi interface: «Bật giao dịch», «Nạp», «Rút», «Panic»,
 * «Demo», «Phát lại», «Giao dịch thật». No profit is promised.
 */
const docs: DocsTranslation = {
  intro: {
    title: 'Giới thiệu',
    description: 'RXN là gì: terminal chuyên nghiệp cho mọi thị trường Hyperliquid — crypto, cổ phiếu, chỉ số, vàng, dầu, ngoại hối — tiền vẫn nằm trong tài khoản của bạn.',
    lead: 'RXN là terminal cho mọi thị trường Hyperliquid — crypto, cổ phiếu, vàng, ngoại hối — tiền vẫn ở tài khoản bạn.',
    blocks: [
      {
        steps: [
          { title: 'Xem mà không cần ví', text: 'Mọi thị trường, biểu đồ và sổ lệnh cập nhật trực tiếp tại [rxn.gg/trade](/trade).' },
          { title: 'Demo miễn phí', text: '{practiceBalance} tiền demo trên giá thật, cùng một khung đặt lệnh.' },
          { title: 'Giao dịch từ tài khoản của bạn', text: 'Kết nối ví, nạp USDC, rồi RXN gửi lệnh của bạn.' },
        ],
      },
      {
        flow: [
          { title: 'Ví của bạn', text: 'Ký lệnh nạp và rút. Chỉ ví mới di chuyển được tiền.' },
          { title: 'RXN', text: 'Gửi lệnh bằng một khóa giao dịch được nhưng không bao giờ rút được tiền.' },
          { title: 'Tài khoản Hyperliquid của bạn', text: 'Giữ tiền và vị thế của bạn, trên chain.' },
        ],
        caption: 'RXN không bao giờ nhận tiền của bạn: tiền nằm trong tài khoản Hyperliquid của chính bạn.',
      },
      { h2: 'RXN là gì', id: 'what' },
      { p: 'Một màn hình có biểu đồ, sổ lệnh, khung đặt lệnh và vị thế, cùng những gì RXN thêm trên nền Hyperliquid.' },
      {
        shot: 'desk',
        caption: 'Terminal trên một màn hình: biểu đồ, sổ lệnh, khung đặt lệnh và vị thế của bạn; ở đây mọi con số đều được làm mờ.',
        alt: 'Terminal RXN toàn chiều rộng: thanh mục, biểu đồ cùng công cụ, sổ lệnh, khung đặt lệnh với Long, Short và số tiền, và bảng vị thế bên dưới biểu đồ; mọi con số là một vạch xám.',
      },
      {
        more: 'Mọi thứ trong RXN',
        body: [
          { p: 'RXN là website và ứng dụng — một terminal — gửi lệnh của bạn tới Hyperliquid, sàn phi tập trung có sổ lệnh riêng.' },
          { p: 'Biểu đồ, sổ lệnh, khung đặt lệnh và vị thế nằm trên cùng một màn hình, kèm những gì RXN bổ sung trên nền Hyperliquid: **Guard** (lệnh dừng tự động trước khi bị thanh lý), toàn bộ chi phí giao dịch trước khi bấm, Chase và bàn scalp, Demo trên giá thật, dự đoán từ các nền tảng khác qua AGG, AI agent, bot trong ngân sách bạn ký, và bridge xuyên chain. Mỗi phần của tài liệu này đều ghi rõ trạng thái. [Bản đồ sản phẩm](/docs/map).' },
          {
            ul: [
              '**Terminal** — biểu đồ, sổ lệnh, khung đặt lệnh, vị thế và bộ lọc mọi thị trường tại [rxn.gg/trade](/trade).',
              '**Thị trường** — crypto, cổ phiếu, chỉ số, Pre-IPO, hàng hóa như vàng và dầu, và ngoại hối: mọi thị trường Hyperliquid niêm yết, từ hợp đồng vĩnh cửu của chính Hyperliquid đến thị trường do các đội khác triển khai trên đó (HIP-3).',
              '**Bảo vệ** — Guard bật sẵn trên mọi vị thế có thể bị thanh lý, kiểm tra chi phí trước mỗi lệnh, một bước xác nhận khi đòn bẩy trên {consentAbove}.',
              '**Công cụ** — TWAP, Chase, Scale, trailing stop, thang TP/SL, phím tắt và bàn scalp. [Công cụ](/docs/tools).',
              '**Tự động hóa** — bot và Autopilot giao dịch trong ngân sách lỗ bạn ký. [Tự động hóa & bot](/docs/automation).',
              '**Dự đoán** — thị trường kết quả của Hyperliquid (HIP-4) và, qua AGG, Polymarket cùng nhiều nền tảng khác, trong đó {aggViewOnly} chỉ để xem. [Dự đoán](/docs/predictions).',
              '**Agent** — AI agent giao dịch trên tài khoản của bạn trong ngân sách bạn ký, và máy chủ MCP cho agent của riêng bạn (truy cập sớm). [Agent](/docs/agents), [Dành cho nhà phát triển](/docs/developers).',
              '**Nạp và rút** — nạp từ mọi chain, rút về mọi chain, swap và bridge tại [rxn.gg/bridge](/bridge). [Tài khoản & tiền](/docs/account).',
              '**Mùa giải** — điểm, bảng xếp hạng và giới thiệu. [Mùa giải & Giới thiệu](/docs/season).',
            ],
          },
        ],
      },
      { h2: 'Dành cho ai', id: 'who' },
      { p: 'Cho người mới với hợp đồng vĩnh cửu, trader năng động và scalper, và người viết bot hay AI agent.' },
      {
        more: 'Mỗi nhóm nhận được gì',
        body: [
          {
            ul: [
              '**Người mới với hợp đồng vĩnh cửu** — thử mọi thứ với {practiceBalance} tiền demo trên giá thật, nơi với đòn bẩy 1× và ký quỹ riêng, bạn mất nhiều nhất là số tiền đã bỏ vào; khung đặt lệnh cho thấy chi phí trước khi bấm; theo mặc định, Guard bật ngay từ giao dịch đầu tiên trên mọi vị thế có thể bị thanh lý.',
              '**Trader năng động và scalper** — bàn scalp với sổ lệnh theo đúng bước giá của Hyperliquid, phím tắt, Chase và giao dịch một chạm.',
              '**Trader cổ phiếu và hàng hóa** — cổ phiếu, chỉ số Mỹ, vàng và dầu vẫn giao dịch ban đêm và cuối tuần, khi sàn gốc của chúng đóng cửa.',
              '**Nhà phát triển** — máy chủ MCP (truy cập sớm) và các link mở sẵn khung đặt lệnh đã điền, cho bot hoặc AI agent của riêng bạn. [Dành cho nhà phát triển](/docs/developers).',
              '**Đối tác** — link giới thiệu trả {partnerShare} phí RXN mà trader của bạn trả, và {creatorShare} cho người tạo agent, dù lãi hay lỗ.',
              '**Phí** — RXN kiếm tiền thế nào và những gì đang chạy có trong [Dành cho đối tác](/docs/partners).',
            ],
          },
        ],
      },
      { h2: 'Xây dựng trên Hyperliquid', id: 'hyperliquid' },
      { p: 'Một sàn chạy trên blockchain riêng, nơi mọi lệnh và khoản phí đều công khai. RXN là màn hình đứng trước sàn đó.' },
      {
        more: 'Các sàn khác, thị trường kết quả và cách RXN kiếm tiền',
        body: [
          { p: 'Hyperliquid là sàn phi tập trung chạy blockchain riêng với sổ lệnh đầy đủ: mọi lệnh, lần khớp, khoản phí và lần thanh lý đều công khai trên đó. RXN là giao diện của sàn này — RXN không vận hành sổ lệnh riêng, không đứng phía đối diện giao dịch của bạn và không đặt giá.' },
          { p: 'Hyperliquid cho phép các đội khác triển khai thị trường trên đó (**HIP-3**) — ví dụ trade[XYZ] niêm yết cổ phiếu, chỉ số và hàng hóa Mỹ. RXN đọc trực tiếp mọi sàn như vậy, nên thị trường mới hiện trong terminal ngay khi Hyperliquid niêm yết. Thị trường kết quả của Hyperliquid (**HIP-4**) nằm trong tab Dự đoán.' },
          { p: 'RXN kiếm tiền qua **phí builder** của chính Hyperliquid: một khoản phí nhỏ trên lệnh gửi qua RXN, trả về địa chỉ công khai của RXN. Bạn duyệt mức trần của phí này một lần trong ví. Với bridge, swap và lệnh mua AGG, phí RXN là phí ứng dụng hiển thị trong báo giá. [Phí](/docs/fees).' },
        ],
      },
      { h2: 'Tiền của bạn ở đâu', id: 'money' },
      { p: 'Trong **tài khoản Hyperliquid của chính bạn**, gắn với địa chỉ ví. RXN không bao giờ nhận và không thể di chuyển số tiền đó.' },
      { note: 'Nếu rxn.gg ngừng hoạt động, vị thế vẫn nằm trên Hyperliquid: xem và đóng chúng tại app.hyperliquid.xyz.', tone: 'info' },
      {
        more: 'Khóa, và ngoại lệ duy nhất',
        body: [
          { p: 'Tiền của bạn nằm trong tài khoản Hyperliquid của chính bạn, thuộc về địa chỉ ví của bạn. Ngoại lệ duy nhất là dự đoán qua AGG: số tiền đó nằm trong tài khoản AGG của bạn, mở bằng chính ví này. [Dự đoán](/docs/predictions#agg).', when: '!aggSelf' },
          { p: 'Tiền của bạn nằm trong tài khoản Hyperliquid của chính bạn, thuộc về địa chỉ ví của bạn. Dự đoán qua AGG cũng được trả từ tài khoản đó hoặc ví của bạn. Tiền đã có trong số dư AGG cũ được dùng trước, khi còn đủ cho giao dịch. [Dự đoán](/docs/predictions#agg).', when: 'aggSelf' },
          { p: 'Để giao dịch, bạn cấp cho RXN một **khóa** mà Hyperliquid cho phép đặt, sửa và hủy lệnh — và từ chối mọi lệnh rút hay chuyển tiền. Khóa được niêm phong trong trình duyệt của bạn, có hiệu lực {keyDays} ngày, và bạn có thể tắt bất cứ lúc nào. [Bảo mật & rủi ro](/docs/security#key).' },
        ],
      },
      { h2: 'Tìm đường', id: 'map' },
      { p: 'Mọi tính năng của RXN, cái gì đã chạy và cái gì đang được xây dựng, đều có trên [bản đồ sản phẩm](/docs/map).' },
      {
        cards: [
          { title: 'Bắt đầu', text: 'Từ cái nhìn đầu tiên đến giao dịch đầu tiên.', href: '/docs/start' },
          { title: 'Tài khoản & tiền', text: 'Nạp, rút, bridge và swap.', href: '/docs/account' },
          { title: 'Giao dịch', text: 'Lệnh, đòn bẩy, thanh lý và Guard.', href: '/docs/trading' },
          { title: 'Phí', text: 'Mọi khoản phí, kèm ví dụ bằng đô la.', href: '/docs/fees' },
          { title: 'Bảo mật & rủi ro', text: 'RXN làm được gì và không bao giờ làm được gì.', href: '/docs/security' },
          { title: 'FAQ & thuật ngữ', text: 'Câu trả lời ngắn và mọi thuật ngữ.', href: '/docs/faq' },
        ],
      },
      { note: 'Đòn bẩy có thể khiến bạn mất ký quỹ rất nhanh, với Cross còn hơn thế. RXN là phần mềm, không phải lời khuyên.', tone: 'warn' },
    ],
  },

  map: {
    title: 'Bản đồ sản phẩm',
    description: 'Mọi tính năng của RXN kèm trạng thái — đang chạy, truy cập sớm, trong Demo, đang xây dựng hoặc dự kiến — và link tới mô tả đầy đủ.',
    lead: 'Mọi thứ RXN đang là và sẽ là, mỗi tính năng kèm trạng thái và link tới mô tả đầy đủ.',
    blocks: [
      { note: 'Kế hoạch có thể thay đổi. Ở đây không có ngày tháng; mỗi trạng thái được đọc từ chính trang web mà trang này được dựng vào.', tone: 'info' },
      { scheme: 'states', labels: ['Đang chạy', 'Truy cập sớm', 'Trong Demo', 'Đang xây dựng', 'Dự kiến'], caption: 'Số tính năng ở mỗi trạng thái trên trang này, đếm từ cùng danh sách với bản đồ bên dưới.' },
      { h2: 'Đang chạy', id: 'live' },
      { p: 'Có trên rxn.gg ngay hôm nay, cho mọi người.' },
      { map: 'live' },
      { h2: 'Truy cập sớm', id: 'early' },
      { p: 'Mở cho những người đầu tiên; cách hoạt động vẫn có thể thay đổi.' },
      { map: 'early' },
      { h2: 'Trong Demo', id: 'practice' },
      { p: 'Hoạt động trong Demo, bằng tiền demo trên giá thật; giao dịch thật sẽ đến sau.' },
      { map: 'practice' },
      { h2: 'Đang xây dựng', id: 'building' },
      { p: 'Mã đã viết hoặc đang viết, chưa có trên rxn.gg. Mỗi phần cho biết tính năng sẽ hoạt động thế nào.' },
      { map: 'building' },
      { h2: 'Dự kiến', id: 'planned' },
      { p: 'Được mô tả đầy đủ để bạn thấy RXN đang đi về đâu; việc xây dựng chưa bắt đầu.' },
      { map: 'planned' },
    ],
  },

  start: {
    title: 'Bắt đầu',
    description: 'Từ cái nhìn đầu tiên đến giao dịch đầu tiên trên RXN: Demo với {practiceBalance}, kết nối ví, nạp tiền, bật giao dịch bằng khóa RXN.',
    lead: 'Xem mọi thị trường không cần ví, Demo không cần tiền; bốn bước đưa bạn đến giao dịch thật đầu tiên.',
    blocks: [
      {
        steps: [
          { title: 'Demo', text: '{practiceBalance} tiền demo trên giá thật, theo cùng quy tắc.' },
          { title: 'Kết nối ví và nạp', text: 'Bất kỳ ví trình duyệt nào; USDC từ mọi chain vào tài khoản Hyperliquid.' },
          { title: 'Bật giao dịch', text: 'Ký khóa RXN một lần. Theo mặc định, Guard được đặt trên mọi vị thế có thể bị thanh lý.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'Terminal trên điện thoại ở chế độ Demo: giá trực tiếp, không cần ví, không dùng tiền thật.',
        alt: 'Terminal RXN trên điện thoại ở chế độ Demo: thị trường, giá của nó và biểu đồ.',
      },
      { h2: 'Xem mà không cần ví', id: 'look' },
      { p: 'Mở [rxn.gg/trade](/trade): giá, biểu đồ, sổ lệnh và bộ lọc mọi thị trường đều cập nhật trực tiếp, không cần ví.' },
      {
        more: 'Thị trường và bố cục',
        body: [{ p: 'Terminal mở sẵn BTC. Chọn bất kỳ thị trường nào từ ô tìm kiếm hoặc tab **Thị trường**: tab này liệt kê mọi thị trường của mọi sàn trên Hyperliquid, kèm biến động trong một giờ và một ngày, khối lượng, hợp đồng mở (tổng khối lượng của mọi vị thế đang mở), funding và đòn bẩy tối đa. Ba bố cục — **Giao dịch** (Trade), **Scalp** và **Phân tích** (Research) — sắp xếp các khối theo việc bạn làm; bạn có thể di chuyển, thêm và tách khối ra cửa sổ riêng.' }],
      },
      { h2: 'Demo', id: 'practice' },
      { p: 'Tiền demo trên giá thật, theo cùng quy tắc như giao dịch thật. [Bắt đầu Demo](/trade?practice=1).' },
      { note: 'Demo mở trên hợp đồng vĩnh cửu của chính Hyperliquid; cổ phiếu, vàng và dầu chưa có.', tone: 'off' },
      {
        more: 'Demo khớp lệnh thế nào, Phát lại và Giao dịch thật',
        body: [
          { p: 'Lệnh khớp theo quy tắc của Hyperliquid — sổ lệnh, trượt giá, phí (taker {hlTaker} và maker {hlMaker} cộng phí RXN {feeStd}), funding mỗi giờ và thanh lý. Vị thế và lệnh vẫn nằm trong trình duyệt này khi bạn quay lại; những gì thị trường làm lúc bạn vắng mặt sẽ tác động lên chúng đúng như thật.' },
          {
            ul: [
              '**Khung đặt lệnh** — riêng của Demo: số tiền theo ký quỹ, khối lượng hoặc rủi ro, cách khớp và Chỉ giảm vị thế (trong Demo theo giá thị trường).',
              '**Phát lại** — chơi lại ngày hôm qua ở tốc độ ×1 đến ×60 trên một tài khoản riêng, song song với tài khoản trực tiếp.',
              '**Grid** — bot grid chạy trong Demo. [Grid](/docs/tools#grid).',
              '**Thật / Demo** — công tắc trên thanh đầu trang. Demo chỉ bật khi bạn chọn: bằng công tắc, liên kết Demo hoặc **Bắt đầu ở chế độ Demo** trong cài đặt; tải lại trang vẫn giữ chế độ bạn đang dùng; lần truy cập mới mở ở chế độ Thật, hoặc ở Demo nếu bật **Bắt đầu ở chế độ Demo**. Tài khoản Demo của bạn luôn được giữ lại.',
            ],
          },
        ],
      },
      { h2: 'Năm bước trong Demo', id: 'path' },
      { p: 'Mới với hợp đồng tương lai? Năm bước ngắn trong Demo đưa bạn từ hai nút bấm đến một kế hoạch mà bot có thể giữ.' },
      { note: 'Lộ trình Demo chưa được bật trên trang này.', tone: 'off', when: '!path' },
      {
        more: 'Năm bước',
        body: [
          {
            ol: [
              '**Giao dịch đầu tiên** — chọn số tiền, rồi **Long** hoặc **Short**. Trước khi chạm, phiếu lệnh cho biết bạn có thể lỗ tối đa bao nhiêu và trả bao nhiêu.',
              '**Cắt lỗ** — đặt cắt lỗ cho vị thế và xem mức giá nó sẽ đóng. Guard đã đứng sẵn ở bất cứ đâu vị thế có thể bị thanh lý, trước mức thanh lý.',
              '**Thoát lệnh** — đóng một nửa, rồi phần còn lại. Đóng một nửa là chốt một phần kết quả; phần còn lại vẫn mở.',
              '**Kế hoạch** — ba dòng: vì sao vào lệnh, chỗ bạn sai và, nếu muốn, chỗ bạn chốt.',
              '**Bot** — chạy một bot trong Demo: bot từ một câu nhận kế hoạch kèm cắt lỗ, và chốt lời nếu có; grid chạy trong phiếu lệnh; trên điện thoại, trong mục Bot. Bot trong Demo chạy khi RXN đang mở. Rồi khi sẵn sàng, hãy kết nối ví.',
            ],
          },
          { p: 'Mỗi bước làm sáng phần của terminal mà nó nói đến, và được đánh dấu xong khi bạn làm điều đó ở đó. **Bỏ qua** để dành một bước cho sau, hàng năm bước đưa bạn quay lại bất kỳ bước nào, còn dấu X đóng lộ trình vĩnh viễn. Trên máy tính đó là một thẻ phía trên phiếu lệnh, trên điện thoại là một bảng dưới biểu đồ. Nó không hiện trên thiết bị đã từng kết nối ví. Tất cả đều là tiền tập: không ví, không lệnh nào trên Hyperliquid.' },
          { h3: 'Kế hoạch' },
          { p: 'Bên cạnh ba dòng của kế hoạch là xu hướng 1 giờ, 4 giờ và một ngày: điều giá đã làm, không phải dự báo. Bên dưới là mức lỗ nếu chạm cắt lỗ, đã gồm phí.' },
          {
            ul: [
              'Khi vị thế chưa có cắt lỗ, «chỗ tôi sai» bắt đầu từ giá của Guard, ngay trước mức thanh lý, và đi theo giá đó cho đến khi bạn nhập giá của mình: giá mới khi Guard dịch chuyển, ô trống khi bạn tắt Guard.',
              'Dòng dưới ô cho biết đó là giá của ai. Tại đó Guard đóng theo giá thị trường, trước khi bị thanh lý, và giá nhảy vọt có thể khớp xa hơn.',
              'Hãy đặt cắt lỗ của bạn gần hơn: cắt lỗ vượt quá giá của Guard, gần mức thanh lý hơn, không được lưu, vì giá chạm Guard trước.',
              '**Lưu kế hoạch** đặt cắt lỗ lên vị thế đang mở, còn chốt lời chỉ khi bạn đã nhập.',
            ],
          },
        ],
      },
      { h2: 'Kết nối ví', id: 'wallet' },
      { p: 'Rabby, MetaMask, Coinbase Wallet hoặc bất kỳ ví trình duyệt nào. Tài khoản Hyperliquid của bạn là tài khoản của ví đó.' },
      {
        more: 'Trên điện thoại',
        body: [
          { p: 'RXN dùng các ví EVM trong trình duyệt của bạn, loại ví tự khai báo với trang. Tài khoản Hyperliquid của bạn là tài khoản của chính địa chỉ ví đó — cũng là tài khoản bạn thấy tại app.hyperliquid.xyz.' },
          {
            ul: [
              'Trên điện thoại, **Kết nối ví** đề nghị mở trang bạn đang xem ngay trong trình duyệt của ứng dụng ví — MetaMask, Coinbase, Trust hoặc Bitget chỉ bằng một chạm: ví của bạn ở đó và kết nối như trên máy tính.',
              'Với ví khác, hãy sao chép link ở đó rồi dán vào trình duyệt của ví. Ví của bạn chỉ ký; ví không bao giờ đưa khóa của nó cho RXN.',
            ],
          },
        ],
      },
      { h2: 'Nạp', id: 'deposit' },
      { p: 'Mở **Nạp** trong menu tài khoản: gửi bất kỳ token nào từ mọi chain, tiền về dưới dạng USDC. RXN không thu phí.' },
      {
        more: 'Các cách nạp vào, và rút ra',
        body: [{ p: 'Mở **Nạp** trong menu tài khoản hoặc trong khung đặt lệnh: tài khoản chưa có tiền sẽ thấy bốn bước ở đó — **Kết nối**, **Nạp tiền**, **Bật giao dịch**, **Giao dịch** — kèm nút **Nạp** ở bước hiện tại. Gửi bất kỳ token nào từ bất kỳ chain nào và tiền về dưới dạng USDC trong tài khoản Hyperliquid của bạn, hoặc bridge USDC từ Arbitrum theo cách chính thức. [Nạp](/docs/account#deposit). Rút bất cứ lúc nào từ cùng menu đó — ví của bạn ký lệnh rút. [Rút](/docs/account#withdraw).' }],
      },
      { h2: 'Bật giao dịch', id: 'enable' },
      { p: 'Bấm **Bật giao dịch** và ký: khóa RXN, giao dịch được nhưng không bao giờ rút được tiền, và mức trần phí.' },
      {
        more: 'Bạn ký những gì',
        body: [{ p: 'Bạn ký **khóa RXN**, có hiệu lực {keyDays} ngày (mặc định {keyDefault} nếu bạn không chọn khác), và một lần duy nhất, mức trần phí RXN ({builderCeiling}). RXN thu thấp hơn mức trần đó: {feeStd} trên hầu hết các lệnh. [Khóa RXN](/docs/security#key).' }, { p: 'Với tài khoản tiêu chuẩn, một dòng nhỏ dưới nút còn gợi ý **một số dư**: khi đó USDC của bạn dùng được trên mọi thị trường USDC, nên không thị trường nào hiện $0 trong khi tiền của bạn nằm ở nơi khác. Việc này không bắt buộc và được ký riêng: giao dịch vẫn bật được mà không cần nó. [Tài khoản hợp nhất](/docs/account#unified).', when: 'trading' }],
      },
      { h2: 'Giao dịch đầu tiên', id: 'first' },
      { p: 'Nhập số tiền rồi bấm **Long** hoặc **Short**. Lệnh Long ở 1× không có giá thanh lý, nên không có stop tự động nào được đặt.', when: 'simpleOpens' },
      { p: 'Nhập số tiền rồi bấm **Long** hoặc **Short**.', when: '!simpleOpens' },
      {
        more: 'Từng bước, và cách đóng vị thế',
        body: [
          { p: 'Trên thiết bị mới, [khung đặt lệnh đơn giản](/docs/trading#simple) mở trước: một ô số tiền và hai nút, đòn bẩy 1× và ký quỹ riêng. Với lệnh Short, Guard đóng vị thế trước khi bị thanh lý, nhưng giá nhảy vọt — lúc mở cửa, khi có tin — có thể khớp vượt qua nó. **Nâng cao** mở khung đặt lệnh đầy đủ, từng bước như sau:', when: 'simpleOpens' },
          {
            ol: [
              'Chọn thị trường và **Long** (bạn lãi khi giá tăng) hoặc **Short** (bạn lãi khi giá giảm).',
              'Nhập **tiền của bạn** bằng USDC — tức ký quỹ; bên dưới, trong cùng khung, là vị thế nó mở với đòn bẩy của bạn và số coin. Menu ở cuối ô cho phép nhập **quy mô vị thế** hoặc **số coin** thay thế.',
              'Đặt **đòn bẩy** ở đầu khung đặt lệnh ({defaultLeverage} nếu bạn không chọn; tối đa bằng mức của thị trường trên Hyperliquid, với một lần xác nhận khi trên {consentAbove}), và **Isolated** hoặc **Cross** ngay bên cạnh.',
              'Đọc dòng phía trên nút bấm: giá thanh lý và toàn bộ phí; phần còn lại nằm trong **Chi tiết**.',
              'Bấm nút: nút ghi rõ tiền của bạn và vị thế nó mở. Với lệnh đặt từ biểu đồ, bạn sẽ thấy bước **xem lại** trước. Vị thế hiện ở bên dưới; nếu vị thế có thể bị thanh lý, Guard được đặt trên đó theo mặc định.',
            ],
            when: 'ticket2',
          },
          {
            ol: [
              'Chọn thị trường và **Long** (bạn lãi khi giá tăng) hoặc **Short** (bạn lãi khi giá giảm).',
              'Nhập **ký quỹ** bằng USDC — số tiền bạn bỏ ra — hoặc chuyển sang khối lượng theo coin, hoặc sang **Rủi ro**: mức lỗ tối đa bạn chấp nhận tại lệnh dừng.',
              'Đặt **đòn bẩy** ({defaultLeverage} nếu bạn không chọn; tối đa bằng mức của thị trường trên Hyperliquid, với một lần xác nhận khi trên {consentAbove}).',
              'Đọc dòng phía trên nút bấm: giá thanh lý, chi phí, số tiền mất tại lệnh dừng.',
              'Bấm nút. Với lệnh đặt từ biểu đồ, bạn sẽ thấy bước **xem lại** trước. Vị thế hiện ở bên dưới; nếu vị thế có thể bị thanh lý, Guard được đặt trên đó theo mặc định.',
            ],
            when: '!ticket2',
          },
          { p: 'Để đóng, bấm **Đóng** trên vị thế (hoặc một nửa, hoặc một phần). **Panic** đóng mọi vị thế và hủy mọi lệnh sau một lần xác nhận. [Giao dịch](/docs/trading).' },
        ],
      },
      { h2: 'Các công tắc trong khung đặt lệnh', id: 'switches' },
      { p: 'Long hoặc Short và số tiền; trong **Thêm tùy chọn** là loại lệnh và các công tắc tắt sẵn: TP, SL, hòa vốn, trailing, DCA.' },
      {
        more: 'Mỗi công tắc làm gì',
        body: [
          {
            ul: [
              '**Số tiền** — tiền của chính bạn, tức ký quỹ; bên dưới, trong cùng khung, là vị thế nó mở với đòn bẩy của bạn và số coin. Menu đơn vị cho phép nhập quy mô vị thế hoặc số coin thay thế — giao dịch vẫn như cũ — và ghi nhớ lựa chọn của bạn trên thiết bị này. 25 · 50 · 75 · 100% là các phần của số tiền khả dụng.',
              '**Chữ «i» cạnh số tiền** — cho biết số tiền là tiền của chính bạn, còn vị thế là số tiền × đòn bẩy.',
              '**Chốt lời** — một mức giá hoặc phần trăm tính từ giá vào; tối đa 5 mục tiêu, mỗi mục tiêu đóng một phần bằng nhau của khối lượng lệnh này khớp, đặt cạnh các lệnh thoát khác của bạn khi lệnh khớp: không lệnh nào của bạn bị gỡ. Nhiều mục tiêu đi cùng lệnh Thị trường hoặc Limit; lệnh vào Stop chỉ mang một chốt lời.',
              '**Dừng lỗ** — một mức giá hoặc phần trăm tính từ giá vào; đi kèm với lệnh. Bật mà không có giá thì lệnh chờ đến khi bạn nhập.',
              '**Dời dừng lỗ về hòa vốn** — khi lãi của giao dịch này đạt phần trăm bạn đặt, dừng lỗ của chính nó dời về giá vào của nó cộng cả hai khoản phí; cần bật Dừng lỗ. Trang dời nó: chỉ hoạt động khi trang đang mở.',
              '**Trailing stop** — lệnh của chính Hyperliquid, đặt cho phần lệnh này đã khớp khi lệnh khớp; không có phí RXN. Trong Thêm, **Trailing stop** đặt một lệnh trên vị thế bạn đang giữ.',
              '**Lệnh DCA** — 2 đến 10 lệnh Post only cách nhau một bước theo hướng bất lợi so với giá vào, mỗi lệnh bằng lệnh trước nhân hệ số của bạn, được đặt như một lệnh Scale. Mỗi lệnh mang chốt lời và dừng lỗ đúng khối lượng của nó, dừng lỗ nằm xa hơn lệnh cuối; lệnh vào và mọi lệnh DCA được kiểm tra theo quy tắc và ký quỹ khả dụng của bạn trước khi gửi. Với DCA: một chốt lời và một dừng lỗ. Các lần khớp trả RXN {feeAlgo}. Khoản lỗ tại dừng lỗ, mức lỗ lớn nhất, giá thanh lý và Guard được tính cho cả giao dịch, khi mọi lệnh DCA đã khớp.',
              '**Chỉ giảm** — lệnh chỉ có thể làm vị thế của bạn nhỏ đi; số tiền của nó là quy mô vị thế, bằng đô la hoặc coin.',
            ],
          },
          { p: 'Trước nút bấm: một dòng giá thanh lý và toàn bộ phí, của Hyperliquid và RXN, phần còn lại trong Chi tiết; nút bấm ghi cả hai con số: tiền của bạn và vị thế. Cạnh Thị trường và Limit, Thêm chứa Scale, TWAP, Chase và Stop. Những gì chờ khớp được đặt theo lần khớp của chính lệnh đó: nếu giao dịch đóng trước — bởi dừng lỗ, chốt lời hay tay bạn — thì không đặt gì lên vị thế bạn mở sau đó.' },
        ],
      },
      { h2: 'TWAP và dừng lỗ di động của RXN', id: 'own-algos' },
      { p: 'TWAP và dừng lỗ di động có thể chạy trên RXN thay vì trên sàn: mỗi phần là một lệnh thông thường có phí RXN. Chạy khi tab này còn mở.' },
      { note: 'Chưa mở trên trang này.', tone: 'off', when: '!ownAlgos' },
      {
        more: 'RXN thực hiện chúng thế nào',
        body: [{ p: 'Chọn RXN ở TWAP hoặc dừng lỗ di động trong phiếu lệnh. TWAP được chia thành các phần trong thời gian chạy: mỗi phần khớp ngay và không xa giá giữa sổ lệnh hơn giới hạn giá của bạn; phần chưa khớp được chuyển sang các phần sau, và lệnh dừng khi chạm giới hạn lỗ của bạn.' }, { p: 'Dừng lỗ di động là một lệnh dừng thông thường mà RXN kéo lên theo giá tốt nhất (với vị thế bán thì kéo xuống): lệnh dừng mới được đặt trước rồi mới hủy lệnh cũ.' }, { p: 'Mỗi lệnh trả RXN {feeStd} ({feeGrowth} trên thị trường HIP-3 ở chế độ tăng trưởng), như lệnh đặt tay, và được các giới hạn của bạn kiểm tra như mọi lệnh khác. Đóng tab thì TWAP dừng, lệnh dừng cuối cùng vẫn ở nguyên chỗ. «Sàn» chạy chúng ngay trên Hyperliquid, không có phí RXN.' }, { p: 'TWAP cũng dừng khi tab này không thể chạy nó trong hai phút (máy tính ngủ), khi RXN tạm dừng giao dịch, hoặc khi nhấn Panic ở bất kỳ tab nào của trình duyệt này. Một lệnh bị mất phản hồi được tra theo id của nó trước khi gửi thêm bất cứ thứ gì. Nếu không biết được lệnh đó đã làm gì trong khoảng một phút rưỡi, lần chạy sẽ dừng và báo điều đó: nó không bao giờ gửi một phần bên cạnh một phần có thể đã khớp.' }, { p: 'Mỗi lệnh mang hạn dùng theo đồng hồ của Hyperliquid: lệnh kẹt trên đường bị từ chối, không bao giờ khớp muộn. Các phần vẫn đúng giờ cả khi tab chạy nền. Lệnh dừng động khi kết thúc sẽ gỡ lệnh dừng thừa trước; nếu không gỡ được, nó báo lệnh dừng vẫn còn.' }],
      },
      { h2: 'RXN chạy ở đâu', id: 'apps' },
      { p: 'Hôm nay có trên mọi trình duyệt, dạng ứng dụng web và bản điện thoại; Windows và bot Telegram ở giai đoạn truy cập sớm, Android đang xây dựng.', when: 'monitor' },
      { p: 'Hôm nay có trên mọi trình duyệt, dạng ứng dụng web và bản điện thoại; Windows ở giai đoạn truy cập sớm, Android và bot Telegram đang xây dựng.', when: '!monitor' },
      {
        more: 'Từng ứng dụng và trạng thái',
        body: [{ p: 'rxn.gg chạy trên mọi trình duyệt, trên máy tính hay điện thoại, và cài được dưới dạng ứng dụng web từ [rxn.gg/apps](/apps). Bản cho điện thoại, ứng dụng Android cho Seeker, ứng dụng Windows và bot Telegram được mô tả kèm trạng thái của từng thứ trong [Điện thoại & ứng dụng](/docs/apps).' }],
      },
      { h2: 'Hôm nay', id: 'today' },
      { p: 'rxn.gg/today: hôm nay nên xem gì, và danh sách trong ngày của bạn.' },
      { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!today' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Thị trường trong một dòng** — BTC và biến động của nó, tỷ lệ thị trường đang tăng, cùng phí funding cao nhất và phe đang trả phí đó. Khi phần lớn thị trường tăng và BTC không giảm (hoặc ngược lại), thị trường có một hướng; nếu không, trang cho biết không có hướng chung — hôm nay hãy chọn lọc.',
              '**Sự kiện** — lạm phát, việc làm, quyết định của Fed tại Mỹ, báo cáo dầu thô và kết quả kinh doanh công ty trong hôm nay và ngày mai, theo ngày địa phương của bạn: có giờ nếu lịch có, nếu không thì trước giờ mở cửa thị trường Mỹ, sau giờ đóng cửa hoặc chỉ ghi ngày.',
              '**Đáng xem hôm nay** — từ ba đến năm thị trường trong crypto, cổ phiếu, chỉ số và hàng hóa, xếp theo điểm sôi động của Bộ lọc (khối lượng, biến động giá, phí funding, hợp đồng mở, mức giá); thị trường có sự kiện riêng hôm nay được cộng thêm vài điểm, và tối đa hai chỗ được giữ cho một cổ phiếu, chỉ số hoặc hàng hóa đang sôi động.',
              '**Lý do và điểm phá vỡ** — một lý do dễ hiểu, đường giá 24 giờ qua và nơi tình huống kết thúc: qua mép xa của mức giá, hoặc qua đáy (đỉnh) 4 giờ sau biến động lớn — không bao giờ gần hơn độ nhiễu thị trường. Lý do không có hướng thì hiện biên độ 4 giờ.',
              'Không phải tín hiệu mua hay bán: **Chi tiết** cho thấy số liệu phía sau.',
              '**Kết quả đọc giữ nguyên** — được lấy một lần khi dữ liệu các thị trường đã về; giá, lý do và biểu đồ vẫn cập nhật trực tiếp, còn danh sách thị trường giữ nguyên cho đến khi bạn bấm **Đọc lại**.',
              '**Danh sách hôm nay** — từ một đến ba thị trường, lưu trên thiết bị này: được ghim bằng ★ trong terminal và trên Bàn Scalp, chỉ cách biểu đồ một lần chạm.',
              '**Quy tắc của tôi hôm nay** — rủi ro mỗi lệnh, giới hạn lỗ trong ngày và «Chỉ theo kế hoạch», đúng như bạn đặt trong Quy tắc của tôi; **Sửa** mở cùng màn hình đó. Ở đây không áp thêm điều gì mới.',
              '**Miễn phí** — không cần gói đăng ký; dữ liệu là của chính Hyperliquid.',
            ],
          },
        ],
      },
    ],
  },

  account: {
    title: 'Tài khoản & tiền',
    description: 'Nạp từ mọi chain hoặc từ Arbitrum, rút về mọi chain, tài khoản hợp nhất của Hyperliquid, cùng swap và bridge trên rxn.gg/bridge kèm các loại phí.',
    lead: 'Tài khoản của bạn chính là tài khoản Hyperliquid: RXN giúp nạp vào, rút ra và không giữ tiền trên đường đi.',
    blocks: [
      {
        steps: [
          { title: 'Nạp', text: 'Mọi token từ mọi chain về dưới dạng USDC. RXN không thu phí.' },
          { title: 'Giao dịch', text: 'Số USDC đó là ký quỹ của bạn. Khung đặt lệnh cho thấy phần khả dụng.' },
          { title: 'Rút', text: 'Về mọi chain, bất cứ lúc nào. Ví của bạn ký, không bao giờ là khóa RXN.' },
        ],
      },
      {
        flow: [
          { title: 'Mọi chain, mọi token', text: 'Solana, Ethereum, Base, Arbitrum và nhiều chain khác.' },
          { title: 'Relay hoặc Arbitrum', text: 'Một tuyến bạn thấy đầy đủ trước khi ký.' },
          { title: 'Tài khoản Hyperliquid của bạn', text: 'USDC, sẵn sàng làm ký quỹ.' },
        ],
        caption: 'Một lần nạp, từ đầu đến cuối. Lệnh rút đi ngược lại đúng con đường đó, do ví của bạn ký.',
      },
      { h2: 'Tài khoản Hyperliquid của bạn', id: 'hl-account' },
      { p: 'Mỗi ví có một tài khoản trên Hyperliquid, và USDC trong đó là ký quỹ của bạn. [rxn.gg/portfolio](/portfolio) hiển thị tất cả.' },
      {
        more: 'Số dư trên các sàn khác',
        body: [{ p: 'Với tài khoản hợp nhất (hầu hết tài khoản mới), chính số USDC đó cũng là ký quỹ của các sàn HIP-3 thanh toán bằng USDC, như trade[XYZ]. Với tài khoản tiêu chuẩn, mỗi sàn giữ số dư USDC riêng: khung đặt lệnh cho thấy tiền ở đâu, bao nhiêu và chuyển chỉ với một chữ ký. Sàn thanh toán bằng token khác thì cần chính token đó. Terminal hiển thị số dư, phần khả dụng và phần đang giữ làm ký quỹ trong menu tài khoản và tại [rxn.gg/portfolio](/portfolio) — mọi số dư, vị thế, lệnh, giao dịch, khoản funding, lần nạp và rút, đọc thẳng từ Hyperliquid.' }],
      },
      { h2: 'Tài khoản hợp nhất', id: 'unified' },
      { p: 'Hầu hết tài khoản mới là tài khoản hợp nhất: mỗi token một số dư, không cần chuyển gì giữa “spot” và “vĩnh cửu”.' },
      {
        more: 'Ký quỹ được tính thế nào',
        body: [{ p: 'Với tài khoản **hợp nhất**, mỗi token có một số dư spot, và USDC trong đó là ký quỹ cho hợp đồng vĩnh cửu của Hyperliquid và cho các sàn HIP-3 thanh toán bằng USDC. Phần khả dụng là số dư trừ đi phần vị thế và lệnh đang mở giữ lại. RXN đọc chế độ tài khoản của bạn và tính ký quỹ đúng như Hyperliquid tính.' }],
      },
      {
        more: 'Với tài khoản tiêu chuẩn',
        when: 'trading',
        body: [
          { p: 'Khi số dư riêng của một thị trường trống còn USDC của bạn ở nơi khác, khung đặt lệnh cho thấy tiền ở đâu, bao nhiêu và đưa về chỉ với một chữ ký. Cách này dùng được trên mọi thị trường: cổ phiếu, chỉ số, vàng và perp của chính Hyperliquid.' },
          { ul: ['**Một số dư** chuyển toàn bộ tài khoản sang tài khoản hợp nhất, nên không cần chuyển gì nữa. Hyperliquid khuyên đa số mọi người dùng và giới hạn ở {unifiedActions} thao tác mỗi ngày, vì vậy bot khối lượng lớn nên giữ chế độ tiêu chuẩn. RXN không bao giờ đề xuất chế độ này cho địa chỉ builder của mình: Hyperliquid chỉ trả phí builder ở chế độ tiêu chuẩn.', '**Chuyển** gửi số tiền bất kỳ, hoặc tất cả, từ tài khoản chính, spot hay sàn khác sang thị trường đó. Không có gì khác thay đổi và RXN không thu phí.'] },
          { p: 'Cả hai đều do ví của bạn ký, và chỉ khi bạn bấm. Khóa RXN không ký việc nào.' },
        ],
      },
      { h2: 'Nạp', id: 'deposit' },
      { p: 'Mở **Nạp** trong menu tài khoản: mọi token từ mọi mạng, hoặc USDC từ Arbitrum theo cách chính thức.' },
      { note: 'Gửi dưới {arbitrumMin} vào cầu của Hyperliquid trên Arbitrum sẽ bị mất: Hyperliquid không ghi có khoản đó.', tone: 'warn' },
      { note: 'Nạp từ mọi chain qua Relay chưa được bật trên trang này.', tone: 'off', when: '!bridge' },
      {
        more: 'Hai cách, thời gian và phí',
        body: [
          { scheme: 'money', labels: ['Ví của bạn trên Arbitrum', 'Tài khoản Hyperliquid của bạn', 'Nạp · từ {arbitrumMin} · ~1 phút', 'Rút · phí {hlWithdrawFee} · ~5 phút'], caption: 'Đường chính thức cả hai chiều: ví của bạn ký từng lần, phí rút là của Hyperliquid, và RXN không lấy gì.' },
          { p: 'Khi đã kết nối ví, **Nạp** mở ra một thẻ duy nhất. Tiền đã có trong tài khoản Hyperliquid: **Giao dịch tại đây** bật giao dịch, không cần nạp. Tiền nằm trong ví: RXN đọc Arbitrum, Base, Ethereum, Solana và các mạng khác mà nó hỗ trợ, báo giá số dư rẻ nhất (USDC trước) và đề xuất **Chuyển $100 và giao dịch**; chi phí, số tiền tối thiểu sẽ về, thời gian và số chữ ký hiện rõ trước khi bấm. Giao dịch được bật trong cùng luồng, và lệnh mở ra với số tiền đã về. Mọi cách khác nằm trong **Cách khác**.', when: 'bridge' },
          {
            when: 'bridge',
            table: {
              head: ['Cách', 'Từ', 'Nhận được', 'Thời gian', 'Phí'],
              rows: [
                ['**Mọi mạng** (Relay)', 'Mọi token trên mọi chain Relay hỗ trợ — Solana, Ethereum, Base, Arbitrum, Robinhood Chain và nhiều chain khác', 'USDC trong tài khoản Hyperliquid của bạn', 'Thường từ vài giây đến vài phút', 'RXN 0. Phí Relay và phí mạng hiện trước khi bạn ký'],
                ['**Arbitrum · chính thức**', 'USDC trên Arbitrum', 'USDC trong tài khoản Hyperliquid của bạn', 'Khoảng một phút', 'RXN 0. Gas Arbitrum trả bằng ETH. Tối thiểu {arbitrumMin}'],
              ],
            },
          },
          { p: 'Với **Mọi mạng**, bạn chọn chain và token, nhập số tiền và ký một lần (hai lần nếu token cần duyệt trước). Một solver trả USDC vào tài khoản của bạn; nếu lệnh không được khớp, tiền được hoàn về chain đã gửi. Lần nạp đầu tiên vào tài khoản Hyperliquid mới có kèm phí kích hoạt một lần $1 của chính Hyperliquid.', when: 'bridge' },
          { p: 'Cửa sổ Nạp không cho bạn gửi ít hơn {arbitrumMin} vào cầu của Hyperliquid trên Arbitrum.' },
        ],
      },
      {
        more: 'Từ sàn giao dịch, và các coin như BTC',
        body: [
          { p: 'Từ một sàn giao dịch, hãy rút USDC về địa chỉ ví của bạn trên Arbitrum (hoặc chain khác), rồi nạp như trên. Đừng bao giờ gửi thẳng từ sàn vào hợp đồng cầu của Hyperliquid: Hyperliquid ghi có cho bên gửi, và bên gửi sẽ là sàn.' },
          { p: 'BTC, ETH, SOL gốc và các coin khác cũng có thể vào qua **Unit**, lớp tài sản của Hyperliquid, dưới dạng UBTC, UETH, USOL trên spot. RXN giữ cách này trong mã nguồn nhưng hiển thị hai cách ở trên, vì chúng cho bạn USDC — tức ký quỹ — ngay lập tức.' },
        ],
      },
      { h2: 'Email và thẻ', id: 'email-card' },
      { p: 'Chưa có ví? **Tiếp tục bằng email** mở một ví thuộc về bạn, và **Trả bằng thẻ** mua USDC vào ví đó.' },
      { note: 'Đăng nhập bằng email và trả bằng thẻ chưa được bật trên trang này.', tone: 'off', when: '!privy' },
      {
        more: 'Cách hoạt động và chi phí',
        body: [
          {
            ul: [
              '**Đăng nhập** — nhập email và sáu chữ số được gửi tới đó, hoặc dùng Google. Lần đầu, một ví được tạo cho bạn và luôn là ví đó. Trong RXN cho Android chỉ có đăng nhập bằng email.',
              '**Ví là của bạn** — khóa của ví do Privy giữ ở dạng niêm phong, không phải RXN. Ví không có cửa sổ riêng, nên chỉ điều bạn vừa bấm mới được ký lặng lẽ: khóa giao dịch của RXN, phí của RXN và lần chuyển của thẻ. Mọi thứ khác đều hiện trước trong cửa sổ riêng của RXN, kèm số tiền và người nhận. **Xuất khóa** trong tài khoản hiển thị khóa, và với khóa đó ví mở được trong MetaMask hoặc Rabby.',
              '**Bước thứ hai** — email của bạn mở ví, nên ai đọc được hộp thư cũng có thể mở nó. Trước khi tiền rời tài khoản, trước khi bật giao dịch trên một trình duyệt và trước khi hiện khóa, RXN hỏi mã từ ứng dụng xác thực.',
              'RXN đề nghị bạn thêm mã ngay sau lần đăng nhập đầu tiên; trước đó, tiền không vào ví cũng không rời tài khoản, và khóa không hiện ra. Tiền rút đi tới địa chỉ bạn nhập.',
              '**Trả bằng thẻ** — chọn số tiền và cửa sổ MoonPay mở ra: cửa sổ này hiển thị phí riêng và nhận thẻ. Ở lần trả đầu tiên, MoonPay xác minh danh tính của bạn. USDC về ví của bạn trên Arbitrum trong vài phút. Nơi có cả Meld, hãy chọn Meld phía trên số tiền để trả bằng đô la hoặc euro: cửa sổ của Meld hoạt động y như vậy.',
              '**Vào tài khoản, không tốn gas** — khi USDC về, một nút ghi sẵn số tiền sẽ chuyển nó: một chữ ký, và vài giây sau tiền đã ở tài khoản Hyperliquid của bạn. Không có gì tự chuyển. Chi phí hiện trước khi bạn trả tiền: khoảng một xu, hoặc khoảng $1,20 ở lần đầu, đã gồm $1 Hyperliquid thu cho tài khoản mới. RXN không thu phí. Trả bằng thẻ bị ẩn ở nơi RXN không được cung cấp; MoonPay quyết định thẻ và quốc gia mà họ phục vụ.',
            ],
          },
        ],
      },
      { h2: 'Rút', id: 'withdraw' },
      { p: 'Mở **Rút** bên cạnh Nạp. Ví của bạn ký lệnh rút; RXN không thể chặn hay giữ lệnh rút.' },
      {
        more: 'Hai cách, thời gian và phí',
        body: [
          { p: 'Cửa sổ cho biết số tiền bạn rút được ngay: phần vị thế và lệnh đang mở giữ làm ký quỹ sẽ ở lại. Có hai tab:', when: 'withdraw' },
          {
            when: 'withdraw',
            table: {
              head: ['Cách', 'Đến', 'Thời gian', 'Phí'],
              rows: [
                ['**Mọi mạng** (Relay)', 'Mọi chain và token Relay hỗ trợ, về ví của chính bạn hoặc địa chỉ khác', 'Thường từ vài giây đến vài phút', 'RXN {bridgeBridge} khi USDC chuyển thành USDC trên chain khác, {bridgeSwap} khi đổi token. Phí Relay và phí mạng hiện trước khi bạn ký'],
                ['**Arbitrum · chính thức**', 'USDC trên Arbitrum, về cùng ví', 'Khoảng 5 phút', 'Hyperliquid {hlWithdrawFee}. RXN 0'],
              ],
            },
          },
          { p: 'Chính ví của bạn ký lệnh rút — khóa RXN không ký được. Nếu số tiền lớn hơn phần khả dụng, cửa sổ sẽ cho biết phần khả dụng là bao nhiêu và việc đóng hoặc giảm vị thế sẽ giải phóng thêm.', when: 'withdraw' },
          { note: 'Với tài khoản hợp nhất, Relay coi USDC spot là một tài sản riêng, nên lệnh rút USDC sang USDC có thể được báo giá theo mức phí swap. Báo giá ghi rõ phí RXN trước khi bạn ký.', tone: 'info', when: 'withdraw' },
          { p: 'Bạn cũng luôn có thể rút tại app.hyperliquid.xyz bằng cùng ví.' },
        ],
      },
      { h2: 'Bridge & Swap', id: 'bridge' },
      { p: '[rxn.gg/bridge](/bridge) chuyển token giữa các chain và vào Hyperliquid, mọi khoản phí hiện trước khi bạn ký.', when: 'bridge' },
      { note: 'rxn.gg/bridge chưa được bật trên trang này.', tone: 'off', when: '!bridge' },
      {
        when: 'bridge',
        more: 'Các tuyến và phí RXN trên từng tuyến',
        body: [
          { p: 'Swap trên một chain, bridge giữa các chain, nạp vào tài khoản Hyperliquid hoặc rút ra, theo tuyến của Relay, ngay trong cửa sổ của RXN.' },
          {
            table: {
              head: ['Tuyến', 'Ví dụ', 'Phí RXN', 'Trên {exBridgeSize}'],
              rows: [
                ['Nạp vào Hyperliquid', 'Mọi token → USDC trong tài khoản của bạn', '0', '$0'],
                ['Bridge — cùng token sang chain khác', 'USDC trên Base → USDC trên Arbitrum', '{bridgeBridge}', '{exBridgeBridge}'],
                ['Swap — đổi token', 'ETH → USDC trên Base; SOL → ETH', '{bridgeSwap}', '{exBridgeSwap}'],
              ],
            },
          },
          { p: 'Phí của Relay, phí mạng, gas trên chain đích, tác động giá, tổng chi phí và số tiền tối thiểu bạn nhận được hiện từng dòng trước khi bạn ký. Các chain chính đứng đầu — Solana, Robinhood Chain, Hyperliquid, Ethereum, Base, Arbitrum — còn mọi chain khác Relay hỗ trợ thì tìm bằng ô tìm kiếm. **Lịch sử chuyển của bạn** liệt kê mọi lệnh ví của bạn đã tạo trên Relay, ở đây hay nơi khác: hoàn tất, đang xử lý, thất bại hoặc đã hoàn tiền.' },
        ],
      },
      {
        more: 'RXN kiểm tra gì trước khi bạn ký',
        body: [
          { p: 'RXN không tin lời Relay một cách mặc nhiên. Trước khi ví của bạn thấy một bước, RXN giải mã bước đó và từ chối toàn bộ tuyến nếu có bước nào làm điều RXN không đọc được:' },
          {
            ul: [
              'lệnh duyệt chỉ đúng số tiền, chỉ cho hợp đồng kế tiếp;',
              'khoản gửi vào depository của Relay đúng số tiền, với bạn là người gửi;',
              'lệnh swap được dựng lại từng byte: phí Relay trong mức trần, hợp đồng swap lấy từ registry của chính 0x, số tiền tối thiểu nhận được ít nhất bằng số đã hiển thị, đầu ra về bạn;',
              'trên Solana, chỉ chương trình của Relay hoặc Jupiter, bạn là authority duy nhất, không có phí nền tảng ẩn, đầu ra về tài khoản của chính bạn, phí ưu tiên không quá 0,005 SOL;',
              'từ Hyperliquid, đúng số tiền vào depository của Relay;',
              'địa chỉ Bitcoin được kiểm tra bằng checksum; hợp đồng của Relay được cố định trong mã của RXN, không bao giờ lấy từ phản hồi của Relay;',
              'tác động giá trên 30% hoặc mức sàn dưới 90% số tiền Relay báo sẽ đến — bị từ chối.',
            ],
          },
          { p: 'Giới hạn: không swap trên chain mà 0x không có tuyến (HyperEVM có bridge và nạp, không có swap); Bitcoin chỉ làm chain đích; chưa hỗ trợ Tron, TON và XRP.' },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'HYPE và USDC giữa Elysium, tài khoản Hyperliquid của bạn và các chain khác trên [rxn.gg/bridge](/bridge), qua Relay.', when: 'bridgeElysium' },
      { note: 'Elysium trên rxn.gg/bridge đang được xây dựng và chưa được bật trên trang này.', tone: 'off', when: '!bridgeElysium' },
      { note: 'Rời Elysium, bạn thấy hai mức giá trước khi ký: tuyến nhanh qua Relay và cầu riêng của Elysium.', tone: 'warn', when: 'bridgeElysium' },
      {
        more: 'Elysium là gì, cách rút ra và phí của RXN',
        body: [
          { p: 'Elysium là L2 của Kinetiq trên Hyperliquid, chain 99901, dùng HYPE làm gas. Chain 1339 của Vulcan Forged cũng tên là Elysium, nhưng đó là một chain khác.' },
          { p: 'Có hai cách rời Elysium, và báo giá cho thấy cả hai trước khi bạn ký. Cách nhanh là tuyến của Relay: một solver trả cho bạn ngay trên chain kia và lấy giá của họ cho việc đó — con số của chính báo giá, kèm một dòng màu vàng khi nó vượt {elysiumExitWarn}. Tuyến đi từ hoặc đến Elysium mà sẽ tốn của bạn hơn {elysiumMaxLoss} thì không được cung cấp. Cầu riêng của Elysium mất khoảng {elysiumExitDays} ngày và không thu phí tốc độ; RXN không gửi qua cầu đó thay bạn.' },
          { p: 'Phí của RXN giống như trên cầu: 0 khi vào tài khoản Hyperliquid của bạn, {bridgeBridge} khi HYPE hoặc USDC sang cùng token trên chain khác, {bridgeSwap} khi đổi token. Swap trên Elysium chỉ đi qua 0x, hợp đồng được đọc từ sổ đăng ký của chính 0x trên đó; mọi bước đều được kiểm tra trước khi bạn ký, như trên mọi chain.' },
        ],
      },
      { h2: 'Kiếm', id: 'earn' },
      { p: '[rxn.gg/earn](/earn): các pool của Hyperliquid — HLP, staking HYPE, vault của trader — mỗi pool kèm lợi suất, thời gian khóa và rủi ro.', when: 'earn' },
      { note: 'rxn.gg/earn chưa được bật trên trang này.', tone: 'off', when: '!earn' },
      { note: 'Nạp và staking mở trên RXN sau khi kiểm tra trên testnet. Trước đó, nút của mỗi pool mở nó trên Hyperliquid.', tone: 'warn', when: 'earn' },
      {
        more: 'Các pool, thời gian khóa và cách tính các con số',
        body: [
          {
            ul: [
              '**HLP** — vault của chính Hyperliquid: tạo lập thị trường và tiếp nhận các vụ thanh lý. Con số của nó là 30 ngày gần nhất đúng như đã diễn ra, bên cạnh là cùng nhịp đó quy ra một năm. Bạn có thể rút 4 ngày sau lần nạp gần nhất. Rủi ro: Trung bình.',
              '**Staking HYPE** — ủng hộ một validator để nhận thưởng bằng HYPE, theo tỷ lệ Hyperliquid đặt từ tổng lượng stake, trừ hoa hồng của validator. Stake của bạn vẫn là HYPE, nên giá trị bằng đô la biến động theo giá HYPE; rút ra mất 1 ngày khỏi validator và 7 ngày trong hàng chờ, tối đa 5 lệnh rút chờ cùng lúc. Rủi ro: Trung bình.',
              '**Vault của trader** — mọi vault mở trong nhóm lớn nhất đã chạy ít nhất một tháng, từ lớn đến nhỏ; khoản lỗ hiện rõ như khoản lãi: 30 ngày gần nhất của từng vault đối với người gửi, đã trừ 10% lợi nhuận của người dẫn, không bao giờ quy ra năm. Bạn có thể rút 1 ngày sau lần nạp gần nhất. Rủi ro: Cao.',
              '**Mỗi vault một lần khóa** — mỗi lần nạp mới khóa lại toàn bộ số tiền trong vault đó.',
            ],
          },
          { p: 'Tiền bạn đã nạp, số đã kiếm được và số có thể rút ngay được đọc từ dữ liệu công khai của Hyperliquid cho địa chỉ đã kết nối; không ký gì cả. Kết quả quá khứ, không phải lời hứa: pool có thể thua lỗ.' },
        ],
      },
    ],
  },

  trading: {
    title: 'Giao dịch',
    description: 'Lệnh, khung đặt lệnh đơn giản, đòn bẩy đến mức tối đa của thị trường, ký quỹ, thanh lý, Guard, funding, giờ giao dịch và cuối tuần trên RXN.',
    lead: 'Một khung đặt lệnh cho mọi thị trường Hyperliquid: phí, giá thanh lý và rủi ro hiện rõ trước khi bấm nút.',
    blocks: [
      {
        steps: [
          { title: 'Chọn thị trường và chiều', text: '**Long** lãi khi giá tăng, **Short** lãi khi giá giảm.' },
          { title: 'Nhập số tiền', text: 'Tiền của chính bạn; vị thế nó mở hiện bên dưới. Đòn bẩy mặc định là {defaultLeverage}.' },
          { title: 'Xem dòng trên nút, rồi gửi', text: 'Phía trên nút: giá thanh lý và phí; phần còn lại trong **Chi tiết**.' },
        ],
      },
      {
        shot: 'ticket2',
        caption: 'Khung đặt lệnh BTC: Long hoặc Short, tiền của bạn và dòng phía trên nút.',
        alt: 'Khung đặt lệnh RXN cho BTC: ký quỹ cô lập 5× và công tắc Guard, Long và Short, xu hướng 1 giờ, 4 giờ và 1 ngày, $250 tiền của chính bạn đã nhập và bên dưới, trong cùng khung, vị thế nó mở ở 5× cùng số coin, các phần nhanh từ 25 đến 100%, Thêm tùy chọn, dòng giá thanh lý và phí gồm cả phần của RXN, và nút Long ghi tiền của bạn và vị thế.',
      },
      { h2: 'Giờ giao dịch và cuối tuần', id: 'hours' },
      { p: 'Mọi thị trường giao dịch suốt ngày đêm, kể cả cổ phiếu Mỹ: giá vẫn chạy khi sàn New York đóng cửa.' },
      { note: 'Lúc sàn mở cửa, giá cổ phiếu có thể nhảy qua lệnh dừng của bạn. Khi đó lệnh dừng khớp ở mức giá kế tiếp.', tone: 'warn' },
      {
        more: 'Giờ mở cửa của sàn và lịch sự kiện',
        body: [
          { p: 'Hợp đồng vĩnh cửu trên Hyperliquid giao dịch suốt ngày đêm, mọi ngày — cổ phiếu và chỉ số Mỹ cũng vậy, kể cả khi Sở Giao dịch Chứng khoán New York đóng cửa (sàn này mở 09:30–16:00 giờ New York vào ngày thường). Terminal cho biết NYSE đang mở hay đóng, các ngày nghỉ lễ và ngày đóng cửa sớm.' },
          { p: '**Lịch** bên cạnh khung đặt lệnh liệt kê những gì làm thị trường ngoài crypto biến động: báo cáo lợi nhuận doanh nghiệp, lạm phát Mỹ (CPI) và báo cáo việc làm lúc 08:30 giờ New York, quyết định của Cục Dự trữ Liên bang lúc 14:00. Trước sự kiện, khung đặt lệnh cảnh báo và khuyên dùng đòn bẩy thấp hơn: {eventEarnings} qua kỳ báo cáo lợi nhuận, {eventMacro} qua báo cáo vĩ mô, {eventClosed} qua phiên đóng cửa. Đây là lời khuyên, không phải dự báo.' },
        ],
      },
      { h2: 'Lệnh', id: 'orders' },
      { p: '**Thị trường** khớp ngay, **Limit** chờ ở giá của bạn, **Stop** kích hoạt khi giá chạm mức bạn đặt.' },
      {
        more: 'Mọi loại lệnh và ba cách đặt khối lượng',
        body: [
          {
            table: {
              head: ['Lệnh', 'Cách hoạt động'],
              rows: [
                ['Thị trường', 'Khớp ngay ở các mức giá tốt nhất trong sổ lệnh, trong phạm vi {marketSlippage} quanh giá giữa; phần không khớp được ở đó sẽ bị hủy.'],
                ['Limit', 'Chờ ở mức giá của bạn. **GTC** — đến khi khớp hoặc bị hủy; **IOC** — khớp phần có thể khớp ngay và hủy phần còn lại; **Post only** — chỉ nằm chờ trong sổ lệnh, không bao giờ lấy thanh khoản (lệnh do bạn tự đặt thì không trả phí cho RXN).'],
                ['Stop', 'Trở thành lệnh thị trường (hoặc limit) khi giá chạm mức kích hoạt của bạn.'],
                ['TP / SL', 'Chốt lời và dừng lỗ gắn với lệnh, cho phần được mở. Khi đã có vị thế trên thị trường, phiếu lệnh cũng đặt TP/SL của chính vị thế — cho toàn bộ hoặc từng phần, không cần lệnh mới.'],
                ['Chỉ giảm', 'Chỉ làm vị thế của bạn nhỏ lại, không bao giờ mở hay đảo chiều vị thế.'],
              ],
            },
          },
          { p: 'Bên cạnh Thị trường và Limit, **Thêm** chứa Scale, TWAP, Chase, Stop và trailing stop trên vị thế của bạn. [Công cụ](/docs/tools).', when: 'ticket2' },
          { p: '**Algo** chứa Chase, Scale, trailing stop và TWAP. [Công cụ](/docs/tools).', when: '!ticket2' },
          { p: 'Bạn có thể đặt khối lượng lệnh theo ba cách: **Ký quỹ** (số USDC bạn bỏ ra, đã gồm phí), **Khối lượng** (theo coin) hoặc **Rủi ro** (số tiền bạn mất nếu lệnh dừng lỗ khớp đúng giá đã đặt — khung đặt lệnh tự tính khối lượng; giá nhảy vượt qua mức dừng có thể khiến bạn mất nhiều hơn). Lệnh tối thiểu của Hyperliquid là {minOrder}.', when: '!ticket2' },
          { p: 'Bạn nhập số tiền theo ba cách, từ menu ở cuối ô: **Tiền của tôi** (ký quỹ, số USDC bạn bỏ ra), **Quy mô vị thế** (tiền của bạn nhân đòn bẩy) hoặc **Số coin**. 25 · 50 · 75 · 100% là các phần của số tiền khả dụng. Đặt khối lượng theo **Rủi ro** vẫn nằm trong khung đặt lệnh của Demo. Lệnh tối thiểu của Hyperliquid là {minOrder}.', when: 'ticket2' },
          { p: 'Với thị trường giao dịch trên nhiều sàn, một dòng dưới số tiền cho biết vào lệnh với khối lượng của bạn rẻ nhất ở đâu, kèm phần so sánh bên cạnh. [Sàn tốt nhất](/docs/markets#venue).', when: 'venueLine' },
        ],
      },
      { h2: 'Khung đặt lệnh đơn giản', id: 'simple' },
      { p: 'Một ô số tiền và hai nút: “Mua NVDA $50”, đòn bẩy 1× và ký quỹ riêng.' },
      {
        more: 'Cách hoạt động',
        body: [
          { p: 'Trên trang này, tiền thật giao dịch trong [khung đặt lệnh mới](/docs/start#switches), còn khung đặt lệnh đơn giản mở trong Demo.', when: 'simpleDemo' },
          { note: 'Khung đặt lệnh đơn giản chưa được bật trên trang này.', tone: 'off', when: '!simple' },
          { p: 'Với giao dịch đầu tiên, khung đặt lệnh đầy đủ hỏi quá nhiều. Khung đặt lệnh đơn giản chỉ giữ một ô — số tiền bạn bỏ vào — và hai nút, **Mua** và **Bán** (**Long** và **Short** với tiền mã hóa), trên máy tính lẫn điện thoại.' },
          {
            ul: [
              '**Ba dòng dưới nút** — bạn có thể mất bao nhiêu, bạn sẽ trả bao nhiêu phí, và sàn gốc của thị trường có đang đóng cửa không.',
              '**An toàn theo mặc định** — đòn bẩy 1×, ký quỹ Isolated, lệnh thị trường trong mức trượt giá thông thường: bạn mất nhiều nhất là số tiền đã bỏ vào, cùng phí mở lệnh.',
              '**Guard chỉ ở nơi có thanh lý** — Lệnh mua ở 1× không có giá thanh lý, nên không có stop tự động nào được đặt. Lệnh bán thì có, gần gấp đôi giá vào lệnh. Với lệnh bán, Guard đóng vị thế trước khi bị thanh lý, nhưng giá nhảy vọt — lúc mở cửa, khi có tin — có thể khớp vượt qua nó. Nếu bạn đã tắt Guard trên thị trường này, **Bật** chỉ cách một chạm.',
              '**Các trường chuyên sâu chỉ cách một chạm** — loại lệnh, đòn bẩy, TP/SL và khối lượng theo coin mở khung đặt lệnh đầy đủ; con số ở hai khung là như nhau.',
              '**Dành cho ai** — người mới với hợp đồng vĩnh cửu, và bất kỳ ai muốn mua cổ phiếu ở 1× như trên ứng dụng môi giới.',
              '**Điện thoại chưa có ví** — thay cho hai nút là **Thử trong Demo** trước, **Kết nối ví** bên dưới; số tiền và các dòng của nó vẫn ở trên.',
            ],
          },
        ],
      },
      { h2: 'Lệnh thông minh', id: 'smart' },
      { p: 'Ở thẻ Thị trường, ba cách khớp cùng một lệnh — Thụ động, Cân bằng, Khẩn — mỗi cách kèm tổng chi phí cho khối lượng của bạn trước khi bấm.' },
      {
        more: 'Ba cách và chi phí của từng cách',
        body: [
          {
            table: {
              head: ['Cách', 'Gửi lệnh gì', 'Đánh đổi'],
              rows: [
                ['Thụ động', 'Một lệnh post only ở giá mua tốt nhất (giá bán tốt nhất khi bán)', 'Phí maker của Hyperliquid; lệnh chờ và có thể không bao giờ khớp nếu giá đi xa'],
                ['Cân bằng', 'Chase: post only ở giá tốt nhất, theo nó tới {chaseCap}; sau {smartTake} giây phần còn lại vào lệnh thị trường, không bao giờ vượt giá đó', 'Phí maker khi chờ, phí taker cho phần khớp ngay; chạy khi trang còn mở'],
                ['Khẩn', 'Lệnh thị trường ngay, trong {marketSlippage} quanh giá giữa', 'Khớp ngay; phí taker và trượt giá'],
              ],
            },
          },
          { p: 'Mỗi cách là một nút với tổng giá bằng đô la cho khối lượng bạn nhập và sổ lệnh lúc đó; dưới nút đã chọn, một dòng cho biết khả năng khớp và phí RXN.' },
          {
            ul: [
              'Sau dấu “i” cạnh “Cách khớp”: tổng giá theo điểm cơ bản, giá khớp, phí Hyperliquid và phí RXN của từng cách.',
              'Cân bằng hiện một khoảng: từ toàn bộ chờ ở giá tốt nhất đến toàn bộ được khớp ở cuối trên cùng sổ lệnh.',
              'Khi sổ lệnh quá mỏng cho khối lượng, nút nói rõ thay vì hiện con số. Mức phí RXN cho từng cách là mức trong [Phí](/docs/fees).',
            ],
          },
          { p: 'Cho đến khi bạn chọn, phiếu lệnh gửi lệnh thị trường như trước nay; lựa chọn của bạn được lưu trên thiết bị này. Cân bằng là Chase, nên không kèm TP/SL hay khối lượng theo rủi ro; muốn Chase với giá xấu nhất và thời gian của riêng bạn, dùng Chase trong **Thêm tùy chọn**. Đây là so sánh, không phải lời khuyên: sổ lệnh có thể biến động trước khi lệnh khớp.' },
        ],
      },
      { h2: 'Đòn bẩy và ký quỹ', id: 'leverage' },
      { p: 'Đòn bẩy nhân ký quỹ của bạn lên: {exMargin} ở {exLeverage} giữ một vị thế {exSize}, và lãi lẫn lỗ cũng lớn theo.' },
      { scheme: 'leverage', labels: ['Ký quỹ của bạn · {exMargin}', 'Vị thế của bạn · {exSize}', 'Đòn bẩy {exLeverage}'], caption: 'Mỗi thị trường có mức tối đa riêng. Trên {consentAbove}, khung đặt lệnh yêu cầu bạn xác nhận một lần.' },
      {
        more: 'Ký quỹ Isolated và Cross',
        body: [
          { p: 'RXN cung cấp mức tối đa riêng của từng thị trường trên Hyperliquid; mặc định bắt đầu ở {defaultLeverage}, và trên {consentAbove} khung đặt lệnh yêu cầu bạn tích “Tôi hiểu” một lần.' },
          { p: 'Trong khung đặt lệnh, bạn nhập tiền của chính mình, tức ký quỹ; bên dưới là vị thế nó mở và số coin. Dưới vị thế nhỏ nhất của Hyperliquid, {minOrder}, khung đặt lệnh cho biết cần bao nhiêu tiền của bạn để mở một vị thế với đòn bẩy hiện tại.' },
          {
            ul: [
              '**Isolated** (ký quỹ cô lập) — vị thế chỉ chịu rủi ro trên ký quỹ của chính nó. Bạn có thể thêm hoặc rút ký quỹ bằng ±. Đây là chế độ mặc định.',
              '**Cross** (ký quỹ chéo) — vị thế dùng toàn bộ tài khoản của bạn; một vị thế lỗ có thể kéo theo phần còn lại của tài khoản.',
              'Một số thị trường HIP-3 chỉ có Isolated. Vị thế giữ nguyên chế độ đã dùng khi mở.',
            ],
          },
        ],
      },
      { h2: 'Thanh lý', id: 'liquidation' },
      { p: 'Nếu khoản lỗ ăn mòn ký quỹ xuống mức ký quỹ duy trì, Hyperliquid đóng vị thế và bạn mất ký quỹ.' },
      {
        more: 'Giá thanh lý được tính thế nào',
        body: [{ p: 'Ký quỹ duy trì bằng một nửa ký quỹ ban đầu ở đòn bẩy tối đa của thị trường. Khi khoản lỗ kéo ký quỹ xuống mức đó, Hyperliquid đóng vị thế: đó là **thanh lý**. Khung đặt lệnh và vị thế hiển thị giá thanh lý; với Cross đây là giá ước tính (≈), vì nó phụ thuộc vào phần còn lại của tài khoản. RXN cảnh báo khi vị thế đã đi {riskWay} quãng đường tới thanh lý.' }],
      },
      { h2: 'Guard', id: 'guard' },
      { p: '**Guard** là lệnh dừng RXN đặt sẵn cho bạn, ở {guardWay} quãng đường tới thanh lý: giao dịch lỗ được đóng khi vẫn còn một phần ký quỹ.' },
      { scheme: 'guard', labels: ['Giá vào', 'Guard · {guardWay} quãng đường', 'Thanh lý'], caption: 'Giá giảm, Guard đóng vị thế tại mức của nó, và phần ký quỹ còn lại vẫn là của bạn.' },
      { note: 'Guard là một lệnh dừng, không phải sự bảo đảm: thị trường chạy nhanh hoặc phiên mở cửa sau cuối tuần có thể nhảy qua nó.', tone: 'warn' },
      {
        more: 'Guard nằm ở đâu và đi theo vị thế ra sao',
        body: [
          { p: 'Khi bạn mở một vị thế có thể bị thanh lý, RXN đặt một lệnh stop market chỉ giảm trên Hyperliquid cho toàn bộ vị thế, ở {guardWay} quãng đường từ giá vào tới giá thanh lý, và không bao giờ gần giá thanh lý hơn {guardRoom} giá. Nếu giá nhảy qua mức đó, vị thế đóng ở mức giá kế tiếp — hoặc bị thanh lý.' },
          {
            ul: [
              'Bật sẵn trên mọi thị trường. Tắt cho một thị trường chỉ bằng một chạm; thiết bị của bạn sẽ ghi nhớ.',
              'Guard đi theo vị thế: khi bạn thêm ký quỹ, đổi đòn bẩy hoặc khối lượng, RXN dời Guard theo — trong lúc RXN đang mở và giao dịch đang bật.',
              'Guard là một lệnh trên Hyperliquid: lệnh vẫn nằm đó kể cả khi bạn đóng RXN.',
              'Khi khớp, Guard trả phí RXN như một lệnh đóng ({feeStd}; {feeGrowth} trên thị trường ở chế độ tăng trưởng). Lịch sử ghi “Đóng bởi Guard”.',
            ],
          },
        ],
      },
      { h2: 'Giới hạn ngày của tài khoản', id: 'day-limit' },
      { p: 'Một giới hạn mỗi ngày cho cả tài khoản: lỗ, khối lượng, đòn bẩy — cho lệnh tay, thuật toán, bot và agent.' },
      {
        more: 'Chặn gì và không bao giờ chặn gì',
        body: [
          {
            ul: [
              '**Đặt một lần** — trong khung đặt lệnh, cho tài khoản này trên thiết bị này: mức lỗ tối đa trong ngày, khối lượng giao dịch tối đa và đòn bẩy cao nhất. Mỗi phần đều không bắt buộc.',
              '**Một cách tính** — giao dịch đã đóng, phí giao dịch và funding của mọi lệnh khớp từ nửa đêm trên thiết bị của bạn, dù ai giao dịch: bạn, thuật toán, grid hay agent của bạn. Vị thế đang mở được tính khi đóng.',
              '**Khi chạm giới hạn** — không mở thêm gì cho đến nửa đêm, dù từ khung đặt lệnh, thuật toán, grid hay agent. Khung đặt lệnh cho biết lý do, và trước đó cho biết còn lại bao nhiêu.',
              '**Chase hoặc grid đang chạy** — nhận biết giới hạn đã chạm chậm hơn tối đa {dayAlgoLag} giây so với lệnh bạn tự gửi.',
              '**Đường thoát không bao giờ bị chặn** — lệnh đóng, hủy, lệnh Chỉ giảm, dừng lỗ, Guard và Panic luôn đi qua. Lệnh đang chờ khớp không bị hủy thay bạn.',
              '**Siết ngay, nới từ mai** — giới hạn thấp hơn có hiệu lực ngay; giới hạn cao hơn, hoặc tắt, từ nửa đêm tiếp theo.',
              '**Agent của bạn** — khung đặt lệnh đưa một dòng cho cấu hình của nó (`RXN_MCP_DAY_LIMIT`), và `get_mandate` cho biết còn lại bao nhiêu.',
              '**Giới hạn của nó** — đây là quy tắc của RXN, không phải của Hyperliquid: lệnh đặt bằng ví của bạn trong ứng dụng riêng của Hyperliquid không bị nó chặn, và giá nhảy vẫn có thể gây lỗ vượt giới hạn.',
            ],
          },
        ],
      },
      { h2: 'Funding', id: 'funding' },
      { p: 'Mỗi giờ phía long trả cho phía short, hoặc ngược lại. Khung đặt lệnh cho biết vị thế của bạn sẽ trả hoặc nhận bao nhiêu.' },
      {
        more: 'Vì sao có funding và khi nào RXN cảnh báo',
        body: [{ p: 'Hợp đồng vĩnh cửu không có ngày đáo hạn; thay vào đó, mỗi giờ phía long trả cho phía short hoặc ngược lại một khoản theo **Funding Rate** để giữ giá hợp đồng gần với giá tài sản. Khối Funding so sánh các thị trường. RXN cảnh báo khi funding ngược chiều vị thế của bạn đạt {fundingAlert} mỗi giờ (khoảng 88% một năm).' }],
      },
      { h2: 'Xác nhận và công tắc an toàn', id: 'confirm' },
      { p: 'Khung đặt lệnh từ chối lệnh có chi phí chiếm hơn {costShare} ký quỹ. **Panic** đóng mọi thứ sau một lần xác nhận.' },
      {
        more: 'Mọi bước kiểm tra và công tắc',
        body: [
          {
            ul: [
              '**Dòng minh bạch** — phía trên nút bấm: giá thanh lý, chi phí, số tiền mất tại lệnh dừng, và tổng chi phí của giao dịch.',
              '**Kiểm tra chi phí** — nếu phí hai chiều, tác động giá và một ngày funding chiếm hơn {costShare} ký quỹ, khung đặt lệnh từ chối và yêu cầu giảm đòn bẩy.',
              '**Xem lại** — lệnh soạn trên biểu đồ mở một bước xem lại với “Phí · Thanh lý · Rủi ro” trước khi gửi.',
              '**Giao dịch một chạm** — gửi lệnh từ biểu đồ, sổ lệnh hoặc phím tắt mà không cần xem lại, trừ lệnh đầu tiên của phiếu được điền từ một liên kết. Tự tắt khi tải lại trang.',
              '**Cài đặt** (biểu tượng bánh răng) — yêu cầu xác nhận mỗi lần mở hoặc đóng, và “Giữ để đóng tất cả” cho Panic.',
              '**Panic** — đóng mọi vị thế, hủy mọi lệnh và dừng mọi TWAP, sau một lần xác nhận.',
              '**Sổ lệnh xa giá oracle** — khi Hyperliquid từ chối đóng theo giá thị trường vì giá quá xa oracle, chính lệnh đóng đó được gửi lại thành lệnh limit reduce-only trên sổ lệnh, cho nút Đóng ở dòng vị thế, Panic và Dừng tất cả và đóng vị thế của bot.',
            ],
          },
          { h3: 'Sổ lệnh xa giá oracle' },
          { p: 'Dòng thông báo cho biết phần nào vẫn mở đến khi khớp.' },
          {
            ul: [
              'Chỉ trong phạm vi 1 % so với giá mark: sổ lệnh xa hơn thì không đặt limit, và dòng thông báo nói lý do. Lần đóng tiếp theo thay lệnh limit đặt trước đó — một lệnh cho mỗi vị thế, không bao giờ lớn hơn vị thế.',
              'Bản sao cũng đóng như vậy, chỉ với coin của chính nó. Lệnh limit mới là lệnh lớn hơn trong hai lệnh: đóng 25 % sau khi đóng toàn bộ vẫn giữ toàn bộ, và dòng thông báo nêu cả hai khối lượng.',
              'Trong một tab, hai lệnh đóng trên cùng một thị trường đi lần lượt. Giữa các tab và cửa sổ, mỗi lệnh đọc lại danh sách lệnh ngay trước khi gửi limit và không đặt thêm cạnh lệnh đã có: khoảng hở hẹp lại nhưng không thể đóng hẳn, và cờ reduce-only của Hyperliquid vẫn không cho khớp quá vị thế.',
              'Khi limit của bản sao đang chờ trên sổ lệnh, bản sao không gửi lệnh đóng theo giá thị trường ở đó: limit đó được hủy trước, và lệnh đóng đi sau khi Hyperliquid cho biết đã khớp bao nhiêu.',
              'Khi không đặt được limit, «Dừng tất cả và đóng vị thế bot» nêu lý do: sổ lệnh cách giá mark quá xa, chưa đọc được sổ lệnh, hoặc không hủy được limit cũ. Người gác đêm của agent (MCP) cũng thay limit của mình theo cách đó.',
              '**Dừng tất cả và đóng vị thế bot** giữ nguyên limit của bản sao trên sổ lệnh: đó là lệnh đóng của bản sao, và dòng thông báo nói rằng nó đang chờ ở đó. Nếu limit đó chỉ phủ một phần coin của bản sao, phần còn lại đi theo giá thị trường; nếu ở đó cũng bị từ chối, một limit mới duy nhất thay chỗ nó cho toàn bộ coin của bản sao, không hơn.',
              'Nếu không đọc được các lệnh, không có gì của bản sao đi theo giá thị trường, và dòng thông báo nói điều đó. **Dừng tất cả** mà không đóng cũng giữ limit của bản sao trên sổ lệnh, và nói điều đó.',
              'Nếu limit của bản sao đã rời sổ lệnh mà các lần khớp chưa được đọc, số coin đó không được gửi theo giá thị trường, và dòng thông báo nói điều đó. Một limit mà Hyperliquid nói chưa từng được đặt thì không khớp gì cả.',
              'Một limit mà Hyperliquid nói đã khớp nhưng các lần khớp không đọc được trong 10 phút thì được tính là đã khớp ở giá của chính nó, và phí đến khi lần khớp được đọc: không có lời của Hyperliquid thì không giao dịch nào bị bịa ra.',
              'Nếu không đọc lại được các lệnh ngay trước khi gửi limit mới, limit vẫn được gửi và dòng thông báo nói điều đó. Một lệnh đóng bị treo giữ thị trường của nó tối đa 30 giây.',
            ],
          },
        ],
      },
    ],
  },

  markets: {
    title: 'Thị trường',
    description: 'Mọi thị trường trên RXN — crypto, cổ phiếu Mỹ, chỉ số, pre-IPO, vàng, dầu, ngoại hối — spot cạnh hợp đồng vĩnh cửu, kịch bản mùa báo cáo, sàn tốt nhất, rổ và cặp.',
    lead: 'Mọi thị trường Hyperliquid ở một nơi, cùng công cụ để giao dịch cổ phiếu, vàng và ngoại hối suốt ngày đêm.',
    blocks: [
      {
        steps: [
          { title: 'Tìm thị trường', text: 'Tìm theo tên, hoặc duyệt theo nhóm: cổ phiếu, vàng, ngoại hối, crypto.' },
          { title: 'So sánh các sàn', text: 'Cùng một cổ phiếu có thể giao dịch trên nhiều sàn.' },
          { title: 'Xem lịch', text: 'Báo cáo lợi nhuận và phiên đóng cửa được đánh dấu trước khi bạn giao dịch.' },
        ],
      },
      {
        flow: [
          { title: 'Hợp đồng vĩnh cửu Hyperliquid', text: 'BTC, ETH, SOL, HYPE và hàng trăm mã khác.' },
          { title: 'Sàn của các đội khác', text: 'Cổ phiếu, chỉ số, vàng, dầu và ngoại hối, do các đội khác triển khai.' },
          { title: 'Một danh sách trong RXN', text: 'Mỗi thị trường kèm sàn, nguồn giá và giờ giao dịch.' },
        ],
        caption: 'Thị trường mới hiện trong RXN ngay khi Hyperliquid niêm yết.',
      },
      { h2: 'Mọi thị trường', id: 'classes' },
      { p: 'Crypto, cổ phiếu Mỹ, chỉ số, pre-IPO, vàng, dầu, ngoại hối và lãi suất, từ mọi sàn trên Hyperliquid, trong một danh sách.' },
      { note: 'Thị trường pre-IPO không có giá từ sàn chứng khoán: nguồn giá riêng của sàn HIP-3 quyết định giá.', tone: 'warn' },
      {
        more: 'Nhóm thị trường, sàn và HIP-3',
        body: [
          {
            table: {
              head: ['Nhóm', 'Gồm', 'Ở đâu'],
              rows: [
                ['Crypto', 'BTC, ETH, SOL, HYPE và hàng trăm mã khác', 'Hợp đồng vĩnh cửu của chính Hyperliquid và các sàn HIP-3'],
                ['Cổ phiếu', 'Công ty Mỹ như NVDA, TSLA, AAPL', 'Các sàn HIP-3, ví dụ trade[XYZ]'],
                ['Chỉ số', 'S&P 500, Nasdaq 100 và các chỉ số khác', 'Các sàn HIP-3'],
                ['Pre-IPO', 'Công ty chưa niêm yết trên sàn chứng khoán', 'Các sàn HIP-3'],
                ['Hàng hóa', 'Vàng, bạc, dầu và nhiều loại khác', 'Các sàn HIP-3'],
                ['Ngoại hối', 'Cặp tiền tệ như EUR/USD', 'Các sàn HIP-3'],
                ['Lãi suất', 'Thị trường lãi suất', 'Các sàn HIP-3'],
              ],
            },
          },
          { p: 'Thị trường HIP-3 do một đội khác ngoài Hyperliquid triển khai (gọi là **sàn**), với tài sản thế chấp riêng, phí riêng cộng thêm phí của Hyperliquid và nguồn giá riêng. Khi cùng một tài sản giao dịch trên nhiều sàn, RXN hiển thị nó một lần kèm giá của từng sàn. Mọi thị trường đang giao dịch đều có trang riêng tại [rxn.gg/markets](/markets) ngay từ phút sàn niêm yết nó. Giờ giao dịch và cuối tuần: [Giao dịch](/docs/trading#hours).' },
        ],
      },
      { h2: 'Chọn thị trường', id: 'picker' },
      { p: 'Tên thị trường phía trên biểu đồ mở mọi thị trường thành một bảng: sắp xếp theo cột bất kỳ, xem vốn hóa, đánh dấu yêu thích.' },
      {
        more: 'Cột, sắp xếp, kích thước và nguồn',
        body: [
          {
            shot: 'picker',
            caption: 'Mọi thị trường trong một danh sách trên biểu đồ: tìm kiếm, chọn nhóm, sắp xếp theo cột bất kỳ, gắn sao thị trường bạn theo dõi.',
            alt: 'Danh sách thị trường RXN mở trên biểu đồ: ô tìm kiếm, các tab crypto, meme, cổ phiếu, chỉ số, pre-IPO, hàng hóa và ngoại hối, cùng các cột giá, thay đổi 24 giờ, vốn hóa, khối lượng, hợp đồng mở và funding.',
          },
          {
            ul: [
              '**Cột** — giá, biến động trong ngày, vốn hóa, khối lượng, hợp đồng mở và funding. Ẩn những cột không cần; khi cửa sổ hẹp, các cột bên phải lui ra trước.',
              '**Sắp xếp** — bấm tiêu đề cột: lớn nhất trước, bấm lần nữa nhỏ nhất trước, lần thứ ba về thứ tự thường theo khối lượng. Thị trường không có số đó luôn ở cuối, chiều nào cũng vậy.',
              '**Vốn hóa** — giá trực tiếp nhân với nguồn cung lưu hành. Crypto: CoinGecko, hoặc CoinPaprika nếu CoinGecko không có. Cổ phiếu Mỹ: số cổ phiếu đang lưu hành, mọi loại cộng lại, từ báo cáo 10-Q hoặc 10-K mới nhất của công ty trên SEC EDGAR. HYPE và PURR, khi cả hai đều không có: sổ sách của chính Hyperliquid. Chỉ số, hàng hóa, FX, lãi suất và quỹ hiện dấu gạch: không có nguồn thì không có số.',
              '**Kích thước** — kéo cạnh phải, cạnh dưới hoặc góc của cửa sổ; nhấp đúp để về kích thước thường. RXN lưu kích thước trên thiết bị này. Trên điện thoại, danh sách chiếm toàn màn hình.',
              '**Phím** — gõ để tìm, ↑ ↓ để di chuyển, Enter để mở, ← → cho các nhóm, Esc để đóng.',
            ],
          },
        ],
      },
      { h2: 'Giá trực tiếp', id: 'feed' },
      { p: 'Giá của mọi thị trường trên mọi sàn của Hyperliquid, khoảng mỗi giây một lần, từ một luồng duy nhất.' },
      {
        more: 'RXN đọc giá thế nào',
        body: [
          { p: 'Trên trang này, một luồng của Hyperliquid mang giá đánh dấu và giá giữa của mọi thị trường trên mọi sàn và chỉ gửi những gì thay đổi, khoảng mỗi giây một lần. Số liệu trong ngày của từng thị trường — khối lượng, funding, hợp đồng mở — đến cho tất cả các sàn trong một tin nhắn mỗi phút.', when: 'oneFeed' },
          { p: 'Chưa bật trên trang này: RXN hỏi từng sàn riêng lẻ, nên giá của các thị trường ngoài biểu đồ của bạn đến khoảng 12 giây một lần, và danh sách của mỗi sàn được đọc mỗi phút một lần.', when: '!oneFeed' },
          { p: 'Thị trường trên biểu đồ của bạn cập nhật từng giây trong cả hai trường hợp. Khi đã kết nối ví, cùng kết nối đó mang số dư và vị thế của bạn trên mọi sàn. Nếu một luồng hỏng, RXN tự quay lại hỏi từng sàn.' },
        ],
      },
      { h2: 'Kịch bản cho mùa báo cáo và cuối tuần', id: 'playbooks' },
      { p: 'Trước kỳ báo cáo lợi nhuận hay cuối tuần, một thẻ trên vị thế cổ phiếu cho biết điều gì có thể xảy ra và cái giá phải trả.' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Khi nào** — trên vị thế HIP-3, trước kỳ báo cáo lợi nhuận của công ty, trước khi thị trường Mỹ nghỉ cuối tuần hoặc nghỉ lễ; chỉ khi có ngày cập nhật từ một nguồn được nêu tên.',
              '**Thẻ nói gì** — chuyện gì xảy ra và khi nào; biến động bao nhiêu sẽ thanh lý vị thế này ở đòn bẩy hiện tại; Guard đang nằm ở đâu.',
              '**Bạn có thể làm gì** — mỗi lựa chọn là một khung đặt lệnh bình thường có bước xem lại: giảm đòn bẩy, dời lệnh dừng, phòng hộ bằng một sự kiện nếu có, hoặc để nguyên. Không lựa chọn nào làm tăng vị thế.',
              '**Sau sự kiện** — thẻ cho thấy điều đã xảy ra: có khoảng trống giá hay không, lệnh dừng có khớp không và khớp ở giá nào.',
            ],
          },
          { note: 'Lệnh dừng và Guard không bảo vệ bạn trước khoảng trống giá lúc mở cửa: giá có thể nhảy qua cả hai.', tone: 'warn' },
        ],
      },
      { h2: 'Tin tức và sự kiện cạnh biểu đồ', id: 'wire' },
      { p: 'Một dòng trên biểu đồ: điều mới trên thị trường; chạm để mở bảng tin.' },
      {
        more: 'Hiển thị gì',
        body: [
          {
            ul: [
              '**Từ lịch** — kết quả kinh doanh của công ty (Nasdaq), CPI, việc làm và quyết định của Fed ở Mỹ (BLS, Fed), lịch EIA và OPEC+ cho dầu, ngày nghỉ của sàn Mỹ (NYSE). Crypto không có, như trên lịch.',
              '**Từ Hyperliquid** — thị trường trong {wireListing} ngày đầu, phí funding vượt mức cao nhất hoặc dưới mức thấp nhất của tuần đã quyết toán, và cổ phiếu hay chỉ số biến động quá {wireMove} trong một ngày với {wireVolume} giao dịch.',
              '**Từ RXN** — bài viết trên [rxn.gg/news](/news) về thị trường đó và hồ sơ SEC mà biên tập viên RXN đã đọc.',
              '**Khoảng thời gian** — bảng tin lùi {wireBack} ngày và tới trước {wireAhead} ngày; dòng hiển thị trước những gì sắp đến hoặc vừa xảy ra trong một ngày.',
              '**Dòng khi không có gì mới** — dòng lặng lẽ hiển thị sự kiện gần nhất sắp tới; không có sự kiện nào thì dòng là lối vào bảng tin: **Tin tức và sự kiện** kèm số tin trong đó. Dòng không bao giờ biến mất nên biểu đồ không xê dịch; nguồn không phản hồi được đánh dấu bên cạnh.',
              '**Hai cách đọc** — câu đơn giản, hoặc danh sách dày với giờ chính xác và loại sự kiện. **Tất cả vị thế của tôi** gom mọi thị trường bạn đang nắm giữ vào một bảng tin. Mỗi dữ kiện mở được nguồn của nó.',
              '**Cho agent** — cùng các dữ kiện qua máy chủ MCP của RXN (`get_market_wire`) và tuyến REST `/v1/markets/BTC/wire`.',
            ],
          },
          { note: 'Dữ kiện kèm thời gian và nguồn: không phải lời khuyên hay dự báo.', tone: 'info' },
        ],
      },
      { h2: 'Mức giá trên biểu đồ', id: 'chart-levels' },
      { p: 'Nơi giá quay đầu, đường xu hướng, lệnh lớn.' },
      {
        more: 'Cách hoạt động',
        body: [
          { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!levels' },
          {
            ul: [
              '**Mức giá** — mức mà thị trường đã quay đầu ít nhất hai lần trên nến 1 giờ, 4 giờ hoặc nến ngày; đường kẻ ghi số lần. Những lần quay đầu ở gần cùng một giá được tính là một mức. Biểu đồ hiển thị hai mức gần nhất phía trên và phía dưới giá.',
              '**Cao nhất và thấp nhất ngày** — từ 00:00 UTC, theo cách Hyperliquid tính ngày.',
              '**Đường xu hướng** — đường nghiêng đi qua ba điểm quay đầu mà từ đó chưa giá đóng cửa nào vượt qua. Biểu đồ chưa vẽ được độ nghiêng: nó hiển thị giá hiện tại của đường, kèm ↗ hoặc ↘.',
              '**Lệnh lớn** — một mức trong sổ lệnh lớn ít nhất gấp năm lần mức thông thường và có giá trị bằng một phần khối lượng trong ngày, cách giá trong vòng 5%: số tiền, khoảng cách và thời gian nó đã đứng.',
              '**Thị trường thanh khoản thấp** — khi có quá ít giao dịch hoặc lịch sử còn ngắn, thẻ sẽ nói rõ và không vẽ gì.',
              '**Dữ liệu** — nến và sổ lệnh của chính Hyperliquid, do trình duyệt của bạn đọc; giao dịch luôn được ưu tiên. Lệnh lớn lấy từ sổ lệnh của thị trường trên màn hình khi sổ lệnh hoặc khung đặt lệnh của nó đang mở, hai mươi mức mỗi bên.',
              '**Trong bộ lọc thị trường** — danh sách Gần mức giá tại rxn.gg/screener: các thị trường cách một mức giá trong vòng {nearLevel}, gần nhất trước, mỗi biểu đồ kèm mức giá, khoảng cách và số lần chạm.',
              '**Dữ liệu bộ lọc** — tính từ nến 1 giờ của từng thị trường, giống biểu đồ; nến 4 giờ và nến ngày được dựng từ chúng, nên mức giá ngày chỉ lùi về một tháng. Máy chủ RXN đọc chúng mỗi giờ một lần cho mọi khách truy cập; trình duyệt của bạn chỉ đọc phần máy chủ chưa đọc thay.',
            ],
          },
          { note: 'Nơi giá từng dừng lại: không phải lời khuyên và không phải dự báo.', tone: 'info' },
        ],
      },
      { h2: 'Sàn tốt nhất cho một thị trường', id: 'venue' },
      { p: 'Cùng một cổ phiếu trên nhiều sàn: khung đặt lệnh cho biết vào lệnh ở đâu rẻ nhất.', when: 'venueLine' },
      { p: 'Một dòng của khung đặt lệnh nêu sàn rẻ nhất: không có trên khung đặt lệnh của trang này.', when: '!venueLine' },
      {
        more: 'Những gì được so sánh',
        body: [
          {
            ul: [
              '**Chi phí vào lệnh trọn gói** — cùng số đô la, vào lệnh theo giá thị trường trên mỗi sàn lúc này, từ một mức giá chung là giá oracle của sàn mà phiếu lệnh của bạn đang mở: chênh lệch giá và độ sâu, phí Hyperliquid ở đó (gồm phần của sàn HIP-3 và chế độ tăng trưởng), phí RXN, và khoảng cách giữa giá của sàn với giá oracle đó. Sổ lệnh không đủ cho khối lượng thì ghi “quá mỏng”, không ghi số.',
              '**Funding và độ sâu** — funding của giờ này cho phía của bạn, đặt cạnh kết luận, và số đô la chờ ở phía lệnh của bạn khớp vào trong phạm vi {marketSlippage} so với giá giữa.',
              '**Một dòng** — “Vào lệnh trên … rẻ hơn” kèm chênh bao nhiêu và vì sao: giá tốt hơn, sổ lệnh sâu hơn, phí thấp hơn hay chế độ tăng trưởng; hoặc “Vào lệnh ở đây rẻ nhất”. Chỉ so sánh lúc vào lệnh; khi chọn Thụ động hay Cân bằng, kết luận vẫn theo lệnh thị trường, còn cách của bạn hiển thị bên cạnh.',
              '**Không so sánh** — giá lệch hơn {venueApart} là hợp đồng khác, còn sàn giữ ký quỹ bằng token khác như USDH sẽ khiến token của bạn nằm không: cả hai được ghi rõ như vậy, không có nút Chuyển.',
              '**Bạn chọn** — RXN không bao giờ chuyển lệnh của bạn: Chuyển là đổi thị trường, và bạn xem lại lệnh như thường lệ. Đây là so sánh, không phải lời khuyên: sổ lệnh, phí và funding luôn thay đổi.',
            ],
          },
        ],
      },
      { h2: 'Quy tắc của Hyperliquid trên một thị trường', id: 'venue-rules' },
      { p: 'Một số thị trường chỉ nhận ký quỹ Isolated, và một số sàn giới hạn ai được giao dịch. RXN đọc điều này từ Hyperliquid và báo cho bạn trước khi ký.' },
      {
        more: 'Hyperp, thị trường chỉ Isolated và sàn có danh sách',
        body: [
          {
            ul: [
              '**Hyperp** — một perp không có giá bên ngoài: oracle là trung bình 8 giờ của chính giá đánh dấu, nên funding có thể đi rất mạnh ngược phía đông người. XTEN là một ví dụ: chỉ ký quỹ Isolated, đòn bẩy tối đa 3×. Trang thị trường có gắn dấu này.',
              '**Chỉ Isolated** — ở thị trường như vậy không có ký quỹ Cross. Ở thị trường Isolated nghiêm ngặt, ký quỹ còn không rút được cho đến khi đóng vị thế.',
              '**Sàn HIP-3** — bên triển khai mở ký quỹ Cross cho từng thị trường, nên trang của một sàn cho biết Cross mở trên bao nhiêu thị trường của sàn.',
              '**Sàn có danh sách** — người triển khai có thể chỉ nhận tài khoản được duyệt, hoặc giới hạn một tài khoản chỉ được giảm vị thế. Hyperliquid hiện mới có điều này trên testnet.',
              '**TWAP có giới hạn giá** — một TWAP đặt trên Hyperliquid với giá tối đa hoặc tối thiểu không còn bị hủy khi giá vượt mức đó: nó chờ và chạy tiếp khi giá quay lại. [Người gác đêm](/docs/agents#watch) tính phần còn lại của nó.',
            ],
          },
          { h3: 'Sàn có danh sách' },
          { p: 'Ở bản dựng tuân theo các quy tắc này, lệnh có thể mở — từ phiếu lệnh, TWAP, bot, grid hay agent — được kiểm tra trước khi ký, và phiếu lệnh cùng bản xem trước của agent cho biết kết quả trước khi gửi: lệnh chỉ mở ở đó không được gửi, kèm lý do trong một câu; lệnh ngược vị thế của bạn đi dưới dạng reduce-only, và phần vượt quá không mở.' },
          {
            ul: [
              'Đóng vị thế, Panic, Guard và TP/SL chỉ giảm: không bao giờ bị kiểm tra hay giữ lại.',
              'Nếu không đọc được quy tắc trong chốc lát, lệnh đi như đã viết và Hyperliquid quyết định.',
              'Trong một thao tác gồm nhiều lệnh, như một bước của grid, chỉ lệnh sẽ mở vị thế ở đó bị bỏ ra: các lệnh đóng đi kèm vẫn được gửi, và bạn được cho biết lệnh nào không được gửi và vì sao.',
            ],
          },
        ],
      },
      { h2: 'Rổ và cặp', id: 'baskets' },
      { p: 'Nhiều thị trường trong một khung đặt lệnh: một rổ cổ phiếu hoặc một cặp long-short.' },
      {
        more: 'Sẽ hoạt động thế nào',
        body: [
          {
            ul: [
              '**Một lần xem lại** — từng chân lệnh với khối lượng, ký quỹ, phí và giá thanh lý, cùng bức tranh chung: tổng chi phí và tổng rủi ro.',
              '**Ký cùng nhau** — các chân đi thành lệnh riêng, vì mỗi lệnh trên Hyperliquid chỉ mang một mức phí; nếu một chân lỗi, khung đặt lệnh cho biết chân nào và đề nghị đóng phần còn lại.',
              '**Ký quỹ trên từng sàn** — với tài khoản không hợp nhất, mỗi sàn HIP-3 giữ USDC riêng; khung đặt lệnh kiểm tra từng sàn trước khi bạn ký.',
              '**Giới hạn** — lệnh dừng theo tỷ lệ của một cặp không phải là lệnh trên sàn: đó là một quy tắc Giám sát hoặc một bot hai chân.',
            ],
          },
        ],
      },
      { h2: 'Spot bên cạnh hợp đồng vĩnh cửu', id: 'spot' },
      { p: 'Với BTC, ETH, SOL và HYPE, terminal hiển thị giá spot, sổ lệnh spot và basis bên cạnh hợp đồng vĩnh cửu.' },
      {
        more: 'Basis cho bạn biết điều gì',
        body: [{ p: 'Bên cạnh hợp đồng vĩnh cửu là giá của thị trường spot, sổ lệnh của nó và **basis** — chênh lệch giữa hai bên. Terminal báo hiệu khi basis lệch khỏi biên độ thường thấy.' }],
      },
      { h2: 'Khung đặt lệnh spot', id: 'spot-ticket' },
      { p: 'Chính token spot của một thị trường, mua bán bằng cùng khóa.' },
      {
        more: 'Cách hoạt động',
        body: [
          { p: '**Vĩnh cửu · Spot** phía trên khung đặt lệnh sẽ mở nó.', when: '!spotLine' },
          { p: 'Trên trang này, spot giao dịch tại rxn.gg/spot: dòng **Spot …** ở chân khung đặt lệnh mở cặp của nó.', when: 'spotLine' },
          { p: 'Lệnh thị trường hoặc giới hạn, số lượng tính bằng coin hoặc đô la. Trước nút bấm, khung hiển thị số bạn trả và nhận, phí spot của Hyperliquid, phí RXN, trượt giá và giá đầy đủ.' }, { p: 'Lệnh spot được trả đủ từ số dư spot: không đòn bẩy, không thanh lý, không funding. Muốn bán, bạn cần có token; lệnh bán nhiều hơn số đang có bị từ chối trước khi ký bất cứ gì.' }, { p: 'Phí RXN chỉ áp dụng khi bán: {feeStd} trên lệnh bán có thể lấy thanh khoản, 0 với Post only. Lệnh mua không trả gì: mã builder của Hyperliquid không áp dụng cho phía mua của spot, và mức trần phí builder trên spot là 1%.' }, { p: 'Giao dịch spot của bạn nằm trong [danh mục](/docs/portfolio#history) cạnh các hợp đồng vĩnh cửu.' }],
      },
      { h2: 'Trang spot', id: 'spot-page' },
      { p: 'Spot có trang riêng tại rxn.gg/spot: chọn một cặp, xem sổ lệnh và giao dịch, rồi mua hoặc bán.' },
      {
        more: 'Cách hoạt động',
        body: [{ p: 'Mua hoặc Bán, Thị trường hoặc Limit, và 5 · 10 · 25 · 50 · 100% số bạn đang có — USDC khi mua, token khi bán. Số bạn nhận và phí hiện trước nút bấm, phần còn lại trong Chi tiết. Lệnh và phí giống như ở [khung đặt lệnh spot](/docs/markets#spot-ticket).' }],
      },
      { h2: 'Thị trường spot', id: 'spot-market' },
      { p: 'rxn.gg/spot là một thị trường đầy đủ: các cặp, biểu đồ, sổ lệnh, số dư.' },
      { note: 'Chưa mở trên trang này.', tone: 'off', when: '!spotPro' },
      {
        more: 'Trang có gì',
        body: [{ ul: ['**Các cặp** — mọi cặp spot bằng USDC đang giao dịch, theo tên bạn quen (BTC, không phải UBTC): tìm kiếm, gắn sao, giá, thay đổi và khối lượng 24 giờ. Thẻ: Tất cả, Yêu thích, Crypto, Meme, Cổ phiếu, Mới. Danh sách mở từ tên cặp, trong cùng cửa sổ với các thị trường của terminal hợp đồng vĩnh cửu.', '**Cặp đang xem** — cao nhất, thấp nhất và khối lượng 24 giờ, basis so với hợp đồng vĩnh cửu và «Giao dịch với đòn bẩy»; coin của Unit được nói một lần, sau nút «i».', '**Hợp đồng vĩnh cửu · Spot** — hai thẻ ở cuối hàng thị trường, giống hệt trong terminal: một lần nhấn mở thị trường này ở bên kia. Nút bên cạnh mở nó trong cửa sổ riêng cho màn hình thứ hai; cửa sổ đó theo thị trường bạn chọn ở cửa sổ đầu cho đến khi bạn chọn thị trường khác trong nó.', '**Biểu đồ và sổ lệnh** — biểu đồ của terminal trên nến của chính cặp; mười lăm mức mỗi bên với bước giá, Tổng và chênh lệch; một mức được bấm vào vé dưới dạng lệnh giới hạn chờ tại đó — ask là bán, bid là mua; giao dịch bên cạnh.', '**Lệnh** — Mua hoặc Bán, Giới hạn hoặc Thị trường, USDC hoặc đồng coin, 25 · 50 · 75 · 100%, mọi giá trên lưới spot riêng của Hyperliquid — đồng coin rẻ tới chữ số thập phân cuối; lệnh từ $10.', '**Dưới mức tối thiểu** — Khối lượng được cắt xuống theo lô của coin, và lệnh thị trường chừa khoảng cho giá biến động; nếu một trong hai khiến số tiền trên $10 thấp hơn mức tối thiểu, ô đặt lệnh nói rõ do đâu và số tiền nhỏ nhất sẽ qua.', '**Trước nút** — bạn nhận được gì, phí của Hyperliquid (một phần năm trên cặp hai đồng đô la, như USDT0/USDC) và của RXN (chỉ khi bán) cùng giá đầy đủ. Một lệnh giới hạn gõ xuyên qua sổ được báo là khớp ngay — ăn bao nhiêu mức và ở giá trung bình nào; không có sổ trực tiếp thì không gửi gì.', '**Của bạn** — số dư với giá trị, giá vốn trung bình và kết quả; lệnh mở với Hủy; giao dịch và lệnh như khi kết thúc, mỗi lệnh một lần; Perp ⇄ Spot một chạm, hoặc một dòng cho tài khoản hợp nhất; BTC, ETH và SOL thật qua Unit — địa chỉ nạp riêng của từng đồng kèm mức tối thiểu bên cạnh, và đường rút về địa chỉ của chính bạn.', '**Demo** — cùng lệnh đó với $10.000 tiền ảo lưu trên thiết bị này; không gửi gì cả. Trên điện thoại: biểu đồ, hai nút lớn, rồi sổ lệnh, giao dịch và của bạn theo từng thẻ.'] }],
      },
      { h2: 'Bộ lọc thị trường', id: 'screener' },
      { p: 'rxn.gg/screener: biểu đồ trực tiếp, thị trường đang chuyển động lên trước.' },
      { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!screener' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Danh sách** — Tăng giá và Giảm giá theo thay đổi trong 24 giờ; Bùng nổ khối lượng — 5 phút gần nhất so với 5 phút thông thường của hai giờ trước đó, từ gấp đôi thường lệ; Độ biến động — biên độ trung bình của 14 nến năm phút gần nhất, theo phần trăm giá; Mới — niêm yết trong 30 ngày; Yêu thích — các thị trường bạn đã gắn sao.',
              '**Bộ lọc** — nhóm (crypto, cổ phiếu, chỉ số, hàng hóa…), khối lượng 24 giờ (ban đầu từ $1M), thay đổi theo cả hai chiều, số giao dịch trong ngày. Danh sách bạn thích được lưu thành một tab riêng trên thiết bị này.',
              '**Biểu đồ** — nến 15 phút cho Tăng giá, Giảm giá và Mới (cả ngày), nến 5 phút cho bùng nổ khối lượng và độ biến động; 1 phút hoặc 1 giờ nếu bạn chọn. Bên dưới: khối lượng, độ biến động và số giao dịch; bùng nổ từ gấp đôi thường lệ trở lên được đánh dấu. Chạm vào biểu đồ, thị trường mở trong terminal.',
              '**Dữ liệu** — của chính Hyperliquid: nến 5 phút của một ngày cho mỗi thị trường, sau đó cập nhật trực tiếp. Biểu đồ trên màn hình đi trước, vài biểu đồ cùng lúc; khi còn dư sức, máy chủ RXN đọc chúng thay cho trình duyệt của bạn. Phần còn lại đầy trong vài phút; terminal hoặc Bàn Scalp ở tab khác luôn được ưu tiên.',
              '**Miễn phí** — không cần gói đăng ký: RXN chỉ kiếm tiền từ giao dịch.',
              '**Kế hoạch ngày & Phân tích AI** — bốn chế độ làm việc (Kế hoạch, Scalp, Smart Money, Bot), Kế hoạch ngày (★) đồng bộ với Terminal, Pro Desk và điện thoại, kèm tóm tắt AI và phân tích 4 khối từ dữ liệu Hyperliquid thực tế, không lời khuyên giao dịch.',
              '**Chiến lược, Backtest & Tập luyện Replay** — lưu bộ quy tắc theo phiên bản (v1.0 → v1.1), kiểm thử trên nến lịch sử thật kèm phí và trượt giá, luyện từng nến với $10.000 demo rồi mở nhanh bản nháp bot Grid hoặc DCA.',
              '**Cảnh báo & mức giá từ máy chủ** — cảnh báo giá và chiến lược báo ngay trên trình duyệt đồng thời chuyển tiếp sang Telegram đã liên kết kèm nút mở nhanh; Gần mức quan trọng tải tức thì từ máy chủ RXN.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium-hub' },
      { p: 'Mục riêng của Elysium, rxn.gg/elysium: token mới với cảnh báo rủi ro là dữ kiện, mô phỏng lệnh bán trước khi mua, trader xếp theo swap thật.', when: 'elysiumHub' },
      {
        more: 'Các cảnh báo nói gì, swap được kiểm tra thế nào, trader được xếp hạng ra sao',
        body: [
          { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!elysiumHub' },
          {
            ul: [
              '**Pool mới** — pool của token được tạo chưa đến một giờ (tuổi của pool, không phải của token). **Thanh khoản thấp** — dưới $1.000 trong pool. **Top 10 giữ X%** — phần nguồn cung mười ví nắm giữ lớn nhất đang giữ, khi nguồn dữ liệu có con số này; các pool của token và địa chỉ đốt cũng được tính trong số đó, nên cảnh báo này không tô đỏ.',
              '**Có thể mint thêm** — hợp đồng của token, hoặc hợp đồng phía sau proxy của nó, có hàm mint mang một trong những tên thường dùng: có thể tạo thêm token. **Có thể nâng cấp** — mã của nó có thể bị thay thế. **Khóa thanh khoản X%** — phần thanh khoản trong pool mà nguồn dữ liệu cho biết đã được khóa; thời hạn khóa không được đọc. Những gì RXN không đọc được sẽ được đánh dấu **Chưa kiểm tra**, không bao giờ là “không có cảnh báo”.',
              '**Swap có kiểm tra** — trước khi bạn mua, RXN báo giá lộ trình từ tài khoản Hyperliquid của bạn sang token và mô phỏng một lệnh bán ngay trên Elysium: token được gửi từ pool cho người mua, chuyển sang ví khác rồi bán lại vào pool, đo thuế ở từng bước.',
              '**Bảng xếp hạng** — các lệnh swap trong những pool sôi động nhất của Elysium: khối lượng và số lệnh của từng trader, cùng kết quả các vòng mua rồi bán lại của họ — chỉ tính token đã mua và bán lại trong khoảng thời gian đó, cùng một khoảng thời gian cho mọi pool. Solver của Relay không phải trader, và một lệnh swap đi qua hai pool chỉ được tính một lần.',
            ],
          },
          { p: 'Vault, agent on-chain và hợp đồng vĩnh cửu từ số dư Elysium được gắn nhãn Sắp ra mắt: không có con số nào cho chúng cho đến khi chúng hoạt động.' },
          { h3: 'Swap có kiểm tra' },
          {
            ul: [
              'Sau đó RXN báo giá nếu bán lại ngay và tính cả vòng mua rồi bán lại cùng thuế của token và gas bằng HYPE.',
              'Nếu lệnh bán thất bại hoặc không mô phỏng được, chiều bán lại vượt giới hạn, hoặc không đủ HYPE trả gas, swap sẽ không được đưa ra.',
              'Bạn ký ngay tại đây, trong ví của chính bạn, và giá được báo lại trước đó.',
            ],
          },
        ],
      },
    ],
  },

  tools: {
    title: 'Công cụ',
    description: 'TWAP, Chase, Scale, trailing stop, thang TP/SL, phím tắt, bàn scalp với thang giá, và bot grid trên RXN, kèm phí của từng công cụ.',
    lead: 'Thuật toán đặt lệnh thay bạn, bàn làm việc cho scalper và bot grid, mỗi thứ hiện phí trước khi gửi.',
    blocks: [
      {
        steps: [
          { title: 'Chọn công cụ trong khung đặt lệnh', text: 'Scale, TWAP, Chase và Trailing nằm cạnh Thị trường và Limit.' },
          { title: 'Đặt khối lượng và vùng giá', text: 'Khung đặt lệnh hiện phí RXN của công cụ đó trước khi bạn gửi.' },
          { title: 'Để nó chạy, dừng bất cứ lúc nào', text: 'TWAP và Trailing nằm trên Hyperliquid; Chase chạy khi trang đang mở.' },
        ],
      },
      {
        shot: 'algo',
        caption: 'Chase trong Thêm tùy chọn: lệnh Post only bám theo giá tốt nhất, tới giới hạn bạn đặt.',
        alt: 'Thêm tùy chọn của khung đặt lệnh RXN mở ở Chase: thị trường, giới hạn hoặc Chase, giới hạn giá, phần còn lại làm gì — nằm trên sổ hoặc khớp theo thị trường sau 30 giây, 2 hoặc 10 phút — và dòng cho biết nó chạy khi trang còn mở.',
      },
      {
        more: 'Mọi công cụ và phí RXN của nó',
        body: [
          {
            table: {
              head: ['Công cụ', 'Cách hoạt động', 'Phí RXN'],
              rows: [
                ['TWAP', 'Của chính Hyperliquid: chia một lệnh lớn thành nhiều phần theo thời gian', '0'],
                ['Chase', 'Lệnh Post only bám theo giá tốt nhất', '{feeAlgo}'],
                ['Scale', 'Thang lệnh Post only trải trên một vùng giá', '{feeAlgo}'],
                ['Trailing stop', 'Của chính Hyperliquid: lệnh dừng đi theo giá', '0'],
                ['Thang TP/SL', 'Nhiều mức chốt lời và dừng lỗ trên một vị thế', 'Mức phí đóng'],
                ['Đóng hết · Đảo chiều · Hòa vốn', 'Công cụ vị thế một phím', 'Mức phí lệnh'],
                ['Grid', 'Bot mua thấp bán cao giữa hai mức giá', 'Maker + {feeAlgo}'],
              ],
            },
          },
        ],
      },
      { h2: 'TWAP', id: 'twap' },
      { p: 'Một lệnh lớn chia thành nhiều phần trong {twapMin} phút đến {twapMaxDays} ngày. Thuật toán của chính Hyperliquid, RXN không thu gì.' },
      {
        more: 'Các phần, khối lượng và phí',
        body: [{ p: 'TWAP chia một lệnh lớn thành nhiều phần trong khoảng {twapMin} phút đến {twapMaxDays} ngày: cứ 30 giây một phần, mỗi phần khớp theo giá thị trường trong phạm vi 3%. Đây là thuật toán của chính Hyperliquid, nên vẫn chạy khi bạn đóng RXN. Khối lượng tối thiểu {twapMinUsd}. Mỗi phần trả phí taker của Hyperliquid; RXN không thu gì trên TWAP.' }],
      },
      { h2: 'Chase', id: 'chase' },
      { p: 'Lệnh Post only dời theo giá tốt nhất, để bạn vào lệnh với vai trò maker thay vì trả phí lấy thanh khoản.' },
      {
        more: 'Giới hạn và lúc Chase kết thúc',
        body: [{ p: 'Chase đặt một lệnh Post only ở giá tốt nhất và dời lệnh mỗi giây theo sổ lệnh. Bạn có thể giới hạn khoảng bám theo, và cho Chase khớp phần còn lại theo giá thị trường sau 30 giây, 2 hoặc 10 phút. Chase chạy khi trang đang mở; tối đa 3 lệnh cùng lúc. Các lần khớp của Chase trả phí RXN {feeAlgo}.' }],
      },
      { h2: 'Scale', id: 'scale' },
      { p: 'Thang lệnh Post only giữa hai mức giá, để xây dựng vị thế dần trong một vùng giá.' },
      {
        more: 'Bao nhiêu lệnh, khối lượng thế nào',
        body: [{ p: 'Scale đặt một thang gồm 3, 5 hoặc 10 lệnh Post only (tối đa 50) giữa hai mức giá, khối lượng đều nhau hoặc tăng dần, mỗi lệnh ít nhất {minOrder}. Các lần khớp của Scale trả phí RXN {feeAlgo}.' }],
      },
      { h2: 'Trailing stop', id: 'trailing' },
      { p: 'Lệnh dừng bám theo giá với khoảng cách bạn đặt và đóng vị thế khi giá đảo chiều. Không có phí RXN.' },
      {
        more: 'Bám theo xa đến đâu',
        body: [{ p: 'Khoảng cách tối đa 50%. Lệnh đóng toàn bộ vị thế. Đây là lệnh của chính Hyperliquid, chỉ giảm, không có phí RXN.' }],
      },
      { h2: 'Công cụ vị thế', id: 'position' },
      { p: 'Thang chốt lời và dừng lỗ, hòa vốn, đóng hết, đảo chiều và đóng một phần — mỗi thứ chỉ một chạm.' },
      {
        more: 'Từng công cụ',
        body: [
          {
            ul: [
              '**TP/SL** — cho toàn bộ vị thế hoặc thang tối đa 5 mức chốt lời hoặc dừng lỗ, các phần cộng lại bằng 100%; từ dòng của vị thế hoặc ngay từ phiếu lệnh của thị trường đó (trong Demo, cho toàn bộ vị thế).',
              '**Hòa vốn** (Breakeven) — dời lệnh dừng về giá vào cộng cả hai khoản phí.',
              '**Đóng hết** (Flatten) — dừng các lệnh Chase, đóng theo giá thị trường, hủy phần còn lại.',
              '**Đảo chiều** (Flip) — một lệnh thị trường gấp đôi khối lượng: long thành short.',
              '**Đóng một phần** — 25%, 50% hoặc 75% chỉ bằng một chạm.',
            ],
          },
        ],
      },
      { h2: 'Bàn Scalp và phím tắt', id: 'scalp' },
      { p: '**Bàn Scalp** thay sổ lệnh thường bằng sổ lệnh cho scalper. Phím tắt mặc định bị tắt cho đến khi bạn bật.' },
      {
        more: 'Bàn scalp, mọi phím và Scalp Guard',
        body: [
          { p: 'Bàn scalp hiển thị sổ lệnh theo đúng bước giá của Hyperliquid kèm giao dịch ở từng mức giá, độ sâu hiển thị, băng giao dịch lớn và biểu đồ nến theo số giao dịch. Phím tắt chỉ gửi lệnh khi bật giao dịch một chạm:' },
          {
            table: {
              head: ['Phím', 'Thao tác'],
              rows: [
                ['B / S', 'Chase mua / Chase bán'],
                ['C', 'Dừng Chase'],
                ['F · R · E · H', 'Đóng hết · Đảo chiều · Hòa vốn · đóng một nửa'],
                ['X', 'Hủy các lệnh của thị trường'],
                ['Shift B / Shift S', 'Lệnh thị trường trên bàn scalp (bị từ chối nếu sổ lệnh cũ hơn 1 giây)'],
                ['Shift C · Shift X', 'Đóng · hủy tất cả'],
              ],
            },
          },
          { p: '**Scalp Guard** giúp bạn chậm lại khi cần: tối đa 30 lệnh mỗi phút, tạm dừng 5 phút sau 3 lần lỗ liên tiếp, không đặt lệnh khi spread trên 0,1%.' },
        ],
      },
      { h2: 'Thang giá', id: 'ladder' },
      { p: 'Trên bàn Scalp, một thang giá cạnh biểu đồ: bấm vào một dòng để đặt lệnh limit ở đó, theo khối lượng trong khung đặt lệnh.' },
      {
        more: 'Cách hoạt động',
        body: [
          { p: 'Thang giá (DOM) liệt kê mọi mức giá theo bước giá của Hyperliquid kèm khối lượng đang chờ ở đó. Bấm vào phía mua hoặc phía bán của một dòng sẽ soạn lệnh limit ở giá đó, theo khối lượng trong khung đặt lệnh: lệnh mở bước xem lại, hoặc gửi ngay nếu bật giao dịch một chạm; trong Demo, lệnh giao dịch trên tài khoản demo.' },
          { p: 'Khi thang giá hiển thị, khối bên cạnh có sổ lệnh đầy đủ và các lệnh khớp, mỗi thứ một tab: khối mở ở sổ lệnh và nhớ tab bạn chọn.' },
          { p: 'Nhiều thị trường cạnh nhau: [Nhiều thị trường](/docs/tools#multi). Một cú nhấp mất bao lâu, và phím tắt ở giá tốt nhất: [Tốc độ trên bàn scalp](/docs/tools#speed). Bàn scalp trong ứng dụng Windows: [Điện thoại & ứng dụng](/docs/apps#desktop).' },
        ],
      },
      { h2: 'Nhiều thị trường', id: 'multi' },
      { p: 'Trên bàn Scalp, tối đa bốn thị trường đã ghim cạnh nhau, mỗi cái có sổ lệnh và lệnh khớp riêng.' },
      {
        more: 'Cách hoạt động',
        body: [
          { p: '**Ghim** trên đầu một thị trường giữ nó trên bàn: chọn thị trường khác phía trên biểu đồ và ghim luôn, tối đa bốn. Mỗi thị trường có sổ lệnh riêng theo bước giá của Hyperliquid, kèm lệnh khớp ở từng mức giá, và dải lệnh khớp riêng. Danh sách lưu trên thiết bị này, giống nhau ở mọi tab và cửa sổ.' },
          { p: 'Một thị trường là **Trên biểu đồ**: biểu đồ, thang giá, khung đặt lệnh và phím tắt giao dịch nó. Nhấp vào tên, sổ lệnh hoặc lệnh khớp của thị trường khác để đưa nó lên biểu đồ; khi bật giao dịch một chạm, chỉ nhấp vào tên hoặc nhấp đúp.' },
          {
            ul: [
              'Lệnh sau đó đi theo đường quen thuộc: thẻ của biểu đồ, rồi màn hình xác nhận, hoặc gửi ngay với một chạm; trong một giây sau khi chuyển, phím mở, đóng vị thế hoặc hủy tất cả chờ.',
              'Trong thị trường không ở trên biểu đồ, chỉ Esc và các phím hủy lệnh (giữ lệnh thoát) và dừng đuổi giá của terminal hoạt động, trên thị trường của biểu đồ; Shift X, vốn hủy cả cắt lỗ và chốt lời, cùng các phím mở hoặc đóng vị thế không làm gì.',
            ],
          },
          { p: 'Trong ứng dụng Windows, mỗi cửa sổ bàn có thị trường riêng trên biểu đồ và cùng các thị trường đã ghim. Sổ lệnh đã ghim theo luồng trực tiếp; khi tab bị ẩn, các thị trường đã ghim tạm dừng. Thị trường mà Hyperliquid không còn niêm yết chỉ giữ tên và Bỏ ghim.' },
        ],
      },
      { h2: 'Tốc độ trên bàn scalp', id: 'speed' },
      { p: 'Phím tắt đặt lệnh ở giá bid hoặc ask tốt nhất, và thời gian từ cú nhấp đến khi Hyperliquid trả lời, đo ngay trong trình duyệt của bạn.' },
      {
        more: 'Cách hoạt động',
        body: [
          { p: '**Q** mua ở giá bid tốt nhất, **W** bán ở giá ask tốt nhất: một lệnh giới hạn Post only theo khối lượng trong khung đặt lệnh, với đòn bẩy của nó, không kèm TP hay SL. Lệnh Post only nằm trên sổ lệnh hoặc bị hủy; nó không bao giờ khớp ngay, nên RXN không thu phí. Như mọi phím tắt, nó chỉ gửi khi bật giao dịch một chạm. Q và W có sẵn trong bộ phím mới; nếu bạn đã bật phím tắt, hãy gán chúng trong **?** hoặc bấm **Mặc định**. Trong Demo, phím tắt bị tắt: khung đặt lệnh của Demo không có phím tắt.' },
          { p: 'Phía trên sổ lệnh của bàn Scalp, **Nhấp → Hyperliquid** cho biết lệnh mới gần nhất của bạn mất bao lâu từ cú nhấp hoặc phím gửi nó đến khi Hyperliquid trả lời, cùng trung vị của 20 lệnh gần nhất trong tab này.' },
          {
            ul: [
              'Được đo: lệnh từ khung đặt lệnh, biểu đồ, thang giá, phím Q và W, và lệnh đầu tiên của Chase.',
              'Không đo: lệnh đóng, đảo chiều, hủy, TP/SL và lệnh mà từ cú nhấp đến khi được trả lời có bất kỳ thao tác nào khác gửi đến Hyperliquid (bước dời của Chase, Guard, một lệnh đóng).',
              'Trong **i**: bao nhiêu là ở đây (kiểm tra, đọc tài khoản, chữ ký) và bao nhiêu là đi về Hyperliquid.',
              'Các con số chỉ ở lại trong trình duyệt của bạn. Lệnh Demo chỉ trên giấy và không được đo.',
            ],
          },
          { p: 'Trả phí cho Hyperliquid để lệnh thị trường được đưa lên trước: [Ưu tiên lệnh](/docs/fees#priority).' },
        ],
      },
      { h2: 'Thang giao dịch', id: 'dom' },
      { p: 'Các sổ lệnh cạnh nhau trên Bàn Scalp: nút trái mua, nút phải bán.' },
      {
        more: 'Chuột, phím và các lớp bảo vệ',
        body: [
          { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!dom' },
          {
            table: {
              head: ['Trên thang', 'Nút = phía (mặc định)', 'Cột = phía'],
              rows: [
                ['Mua hoặc bán', 'Nút trái mua, nút phải bán, ở bất kỳ đâu trên dòng', 'Nhấp vào cột Mua hoặc Bán'],
                ['Giới hạn hay thị trường', 'Trước spread là lệnh giới hạn Post only tại giá đó; qua spread là theo giá thị trường', 'Lệnh giới hạn Post only; Shift+nhấp theo giá thị trường'],
                ['Hủy', 'Dấu chéo cạnh lệnh của bạn, hoặc nhấp con lăn trên dòng', 'Nhấp phải, con lăn, Delete hoặc dấu chéo'],
                ['V + nhấp', 'Lệnh stop: mua trên giá ask tốt nhất, bán dưới giá bid tốt nhất', 'Như trên, phía theo cột'],
                ['C + nhấp', 'Chốt lời hoặc cắt lỗ cho toàn bộ vị thế, theo phía so với giá', 'Như trên'],
                ['Kéo', 'Lệnh giới hạn, chốt lời hoặc cắt lỗ của bạn dời đến dòng bạn thả ra', 'Như trên'],
              ],
            },
          },
          { p: 'Chọn kiểu chuột ở lần đầu mở bàn, hoặc sau này trong cài đặt của bàn. Năm mức khối lượng nằm phía trên mỗi thang, phím 1–5, tính bằng đô la hoặc coin; nhấp đúp vào một mức để đổi. Đòn bẩy và ký quỹ theo khung đặt lệnh, hoặc theo vị thế của bạn. Lệnh giới hạn Post only không trả gì cho RXN; lệnh thị trường và lệnh stop trả phí như một lệnh đặt tay.' },
          { p: 'Phím tác động lên thang dưới con trỏ: **T** và **Y** theo giá thị trường, **A** và **S** ở giá tốt nhất, **F** đóng vị thế, **X** hủy tất cả, **Z** về giá, **+** và **−** đổi bước giá, **V** và **C** giữ kèm một cú nhấp. Đổi phím trong **Phím** trên bàn hoặc trong **?**. Các phím trình duyệt giữ — với Ctrl, Alt hoặc Cmd, F1–F12, Space, Enter, Tab — không có để chọn.' },
          { p: 'Mỗi thang hiện 40 dòng trở lên trên màn hình 1080, và các dòng đứng yên dưới con trỏ. Bên cạnh là dải lệnh khớp: mỗi lệnh taker là một vòng tròn tại giá của nó. Bên dưới: dòng đó cách giá tốt nhất bao xa, và cú nhấp sẽ đặt gì, kèm phí, thanh lý và rủi ro. Ở chân thang: vị thế của bạn, PnL tính bằng đô la, phần trăm và tick, cùng **Đóng**, **Đảo chiều**, **Hủy tất cả** và Guard.' },
          { p: 'Nhấp chuột không đặt lệnh trên một thiết bị cho đến khi bạn bật **Giao dịch bằng nhấp**. Khi chưa bật giao dịch một chạm, mỗi lệnh đều cần xác nhận, và bước xác nhận kiểm tra lại sổ lệnh. Một cú nhấp không bao giờ gửi quá giới hạn mỗi lần nhấp của bạn, $2.500 nếu bạn không đổi.' },
          { p: 'Bàn đếm số yêu cầu Hyperliquid của địa chỉ bạn — 10.000 và thêm một cho mỗi đô la giao dịch — và cảnh báo khi dưới 2.000; 200 yêu cầu cuối được giữ để đóng vị thế. Không đặt hay dời gì từ sổ lệnh cũ hơn một giây, và một cú nhấp gửi một lệnh.' },
          { p: 'Đầu mỗi thang cho biết tuổi của giá tốt nhất và, bên cạnh, tuổi của độ sâu: độ sâu của mỗi thang được đọc lại mỗi giây hoặc vài giây một lần. Nhấn vào lệnh hay dấu của chính bạn không bao giờ đặt lệnh, và thao tác kéo thả ra ngoài thang không dời gì cả. Đô la và phần trăm ở chân thang là sau phí; Đóng và Đảo chiều chỉ báo xong khi tài khoản đọc lại xác nhận.' },
          { p: 'Thị trường yên ắng có giá tốt nhất đứng yên vẫn trực tiếp khi kết nối còn sống: giá được tính từ tín hiệu cuối cùng của Hyperliquid, và C chỉ đặt chốt lời hoặc cắt lỗ từ giá trực tiếp.' },
          { p: '**Biểu đồ** thu gọn biểu đồ; **Khung lệnh** mở khung đặt lệnh đầy đủ. Khi ghim nhiều thị trường, mỗi thị trường có thang riêng, và một cú nhấp giao dịch thị trường của thang đó mà không dời biểu đồ. Trong Demo, bàn giao dịch trên tài khoản demo. Không có trên điện thoại: các thang dành cho máy tính.' },
          { p: 'Mỗi thang là một cửa sổ riêng: kéo bằng đầu, gắn vào các cửa sổ khác, kéo giãn, mở toàn màn hình hoặc đưa sang màn hình khác. **+ Thang** ở hàng của bàn thêm thang của bất kỳ thị trường nào; **Xếp hàng** xếp chúng thành hàng lại; đóng cửa sổ của một thang sẽ bỏ ghim thị trường đó. Thang ở một cửa sổ trình duyệt riêng chỉ hiển thị sổ lệnh: hãy giao dịch từ cửa sổ của bàn.' },
        ],
      },
      { h2: 'Grid', id: 'grid' },
      { p: 'Các đường lưới giữa hai mức giá, mỗi đường một lệnh: grid long mua ở một đường và bán ở đường ngay phía trên.' },
      { note: 'Grid thật chưa được bật trên rxn.gg: bot chạy trong Demo, trên giá thật mà không dùng tiền.', tone: 'off', when: '!grid' },
      { note: 'Trên trang này, grid cũng giao dịch thật, tối đa 2 grid: bắt đầu trong **Bot**.', tone: 'info', when: 'grid' },
      {
        more: 'Đường lưới, đòn bẩy và khi nào bot dừng',
        body: [
          { p: 'Grid short làm ngược lại grid long. Bạn chọn từ 3 đến 41 đường, khoảng cách cấp số cộng hoặc cấp số nhân, số tiền bất kỳ cho mỗi lệnh từ mức tối thiểu $10 của Hyperliquid, và đòn bẩy nguyên bất kỳ đến mức tối đa của chính thị trường đó, Isolated (2× cho đến khi bạn chọn).' },
          {
            ul: [
              'Nếu đòn bẩy đó khiến thanh lý đến trước điểm dừng, bảng điều khiển sẽ nói rõ trước khi bắt đầu: vị thế bị thanh lý ở đâu khi giá chạy xuyên qua phạm vi, sau bao nhiêu lệnh, và giá của điểm dừng.',
              'Mỗi lần khớp góp ký quỹ riêng, nên một phần grid bị thanh lý sớm hơn toàn bộ grid; điểm dừng sẽ không bao giờ kích hoạt, và trường hợp xấu nhất là mất ký quỹ của các lệnh đó. Grid có vị thế bị thanh lý sẽ kết thúc và gỡ các lệnh của nó.',
              'Bot tự dừng khi chạm ngân sách lỗ, khi ký quỹ khả dụng xuống dưới mức sàn, hoặc khi bạn bấm **Dừng grid**. Khi giá rời khỏi phạm vi, bot dời phạm vi: [Grid đi theo giá](/docs/tools#grid-follow).',
              'Kết quả tính các cặp đã đóng, vị thế đang mở theo giá đánh dấu, funding và mọi khoản phí.',
            ],
          },
          { p: 'Trên tài khoản thật, grid đang chờ đợt chạy thử trên Hyperliquid và quyết định của chủ sở hữu.', when: '!grid' },
          { p: 'Khi giao dịch thật, các đường lưới là lệnh Post only, lệnh đóng là chỉ giảm, và có Guard trên vị thế nếu vị thế có thể bị thanh lý.', when: 'grid' },
        ],
      },
      { h2: 'Grid đi theo giá', id: 'grid-follow' },
      { p: 'Ra khỏi phạm vi, grid tự dời phạm vi về giá mới.' },
      {
        more: 'Cách dời phạm vi',
        body: [
          { p: 'Trong demo, phạm vi đi theo giá. Grid thật vẫn dừng ngoài phạm vi cho đến lần chạy thử trên Hyperliquid.', when: '!gridFollow' },
          { p: 'Trên trang này, grid thật cũng đi theo giá.', when: 'gridFollow' },
          { p: '**Ra ở đầu xa** — grid long phía trên phạm vi, grid short phía dưới. Ở đó grid không giữ gì: mọi cặp đã đóng trên đường đi. Nếu giá ở ngoài đầu phạm vi {gridPause} phút, grid gỡ lệnh và đặt phạm vi quanh giá: cùng số đường, khoảng cách và độ rộng, cùng số đô mỗi lệnh, cùng vị thế lớn nhất, hoặc ít lệnh hơn khi phần còn lại của giới hạn lỗ không đủ cho trường hợp xấu nhất của chúng.' },
          { p: '**Ra ở điểm cắt lỗ** — grid long phía dưới phạm vi, grid short phía trên. Điểm cắt lỗ chạy trước, ngay lập tức: grid đóng vị thế theo giá thị trường, rồi gỡ lệnh. Sau {gridPause} phút grid đặt phạm vi mới, chỉ khi giới hạn lỗ vẫn còn và chỉ từ phần còn lại: phạm vi mới có ít lệnh hơn nếu trường hợp xấu nhất không vừa. Không còn gì, grid dừng.' },
          { p: '**Chống răng cưa** — giá vượt ra khỏi đầu rồi quay lại trước khi hết thời gian chờ thì không dời gì. Tối đa {gridPerDay} lần dời trong 24 giờ: ở giới hạn đó grid chờ tại chỗ và nói chờ đến khi nào, còn điểm cắt lỗ vẫn chạy ngay.' },
          { p: '**Chỉ phần của nó** — grid chỉ đóng phần nó giữ, không hơn. Ở giới hạn lỗ grid cũng đóng phần nó giữ rồi dừng. Khi đã trống sau một lần đóng, vị thế bạn mở trên thị trường đó là của bạn: grid dừng và để nguyên nó.' },
          { p: '**Mỗi lần dời đều được nói** — bằng một câu trên bảng grid và trong danh sách lần dời ở **Chi tiết**: lúc nào, hướng nào, điểm cắt lỗ có chạy trước không, phạm vi mới.' },
          { p: 'Quy tắc giống nhau trong demo và giao dịch thật, và chạy khi RXN đang mở.' },
        ],
      },
      { h2: 'Hạn mức yêu cầu', id: 'budget' },
      { p: 'Hyperliquid giới hạn số lệnh một địa chỉ được gửi; RXN giữ phần dự trữ để Guard và Panic luôn đi qua được.' },
      {
        more: 'Các con số',
        body: [{ p: 'Hyperliquid cho phép một yêu cầu cho mỗi 1 USDC đã giao dịch, cộng thêm 10.000, sau đó cứ 10 giây một yêu cầu. Thuật toán tiêu tốn hạn mức này, nên RXN giữ dự trữ 200 yêu cầu cho Guard và Panic: đường thoát luôn còn chỗ.' }],
      },
    ],
  },

  portfolio: {
    title: 'Danh mục',
    description: 'Danh mục trên RXN: lịch sử và PnL từ lệnh khớp của Hyperliquid, thẻ kết quả, đồng hồ phí, biên lai giao dịch, nhật ký thuật toán và không gian nhóm.',
    lead: 'Mọi thứ tài khoản của bạn đã làm, đọc từ chính lệnh khớp của Hyperliquid: vị thế, lịch sử, phí, funding và kết quả.',
    blocks: [
      {
        steps: [
          { title: 'Mở danh mục', text: 'Tại [rxn.gg/portfolio](/portfolio): mọi số dư, vị thế và giao dịch.' },
          { title: 'Xem bạn đã trả gì', text: 'Phí và funding bên cạnh khối lượng và kết quả ròng.' },
          { title: 'Chia sẻ kết quả', text: 'Thẻ của một giao dịch hay một giai đoạn, ẩn số tiền đô la.' },
        ],
      },
      {
        flow: [
          { title: 'Hyperliquid', text: 'Mọi lệnh khớp, khoản phí và funding, trên chain.' },
          { title: 'RXN đọc dữ liệu', text: 'Thẳng từ sàn, theo địa chỉ của bạn.' },
          { title: 'Danh mục của bạn', text: 'Lịch sử, kết quả và thẻ, trong trình duyệt của bạn.' },
        ],
        caption: 'Khoản lỗ được hiển thị giống hệt khoản lãi.',
      },
      { h2: 'Vị thế và lịch sử', id: 'history' },
      { p: 'Giá trị, PnL, vị thế, lệnh, giao dịch, funding, nạp và rút — tất cả đọc từ Hyperliquid.' },
      {
        more: 'Tính những gì và tính thế nào',
        body: [
          {
            shot: 'portfolio',
            caption: 'rxn.gg/portfolio của một địa chỉ: giá trị và kết quả trong 30 ngày, quy tắc của bạn và dư địa còn lại trước lần thanh lý đầu tiên.',
            alt: 'Trang danh mục RXN của một ví: giá trị tài khoản, PnL, khối lượng và mức sụt giảm sâu nhất trong 30 ngày, biểu đồ giá trị, dòng Quy tắc của tôi, và bảng Rủi ro — riêng BTC có thể biến động bao xa trước lần thanh lý đầu tiên, cùng mức phơi nhiễm, ròng và funding mỗi ngày.',
          },
          { p: 'Mọi thứ trên [rxn.gg/portfolio](/portfolio) được đọc từ Hyperliquid cho địa chỉ ví của bạn: từng giao dịch với phí của nó, từng khoản funding, từng lần nạp và rút. PnL là thay đổi giá trị tài khoản trong kỳ, gồm vị thế đang mở, không tính nạp và rút; kết quả ròng ở bộ đếm phí chỉ tính giao dịch đã đóng. Khối lượng là số liệu của chính Hyperliquid, giống nhau ở mọi nơi hiển thị. Biểu đồ đi theo bậc từ điểm này của Hyperliquid sang điểm kế tiếp, có thang đo và giá trị dưới con trỏ hoặc ngón tay. Chưa có ví: **Xem ví dụ** mở một tài khoản giả, có ghi rõ.' },
        ],
      },
      { h2: 'Chia sẻ kết quả', id: 'share' },
      { p: '**Chia sẻ** biến một vị thế, một giao dịch đã đóng hoặc một giai đoạn thành thẻ. Số tiền bằng đô la được ẩn cho đến khi bạn bật lên.' },
      {
        more: 'Thẻ hiển thị những gì',
        body: [{ p: 'Thẻ của một giao dịch hiển thị thị trường, chiều và lãi/lỗ theo phần trăm sau phí; giá và số tiền bằng đô la chỉ hiện khi bạn bật lên. Thẻ của một giai đoạn hiển thị kết quả của tài khoản, một thuật toán hoặc một agent trong khoảng ngày bạn chọn. Thẻ được vẽ trong trình duyệt của bạn: máy chủ của RXN không bao giờ thấy giao dịch đó.' }],
      },
      { h2: 'Phát lại giao dịch', id: 'replay' },
      { p: 'Giao dịch đã đóng phát lại trên biểu đồ, với liên kết riêng. Trong [Danh mục](/portfolio) → Giao dịch, nhấn **Phát lại**.' },
      {
        more: 'Bản phát lại hiển thị và lưu gì',
        body: [
          {
            ul: [
              '**Đọc từ Hyperliquid** — máy chủ RXN tự đọc lệnh khớp, funding và lệnh đặt của giao dịch: bản phát lại là giao dịch thật, không phải ảnh chụp. Hyperliquid chỉ lưu 2.000 lệnh gần nhất của một tài khoản: với giao dịch cũ hơn, trang ghi rằng stop của nó không được biết.',
              '**Ví của bạn ký** xác nhận giao dịch là của bạn và những gì liên kết hiển thị — chỉ là lời: không có giao dịch on-chain, không cấp quyền, không tốn gas. Bản phát lại nói thay bạn, nên không ai khác tạo được bản phát lại từ giao dịch của bạn.',
              '**Ví của bạn không được nêu** trừ khi bạn bật lên, số đô la cũng được ẩn. Nhưng lệnh khớp trên Hyperliquid là công khai: ai cũng có thể tìm ra ví từ giá và thời điểm của giao dịch.',
              '**Kết quả** là sau phí và funding, tính theo phần trăm của vị thế lớn nhất theo giá vào.',
              '**Liên kết là của bạn** — tồn tại một năm; xóa nó từ trang của nó trong trình duyệt đã tạo ra. X và Telegram hiển thị thẻ của nó.',
            ],
          },
        ],
      },
      { h2: 'Chế độ phát trực tiếp', id: 'stream' },
      { p: 'Lớp phủ trực tiếp của tài khoản cho OBS: vị thế đang mở theo phần trăm, thang giá và các giao dịch mới nhất.', when: 'stream' },
      {
        when: 'stream',
        more: 'Cách thêm vào OBS',
        body: [
          {
            ol: [
              'Trong terminal, nhấn **Phát** — biểu tượng ăng-ten cạnh thị trường — rồi **Ký và tạo liên kết**. Ví của bạn chỉ ký lời: không giao dịch, không phê duyệt, không gas.',
              'Sao chép liên kết. Trong OBS, thêm một nguồn trình duyệt và dán liên kết làm địa chỉ của nó.',
              'Đặt chiều rộng và chiều cao: 1920 × 1080 cho luồng ngang, 1080 × 1920 cho luồng dọc. Nền trong suốt: chỉ các thẻ hiện ra.',
            ],
          },
          {
            ul: [
              '**Ẩn khối lượng, số đô la và ví** được bật ngay từ đầu: khung hình hiện thị trường, chiều và phần trăm — không khối lượng, không đô la, không giá vào, không đòn bẩy, không ví, và thời gian giao dịch chỉ đến phút. Thang giá đánh dấu lệnh của bạn theo chiều, không có khối lượng. Luồng giao dịch công khai của Hyperliquid ghi cả hai ví của mỗi giao dịch, nên đối chiếu vài giao dịch của lớp phủ theo thị trường, chiều và phút vẫn có thể lần ra ví của bạn. Khi tắt công tắc, khung hình thêm khối lượng, đô la, giá vào, đòn bẩy, thời gian chính xác và ví rút gọn.',
              '**Trực tiếp** — máy chủ của RXN đọc tài khoản của bạn từ dữ liệu công khai của Hyperliquid theo địa chỉ, không cần khóa: vị thế và sổ lệnh mỗi 3 giây, lệnh mỗi 30 giây, giao dịch mới thường trong vòng 10 giây và chậm nhất trong một phút. Lớp phủ hỏi máy chủ khung hình của nó mỗi 2 giây; trang sau liên kết không bao giờ nhận được địa chỉ ví của bạn. Giao dịch được giữ theo id: không giao dịch nào bị sót hay hiện hai lần.',
              '**Trực tiếp · chậm hơn** — khi nhiều lớp phủ cùng phát trực tiếp, RXN đọc mỗi lớp thưa hơn để tất cả đều vừa: khung hình vẫn hiện, chạy theo nhịp đó và ghi rõ như vậy.',
              '**Phần trăm** của một vị thế là lợi nhuận trên ký quỹ trước phí, như trong Vị thế; giao dịch đã đóng hiện cùng con số đó, theo đòn bẩy mà RXN thấy khi nó còn mở.',
              '**Đối tác** — nếu bạn có mã đối tác, khung hình hiện mã QR của nó và liên kết ngắn rxn.gg/r/ kèm mã.',
              '**Mỗi tài khoản một liên kết** — giữ cho riêng bạn, như khóa phát trực tiếp; terminal hiện nó dạng ẩn cho đến khi bạn bấm vào. Công tắc đổi nó ngay tại chỗ và đến lớp phủ trong vài giây, **Tắt liên kết** làm trống lớp phủ trong vài giây, và liên kết mới tắt liên kết cũ.',
            ],
          },
        ],
      },
      { h2: 'Đồng hồ phí và tuần của bạn', id: 'fee-meter' },
      { p: 'Khối lượng, phí, funding và kết quả ròng gần đây trong nháy mắt — và 7 ngày qua: giao dịch mỗi ngày, maker và taker, số lần Guard kích hoạt.' },
      {
        more: 'Tính những gì',
        body: [
          {
            ul: [
              '**Phí, funding, ròng** — từ các lệnh khớp, chỉ giao dịch đã đóng, phí RXN và phí Hyperliquid tách riêng; **khối lượng** — số của chính Hyperliquid, giống số cạnh giá trị tài khoản.',
              '**Tuần** — số giao dịch mỗi ngày, maker và taker, và số lần Guard kích hoạt.',
              '**Chỉ có dữ kiện** — không chấm điểm, không lời khuyên.',
            ],
          },
        ],
      },
      { h2: 'Biên lai giao dịch', id: 'receipt' },
      { p: 'Sau mỗi lệnh, điều khung đặt lệnh hứa bên cạnh điều đã khớp: giá, trượt giá, phí và chênh lệch.' },
      {
        more: 'Cách hoạt động',
        body: [
          { p: 'Lúc bạn bấm, terminal lưu điều khung đặt lệnh đã hiển thị — giá trung bình dự kiến, trượt giá, phí của Hyperliquid và RXN, giá thanh lý — theo id của lệnh, chỉ trên thiết bị của bạn. Khi lệnh khớp, biên lai đặt các lần khớp bên cạnh và nói chênh lệch đến từ đâu.' },
          {
            ul: [
              '**Ở đâu** — cạnh lệnh trong lịch sử, trong **Nhật ký** của terminal và ở thẻ **Nhật ký** trên [rxn.gg/portfolio](/portfolio).',
              '**Vì sao khác** — sổ lệnh đã dịch chuyển giữa lúc bấm và lúc khớp, phần lệnh lấy từ sổ lệnh hoặc chờ trên sổ lớn hơn dự tính, hoặc chỉ khớp một phần. Lệnh bạn dời sau khi bấm chỉ được so sánh về phí.',
              '**Chỉ từ các lần khớp** — phần đã khớp khớp với các lần khớp đến từng xu; lần khớp đắt hơn được nói rõ như lần rẻ hơn.',
              '**Không có lời hứa thì nói rõ** — đóng từ vị thế, lệnh từ ứng dụng hay thiết bị khác, lệnh dừng của Guard, chốt lời hoặc cắt lỗ, lệnh của thuật toán hay tác nhân: chỉ các lần khớp.',
              '**Funding** thuộc về vị thế, không thuộc về lệnh: nó vẫn ở trong lịch sử và bộ đếm phí.',
            ],
          },
        ],
      },
      { h2: 'Nhật ký thuật toán', id: 'journal' },
      { p: 'Mỗi lần chạy Chase, Scale, TWAP, grid hay bot: kế hoạch bên cạnh những gì các lệnh của nó đã khớp.' },
      {
        more: 'Cách hoạt động',
        body: [
          { p: 'Khi một thuật toán bắt đầu, terminal lưu kế hoạch của nó trên thiết bị của bạn: khối lượng, giá tệ nhất, giá giữa của sổ lệnh và giá đầy đủ mà khung đặt lệnh tính cho nó. Mỗi lệnh nó đặt được ghi lại theo id, và các lần khớp của lệnh được tìm trên Hyperliquid theo id đó.' },
          {
            ul: [
              '**Ở đâu** — danh sách **Thuật toán** trong **Nhật ký** của terminal và ở thẻ **Nhật ký** trên [rxn.gg/portfolio](/portfolio). Biên lai của một lệnh do thuật toán đặt sẽ mở lần chạy của nó.',
              '**Thực tế** — từng lệnh và cách nó gặp sổ lệnh, tỷ lệ maker và taker, giá trung bình so với giá giữa lúc bắt đầu, phí của Hyperliquid và RXN, đến từng xu.',
              '**Đối chiếu** — các lần khớp của các lệnh được đặt cạnh các lần khớp mà Hyperliquid gắn nhãn của thuật toán. Nếu khác nhau, trang sẽ nói chênh bao nhiêu.',
              '**Bị gián đoạn thì nói rõ** — Chase chạy trong trang. Nếu trang đóng, lần chạy hiện là bị gián đoạn, không bao giờ là hoàn tất. TWAP của Hyperliquid và các lệnh của Scale nằm trên Hyperliquid.',
              '**Trong Demo** — Chase và TWAP không dùng tiền thật, với cùng nhật ký; bot và grid cũng vậy. Khi tắt Demo, lần chạy sẽ chờ và tiếp tục khi Demo bật lại; đặt lại tài khoản sẽ kết thúc nó.',
              '**Riêng tư** — các lần chạy ở lại trong trình duyệt này, và mỗi lần chạy có thể lưu thành CSV. Không có gì được gửi lên máy chủ.',
            ],
          },
        ],
      },
      { h2: 'Nhật ký giao dịch', id: 'trader-journal' },
      { p: 'Giao dịch của bạn và tuần của bạn.' },
      {
        more: 'Cách hoạt động',
        body: [
          { note: 'Nhật ký giao dịch chưa được bật trên trang này.', tone: 'off', when: '!journal' },
          { p: 'Ở thẻ **Nhật ký** trên [rxn.gg/portfolio](/portfolio), RXN đọc các lần khớp của bạn trên Hyperliquid và dựng lại từng giao dịch bạn tự mở — trên RXN hay ứng dụng khác — cùng những gì thị trường cho thấy lúc mở.' },
          {
            ul: [
              '**Lúc vào lệnh** — xu hướng trên khung 1 giờ, 4 giờ và 1 ngày từ nến của Hyperliquid, giá, funding của giờ đó và tối đa ba tiêu đề của giờ đó từ [Tin tức RXN](/news), mỗi tiêu đề kèm nguồn.',
              '**Kế hoạch của bạn** — giao dịch bạn mở từ phiếu lệnh kèm kế hoạch sẽ giữ lại nó: vì sao bạn vào lệnh, mức dừng lỗ và số tiền bạn chịu rủi ro, đúng như trên phiếu lúc bạn gửi lệnh. Nó ở lại trong trình duyệt này, theo ví.',
              '**Ghi chú của bạn** — một dòng của riêng bạn cho một giao dịch. Nó ở lại trong trình duyệt này, theo ví; không gửi gì lên máy chủ.',
              '**Phát lại** — giao dịch đã đóng mở được [bản phát lại](/docs/portfolio#replay) của nó, như trong lịch sử giao dịch.',
              '**Tuần** — các giao dịch đóng trong tuần này, từ thứ Hai đến Chủ nhật theo đồng hồ thiết bị của bạn: thuận xu hướng trên cả ba khung, ngược trên cả ba, và mở sau khi Guard đã đóng cùng thị trường, cùng chiều hai lần trong 6 giờ. Mỗi mục là số lượng và kết quả ròng sau phí và funding; giữ hay phá kế hoạch khi đã có kế hoạch. Kế hoạch bị phá khi vị thế vượt quy mô kế hoạch hoặc giao dịch lỗ hơn 1,5 lần rủi ro. Kế hoạch bị phá vì quy mô không bao giờ bắt cả tuần phải chờ: nó bị phá dù funding thế nào, và kết quả ròng dưới «Phá kế hoạch» được cập nhật khi đọc xong funding. Khi funding vẫn đang tải cho bất kỳ giao dịch có kế hoạch nào trong tuần mà funding còn có thể đổi kết luận (giữ kế hoạch, hoặc phá vì lỗ), giữ và phá kế hoạch đều hiện «sau khi tải funding», kể cả kế hoạch bị phá vì quy mô, thay vì một kết luận có thể đổi.',
              '**Phần không tính** — giao dịch mở hơn 30 ngày trước, hoặc trước lần khớp cũ nhất trong 2.000 lần khớp gần nhất mà Hyperliquid trả, không có trong nhật ký, và phần tuần nói rõ bao nhiêu giao dịch đã đóng vì thế không được tính. Mỗi kết quả đã trừ phí và funding của những giờ giao dịch còn mở; Lịch sử giao dịch hiển thị các lần khớp chưa gồm funding. Giao dịch chưa tải được funding ghi «chưa gồm funding».',
              '**HIP-3** — giao dịch trên xyz, io, para hoặc mkts có funding như mọi giao dịch khác. Trên dex HIP-3 khác, Hyperliquid không trả đầy đủ funding: giao dịch đó chỉ trừ phí, dòng của nó ghi «chưa gồm funding», và khi mở ra, «Hyperliquid không trả đầy đủ funding của thị trường này».',
              '**Chỉ sự thật** — xu hướng là những gì giá đã làm, không phải dự báo. Không chấm điểm, không lời khuyên.',
            ],
          },
        ],
      },
      { h2: 'Nhật ký', id: 'journal-page' },
      { p: 'Trọn vẹn từng giao dịch, kèm biểu đồ.' },
      {
        more: 'Chi tiết',
        body: [
          { note: 'Trang nhật ký chưa được bật trên trang này.', tone: 'off', when: '!journalPage' },
          { p: '[rxn.gg/journal](/journal) nằm trong menu cạnh Thị trường, còn trên điện thoại thì ở mục Tôi, ngay dưới tài khoản của bạn. Thật và Demo tách riêng: Demo không cần ví.' },
          {
            ul: [
              '**Trọn một giao dịch** — RXN dựng từng giao dịch từ các lệnh khớp của bạn trên Hyperliquid, từ lần khớp đầu tiên đến lần đưa vị thế về 0: gồm cả thêm vị thế, đóng một phần và đảo chiều qua 0. Giao dịch hiện ra ngay khi đóng.',
              '**Biểu đồ của nó** — chính biểu đồ của terminal, dừng ngay sau giao dịch, với các công cụ của nó: mỗi lần khớp kèm khối lượng, giá vào trung bình, cùng mức cắt lỗ và chốt lời từ lúc đặt đến lúc gỡ.',
              '**Đường của bạn** — các đường bạn đã vẽ trên thị trường đó đến lúc đóng hiện trên biểu đồ giao dịch, cùng các khoản thanh toán funding và khoảng thời gian giao dịch mở. Mức giá bạn vẽ trên thẻ sẽ đi cùng giao dịch.',
              '**Từng giây** — với giao dịch dưới 15 phút, RXN giữ nến một giây mà trang giao dịch nhận được khi lệnh còn mở, từ 2 phút trước đến 2 phút sau. Hyperliquid không có gì chi tiết hơn một phút: nếu trang đã đóng hoặc là thiết bị khác, thẻ sẽ nói rõ và hiện theo phút.',
              '**Diễn biến** — dưới biểu đồ: giao dịch lãi và lỗ bao nhiêu ở từng thời điểm, mức lớn nhất của mỗi bên kèm thời gian, và giá đã làm gì sau khi thoát — ví dụ, lúc nào mức chốt lời của bạn sẽ khớp.',
              '**Tiền của nó** — trước chi phí; phí Hyperliquid, phí ứng dụng và funding tách riêng; rồi sau chi phí, đến từng xu như Hyperliquid ghi. Trượt giá so với giá trên phiếu lệnh nếu thiết bị này còn lưu, và giá phải đi bao xa để bù chi phí.',
              '**Funding của nó** — mọi giờ giao dịch còn mở. Khi chưa đọc xong, giao dịch ghi «Chỉ sau phí» và lý do: vừa đóng; chưa đọc đủ, và lần mở sau sẽ đọc tiếp; hoặc được lưu từ các lần khớp mà Hyperliquid không còn trả.',
              '**HIP-3** — trên xyz, io, para và mkts, funding được tính như trên thị trường của chính Hyperliquid. Giao dịch trên dex HIP-3 khác chỉ sau phí và ghi rõ Hyperliquid không trả đầy đủ funding.',
              '**Kế hoạch và thực tế** — giao dịch mở từ phiếu lệnh kèm kế hoạch sẽ giữ lại nó: lý do, mức cắt lỗ, mức chốt lời và rủi ro. R là kết quả tính theo đơn vị rủi ro đó; không biết rủi ro thì không có R.',
              '**Sự kiện từ lệnh của bạn** — thêm vượt kế hoạch; dời cắt lỗ gần hơn, về hòa vốn hoặc xa hơn; đóng bởi cắt lỗ, tại chốt lời hoặc thủ công trước chốt lời.',
              '**Ghi chú** — lý do vào, ra bằng một chạm hoặc tự viết, một dòng, điểm trên năm, điều cần nhớ. Chúng ở trong trình duyệt này; trên mọi thiết bị — [Ghi chú trên mọi thiết bị](/docs/portfolio#journal-notes).',
              '**Các con số** — trong 7 ngày, 30 ngày hoặc tất cả: kết quả sau chi phí, tỷ lệ giao dịch có lãi, lãi và lỗ trung bình, lãi trên mỗi đô la lỗ, mức sụt sâu nhất, kết quả cộng dồn và từng ngày trong tháng.',
              '**Chỉ có dữ kiện** — thời gian theo giờ địa phương của bạn. Không chấm điểm, không lời khuyên; khoản lỗ được hiển thị rõ như khoản lãi.',
              '**Ảnh chụp sổ lệnh (DOM)** — ghi lại sổ lệnh L2 Hyperliquid trực tiếp lúc vào và thoát lệnh, đồng bộ với phát lại lệnh để xem độ sâu mua/bán, chênh lệch giá và tường thanh khoản.',
              '**Thẻ giao dịch** — tải xuống hoặc sao chép thẻ PNG 1200×675 chỉ bằng một chạm gồm lãi/lỗ ròng, chi phí rõ ràng, thẻ phiên bản chiến lược và tỷ lệ mua trong sổ lệnh lúc vào.',
              '**Thật, Demo & Tập luyện** — giao dịch thật, Demo và Replay được tách riêng hoàn toàn để phiên luyện tập không bao giờ lẫn vào thống kê thật.',
            ],
          },
        ],
      },
      { h2: 'Bạn mất tiền ở đâu', id: 'journal-insight' },
      { p: 'Điều gì khiến bạn mất tiền.' },
      {
        more: 'Chi tiết',
        body: [
          { note: 'Phần này của nhật ký chưa được bật trên trang này.', tone: 'off', when: '!journalInsight' },
          { p: 'Trên [rxn.gg/journal](/journal), phía trên chính các giao dịch đó: bộ lọc, ba kết luận tính bằng đô la, cái giá của quy tắc bị phá, giao dịch theo thị trường và thời gian, từng tuần và từng ngày, và một bảng tính.' },
          {
            ul: [
              '**Bộ lọc** — thị trường, Long hoặc Short, lãi hoặc lỗ, có hoặc không có kế hoạch, lý do bạn đã đánh dấu, giữ hay phá quy tắc. Số liệu, kết luận và danh sách đều theo bộ lọc.',
              '**Điều khiến bạn mất tiền** — từ 30 giao dịch trong kỳ; nếu ít hơn, trang cho biết còn cần bao nhiêu. Mỗi kết luận có từ 5 giao dịch trở lên, tổng cộng bị lỗ và kém hơn giao dịch trung bình của bạn; nó cho thấy phần còn lại đạt được gì khi không có nó, cùng các giao dịch tạo nên nó.',
              '**Ba loại** — cách bạn giao dịch (ngay sau một lệnh lỗ, thêm vào giao dịch đang lỗ, khối lượng hơn gấp đôi mức thường lệ, không có kế hoạch ở chỗ bạn vẫn dùng kế hoạch), khi nào (một giờ hoặc một ngày trong tuần) và cái gì (một thị trường hoặc một lý do): điều tốn kém nhất của mỗi loại.',
              '**Phá quy tắc của chính mình** — giao dịch vượt quy mô kế hoạch, lỗ hơn 1,5 lần rủi ro của kế hoạch, hoặc bị dời cắt lỗ xa giá hơn. Trang cho thấy các giao dịch này đã tốn bao nhiêu và kết quả nếu không có chúng.',
              '**Quy tắc của tôi** — khi có chúng, còn tính cả giao dịch lỗ hơn 1,5 lần rủi ro mỗi lệnh, mở sau khi đã hết giới hạn lỗ trong ngày hoặc ngân sách tuần, hoặc không có kế hoạch khi bật «Chỉ theo kế hoạch». Quy tắc được tính theo cài đặt hiện tại.',
              '**Demo và tài khoản khác** — trong Demo chỉ tính lần dời cắt lỗ ra xa hơn: Demo không lưu kế hoạch. Trên tài khoản của người khác, tính các mức cắt lỗ của họ và kế hoạch mà thiết bị này lưu cho tài khoản đó, không bao giờ tính quy tắc của bạn.',
              '**Chi tiết** — kết quả mỗi giao dịch, chuỗi lãi và chuỗi lỗ dài nhất, bạn giữ lệnh lãi và lệnh lỗ bao lâu, và chi phí đã lấy đi bao nhiêu: phí Hyperliquid, phí ứng dụng và funding tách riêng. Rồi theo thị trường, Long và Short, giờ và ngày trong tuần bạn mở (giờ địa phương của bạn), thời gian giữ, khối lượng và các lý do bạn đã đánh dấu.',
              '**Funding đã đọc** — «Chi tiết» cho biết funding đã được đọc cho bao nhiêu giao dịch; chỗ chưa đọc được tính là 0.',
              '**Ngày và tuần** — từng tuần so với tuần trước, thuận xu hướng và ngược xu hướng, giữ và phá kế hoạch, và từng ngày; mở một ngày để xem các giao dịch của ngày đó.',
              '**Xuất file** — các giao dịch đang hiển thị dưới dạng CSV: thời gian theo UTC và giờ địa phương, giá vào và giá ra, khối lượng, kết quả trước chi phí, hai loại phí và funding tách riêng, kết quả sau chi phí, R, cách kết thúc, đã phá quy tắc nào và lý do của bạn. Tạo ngay trong trình duyệt của bạn và không gửi đi đâu.',
              '**Tệp** — chọn một ngày trên lịch thì chỉ xuất giao dịch của ngày đó. Giờ địa phương kèm độ lệch so với UTC, các lý do được ngăn cách bằng « | », và Excel mở tệp mà không lỗi chữ.',
              '**Chỉ có dữ kiện** — mọi con số đều từ giao dịch của bạn. Một nhóm nhỏ không được gọi là quy luật; không lời khuyên, không chấm điểm.',
              '**Trí nhớ giao dịch & Huấn luyện viên AI** — nhóm các lệnh đã đóng theo thị trường, khung 4 giờ địa phương, mức tuân thủ chiến lược và lỗi lặp lại (từ 3 lệnh), kèm khung chat AI trả lời hoàn toàn theo số liệu của bạn.',
            ],
          },
        ],
      },
      { h2: 'Ghi chú trên mọi thiết bị', id: 'journal-notes' },
      { p: 'Trên mọi thiết bị của bạn.' },
      {
        more: 'Chi tiết',
        body: [
          { note: 'Ghi chú trên mọi thiết bị chưa được bật trên trang này: ghi chú ở lại trình duyệt nơi bạn viết.', tone: 'off', when: '!journalStore' },
          { p: 'Ký ví một lần trên mỗi thiết bị là ghi chú có trên mọi thiết bị: không giao dịch on-chain, không gas, không phê duyệt. Không ký, và luôn trong Demo, chúng chỉ ở trình duyệt đó.' },
          {
            ul: [
              '**Giữ giúp bạn** — Hyperliquid chỉ cung cấp nến một phút trong vài ngày, cùng 2.000 lệnh và 10.000 lệnh khớp gần nhất của tài khoản. Khi ghi chú có trên mọi thiết bị, RXN tự lưu lệnh khớp, funding, cắt lỗ, chốt lời, nến một phút và dữ liệu giây của từng giao dịch.',
              '**Đọc kịp lúc** — mỗi ngày vài lần RXN đọc các giao dịch chưa thiết bị nào lưu, nên giao dịch cũ hơn vẫn mở được cùng biểu đồ.',
              '**Đồng bộ không gian làm việc** — cùng cơ chế đồng bộ đám mây có chữ ký sẽ mang Kế hoạch ngày (★), chiến lược cá nhân, thẻ chiến lược và cảnh báo screener giữa máy tính, web và điện thoại.',
            ],
          },
        ],
      },
      { h2: 'Chế độ tài khoản bằng lời dễ hiểu', id: 'modes' },
      { p: 'Chế độ tài khoản của bạn trên Hyperliquid, hiển thị ở Danh mục, kèm một câu về ý nghĩa với ký quỹ của bạn.' },
      {
        more: 'Cách hoạt động',
        body: [
          { p: 'Hyperliquid có ba chế độ tài khoản. RXN đọc chế độ của bạn từ Hyperliquid và hiển thị trên [rxn.gg/portfolio](/portfolio) và dưới khung đặt lệnh; một chạm cho thấy ba chế độ khác nhau thế nào.', when: '!ticket2' },
          { p: 'Hyperliquid có ba chế độ tài khoản. RXN đọc chế độ của bạn từ Hyperliquid và hiển thị trên [rxn.gg/portfolio](/portfolio); một chạm cho thấy ba chế độ khác nhau thế nào.', when: 'ticket2' },
          {
            ul: [
              '**Tiêu chuẩn** — mỗi sàn hợp đồng vĩnh cửu có số dư riêng, tách khỏi spot. Các vị thế ký quỹ chéo trên một sàn dùng chung số dư của sàn và bị thanh lý cùng nhau; vị thế cô lập dựa trên ký quỹ riêng của nó. Không có trần thao tác mỗi ngày.',
              '**Tài khoản hợp nhất** — mỗi token một số dư, nằm ở spot: USDC trong đó là ký quỹ cho hợp đồng vĩnh cửu của Hyperliquid và mọi sàn bằng USDC. Tối đa {unifiedActions} thao tác mỗi ngày.',
              '**Ký quỹ danh mục** — spot và hợp đồng vĩnh cửu được tính ký quỹ như một danh mục; các token như HYPE và BTC được tính vào ký quỹ theo một phần giá trị. Khi tỷ lệ ký quỹ vượt {pmLiquidation}, tài khoản có thể bị thanh lý từng phần. Tối đa {unifiedActions} thao tác mỗi ngày.',
              '**Chỉ dữ kiện** — dòng này nêu chế độ của bạn và các chế độ khác khác thế nào, không có lời khuyên. Chế độ là cài đặt tài khoản của bạn trên Hyperliquid; khóa RXN không bao giờ thay đổi nó.',
            ],
          },
        ],
      },
      { h2: 'Rủi ro của cả tài khoản', id: 'risk' },
      { p: 'Một màn hình cho mọi sàn cùng lúc: dư địa trước lần thanh lý đầu tiên, mức phơi nhiễm theo loại, funding mỗi ngày và phép kiểm tra sức chịu.' },
      {
        more: 'Cách hoạt động',
        body: [
          { p: 'Tại [rxn.gg/portfolio](/portfolio), RXN đọc các vị thế của bạn trên Hyperliquid và mọi sàn HIP-3 rồi tính bằng bộ máy của mình. Nhãn cạnh giá trị tài khoản trong terminal cũng nói đúng như vậy.' },
          {
            ul: [
              '**Một con số** — giá có thể biến động bao nhiêu trước lần thanh lý đầu tiên: một thị trường riêng lẻ, một loại hoặc mọi giá cùng lúc.',
              '**Theo loại** — crypto, cổ phiếu, chỉ số, hàng hóa, ngoại hối và các loại khác, long và short, cùng funding mỗi ngày bằng đô la.',
              '**Kiểm tra sức chịu** — mọi giá hoặc một loại, giảm hoặc tăng 5, 10 hay 20%: mức thay đổi, tài khoản sau đó và cái gì bị thanh lý. Các vị thế chéo dùng chung số dư của sàn — với tài khoản hợp nhất là số dư của token — và đi cùng nhau.',
              '**Ký quỹ danh mục** — Hyperliquid không đưa giá thanh lý ở đó: thẻ nêu tỷ lệ ký quỹ {pmLiquidation} mà vượt qua thì tài khoản bị thanh lý từng phần.',
              '**Chưa đọc không phải còn dư địa** — nếu một sàn hoặc điều kiện thị trường chưa tải, nhãn ghi «Chưa đủ», không bao giờ «Còn dư địa».',
              '**Chỉ có dữ kiện** — ở mức giá đã biến động, trước mọi lần thanh lý; không có lời khuyên.',
            ],
          },
        ],
      },
      { h2: 'Quy tắc của tôi', id: 'my-rules' },
      { p: 'Một màn hình cho giới hạn riêng của bạn: ngân sách tuần, rủi ro mỗi lệnh, giới hạn ngày, “Chỉ theo kế hoạch”, cảnh báo xu hướng, nghỉ sau Guard.' },
      { note: '“Quy tắc của tôi” chưa được bật trên trang này.', tone: 'off', when: '!plan' },
      { note: 'Bản sớm: mọi lệnh bạn đặt (khung lệnh, sổ lệnh, biểu đồ hay phím) và mỗi grid đều giữ quy tắc; bot khác và agent theo sau.', tone: 'info', when: 'plan' },
      {
        more: 'Mỗi quy tắc làm gì',
        when: 'plan',
        body: [
          {
            ul: [
              '**Ở đâu** — trên [Danh mục](/portfolio), trong khung đặt lệnh và, trên điện thoại, trong **Tôi**. Lưu trong trình duyệt này cho ví này.',
              '**Ngân sách tuần** — mức lỗ tối đa của tuần: lệnh đã đóng, phí và funding, từ 00:00 thứ Hai trên thiết bị của bạn.',
              '**Rủi ro mỗi lệnh** — mức lỗ tối đa của một lệnh tại điểm dừng lỗ, đã gồm phí và trượt giá. Để trống: {planRiskShare} ngân sách tuần.',
              '**Giới hạn ngày** — [cùng giới hạn](/docs/trading#day-limit) như trong khung đặt lệnh, không bao giờ là cái thứ hai.',
              '**Chỉ theo kế hoạch** — mặc định tắt. Bật: chỉ mở lệnh khi có kế hoạch — vì sao vào lệnh, sai ở đâu, rủi ro bao nhiêu.',
              '**Cảnh báo khi ngược xu hướng** — mặc định bật: một dòng vàng, không bao giờ chặn. Xu hướng là điều giá đã làm, không phải dự báo.',
              '**Nghỉ sau Guard** — sau khi Guard đóng một vị thế, không vào lệnh mới ở thị trường đó trong {planPauses} giờ.',
              '**Chặt hơn có hiệu lực ngay, lỏng hơn từ thứ Hai**; giới hạn ngày từ nửa đêm. Đóng lệnh, dừng lỗ, Guard và Panic luôn hoạt động.',
            ],
          },
        ],
      },
      { h2: 'Chốt an toàn', id: 'safety' },
      { p: 'Để một giao dịch không nuốt mất mười giao dịch tốt: giới hạn do chính đường đi của lệnh giữ.' },
      { note: 'Chốt an toàn chưa được bật trên trang này.', tone: 'off', when: '!safety' },
      {
        more: 'Cách hoạt động',
        when: 'safety',
        body: [
          {
            ul: [
              '**Ở đâu** — trong [Quy tắc của tôi](/docs/portfolio#my-rules), một nhóm riêng. Lưu trong trình duyệt này cho ví này.',
              '**Từ nhật ký** — **Đặt thành quy tắc** lấy chuỗi lỗ dài nhất trong kỳ và mở Quy tắc của tôi với mức tạm nghỉ ngắn hơn đã chọn sẵn; lưu hay không là do bạn.',
              '**Rủi ro mỗi giao dịch** — lệnh có trường hợp xấu nhất vượt mức: khoản lỗ tại dừng lỗ, tại điểm kích hoạt Guard, hoặc nếu không có cả hai thì ký quỹ (cô lập) hay cả tài khoản (chéo).',
              '**Giao dịch mỗi ngày** — giao dịch mới mở từ con số không kể từ nửa đêm trên thiết bị của bạn, trên mọi thị trường và trong mọi ứng dụng.',
              '**Lỗ liên tiếp** — sau 2, 3 hoặc 5 giao dịch lỗ liên tiếp, tạm nghỉ 1, 4 hoặc 24 giờ không giao dịch mới; mỗi lần lỗ tiếp theo bắt đầu lại. Giao dịch hòa vốn trước phí, hoặc vào và ra theo giá thị trường chỉ mất phần chênh lệch giá, không tính là lỗ.',
              '**Luôn nhắc** — lệnh lớn hơn giao dịch hôm nay vừa lỗ (đảo chiều chỉ tính phần mở thêm vượt vị thế của bạn), và nhồi thêm vào vị thế đang lỗ. Vị thế giảm ít hơn phí vào và ra chưa tính là đang lỗ.',
              '**Chế độ nghiêm** — mặc định tắt. Tắt: mỗi phát hiện là một dòng cạnh nút và lệnh vẫn đi. Bật: lệnh mới thêm rủi ro và vi phạm bất kỳ điều nào trong số đó sẽ không đi. Đóng, giảm, dừng lỗ, Guard và Hoảng loạn luôn hoạt động.',
              '**Không chờ đợi** — tính trên thiết bị của bạn từ những gì trang đã đọc: không yêu cầu, không tạm dừng trước lệnh.',
              '**Điều nó không phải** — giới hạn không chặn được chính khoản lỗ: trượt giá và thanh lý có thể lấy nhiều hơn mức dừng lỗ. Nó chỉ giữ lệnh gửi qua RXN; ứng dụng khác dùng cùng ví không bị chặn, dù các giao dịch của nó vẫn được tính.',
            ],
          },
        ],
      },
      { h2: 'Xu hướng và kế hoạch', id: 'plan' },
      { p: 'Ba đèn xu hướng cạnh Long và Short, và kế hoạch ba dòng: vì sao vào, sai ở đâu, chốt ở đâu.' },
      { note: 'Xu hướng và kế hoạch trong khung đặt lệnh chưa bật trên trang này.', tone: 'off', when: '!plan' },
      {
        more: 'Cách hoạt động',
        when: 'plan',
        body: [
          {
            ul: [
              '**Xu hướng** — tăng, giảm hay đi ngang trên nến Hyperliquid 1 giờ, 4 giờ và 1 ngày: quy tắc mà các agent xu hướng của RXN dùng để giao dịch. Là điều giá đã làm, không phải dự báo.',
              '**Kế hoạch** — một chạm trong khung đặt lệnh: vì sao vào (xu hướng, mức giá, tin tức, khác), sai ở đâu (stop của bạn hoặc Guard), chốt ở đâu. RXN tính khối lượng từ rủi ro của bạn tại stop, gồm cả hai phí và trượt giá {planSlippage} mỗi chiều; **Dùng** đưa khối lượng, stop và take vào khung lệnh.',
              '**Chỉ kế hoạch của lúc này** — theo giá giữa sổ lệnh tại lúc bạn bấm. Không chạm {planKeep} phút, thẻ bắt đầu lại.',
              '**Chỉ theo kế hoạch** — mặc định tắt. Bật trong [Quy tắc của tôi](/docs/portfolio#my-rules): lệnh chỉ mở khi có kế hoạch cho đúng thị trường và phía, không lớn hơn kế hoạch.',
              '**Quy tắc của bạn giữ nút** — cả ngân sách tuần đã hết và quãng nghỉ sau Guard, kèm lúc mở lại; khởi động grid được xét như vị thế nó có thể dựng. Đóng lệnh, stop, Guard và Panic luôn hoạt động.',
              '**Dòng vàng, không bao giờ chặn** — ngược xu hướng trên cả ba; Guard đã đóng thị trường và phía này {planReentry} lần trong {planReentryHours} giờ; nạp thêm tiền sau khi chạm giới hạn lỗ ngày; vị thế qua đêm ({planNight}, từ {planNightLead} giờ trước đó): điểm thoát ở đâu, phí funding, đêm tệ nhất trong {planNights} đêm gần nhất.',
              '**Của bạn, không phải lời khuyên** — RXN nói giá đã làm gì và kế hoạch rủi ro bao nhiêu. Không hứa hẹn lợi nhuận.',
            ],
          },
        ],
      },
      { h2: 'Không gian làm việc nhóm', id: 'teams' },
      { p: 'Cho quỹ, desk giao dịch hay DAO: nhiều tài khoản, vai trò, giới hạn chung và một nhật ký.' },
      {
        more: 'Sẽ hoạt động thế nào',
        body: [
          {
            ul: [
              '**Tài khoản phụ** — của chính Hyperliquid, mở được khi tài khoản đã giao dịch đủ nhiều; một khóa có thể ký cho tất cả.',
              '**Vai trò** — ai được giao dịch, ai chỉ được xem; mỗi thành viên ký bằng ví của chính mình.',
              '**Giới hạn chung** — giới hạn lỗ trong ngày và ủy quyền trên các tài khoản của nhóm.',
              '**Một nhật ký** — mọi giao dịch của mọi thành viên, ở một nơi.',
            ],
          },
        ],
      },
    ],
  },

  predictions: {
    title: 'Dự đoán',
    description: 'Thị trường dự đoán trên RXN: HIP-4 của Hyperliquid và, qua AGG, Polymarket cùng nhiều nền tảng khác — cách cổ phần trả thưởng, phí, phòng hộ và radar tỷ lệ cược.',
    lead: 'Mua Có hoặc Không cho kết quả — bầu cử, trận đấu, giá vào một ngày — bằng cùng số dư với hợp đồng vĩnh cửu.',
    blocks: [
      {
        steps: [
          { title: 'Chọn một kết quả', text: 'Crypto, thể thao, vĩ mô và thị trường, mỗi kết quả kèm xác suất.' },
          { title: 'Mua Có hoặc Không', text: 'Giá một cổ phần, từ 0 đến {sharePays}, là xác suất theo thị trường.' },
          { title: 'Chờ, hoặc bán trước khi kết thúc', text: 'Cổ phần thắng trả {sharePays}; cổ phần thua không trả gì.' },
        ],
      },
      { scheme: 'outcome', labels: ['{exShare} một cổ phần ≈ xác suất {exChance}', 'Phía bạn thắng: {sharePays} mỗi cổ phần', 'Phía bạn thua: không được gì'], caption: 'Không đòn bẩy, không thanh lý: số tiền bạn có thể mất là số bạn đã trả.' },
      { note: 'Tab Dự đoán chưa giao dịch trên trang này.', tone: 'off', when: '!predictions' },
      { h2: 'Thị trường dự đoán hoạt động thế nào', id: 'how' },
      { p: 'Mọi người mua bán cổ phần **Có** và **Không** của từng kết quả trên sổ lệnh. Giá là xác suất theo thị trường, không phải dự báo.' },
      {
        more: 'Xác suất, thanh khoản mỏng và bán sớm',
        body: [
          {
            shot: 'events',
            when: 'predictions',
            caption: 'Tab Dự đoán: sự kiện theo chủ đề, sự kiện nổi bật với xác suất theo thời gian và giá Có, Không.',
            alt: 'Tab Dự đoán của terminal RXN: Sự kiện cạnh Fast, Radar và Bots, ô tìm kiếm, các tab sự kiện thịnh hành, sắp kết thúc, mới và đã lưu, bộ lọc theo chủ đề, và sự kiện nổi bật — BTC trên một mức giá vào giờ định trước — với xác suất, giá Có, Không và biểu đồ.',
          },
          { p: 'Mỗi câu hỏi có các kết quả; mỗi kết quả có phía **Có** và phía **Không**, được giao dịch giữa người với người trong một sổ lệnh. Giá một cổ phần, từ 0 đến {sharePays}, được hiểu là xác suất theo thị trường: {exShare} tương đương khoảng {exChance}. Nếu phía bạn thắng, mỗi cổ phần trả {sharePays}; nếu thua, không được gì. Bạn có thể bán trước khi kết thúc theo giá lúc đó. Không có đòn bẩy và không có thanh lý.' },
          { p: 'Xác suất RXN hiển thị là giá giữa của sổ lệnh khi spread không quá 10 điểm (10¢); nếu không, RXN ghi “Thanh khoản mỏng”, và khi không có sổ lệnh thì hiển thị giao dịch gần nhất dưới dạng một giao dịch. Đây là cách đọc giá thị trường, không phải dự báo và không phải lời khuyên. Nút luôn hiển thị giá mà một phía đang được bán. Khi sổ lệnh mỏng, nút ghi “Ít lệnh” ở chỗ hệ số trả thưởng; chỉ phía được bán từ 97¢ trở lên lúc đó, hoặc không ai bán, mới không có giá. Sổ lệnh của sự kiện hiển thị mọi lệnh.' },
        ],
      },
      { h2: 'Thị trường kết quả của Hyperliquid', id: 'hip4' },
      { p: 'HIP-4 giao dịch ngay trên Hyperliquid, trong tài khoản của chính bạn, cùng ví và khóa như hợp đồng vĩnh cửu.' },
      {
        more: 'Số dư, phí và thanh toán',
        body: [
          { p: 'Danh mục theo cách Hyperliquid phân loại: crypto, thể thao, vĩ mô, thị trường. Cổ phần được mua bằng USDC spot của bạn và nằm trong số dư của bạn; khi số dư spot không đủ, khung đặt lệnh sẽ đề nghị chuyển USDC vào đó chỉ với một chữ ký.' },
          {
            ul: [
              'Phí RXN: {hip4BuyFee} khi mua; {hip4SaleFee} cho lệnh bán có thể lấy thanh khoản, 0 cho Post only.',
              'Hyperliquid: không thu phí khi mua; khi bán, và khi thanh toán phía thắng, trả phí spot của Hyperliquid như một lệnh bán lấy thanh khoản.',
              'Trước khi ký, vé hiển thị phí RXN bằng đô la, tổng số tiền lệnh mua sẽ lấy và số tiền nhận được nếu thắng, đã trừ mọi khoản phí; vé mở với số tiền nhỏ nhất mà thị trường chấp nhận.',
              'Thanh toán tự động, trong tài khoản của bạn, khi Hyperliquid chốt kết quả.',
            ],
          },
        ],
      },
      { h2: 'AGG: Polymarket và nhiều nền tảng khác', id: 'agg' },
      { p: 'Qua **AGG**, RXN hiển thị sự kiện từ Polymarket và các nền tảng khác; sự kiện của {aggViewOnly} chỉ để xem.', when: 'agg' },
      { note: 'Không niêm yết ở đây: Dự đoán chỉ có thị trường Hyperliquid. Phần đã mua qua AGG vẫn ở Của tôi.', tone: 'off', when: '!agg' },
      {
        more: 'Bốn bước với AGG, và giới hạn của nó',
        body: [
          { p: 'Qua **AGG** (agg.market), RXN hiển thị sự kiện từ Polymarket, Kalshi, Limitless, Opinion, Predict, Myriad, Novig, ProphetX và các nền tảng khác trong cùng dạng thẻ. Mỗi thẻ ghi rõ nơi thanh toán — “Thanh toán trên Polymarket · qua AGG” — và quy tắc riêng của nền tảng nằm sau nút “i”.' },
          { p: '{aggViewOnly} chỉ khớp bằng khóa riêng của bạn tại sàn đó, thứ RXN không nắm giữ: sự kiện của chúng ghi **Chỉ xem** và không có nút mua.' },
          { p: 'Hiện tại, lệnh mua từ ví của chính bạn đi qua {aggBuyVenues}; một sàn khác được thêm vào khi toàn bộ quy trình của nó đã được kiểm tra tại đây.', when: 'aggSelf' },
          {
            ol: [
              '**Đăng nhập bằng ví** — ký một đoạn chữ (SIWE), không phải giao dịch.',
              '**Nạp vào tài khoản AGG** — AGG cấp cho ví của bạn một địa chỉ nạp riêng cho USDC trên các mạng AGG hỗ trợ (trước tiên là Arbitrum và Base).',
              '**Mua** — nhập số tiền; RXN lấy báo giá trực tiếp: số cổ phần, giá, số tiền bạn thắng được và mọi khoản phí. Xem lại, rồi xác nhận.',
              '**Rút** — chỉ về ví bạn đã dùng để đăng nhập. [Rút khỏi AGG](/docs/predictions#agg-withdraw).',
            ],
            when: '!aggSelf',
          },
          {
            ol: [
              '**Đăng nhập bằng ví** — một chữ ký văn bản (SIWE), không có giao dịch.',
              '**Mua** — nhập số tiền; RXN lấy báo giá trực tiếp theo tài khoản Hyperliquid và ví của bạn: số cổ phần, giá, số tiền thắng và mọi khoản phí. Xem lại rồi xác nhận.',
              '**Ký từng bước** — ví ký lệnh và những gì sàn cần, mỗi bước đều có tên; phê duyệt là giao dịch bạn tự gửi.',
              '**Cổ phần của bạn** — nằm trong tài khoản của chính bạn tại sàn.',
            ],
            when: 'aggSelf',
          },
          { p: 'Lần mua đầu tiên khớp trên Hyperliquid cần thêm một chữ ký: một khóa cho phép AGG đặt lệnh trên toàn bộ tài khoản Hyperliquid của bạn, kể cả hợp đồng vĩnh cửu, trong {aggKeyDays} ngày. Khóa này không bao giờ rút được tiền, được niêm phong trong trình duyệt của bạn, và bạn có thể tắt nó.', when: 'aggHlKey' },
          { p: 'Một lệnh AGG được chi tối đa {aggMax}, đã gồm phí, với trượt giá tối đa 2%.' },
        ],
      },
      { h2: 'Chốt bán', id: 'cash-out' },
      { p: '**Của tôi** liệt kê những gì bạn giữ; **Chốt bán** bán một phần hoặc toàn bộ.' },
      { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!cashOut' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Của tôi** — các kết quả Hyperliquid bạn đang giữ, và của AGG nếu bạn đã đăng nhập trong Dự đoán: phía, số cổ phần, giá trung bình và giá hiện tại, giá trị và kết quả bằng đô la và phần trăm — khoản lỗ hiện rõ như khoản lãi. Tổng của Hyperliquid là sau phí bán, của AGG theo giá của nó trước phí; hai tổng không bao giờ được cộng với nhau. Những gì đã kết thúc được liệt kê bên dưới.',
              '**Phần bán** — 25, 50 hoặc 75%, hoặc Tất cả. Chỉ những phần mà một lệnh bán có thể khớp lúc này mới được đưa ra. Trước khi bấm: số tiền bạn nhận, số cổ phần, mọi khoản phí và phần còn giữ lại; phần còn lại nằm trong **Chi tiết**.',
              '**Giữ đến kết quả** — vị thế mà lúc này không lệnh bán nào khớp được sẽ nói rõ, kèm lý do: giá trị dưới mức bán tối thiểu, không có ai mua, hoặc cổ phần đang nằm trong một lệnh mở. Dù vậy, nó vẫn thanh toán cùng thị trường của nó.',
            ],
          },
          { h3: 'Hyperliquid (HIP-4)' },
          {
            ul: [
              '**Ai ký** — khóa RXN của bạn, như với mọi lệnh, nên giao dịch phải được bật. Lệnh bán là lệnh limit, lấy những gì sổ lệnh có ở giá của nó hoặc tốt hơn, và không lấy thêm. Khi bấm, các con số được tính lại theo sổ lệnh của đúng lúc đó: nếu có gì thay đổi, không gì được gửi đi.',
              '**Tiền về đâu** — số dư spot của bạn trên Hyperliquid.',
              '**Phí** — phí spot của Hyperliquid như một lệnh bán lấy thanh khoản, và phí {hip4SaleFee} của RXN. Phần có giá trị dưới mức bán tối thiểu của Hyperliquid, {cashOutLeast}, sẽ không được đưa ra.',
            ],
          },
          { h3: 'AGG' },
          {
            ul: [
              '**Giá** — báo giá riêng của AGG cho phần đó: phí của sàn và gas; RXN không lấy gì khi bán. Phần có giá trị dưới {aggLeast} sẽ không được đưa ra.',
              '**Từ số dư AGG** — RXN đặt lệnh bán qua AGG bằng phiên AGG của bạn: không cần ký gì. Tiền về số dư AGG của bạn.',
              '**Từ ví Polymarket của chính bạn** — ví của bạn ký từng bước, và RXN ràng buộc mỗi bước với đúng lệnh bán này: token, số cổ phần và mức tối thiểu một cổ phần có thể mang về. Tiền ở lại trong ví đó; [Rút](/docs/predictions#agg-withdraw) chuyển tiếp nó về cho bạn.',
              '**Ở đâu** — chỉ nơi giao dịch AGG đang mở, cho ví đã đăng nhập trong Dự đoán. Khi AGG đang giao dịch giả lập, các con số và những gì đã bán đều ghi **Giả lập**.',
            ],
          },
        ],
      },
      { h2: 'Rút khỏi AGG', id: 'agg-withdraw' },
      { p: 'Chỉ về ví bạn đã dùng để đăng nhập.' },
      { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!aggWithdraw' },
      {
        more: 'Cách hoạt động',
        body: [
          { h3: 'Từ ví Polymarket của chính bạn' },
          { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!polyWithdraw' },
          {
            ul: [
              '**Ở đâu** — nơi lệnh mua được trả từ ví của chính bạn, **Của tôi** trong tab Dự đoán hiển thị **Ví Polymarket** của bạn khi ví có ít nhất {aggWithdrawLeast}: lệnh mua lấy tiền từ ví này, và tiền từ lệnh bán về ví này. **Rút** nằm trên thẻ của ví.',
              '**Trước khi ký** — số tiền (Tất cả là toàn bộ số dư) và các con số của AGG cho khoản đó: số tiền về và phí. RXN không lấy gì khi rút.',
              '**Ai ký** — ví của bạn, trên Polygon, từng bước AGG yêu cầu. RXN kiểm tra mọi bước trước: chỉ được trả từ ví đó, chỉ tới địa chỉ của chính bạn, và không nhiều hơn số bạn yêu cầu. Bất cứ điều gì khác sẽ không được ký, và việc rút dừng lại.',
              '**Tiền đi đâu** — tới địa chỉ của chính bạn trên Polygon. Cuối cùng sẽ ghi rõ số tiền về và bằng token nào: USDC, hoặc USDC.e hay pUSD nếu đó là thứ được chuyển về. Với USDC, **Chuyển sang Hyperliquid** mở bridge; chuyển tiếp từ Polygon cần một ít POL trả gas.',
              '**Chỉ tiền thật** — khi AGG đang giao dịch giả lập, không có tiền thật nào để rút.',
            ],
          },
          { h3: 'Từ số dư AGG' },
          { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!aggMoney' },
          {
            ul: [
              '**Ở đâu** — thẻ số dư AGG phía trên ô mua của một sự kiện AGG, với **Nạp** và **Rút**.',
              '**Trước khi xác nhận** — số tiền, mạng (trong số các mạng AGG hỗ trợ), số tiền về, phí và thời gian ước tính. Nếu số tiền về giảm trước khi gửi, bạn sẽ thấy con số mới và xác nhận lại. RXN không lấy gì khi rút.',
              '**Ai ký** — không ai: phiên AGG của bạn, được RXN niêm phong, yêu cầu AGG thực hiện, không cần khóa và không cần chữ ký. Tiền luôn về ví bạn đã dùng để đăng nhập; với một mạng khác mạng mà ví thông minh đã đăng nhập, trước tiên bạn xác nhận rằng bạn cũng nắm giữ địa chỉ đó ở mạng kia.',
              '**Luôn mở** — kể cả khi giao dịch bị tắt. Khi AGG đang giao dịch giả lập, cả Nạp lẫn Rút đều không được đưa ra.',
              '**Theo dõi đến cùng** — thẻ theo dõi lệnh rút cho đến khi AGG hoàn tất; khi chưa rõ trạng thái, không lệnh rút mới nào bắt đầu.',
            ],
          },
        ],
      },
      { h2: 'Quốc gia', id: 'countries' },
      { p: 'Một số nơi không được dùng dự đoán; chỉ bạn chịu trách nhiệm kiểm tra dự đoán có được phép ở nơi bạn ở.' },
      {
        more: 'Theo từng sàn',
        body: [
          { p: 'RXN, AGG và từng sàn tự đóng một số nơi, và điều khoản hiện hành của sàn được ưu tiên — [Khu vực pháp lý bị hạn chế](/restricted#predictions).' },
          {
            table: {
              head: ['Sàn', 'Không khả dụng tại'],
              rows: [
                ['Mọi dự đoán trên RXN', '{predictRxn}'],
                ['Hyperliquid (HIP-4)', '{predictHyperliquid}'],
                ['AGG và mọi sàn qua AGG', '{predictAgg}'],
                ['Polymarket', '{predictPolymarket}'],
                ['Kalshi', '{predictKalshi}'],
                ['{predictOtherVenues}', '{predictOthers}'],
              ],
              stack: true,
            },
          },
        ],
      },
      { h2: 'Phòng hộ bằng sự kiện', id: 'hedge' },
      { p: 'Bảo hiểm một vị thế hợp đồng vĩnh cửu bằng sự kiện giá trên cùng tài sản, trong một khung đặt lệnh với một lần xem lại.' },
      {
        more: 'Sẽ hoạt động thế nào',
        body: [
          { p: 'Khi một thị trường có sự kiện giá với sổ lệnh — ví dụ “BTC trên một mức vào một ngày” — vị thế và khung đặt lệnh sẽ đề xuất **Phòng hộ bằng sự kiện**. Khung đặt lệnh đặt cạnh nhau số tiền vị thế mất nếu giá kết thúc vượt mức đó, và số tiền cổ phần của sự kiện trả khi đó, kèm mọi khoản phí. Bạn xem lại cả hai và ký một lần.' },
          { note: 'Phòng hộ là bảo hiểm có giá: nếu sự kiện không xảy ra, số tiền bạn trả cho cổ phần sẽ mất.', tone: 'warn' },
        ],
      },
      { h2: 'Trang sự kiện', id: 'event' },
      { p: 'Bên cạnh xác suất của sự kiện: có gì mới, cảnh báo khi xác suất biến động, và một hợp đồng vĩnh cửu ngược với cược của bạn.' },
      { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!predictEvent' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Có gì mới** — một dòng phía trên biểu đồ: dữ kiện mới nhất trên bảng tin thị trường của RXN cho tài sản mà sự kiện theo dõi (một công bố, một niêm yết, funding bất thường, một biến động lớn, một bài viết), hoặc ngày trên lịch của quyết định của Fed, lạm phát hay báo cáo việc làm Mỹ mà sự kiện nói tới. Không có gì mới thì không có dòng nào.',
              '**Báo cho tôi** — chiếc chuông cạnh ngôi sao: «biến động N điểm» (1 đến 50, mỗi lần, tính từ lần báo trước, tối đa một lần mỗi 5 phút) hoặc «chạm X%» (một lần).',
              'Chỉ tính giá giữa của sổ lệnh rộng tối đa 10 điểm; sổ lệnh mỏng thì không báo. Được gửi qua thông báo của bạn khi RXN đang mở; các cảnh báo của bạn hiện dưới số liệu của sự kiện và trên radar tỷ lệ cược, mỗi cái xóa bằng một chạm.',
              '**Phòng hộ bằng hợp đồng vĩnh cửu** — chỉ cho một cược thật: cổ phần bạn đang giữ ở sự kiện giá theo một hợp đồng vĩnh cửu trên Hyperliquid, hoặc số tiền bạn nhập khi việc mua đang mở ở đây; không bao giờ ở Demo, và trên AGG chỉ khi giao dịch bằng tiền thật.',
              '**Cược kết hợp** — không có nhiều sự kiện với một khoản thanh toán: AGG báo giá từng kết quả một.',
            ],
          },
          { p: '**Nhúng sự kiện này** — một dòng cho bất kỳ trang web hay blog nào: xác suất, một biểu đồ nhỏ và nút giao dịch trên RXN, kèm mã đối tác của bạn. [Widget](/docs/partners#widgets).', when: 'predictEmbed' },
          { note: 'Tệ nhất, giá vượt qua mức thanh lý của hợp đồng rồi quay lại trước khi đóng: bạn mất cả cược lẫn ký quỹ của hợp đồng. Hợp đồng còn có phí và funding.', tone: 'warn' },
          { h3: 'Phòng hộ bằng hợp đồng vĩnh cửu' },
          {
            ul: [
              'Hợp đồng lấy từ mô hình của radar tỷ lệ về cách cược biến động lúc này, được thu nhỏ đến khi ký quỹ riêng không quá số cược còn có thể thắng — nên nó không bao giờ lỗ nhiều hơn.',
              'Trước khi mở bất cứ gì, thẻ hiển thị mức lỗ lớn nhất của hợp đồng, phần biến động của cược mà nó bù và mức biến động khiến nó bị thanh lý. Không cung cấp trong giờ cuối, cũng như khi bạn đã giữ hợp đồng đó: lệnh sẽ gộp vào vị thế ấy theo chế độ ký quỹ của nó. Phiếu lệnh mở với ký quỹ riêng.',
              '“Mở trong phiếu lệnh” điền sẵn phiếu lệnh; bạn xem lại cùng phí, funding và giá thanh lý.',
            ],
          },
        ],
      },
      { h2: 'Thắng và thua lớn nhất', id: 'day' },
      { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!predictDay' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Là gì** — một dải phía trên trang trưng bày: khoản thắng lớn nhất trong 24 giờ qua trên thị trường dự đoán và, bên cạnh, khoản thua lớn nhất trong cùng các thị trường.',
              '**Nguồn** — dữ liệu công khai của Polymarket. Polymarket xếp hạng các khoản thắng đơn lẻ lớn nhất của những thị trường được tất toán trong 24 giờ qua; khoản thua không được xếp hạng, nên khoản thua được tìm trong số người nắm giữ các thị trường nơi những khoản thắng đó được tất toán.',
              '**Cả ví** — mỗi thẻ là toàn bộ kết quả của một ví trong thị trường đó: mọi phía ví đã giữ, đang mở và đã đóng, gồm số tiền bỏ vào, số tiền nhận lại và ví, viết tắt. Một lệnh phòng hộ thua một phía nhưng thắng nhiều hơn ở phía kia không phải là khoản thua.',
              '**Hyperliquid** — thị trường sự kiện của Hyperliquid không công bố người nắm giữ một thị trường đã tất toán, nên dải này chưa có chúng.',
              '**Không có gì để hiển thị** — không có dải. Dữ liệu được đọc nhiều nhất năm phút một lần, mỗi lần vài truy vấn tới sàn.',
              '**Chia sẻ** — đăng khoản thắng lên X kèm liên kết tới tab dự đoán.',
            ],
          },
          { note: 'Kết quả của người khác không phải là dự báo: nó không nói gì về thị trường tiếp theo.', tone: 'warn' },
        ],
      },
      { h2: 'Phân tích', id: 'brief' },
      { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!predictBrief' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Bạn đặt cược vào gì** — Có và Không nghĩa là gì, ai tất toán và theo nguồn nào, khi nào có kết quả và điều gì được tính: thời gian chính thức hay cả hiệp phụ, giá trung bình trong vài giây.',
              '**Giá hiện tại** — xác suất, biến động trong một giờ, một ngày và một tuần, mức cao và thấp nhất tuần. Với giá một coin: còn cách mức giá bao xa và trong bao nhiêu phần các khoảng cùng độ dài trước đây nó đã đi xa chừng ấy — đếm chính các nến của nó, không phải dự báo.',
              '**Chi phí** — với số tiền bạn nhập hoặc một khoản thông thường: số cổ phần, khoản chi trả khi thắng, phí Hyperliquid và RXN khi mua và khi bán, lệnh của bạn làm dịch giá bao nhiêu, và mức giá mà bán trước kết quả lấy lại đủ số đã trả.',
              '**Điều gì có thể sai** — chỉ những gì dữ liệu cho thấy: ít lệnh để bán, còn ít thời gian, giá sát biên, nguồn ngoài Hyperliquid và mất toàn bộ tiền cược khi thua. Không có dữ liệu thì không có thẻ.',
              '**Giá một coin** — một dòng tới hợp đồng vĩnh cửu của cùng coin: ở đây khoản lỗ dừng ở tiền cược và không bị thanh lý; hợp đồng vĩnh cửu có đòn bẩy, thanh lý và funding.',
            ],
          },
        ],
      },
      { h2: 'Bộ lọc dự đoán', id: 'screener' },
      { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!predictScreener' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Bộ chọn** — một lần chạm, một bộ chọn, mỗi bộ theo thứ tự riêng.',
              '**Đang biến động** — xác suất dịch chuyển ít nhất 1 điểm trong giờ hoặc 3 điểm trong ngày, tính bằng điểm, không phải phần trăm của giá.',
              '**Khối lượng tăng vọt** — ngày ít nhất gấp đôi thường lệ: trung vị của cùng ngày trong tuần trước.',
              '**Sắp có kết quả** — kết quả trong vòng một ngày, kèm đồng hồ đếm ngược.',
              '**Nhận lệnh lớn** — ít nhất $1.000 khớp trong phạm vi 1% với chênh lệch tối đa 1¢.',
              '**Sự kiện so với hợp đồng vĩnh cửu** — chỉ sự kiện giá: xác suất cách mô hình của hợp đồng ít nhất 1 điểm.',
              '**Gần như đã rõ** — một phía từ 90% trở lên; **50 / 50** — cách mức một nửa tối đa 5 điểm.',
              '**Bảng** — sự kiện và phía, xác suất, mức thay đổi trong 1 giờ và 24 giờ, khối lượng trong ngày, chênh lệch tính bằng cent, một lệnh mua khớp được bao nhiêu trước khi giá trung bình cao hơn giá tốt nhất 1%, thời gian còn lại và loại.',
              '**Sắp xếp và lọc** — theo mọi cột, theo loại, từ khóa và khối lượng tối thiểu; thứ tự được giữ khi con trỏ ở trên bảng. Trên điện thoại là thẻ.',
              '**Thị trường thanh khoản mỏng** — giá mua và bán cách nhau hơn 10 điểm: không có con số xác suất, bị ẩn trừ khi bạn bật lên.',
              '**Một dòng** mở sự kiện với phiếu lệnh ở phía mà dòng đó hiển thị.',
              '**Con số từ đâu** — một lần đọc Hyperliquid cho mọi người vài giây một lần; sổ lệnh và nến theo giờ của các thị trường sôi động nhất trên máy chủ RXN, sổ lệnh của các dòng trên màn hình chạy trực tiếp trong trình duyệt của bạn.',
            ],
          },
          { note: 'Đây là dữ liệu, không phải lời khuyên: một bộ chọn chỉ sắp xếp con số của chính thị trường và không nói gì về kết quả của sự kiện.', tone: 'warn' },
        ],
      },
      { h2: 'Radar tỷ lệ cược', id: 'radar' },
      { p: 'Cùng một sự kiện trên hai sàn với xác suất khác nhau: RXN cho thấy chênh lệch, số tiền đứng sau mỗi bên và phần còn lại sau phí.' },
      { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!radar' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Cùng một sự kiện, hoặc không so sánh** — hai thị trường chỉ được coi là một sự kiện khi câu hỏi, kết quả, thời điểm, nguồn và quy tắc đều đã biết và giống nhau. Những cặp tương tự được liệt kê riêng, kèm lý do: “Khác nhau: nguồn, quy tắc”. Với thể thao và thể thao điện tử, nếu AGG mô tả nguồn của hai sàn bằng lời khác nhau nhưng cả hai chỉ nêu cùng một trang cho kết quả và không thêm điều kiện nào (gol.gg, espn.com), đó là một nguồn. Không bao giờ áp dụng cho crypto hay thị trường, vì cùng một sàn giao dịch vẫn có thể được đọc theo hai cách.',
              '**Tìm ở đâu** — các sàn HIP-4 trên Hyperliquid niêm yết cùng câu hỏi, và các thị trường AGG ghép giữa Polymarket, Kalshi và các sàn khác, kèm lời của AGG về cách chúng được thanh toán.',
              '**Chênh lệch** — xác suất của mỗi sàn (điểm giữa sổ lệnh, chênh lệch giá tối đa 10 điểm) trên cùng một thang, và chênh lệch tính bằng điểm. Thị trường thanh khoản mỏng, hoặc giá mà sàn đưa ra hơn hai phút rưỡi trước, không được tính chênh lệch; giá của AGG có ghi thời điểm.',
              '**Tiền và phí** — số tiền trong phạm vi 2¢ từ giá tốt nhất của mỗi bên, và phần còn lại sau phí của cả hai bên, chỉ khi cả hai sàn nêu phí. Sàn qua AGG nêu phí trong báo giá: phiếu lệnh của nó sẽ hiển thị.',
              '**Sự kiện so với hợp đồng vĩnh cửu** — với một sự kiện giá trên Hyperliquid, so xác suất của sự kiện với xác suất mà giá và biến động hai ngày của hợp đồng vĩnh cửu hàm ý. Đây là mô hình, không phải dự báo.',
              '**Cảnh báo** — “Báo cho tôi” khi chênh lệch giữa hai sàn vượt N điểm, cho các sự kiện về giá tài sản (crypto và thị trường) còn ít nhất 15 phút mới kết thúc, khi RXN đang mở. Mô hình hợp đồng vĩnh cửu chỉ cảnh báo khi bạn bật.',
            ],
          },
          { note: 'Có rủi ro: mỗi sàn thanh toán theo quy tắc và ngày riêng, giá thay đổi trước khi lệnh thứ hai khớp, và tiền nằm ở hai sàn cho đến khi cả hai thanh toán. Radar chỉ đọc; nó không bao giờ giao dịch.', tone: 'warn' },
        ],
      },
      { h2: 'Bot bậc thang', id: 'ladder-bot' },
      { p: 'Mua cả hai bên của một câu hỏi giá theo từng bậc và giữ đến khi có kết quả.' },
      { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!predictionsBots' },
      {
        more: 'Cách Demo tính',
        body: [
          {
            ul: [
              '**Chạy ở đâu** — trên các câu hỏi giá ngắn hạn của Hyperliquid («BTC trên một mức giá vào một thời điểm»), trong Demo: lệnh trên giấy dựa vào sổ lệnh trực tiếp, lưu trong trình duyệt của bạn. Không cần ví, không ký gì và không gửi gì.',
              '**Bậc thang** — mỗi xu một lệnh từ giá mua tốt nhất của mỗi bên trở xuống, mỗi lệnh {minOrder}, mức lệnh nhỏ nhất của Hyperliquid, hoặc hơn một chút vì cổ phần phải nguyên, trong một ngân sách chung cho thị trường và cho ngày. Bậc đã khớp không được đặt lại. Khi một bên giao dịch ở 99¢ trở lên, bên kia không còn chỗ và không lệnh nào được đặt: bậc thang cần cả hai bên. Mỗi bên giữ số đô la gần như nhau: một bên chỉ đi trước bên kia nhiều nhất một lệnh.',
              '**Trước khi kết thúc** — một phút trước khi câu hỏi kết thúc, mọi lệnh đều được gỡ. Phần đã mua được giữ đến khi có kết quả: cổ phần thắng trả {sharePays}, cổ phần thua không trả gì.',
              '**Lần chạy gần nhất** — màn hình bắt đầu hiện lần chạy đã kết thúc gần nhất trong trình duyệt này: bên nào thắng, đã trả bao nhiêu và kết quả ròng; khoản lỗ hiện rõ như khoản lãi.',
              '**Phí hiển thị** — mức mà một lần chạy thật sẽ trả: phí RXN cho mỗi lệnh mua và phí Hyperliquid trên khoản trả thắng.',
              '**Điều Demo không thể biết** — lệnh trên giấy chỉ khớp khi thị trường chào bán ở giá của lệnh; khi RXN không chạy, lệnh vẫn nằm trong sổ lệnh như lệnh thật, và lúc quay lại Demo chỉ tính những lệnh ở mức giá lúc đó hoặc cao hơn — giá đi rồi quay lại thì không thấy được; kết quả được đọc từ giá tài sản lúc kết thúc và không được nêu khi giá đó nằm đúng ở mức mốc.',
            ],
          },
          { note: 'Có rủi ro: nếu chỉ một bên khớp và bên đó thua, số cổ phần ấy không trả gì. Một lần chạy mất nhiều nhất là ngân sách của nó. Một lần chạy trong Demo là mô phỏng, không phải kết quả thực. Các lệnh bằng nhau về số đô la, không phải về số cổ phần: dù cả hai bên đều khớp, một kết quả vẫn có thể lỗ.', tone: 'warn' },
        ],
      },
      { h2: 'Bậc thang chạy thật', id: 'ladder-bot-live' },
      { p: 'Lệnh thật trên Hyperliquid, trong ngân sách của bạn.' },
      {
        more: 'Chi tiết',
        body: [
          {
            ul: [
              '**Chạy ở đâu** — trên các thị trường kết quả của chính Hyperliquid còn hơn vài phút, từ bảng Bots trong Dự đoán: Demo hoặc Thật ở phía trên. Cần cả bản dựng có giao dịch lẫn công tắc riêng của trang.',
              '**Trước khi bắt đầu** — bạn chọn thị trường, ngân sách và cỡ mỗi lệnh ({minOrder}, $25 hoặc $50). Bảng hiện số lệnh được đặt ngay lúc này, số tiền tối đa lần chạy có thể tiêu — ngân sách của nó, đã gồm phí —, phí RXN tối đa, phí Hyperliquid khi thắng, và việc cổ phần có thể mất toàn bộ giá trị.',
              '**Các lệnh** — mỗi lệnh là một lệnh mua Limit Post only, giống lệnh mà khung đặt lệnh của một sự kiện gửi đi, được ký bằng khóa RXN trong trình duyệt của bạn. Các lệnh nằm cách nhau một xu từ giá mua tốt nhất của mỗi bên trở xuống, hai bên gần bằng nhau về số đô la, mỗi lệnh ít nhất {minOrder} tính bằng cổ phần nguyên. Phần đã mua cộng phần đang chờ không bao giờ vượt ngân sách. Bậc đã khớp không được đặt lại.',
              '**Tiền** — lấy từ USDC spot của bạn trên Hyperliquid. Bot không chuyển gì giữa các số dư và không gửi gì đi đâu; khi spot thiếu so với ngân sách, bot không bắt đầu.',
              '**Dừng** — gỡ mọi lệnh trong một thao tác. Một phút trước khi thị trường kết thúc, mọi lệnh tự được gỡ. Cổ phần đã mua được giữ đến khi có kết quả: mỗi cổ phần trả {sharePays} nếu bên của nó thắng, không trả gì nếu thua.',
              '**Trang** — lệnh vẫn nằm trên Hyperliquid cả khi đóng trang, và lúc đó không gì gỡ chúng. Khi mở lại, bot hỏi Hyperliquid về từng lệnh của mình theo id riêng của lệnh rồi chạy tiếp; lệnh bị mất câu trả lời sẽ được hỏi lại, không bao giờ gửi hai lần. Một tab điều khiển một lần chạy.',
              '**Điều tự kết thúc lần chạy** — phút cuối của thị trường, công tắc bị tắt, một lệnh bị gỡ bên ngoài bot (Panic, gỡ tay), một lần từ chối mà chờ cũng không khắc phục được, hoặc hạn mức yêu cầu của Hyperliquid chạm phần dự trữ dành cho Guard và Panic.',
              '**Phí** — phí RXN cho mỗi lệnh mua là mức mà khung đặt lệnh báo cho cùng lệnh đó, không bao giờ là con số riêng của bot. Hyperliquid không thu gì khi mua và thu phí của mình trên khoản trả thắng.',
            ],
          },
          { note: 'Có rủi ro: cổ phần đã mua có thể mất toàn bộ giá trị. Nếu chỉ một bên khớp và bên đó thua, lần chạy mất số đã trả; nhiều nhất nó mất ngân sách của mình. Không có gì ở đây hứa hẹn lợi nhuận.', tone: 'warn' },
        ],
      },
      { h2: 'Phí', id: 'fees' },
      { p: 'RXN thu {hip4BuyFee} trên lệnh mua HIP-4, {hip4SaleFee} trên lệnh bán HIP-4 có thể lấy thanh khoản và {aggFee} trên lệnh mua AGG. Bán trên AGG không mất phí RXN.' },
      {
        more: 'Mọi khoản phí',
        body: [
          {
            table: {
              head: ['', 'RXN', 'Bên khác'],
              rows: [
                ['Mua HIP-4', '{hip4BuyFee}', 'Hyperliquid: không thu phí khi mua'],
                ['Bán HIP-4 hoặc thanh toán phía thắng', '{hip4SaleFee} khi bán; 0 khi thanh toán', 'Phí spot của Hyperliquid như một lệnh bán lấy thanh khoản'],
                ['Mua AGG', '{aggFee} — trên {aggMax}: {exAggFee}', 'Phí riêng của nền tảng, gas và bridge nếu có, hiện trong báo giá'],
                ['Bán AGG', '0', 'Phí riêng của nền tảng'],
              ],
            },
          },
        ],
      },
      { h2: 'Rủi ro', id: 'risks' },
      { p: 'Một cổ phần có thể mất toàn bộ giá trị, và sổ lệnh mỏng có thể biến động nhanh khi có tin tức.' },
      {
        more: 'Nền tảng, quy tắc và nơi bạn sống',
        body: [{ p: 'Các nền tảng của AGG thanh toán theo quy tắc riêng và trên chain riêng; RXN không vận hành chúng và không thể đảo ngược kết quả. Nếu thị trường dự đoán bị hạn chế ở nơi bạn sống, bạn có trách nhiệm tuân thủ quy định địa phương.' }],
      },
    ],
  },

  automation: {
    title: 'Tự động hóa & bot',
    description: 'Bot trên RXN giao dịch trong ngân sách lỗ bạn ký: Giám sát, DCA và Trend, kiểm thử trên lịch sử, Autopilot, bot từ một câu, chợ bot.',
    lead: 'Bot giao dịch thay bạn chỉ trong giới hạn bạn ký, bắt đầu từ Demo và không bao giờ giữ tiền của bạn.',
    blocks: [
      {
        steps: [
          { title: 'Chọn hoặc mô tả một bot', text: 'Một mẫu như DCA, hoặc một câu bằng lời của bạn.' },
          { title: 'Kiểm thử, rồi chạy Demo', text: 'Trước tiên trên dữ liệu quá khứ, sau đó trên giá thật bằng tiền demo.' },
          { title: 'Ký giới hạn của bot', text: 'Mức lỗ tối đa, các thị trường và ngày cuối cùng.' },
        ],
      },
      {
        flow: [
          { title: 'Ủy quyền của bạn', text: 'Ký trong ví: ngân sách lỗ, thị trường, đòn bẩy, ngày kết thúc.' },
          { title: 'Bot', text: 'Đề xuất từng lệnh; bộ máy của RXN đối chiếu với ủy quyền.' },
          { title: 'Tài khoản của bạn', text: 'Lệnh đi bằng một khóa không bao giờ rút được tiền.' },
        ],
        caption: 'Bot tiêu hết ngân sách sẽ dừng. Đường thoát — đóng, hủy, dừng lỗ — không bao giờ bị chặn.',
      },
      { h2: 'Ủy quyền', id: 'mandate' },
      { p: 'Mọi bot và agent trên RXN giao dịch theo ủy quyền bạn ký: được lỗ bao nhiêu, ở đâu, đòn bẩy bao nhiêu và đến khi nào.' },
      { note: 'Bot có thể mất toàn bộ ngân sách, và giá nhảy qua lệnh dừng có thể gây lỗ nhiều hơn thế.', tone: 'warn' },
      {
        more: 'Ủy quyền gồm những gì',
        body: [
          { scheme: 'can', labels: ['Bot có thể', 'Giao dịch trong ủy quyền bạn ký', 'Nó không bao giờ', 'Rút tiền hay gửi lệnh mà ủy quyền của bạn cấm'], caption: 'Ủy quyền đặt ngân sách lỗ, thị trường, đòn bẩy và thời hạn; lệnh đóng, hủy hay dừng lỗ không bao giờ bị chặn.' },
          {
            ul: [
              '**Ngân sách lỗ** — mức lỗ tối đa, tính từ lệnh khớp, phí và funding cộng rủi ro đang mở tới các lệnh dừng.',
              '**Thị trường và hành động** — chỉ những thị trường bạn cho phép, chỉ những loại lệnh bạn cho phép.',
              '**Đòn bẩy và số ngày** — trần đòn bẩy và ngày cuối cùng; sau ngày đó bot không mở gì mới.',
              '**Không bao giờ** — rút hoặc chuyển tiền: khóa mà bot dùng không ký được những lệnh đó, theo chính quy tắc của Hyperliquid.',
            ],
          },
          { p: 'Bộ máy của RXN đối chiếu mọi lệnh bot đề xuất với ủy quyền trước khi ký. Lệnh nằm ngoài ủy quyền bị từ chối, và việc từ chối được ghi vào nhật ký của bot.' },
        ],
      },
      { h2: 'Trang bot', id: 'bots-page' },
      { p: 'Mọi bot của bạn trên một trang, rxn.gg/bots, với một nút **Dừng tất cả**.' },
      {
        more: 'Trang có gì',
        body: [
          { note: 'Trang bot chưa được bật trên trang này: bot được khởi động trong mục **Bot** của terminal.', tone: 'off', when: '!botsPage' },
          {
            ul: [
              '**Bốn con số ở trên cùng** — kết quả của các bot kể từ khi mỗi bot bắt đầu, phần chúng đã đóng, lãi hoặc lỗ của các vị thế đang mở theo giá mark, và trường hợp xấu nhất của tất cả: tổng giới hạn lỗ của từng bot. Không phải dự báo.',
              '**Bot của tôi** — mỗi bot một thẻ với trạng thái, quy tắc và **Dừng**; mỗi coin một bot, vì Hyperliquid giữ một vị thế cho mỗi coin. **Dừng tất cả** gỡ mọi lệnh của các bot; vị thế vẫn còn, mỗi vị thế kèm lệnh dừng của nó.',
              '**Bot grid** — **Bắt đầu grid** mở một grid mới: mua thấp hơn và bán cao hơn trong vùng giá bạn chọn. [Grid](/docs/tools#grid).',
              '**Grid có sẵn** — với các coin phổ biến, biên độ dao động của một tháng đặt quanh giá hiện tại, theo phía làm tốt hơn trong 30 ngày qua so với mức sụt sâu nhất, đã tính mọi khoản phí và funding. Là mô phỏng, không phải kết quả.',
              '**Bot khác** — **DCA** bắt đầu trong Demo; **Sao chép trader** dẫn tới arena, nơi bạn theo một leader trong giới hạn của riêng bạn; **Từ một câu** dẫn tới Autopilot. Mỗi mục chỉ hiện khi trang này có nó. [Copy trading](/docs/agents#copy), [Một câu → bot](/docs/automation#sentence).',
              '**Mỗi bot chạy ở đâu** — trong Demo, trong tab này hoặc, nơi trang này đã bật, 24/7 trên máy chủ RXN: mỗi thẻ đều ghi rõ. Bot thật trong một tab chạy khi RXN đang mở ở tab đó. TWAP và Chase là lệnh của khung đặt lệnh, không phải bot: **Dừng tất cả** không đụng đến chúng.',
              '**Từ Screener & Chiến lược** — mọi chiến lược đã kiểm thử trong Backtest hoặc Replay đều mở sẵn bản nháp bot Grid hoặc DCA với đồng coin, hướng đi và mức lỗ tối đa để bạn kiểm tra và xác nhận.',
            ],
          },
        ],
      },
      { h2: 'Giám sát', id: 'monitor' },
      { p: 'Các quy tắc theo dõi vị thế của bạn và thị trường rồi báo cho bạn — không mô hình AI, không credit, không giao dịch gì.' },
      {
        more: 'Theo dõi gì, và báo bằng cách nào',
        body: [
          {
            ul: [
              '**Quy tắc** — một mức giá, một cú biến động nhanh, funding ngược chiều vị thế, khoảng cách tới thanh lý, Guard đã kích hoạt, một sự kiện trong lịch, một bot ngừng phản hồi.',
              '**Báo ở đâu** — trên trang và trong ứng dụng web; trên Telegram ngay khi bạn kết nối tại [rxn.gg/portfolio](/portfolio) bằng chữ ký ví; bằng thông báo đẩy tới điện thoại kể cả khi đã đóng RXN, ở nơi push được bật.',
              '**Im lặng ban đêm** — 23:00–07:00 theo múi giờ thiết bị của bạn, bật ngay từ đầu; Guard và thanh lý vẫn đổ chuông.',
              '**Không bao giờ làm** — giao dịch. Một quy tắc có thể mở khung đặt lệnh đã điền sẵn để bạn xem lại và ký.',
              '**Sau này** — bản tóm tắt ngắn những gì đã thay đổi, do mô hình AI viết từ các dữ kiện này và trả bằng credit của Trợ lý.',
              '**Screener & Quy tắc của tôi** — cảnh báo giá hoặc chiến lược từ rxn.gg/screener cùng nhắc nhở giới hạn lỗ ngày, giới hạn số lệnh hay chuỗi thua được gửi thẳng tới Telegram đã liên kết.',
            ],
          },
        ],
      },
      { h2: 'Bot DCA và Trend', id: 'dca-trend' },
      { p: 'DCA mua một số tiền cố định theo lịch; Trend giao dịch khi giá phá vỡ hoặc khi các đường trung bình cắt nhau.' },
      {
        more: 'Cách từng bot hoạt động',
        body: [
          { note: 'Với tiền thật, chúng chờ Autopilot, chưa được bật trên trang này: ở đây chúng chạy trong Demo.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**DCA** — mua một số tiền cố định theo lịch bạn chọn, từ mỗi giờ đến mỗi tuần, bằng lệnh Post only ngay dưới giá; chỉ long, ở 1×. Bot có thể mua thêm khi giá giảm, mỗi lần cùng số tiền, và đóng tất cả tại mức dừng của bạn.',
              '**Trend** — bot tìm điểm phá vỡ biên độ của các nến gần nhất hoặc điểm cắt của các đường trung bình, rồi mở lệnh với lệnh dừng đặt trên sàn, khối lượng được tính để lệnh dừng mất đúng số tiền bạn đặt cho mỗi giao dịch; tín hiệu ngược chiều sẽ đóng lệnh. Trong thị trường đi ngang, bot thua lỗ: một chuỗi lệnh dừng nhỏ. Mọi vị thế có thể bị thanh lý đều có Guard.',
              '**Chạy ở đâu** — trong Demo cho mọi người; với tiền thật, qua [Autopilot](/docs/automation#autopilot) trên máy tính của bạn, ở giai đoạn truy cập sớm nơi nó đã được bật.',
              '**Phí** — lệnh của bot trả phí RXN thông thường, hiển thị trong mẫu trước khi bạn bắt đầu. [Phí](/docs/fees).',
            ],
          },
        ],
      },
      { h2: 'Kiểm thử trên lịch sử', id: 'backtest' },
      { p: 'Trước khi giao dịch, bot chạy trên giá quá khứ: nó lẽ ra đã làm gì, sau mọi khoản phí và funding.' },
      {
        more: 'Kiểm thử cho thấy gì, và không thể cho thấy gì',
        body: [
          {
            ul: [
              '**Cho thấy** — các giao dịch, kết quả ròng sau phí và funding, mức sụt giảm sâu nhất và tuần tệ nhất.',
              '**Không thể** — hứa hẹn tương lai: giá quá khứ không phải giá sắp tới, và kiểm thử khớp lệnh mà không có trượt giá của sổ lệnh thật.',
              '**Không bao giờ dùng để xếp hạng** — kiểm thử là để bạn xem; mọi bảng xếp hạng công khai trên RXN đều lấy từ lệnh khớp thật.',
            ],
          },
        ],
      },
      { h2: 'Autopilot trên máy tính của bạn', id: 'autopilot' },
      { p: 'Bot chạy từ tab trình duyệt này hoặc ứng dụng RXN trên máy tính — DCA và Xu hướng: một bộ thực thi, một nhật ký, một **Dừng tất cả**.' },
      {
        more: 'Cách hoạt động',
        body: [
          { note: 'Chưa được bật trên trang này.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**Năm bước để bắt đầu** — chọn bot, đặt thông số của riêng bạn, kiểm tra trên 30 ngày gần nhất, đọc ủy quyền bằng lời, ký trong ví. Mỗi bước mở sau bước trước; thông số mới cần kiểm tra mới.',
              '**Một bộ thực thi** — một cửa sổ chạy bot của bạn; thẻ hoặc thiết bị khác hiển thị và có thể dừng chúng. Ủy quyền ghi rõ khóa RXN ký lệnh, nên một bản sao ở nơi khác không chạy được cùng bot đó.',
              '**Mỗi lệnh được kiểm tra trước khi ký** — không bao giờ là rút tiền hay chuyển tiền, chỉ lệnh giao dịch, chỉ thị trường trong danh sách của RXN, và trong giới hạn ủy quyền: giới hạn lỗ, lỗ trong ngày, đòn bẩy, nhịp độ, mức được giữ. Lệnh bị từ chối không được gửi, và lý do từ chối được ghi vào nhật ký của bot cùng phép kiểm tra đã từ chối.',
              '**Lệnh dừng cho mỗi lần khớp** — mỗi lệnh vào đi cùng lệnh dừng của nó, và mỗi bước kiểm tra các lệnh dừng trên Hyperliquid có che hết phần bot đang giữ: lần khớp không có lệnh dừng được đặt lệnh dừng riêng, hoặc bị đóng.',
              '**Dừng tất cả** — hủy mọi lệnh của bot theo chính danh sách của Hyperliquid và giữ lệnh dừng của các vị thế đang mở cho đến khi bạn đóng chúng; nút thứ hai còn đóng vị thế của bot. Trên thiết bị không chạy bot nào, ví của bạn có thể thay khóa RXN, và bot trên máy tính của bạn sẽ dừng.',
              '**Giới hạn của nó** — chạy khi máy tính bật và có mạng. Nếu máy tắt, lệnh đang mở và lệnh dừng của chúng vẫn ở trên Hyperliquid. Gap hoặc sự cố có thể gây lỗ nhiều hơn giới hạn lỗ.',
            ],
          },
        ],
      },
      { h2: 'Một câu → bot', id: 'sentence' },
      { p: 'Viết điều bot của bạn nên làm trong một câu. RXN tạo bot, kiểm thử trên {sentenceTestDays} ngày qua và chạy nó trong Demo.' },
      { note: 'Một câu → bot chưa được bật trên trang này.', tone: 'off', when: '!sentence' },
      {
        more: 'Mô hình làm gì, RXN kiểm tra gì, và bot bắt đầu thế nào',
        body: [
          {
            ul: [
              '**Ở đâu** — [rxn.gg/autopilot](/autopilot) mở ra với một ô nhập: **Hãy nói bot của bạn nên làm gì**. Bạn có thể viết bằng bất kỳ ngôn ngữ nào của trang.',
              '**Ví dụ** — “Mua $50 BTC mỗi ngày cho đến khi giá giảm 10%” tạo một bot DCA. “Theo xu hướng trên SOL, rủi ro $5 mỗi giao dịch” tạo một bot Xu hướng. “Chạy grid trên ETH từ 3.000 đến 3.400” tạo một Grid.',
              '**Mô hình chỉ xếp lời của bạn** — nó chọn một trong ba mẫu và chép các con số của bạn vào đó. Nó không tính gì, không thấy tài khoản nào, không có công cụ nào và không gửi gì. Con số bạn không viết bằng chữ số sẽ bị bỏ đi.',
              '**Bộ máy của RXN kiểm tra từng con số** — thị trường là một hợp đồng vĩnh cửu riêng của Hyperliquid mà bot giao dịch, đòn bẩy nằm trong giới hạn của bot, mỗi lệnh ít nhất {minOrder}, và trường hợp xấu nhất nằm trong giới hạn lỗ. Bot không thể tạo sẽ bị từ chối bằng lời dễ hiểu, kèm các con số.',
              '**Điều bạn không nói** — mẫu sẽ đặt nó, và thẻ ghi tên từng giá trị như vậy.',
              '**Kiểm thử trên lịch sử** — một dòng: kết quả sau phí trong {sentenceTestDays} ngày qua, và mức sụt sâu nhất. Mô phỏng, không phải kết quả thực.',
              '**Bắt đầu trong Demo** — bot bắt đầu trên giấy với giá thật, không dùng tiền. **Thay đổi** đưa bạn về lại câu của mình.',
              '**Tiền thật** — chỉ qua Autopilot: năm bước của nó và chữ ký của bạn. Không có Autopilot, một câu không bao giờ dẫn tới tiền thật.',
              '**Giới hạn** — {sentenceTries} câu trong mười phút và {sentenceDayTries} câu mỗi ngày, mỗi câu tối đa {sentenceChars} ký tự. Câu không được lưu lại sau khi đã đọc.',
            ],
          },
        ],
      },
      { h2: 'Giữ kế hoạch này giúp tôi', id: 'hold-plan' },
      { p: 'Bot làm đúng kế hoạch của bạn, không gì hơn.' },
      {
        more: 'Giới hạn của bot',
        body: [
          {
            ul: [
              '**Ở đâu** — trong Demo, trên giấy: ba dòng kế hoạch — vì sao tôi vào, tôi sai ở đâu, tôi chốt ở đâu — rồi **Giữ kế hoạch này giúp tôi**. Một dòng cho biết bot giữ gì và không được làm gì.',
              '**Quy tắc của bạn** — ngân sách tuần, rủi ro mỗi lệnh và giới hạn ngày trong [Quy tắc của tôi](/docs/portfolio#my-rules): của ví, hoặc của riêng Demo. Kế hoạch rủi ro tối đa bằng một lệnh; trường hợp xấu nhất, kể cả giá nhảy qua stop, nằm trong phần còn lại của tuần. Giá trị vị thế tối đa bằng {holdNotional} phần còn lại của tuần, nên stop quá gần có thể cần đặt xa hơn.',
              '**Vào lệnh** — một lần: ngay, hoặc với kế hoạch dựa trên xu hướng, khi xu hướng 1 giờ và 4 giờ đồng thuận; chỉ giữa stop và take của bạn, trên thị trường chưa có vị thế, khi quy tắc của bạn cho phép. Khối lượng được tính lại theo giá vào, không bao giờ vượt khối lượng hay rủi ro của kế hoạch. Không vào được trong {holdEntryHours} giờ thì kết thúc; nếu có ngân sách tuần, cuối tuần đó kết thúc nó sớm hơn.',
              '**Khi đang giữ** — stop và take của bạn nằm trên sổ lệnh từ lúc khớp, mất thì đặt lại; Guard bật. Vượt qua stop, bot đóng theo giá thị trường.',
              '**Không bao giờ** — thêm vị thế, dời stop, vào lại hay giao dịch thị trường khác. Bộ máy RXN kiểm tra mọi lệnh của bot theo kế hoạch và quy tắc của bạn trước khi gửi.',
              '**Kết thúc** — take (đạt), stop (sai), Guard, **Hủy** của bạn, hoặc hết thời gian: tối đa {holdDays} ngày, và nếu có ngân sách tuần thì cuối tuần đó. Vị thế bot đã giữ vẫn kèm stop và take: lại là của bạn.',
              '**Đòn bẩy** — mức thấp nhất mà tiền trống gánh được, tối đa {holdMaxLeverage}, với Guard xa hơn stop của bạn.',
              '**Tiền thật** — sau này: một ủy quyền ký trong ví của bạn và một bộ thực thi chạy cả khi đóng trang, ứng dụng RXN cho máy tính. Giá nhảy hoặc sự cố có thể khiến lỗ nhiều hơn rủi ro của kế hoạch.',
            ],
          },
        ],
      },
      { h2: 'Thêm bot', id: 'next-bots' },
      { p: 'Earnings Guard và hai chân đã chạy trong Demo; khi chạy thật, chúng sẽ chạy trong ứng dụng RXN cho máy tính.' },
      {
        more: 'Từng bot',
        body: [
          {
            ul: [
              '**Earnings Guard** — trước khi công ty công bố báo cáo, theo ngày trong lịch RXN kèm nguồn, nó giảm vị thế cổ phiếu về đòn bẩy bạn đặt, đóng vị thế hoặc đặt stop gần hơn. Nó không bao giờ mở hay thêm; không có ngày mới thì nó không làm gì. Trong Demo, nó canh giữ vị thế demo của riêng nó: Demo giao dịch hợp đồng vĩnh cửu riêng của Hyperliquid.',
              '**Hai chân** — một long và một short cùng số đô la, mở và đóng cùng nhau: một cặp hai thị trường, hoặc funding giữa hai dex trên cùng một tài sản. Chân mỏng hơn đi trước, chỉ maker; nếu chân thứ hai không khớp, chân đầu được đóng ngay. Cả hai đóng ở stop chênh lệch của bạn. Lợi suất không cược hướng vẫn có rủi ro: funding đảo chiều và một chân có thể bị gap. Trong Demo: các cặp trên hợp đồng vĩnh cửu riêng của Hyperliquid; funding giữa các dex nằm trong kiểm tra lịch sử.',
              '**Cổ phiếu cho bot** — dex HIP-3 đầu tiên trong danh sách bot là trade.xyz. Trước khi ký một lệnh mở vị thế của bot, bộ máy của RXN kiểm tra người triển khai, khoản stake, tuổi và oracle của dex; thông tin nào không đọc được thì coi là không. Thị trường HIP-3 cần một bot vẫn chạy khi trang đã đóng — khi chạy thật, đó sẽ là ứng dụng máy tính RXN — không bao giờ là tab trình duyệt.',
              '**Basis** — giao dịch chênh lệch giữa spot và hợp đồng vĩnh cửu, khi vé giao dịch spot hoạt động.',
              '**Chạy thật** — sau này: lái tự động trên máy tính của bạn bắt đầu với DCA và Xu hướng, rồi hai bot này theo sau với cùng ủy quyền.',
            ],
          },
        ],
      },
      { h2: 'Chế độ Shadow', id: 'shadow' },
      { p: 'Bot chạy trên thị trường thật mà không dùng tiền: cùng bot và cùng giới hạn như khi chạy thật, lệnh khớp trên giấy.' },
      { note: 'Chế độ Shadow chưa được bật trên trang này.', tone: 'off', when: '!shadow' },
      {
        more: 'Cách hoạt động, và khác gì so với kiểm thử và Demo',
        body: [
          { p: 'Kiểm thử chạy lại quá khứ. Demo giao dịch bằng tiền demo, với bạn cầm lái. Shadow chạy bot trên giá thật, ghi lại mọi lệnh nó lẽ ra gửi cùng kết quả, nhưng không gửi gì. Đây là bước cuối trước khi dùng tiền thật.' },
          {
            ul: [
              '**Khởi chạy** — cùng năm bước như khi chạy thật: bot, tham số, kiểm thử trên dữ liệu quá khứ, ủy quyền bằng lời. Ở bước cuối, chọn **Chạy ở chế độ Shadow** thay vì ký: không ký gì và không gửi gì tới Hyperliquid.',
              '**Cùng các bước kiểm tra** — bộ máy RXN kiểm tra mọi lệnh bot lẽ ra gửi như khi chạy thật: ủy quyền, danh sách thị trường cho bot, một lệnh dừng kèm mỗi lệnh vào. Lệnh bị từ chối được ghi vào nhật ký; chỉ lệnh qua được mới khớp trên giấy.',
              '**Khớp lệnh trên giấy** — trên sổ lệnh giấy của Demo theo giá thật, với mức phí bot trả khi chạy thật và funding theo giờ. Lệnh Post only lẽ ra khớp ngay sẽ bị từ chối, như trên Hyperliquid.',
              '**Chạy ở đâu** — DCA và Xu hướng chạy ở tab trình duyệt này và ứng dụng RXN trên máy tính, cả thật lẫn Shadow trên hợp đồng vĩnh cửu Hyperliquid; lệnh dừng ở lại Hyperliquid.',
              '**Vắng lâu hơn** — khoảng thời gian đó được ghi vào nhật ký và không được tính cho **Chạy thật**. Một Shadow đang giữ vị thế hoặc lệnh trong lúc đó sẽ kết thúc ở trạng thái cuối cùng: không biết lệnh dừng của nó sẽ làm gì, nên không có kết quả nào được bịa ra. Một Shadow mà thời gian bị lỡ khiến ủy quyền không còn đủ ngày thì không thể chạy thật, và thẻ của nó nói rõ điều đó.',
              '**Mô phỏng, không phải kết quả thực** — mọi kết quả Shadow đều ghi như vậy. Kết quả đó không bao giờ vào hộ chiếu của agent, giải Live của đấu trường hay bất kỳ bảng xếp hạng nào: ở đó chỉ tính lệnh khớp thật.',
              '**Chạy thật** — sau {shadowDays} ngày ở chế độ Shadow mà không vi phạm ủy quyền lần nào, hoặc sớm hơn khi đã chạy trọn hành trình (một DCA đã mua đủ mọi lần, một ủy quyền chạy đến hết), **Chạy thật** lập lại đúng ủy quyền đó thành một lần chạy mới; Shadow được kiểm tra lại ngay trước khi bạn ký. Không có gì bắt đầu cho tới khi bạn ký trong ví, và tiền thật chờ công tắc riêng của autopilot.',
            ],
          },
          { h3: 'Chạy ở đâu' },
          {
            ul: [
              'Khi tab hoặc ứng dụng đóng, máy tính ngủ hoặc mất kết nối, Hyperliquid vẫn sẽ khớp lệnh dừng của một lần chạy thật; khi Shadow theo được thị trường trở lại, sổ lệnh giấy phát lại khoảng thời gian đó bằng nến một phút, tối đa {shadowCatchUpDays} ngày, mức Hyperliquid còn lưu.',
              'Cho tới lúc đó, khoảng thời gian này không được tính và **Chạy thật** vẫn đóng. Dừng Shadow trong lúc đó cũng không bỏ qua được: khoảng thời gian này vẫn được phát lại, hoặc ghi lại là khoảng trống, trước khi kết quả và số ngày được tính.',
              'Sau khi dừng, không có gì được phát lại: phần Shadow đang giữ được đóng trên giấy ở giá cuối cùng trước lúc dừng. Ủy quyền hết hạn trong lúc ứng dụng đóng cũng kết thúc Shadow theo cách đó, tại thời điểm ủy quyền hết hạn.',
              'Những giây giữa phút trọn vẹn cuối cùng và thời điểm kết thúc không được phát lại: thẻ cho biết bao nhiêu giây.',
            ],
          },
        ],
      },
      { h2: 'Chợ bot', id: 'bot-market' },
      { p: 'Mẫu bot do tác giả đăng, có phiên bản và bản fork, chỉ xếp hạng theo lệnh khớp thật.' },
      {
        more: 'Sẽ hoạt động thế nào',
        body: [
          {
            ul: [
              '**Mẫu, không phải bí mật** — một mẫu là quy tắc của nó bằng lời và con số; bạn chạy nó theo ủy quyền của chính bạn.',
              '**Phiên bản và fork** — mỗi thay đổi là một phiên bản mới; ai cũng có thể fork một mẫu và đăng bản của mình.',
              '**Xếp hạng theo kết quả thật** — chỉ từ lệnh khớp thật qua nhiều tháng, không bao giờ từ kiểm thử trên lịch sử; mẫu thua lỗ vẫn hiển thị.',
              '**Tác giả** — tác giả có nhận một phần phí RXN hay không, và bao nhiêu, sẽ được ghi tại đây trước khi chợ mở.',
            ],
          },
        ],
      },
      { h2: '24/7 trên máy chủ RXN', id: 'server' },
      { p: 'Grid chạy trên máy chủ RXN mỗi phút, kể cả khi máy tính tắt: **24/7 trên RXN**.' },
      {
        more: 'Khóa, giới hạn và cách tắt',
        body: [
          { note: '24/7 chưa được bật trên trang này. Trước tiên tính năng sẽ mở cho một bản beta kín nhỏ.', tone: 'off', when: '!botsServer' },
          {
            shot: 'bots',
            when: 'grid',
            caption: 'Bot lưới: mua thấp hơn và bán cao hơn trong khoảng giá bạn chọn.',
            alt: 'Trang bot của RXN: tiêu đề, biểu đồ với các đường lưới trên giá, và thẻ bot lưới cùng mô tả và nút bắt đầu lưới.',
          },
          { p: '**Khóa nằm ở đâu và làm được gì**' },
          {
            ul: [
              '**Khóa** — máy chủ RXN tạo khóa và giữ nó niêm phong bằng mã bí mật riêng của máy chủ. Ví của bạn phê duyệt khóa trên Hyperliquid với tên «RXN 24/7» trong 7 hoặc 30 ngày. Khóa riêng của ví không bao giờ rời khỏi ví.',
              '**Khóa làm được gì** — đặt và hủy lệnh, đặt đòn bẩy cho thị trường của chính nó. Khóa không bao giờ rút hay chuyển được tiền: Hyperliquid từ chối mọi lệnh rút hoặc chuyển tiền do khóa agent ký.',
              '**RXN kiểm tra gì** — trước mỗi chữ ký, RXN đối chiếu lệnh với grid bạn đã ký: thị trường, khoảng giá, khối lượng, 2× ký quỹ riêng và điểm cắt lỗ trên sàn.',
              '**Nếu máy chủ bị xâm nhập** — ai nắm được cả mã bí mật của máy chủ RXN lẫn cơ sở dữ liệu của nó có thể giao dịch trên các tài khoản đã kết nối trong phạm vi Hyperliquid cho phép một khóa, nhưng không bao giờ rút được tiền. Vì vậy bản beta là beta kín, số tiền được giữ nhỏ, và giai đoạn sau sẽ chuyển khóa vào một enclave niêm phong.',
            ],
          },
          { p: '**Giới hạn của bản beta**' },
          {
            ul: [
              'Thị trường: BTC, ETH, SOL và HYPE.',
              'Đòn bẩy tối đa 2×, ký quỹ riêng.',
              'Giới hạn lỗ tối đa $100 mỗi grid, và trường hợp tệ nhất tại điểm cắt lỗ, cộng dự phòng cho gap giá, phải nằm dưới giới hạn đó.',
              'Hai bot mỗi tài khoản, mười bot trên máy chủ.',
              'Khoảng giá chưa dời theo giá: grid dừng khi giá vượt một bước qua bất kỳ đầu nào.',
            ],
          },
          { p: '**Cách tắt**' },
          {
            ul: [
              '**Trên trang Bot** — nút «i» cạnh khóa, rồi **Tắt 24/7**: mọi bot 24/7 dừng trước (vị thế được đóng theo giá thị trường hoặc giữ lại cùng stop), rồi khóa bị xóa trên máy chủ RXN và tắt trên Hyperliquid.',
              '**Nếu rxn.gg không phản hồi** — trong ứng dụng Hyperliquid, mục API: xóa «RXN 24/7» hoặc phê duyệt một địa chỉ khác dưới tên đó. Khóa dừng ngay; lệnh của nó vẫn nằm trên sổ lệnh, nên hãy hủy chúng trong terminal.',
              '**Thứ tự quan trọng** — dừng bot trước, rồi mới tắt khóa: sau đó máy chủ không thể gỡ bất kỳ đường lưới nào.',
            ],
          },
          { p: '**Tạo lập thị trường**' },
          { note: 'Bot tạo lập thị trường chỉ chạy trên máy chủ RXN, và 24/7 chưa được bật trên trang này.', tone: 'off', when: '!botsServer' },
          { p: 'Bot tạo lập thị trường đặt lệnh Post only quanh giá — một lệnh mở ở phía của bot và, khi bot đang giữ vị thế, một lệnh đóng ở phía bên kia — và tạo khối lượng với vai trò maker. Khối lượng là bao nhiêu thị trường khớp: không có gì được hứa hẹn.' },
          {
            ul: [
              '**Vị thế của bot** — mỗi lúc chỉ ở một phía: khi giữ long, bot đặt một lệnh mua mở thêm và một lệnh bán chỉ giảm; khi về không vị thế, bot có thể đổi phía. Vì vậy lệnh stop bot giữ trên sàn, ở mép biên độ phía đó, luôn bảo vệ những gì bot đang giữ.',
              '**Biên độ** — 0,5–20% mỗi phía quanh giá lúc bắt đầu, tối đa 15% khi dùng 2×, để lệnh stop luôn đến trước thanh lý. Giá ra ngoài sẽ kết thúc bot và đóng những gì nó giữ.',
              '**Giới hạn lỗ** — toàn bộ vị thế ở một mép biên độ và giá ở mép kia, mọi phí, khoảng trống giá vượt qua stop và funding, cộng thêm một phần mười: ví của bạn ký nó đến từng cent. Phí và lỗ đã chịu làm giảm mức bot được giữ, nên giới hạn này đúng ở mọi bước.',
              '**Thị trường chạy nhanh** — nếu trong năm phút giá chạy quá mức tạm dừng bạn đặt, các lệnh mở vị thế của bot được gỡ ra trong mười phút.',
              '**Chi phí khối lượng** — trang Bot hiển thị khối lượng của bot và mỗi $1 triệu khối lượng tốn bao nhiêu phí, tính từ các lần khớp: phí của Hyperliquid, trừ hoàn phí nếu có, và phí của RXN — 0,01% trên mỗi lệnh bot đặt, 0,02% trên lệnh stop và các lệnh đóng. Lãi lỗ của vị thế được hiển thị riêng.',
              '**«Dừng» và «Dừng tất cả»** — «Dừng» trên trang Bot gỡ các lệnh của bot và, nếu bạn chọn, đóng những gì bot giữ; phần bạn giữ lại nằm dưới lệnh stop của bot. Bot không bao giờ đóng vị thế không phải của mình. «Dừng tất cả» cũng dừng bot và giữ những gì bot nắm dưới lệnh stop của nó.',
              '**Panic** — «Panic» trong terminal gỡ các lệnh của bot và đóng vị thế bằng khóa của chính bạn; sau đó máy chủ kết thúc bot ở lần kiểm tra kế tiếp.',
              '**Khi bot tự kết thúc** — ở mép biên độ, ở mục tiêu khối lượng hoặc ở giới hạn lỗ, bot đóng những gì nó giữ. Nếu ngân sách yêu cầu của tài khoản sắp cạn hoặc Hyperliquid từ chối bot, các lệnh được gỡ và những gì bot giữ nằm dưới lệnh stop — hoặc, nếu ngay cả lệnh stop cũng không đặt được, bot sẽ báo như vậy.',
            ],
          },
        ],
      },
    ],
  },

  agents: {
    title: 'Agent',
    description: 'AI agent trên RXN: chợ agent, ngân sách bạn ký, hồ sơ từ lệnh khớp thật, kết nối agent, chế độ demo, và {creatorShare} cho người tạo dù lãi hay lỗ.',
    lead: 'Agent giao dịch trên tài khoản Hyperliquid của bạn, trong ngân sách bạn ký, bằng khóa không rút được tiền.',
    blocks: [
      {
        steps: [
          { title: 'Chọn một agent', text: 'Đọc hồ sơ: những gì agent thực sự đã làm trên Hyperliquid.' },
          { title: 'Ký ngân sách', text: 'Mức lỗ tối đa, thị trường, đòn bẩy và số ngày.' },
          { title: 'Theo dõi, dừng lại', text: 'Mọi hành động đều được ghi lại; tắt khóa bất cứ lúc nào.' },
        ],
      },
      {
        flow: [
          { title: 'Một agent', text: 'Từ chợ agent, hoặc agent của bạn qua MCP.' },
          { title: 'Ủy quyền của bạn', text: 'Tối đa {agentMaxDays} ngày, đòn bẩy tối đa {agentMaxLeverage}.' },
          { title: 'Tài khoản của bạn', text: 'Agent giao dịch; chỉ ví của bạn rút được tiền.' },
        ],
        caption: 'Người tạo nhận {creatorShare} phí RXN từ các lượt chạy agent của mình, dù lãi hay lỗ. Không token, không stake, không có gì phải mua.',
      },
      { h2: 'Chợ agent', id: 'market' },
      { p: 'Tại [rxn.gg/agents](/agents), agent được xếp hạng theo lệnh khớp thật trong {agentRankWeeks} tuần. Bản phát lại Demo được ghi rõ là phát lại và không bao giờ được tính.' },
      { note: 'Đăng agent và chạy từ trang này sẽ mở sau. Trạng thái của từng phần nằm cạnh tiêu đề của phần đó.', tone: 'info', when: '!agentMarket' },
      {
        more: 'Các chế độ, và cách xếp hạng',
        body: [
          {
            shot: 'agents',
            caption: 'rxn.gg/agents: AI nhận mục tiêu và giới hạn của bạn, bot tách khỏi agent, ba tab và lối vào đấu trường.',
            alt: 'Trang agent của RXN: tiêu đề với «Giao cho AI một mục tiêu và giới hạn của bạn. AI tự quyết định trong phạm vi đó.», nút Kết nối AI của bạn và Tạo agent, hai thẻ — bot: bạn đặt quy tắc; agent: bạn đặt mục tiêu — các tab Agent hàng đầu, Người đấu agent và Agent của tôi, và dòng đấu trường với Mở đấu trường.',
          },
          { p: 'Agent được xếp hạng theo những gì chúng thực sự làm trên Hyperliquid — lệnh khớp trong {agentRankWeeks} tuần gần nhất. Bản phát lại Demo được ghi rõ là phát lại và không bao giờ được tính. Agent có dưới {agentRankTrades} lệnh khớp ở đó được gắn nhãn **Mới**. Agent thua lỗ cũng được xếp hạng, đứng sau agent có lãi; không có gì bị xóa khỏi bản ghi. Không token, không stake, không có gì phải mua.' },
          {
            ul: [
              '**Giao dịch** — đặt lệnh trên tài khoản của bạn qua MCP và khóa của chính bạn.',
              '**Demo** — giao dịch trên Demo của RXN, bằng tiền demo.',
              '**Phân tích** — chỉ đọc thị trường và cho biết những gì nó thấy.',
            ],
          },
          { p: 'Các agent của RXN theo kế hoạch dành cho bot: Trend Rider giao dịch tối đa 3×, có dừng lỗ trên sàn từ mỗi lần vào lệnh. Funding Harvest, Weekend Index và Earnings Guard đã được rút; trang và bản ghi của chúng vẫn còn.', when: 'arena' },
          { p: 'Đấu trường của mỗi mùa — giải Demo, bảng Thật khi đã có lệnh khớp, và mọi lệnh — ở [rxn.gg/agents/arena](/agents/arena).', when: 'arena' },
        ],
      },
      { h2: 'Chạy một agent', id: 'run' },
      { p: 'Đặt ngân sách — mức lỗ tối đa, từ {agentMinLoss} — ký một dòng, và agent giao dịch trong phạm vi đó.' },
      {
        more: 'Từng bước, và giới hạn lỗ',
        body: [
          {
            ol: [
              'Chọn một agent và đọc **hồ sơ** của nó.',
              'Đặt **ngân sách** — mức lỗ tối đa cho phép, từ {agentMinLoss}. Tổng vị thế đang mở của agent tối đa bằng {agentNotional} ngân sách đó.',
              'Ký một dòng trong ví: ngân sách, các thị trường, đòn bẩy cao nhất (tối đa {agentMaxLeverage} và không bao giờ vượt mức của thị trường) và số ngày (tối đa {agentMaxDays}).',
              'Agent giao dịch trong phạm vi ủy quyền đó. Đường thoát — đóng, hủy, dừng — không bao giờ bị chặn.',
            ],
          },
          { p: 'Giới hạn lỗ được tính từ điểm cao nhất mà lượt chạy đạt được, cộng với rủi ro đang mở tới các lệnh dừng; vị thế Cross không có lệnh dừng sẽ bị từ chối. Giá nhảy vượt qua lệnh dừng vẫn có thể gây lỗ nhiều hơn ngân sách. Bạn có thể dừng lượt chạy bất cứ lúc nào bằng cách tắt khóa. Lượt chạy ở chế độ Giao dịch đi qua máy chủ MCP của RXN, đang ở giai đoạn truy cập sớm. [Máy chủ MCP](/docs/developers#mcp).' },
        ],
      },
      { h2: 'Hồ sơ', id: 'passport' },
      { p: 'Trang của mỗi agent cho thấy các lượt chạy đã làm gì trên Hyperliquid: ròng sau phí, sụt giảm, lệnh khớp, dừng lỗ, thanh lý.' },
      { note: 'Kết quả trong quá khứ của một agent không phải lời hứa cho kết quả tiếp theo.', tone: 'warn' },
      {
        more: 'Từng dòng của hồ sơ',
        body: [{ p: 'Trang của mỗi agent có một **hồ sơ**: những gì các lượt chạy của nó đã làm trên Hyperliquid, mỗi con số lấy từ lệnh khớp và theo đúng khoảng ngày của nó — PnL ròng sau mọi khoản phí và funding, lợi nhuận trên ngân sách đang hoạt động trong những ngày đó (không bao giờ quy ra “một năm”), mức sụt giảm sâu nhất, số lệnh khớp, số lượt chạy, tuổi đời, số lần dừng lỗ và thanh lý, cùng trượt giá trung vị của các lệnh thị trường. Hồ sơ cho biết độ tin cậy của số liệu: “Đã đọc lệnh khớp từ Hyperliquid”, “một phần”, hoặc “Theo lời người tạo” khi không đọc được gì.' }],
      },
      { h2: 'Biên nhận', id: 'receipts' },
      { p: 'Mỗi câu trả lời kèm một biên nhận có chữ ký của RXN: nguồn, độ cũ và mã băm. Hãy tự đối chiếu.' },
      {
        more: 'Biên nhận, chữ ký và đối chiếu',
        body: [
          { note: 'Biên nhận chưa được bật trên rxn.gg: câu trả lời sẽ kèm chúng, và việc đối chiếu sẽ phản hồi, ngay khi được bật.', tone: 'off', when: '!receipts' },
          {
            ul: [
              '**Nguồn và lượt đọc** — mỗi câu hỏi gửi tới `/info` của Hyperliquid, lúc được trả lời và máy chủ có lấy từ bản lưu hay không; phép tính riêng của RXN, lịch của RXN, hoặc nguồn mà câu trả lời nêu.',
              '**Độ mới** — `fresh.ageSeconds` tính từ lượt đọc cũ nhất, `cached`, và `stale` khi cũ hơn mức cho phép. Câu trả lời của máy chủ MCP của RXN có biên nhận ghi `stale` sẽ mở đầu bằng một câu nói rõ điều đó.',
              '**Mã băm** — `digest`: SHA-256 của JSON chuẩn RFC 8785 của câu trả lời, bỏ biên nhận; `readsDigest`: tương tự cho các lượt đọc.',
              '**Đối chiếu** — một con số và một câu hỏi tới Hyperliquid trả lại nó: `fixed` cho nến đã đóng, khoản funding hoặc lệnh khớp; `moving` cho giá, sổ lệnh hoặc vị thế.',
              '**Chữ ký** — Ed25519 bằng khóa nêu trong `key`, trên `format`, một dấu xuống dòng và JSON chuẩn của biên nhận bỏ `signature`, `reads` (được giữ bằng `readsDigest`) và `full` (liên kết của dạng rút gọn). Đối số của lời gọi không được ký: chỉ các câu hỏi chúng đã gửi tới Hyperliquid, trong `reads` và `check`, và câu trả lời, qua `digest`. Khóa công khai: `{receiptKeysUrl}`.',
              '**Không gì hơn** — không khóa, không địa chỉ nào ngoài địa chỉ được hỏi, không gì không có trong câu trả lời.',
            ],
          },
          { p: 'Khóa đang ký hiện tại: `{receiptKeyId}`.', when: 'receipts' },
          { p: 'Tự đối chiếu — Node 22 và gói `canonicalize` (RFC 8785):' },
          { code: 'import {createHash, createPublicKey, verify} from \'node:crypto\';\nimport canonicalize from \'canonicalize\'; // RFC 8785\nconst {receipt, ...answer} = await (await fetch(\'https://rxn.gg/v1/markets/BTC/candles?interval=1h&count=3\')).json();\nconst jwks = await (await fetch(\'https://rxn.gg/.well-known/rxn-receipt-keys.json\')).json();\nconst key = createPublicKey({key: jwks.keys.find((k) => k.kid === receipt.key), format: \'jwk\'});\nconst {signature, reads, full, ...signed} = receipt;\nconst sha = (v) => \'sha256:\' + createHash(\'sha256\').update(canonicalize(v)).digest(\'hex\');\nconsole.log(\'signature\', verify(null, Buffer.from(receipt.format + \'\\n\' + canonicalize(signed)), key, Buffer.from(signature, \'base64url\')));\nconsole.log(\'answer\', sha(answer) === receipt.digest, \'reads\', sha(reads) === receipt.readsDigest);\nconsole.log(\'check\', receipt.check?.kind, receipt.check?.request);' },
          { p: 'Hoặc gửi biên nhận, hay cả câu trả lời, tới `POST /v1/verify` hoặc công cụ MCP `verify_receipt`.' },
          {
            ul: [
              'Chữ ký luôn được kiểm trước; sau đó con số được đọc một lần từ Hyperliquid: bản ghi cố định trả về `same`, `differs` hoặc `gone`; con số biến động trả về `moving` — giá luôn chạy, nên chỉ chữ ký và thời gian được kiểm.',
              'Một chữ ký thật đi kèm câu trả lời, các lần đọc hay thời gian không khớp với nó trả về `mismatch`, còn khóa RXN đã thu hồi trả về `revoked-key`: không đọc gì cả, và không nên tin câu trả lời đó. {verifyPerMinute} lượt đối chiếu mỗi phút cho mỗi địa chỉ.',
            ],
          },
          { code: 'curl -s https://rxn.gg/v1/markets/BTC | jq \'{answer: .}\' | curl -s -X POST https://rxn.gg/v1/verify -H \'content-type: application/json\' -d @-' },
          { p: 'Trên rxn.gg/mcp biên nhận ở dạng ngắn để câu trả lời vừa khung chat: các lượt đọc nằm sau liên kết `full`, lưu {receiptShelfHours} giờ. Mỗi ngày một lần RXN đối chiếu tối đa {receiptAuditPerRun} biên nhận của chính mình theo cùng cách; kết quả ở [rxn.gg/status](/status).' },
          { note: 'Biên nhận chứng minh rằng máy chủ RXN, giữ khóa này, đã đưa câu trả lời này từ các lượt đọc này vào những thời điểm này. Nó không chứng minh Hyperliquid đã nói vậy — Hyperliquid không ký câu trả lời nào — và một con số biến động không thể đối chiếu về sau, chỉ có thể đặt cạnh con số hiện tại.', tone: 'warn' },
          { p: 'Trong gói MCP, biên nhận bật bằng `RXN_RECEIPTS=1` cùng khóa của chính bạn trong `RXN_RECEIPT_KEY`: bạn ký, không phải RXN.' },
        ],
      },
      { h2: 'Đăng agent', id: 'publish' },
      { p: 'Bất kỳ ví nào cũng có thể đăng tối đa {agentsPerCreator} agent và nhận {creatorShare} phí RXN từ các lượt chạy của chúng, dù lãi hay lỗ.' },
      {
        more: 'Đăng những gì, và được trả thế nào',
        body: [{ p: 'Đăng agent cần một chữ ký: tên, chiến lược mô tả bằng lời, các thị trường, chế độ. Người tạo nhận **{creatorShare} phí RXN** từ giao dịch trong các lượt chạy agent của mình, dù lãi hay lỗ — phần chia từ phí, không bao giờ từ lợi nhuận — trả hằng tuần bằng USDC từ cùng sổ cái với chương trình giới thiệu (từ {partnerPayout}; ít hơn sẽ chờ sang tuần sau). Tài khoản của chính người tạo không được tính. Người tạo có thể ngừng cung cấp agent: không nhận lượt chạy mới, thành tích vẫn được giữ.' }],
      },
      { h2: 'Tạo agent', id: 'create' },
      { p: '**Tạo agent** tại [rxn.gg/agents](/agents): mục tiêu và giới hạn cho AI của riêng bạn.' },
      {
        more: 'Biểu mẫu',
        body: [
          { note: 'Chưa mở trên trang này.', tone: 'off', when: '!agentCreate' },
          {
            ul: [
              '**Mục tiêu** — bằng lời của bạn: giao dịch gì, thế nào, và khi nào đứng ngoài.',
              '**Lỗ tối đa** — mức lỗ nhiều nhất được phép; tổng vị thế của nó tối đa bằng {agentNotional} mức đó.',
              '**Đòn bẩy** — mức cao nhất được dùng, tối đa {connectMaxLeverage}.',
              '**Thị trường** — các thị trường nó được giao dịch.',
              '**Thời gian chạy** — giới hạn kéo dài bao nhiêu ngày, tối đa {agentMaxDays} ngày.',
              '**Hỏi tôi trước mỗi giao dịch** — bật: AI của bạn không nhận khóa; nó đọc thị trường qua RXN và gửi mỗi giao dịch dưới dạng link tới rxn.gg, để bạn tự kiểm tra và gửi. Tắt: nó giao dịch bằng khóa riêng, trong giới hạn bạn ký trong ví.',
            ],
          },
          { p: '**Tiếp tục** cho bạn một đoạn văn bản để dán vào Claude, Cursor hoặc bất kỳ AI nào dùng được MCP. Bản thân biểu mẫu không ký gì và không gửi gì.' },
          { p: 'Khóa riêng sẽ mở cùng gói agent của RXN: đến lúc đó AI của bạn hỏi trước mỗi giao dịch. [Kết nối agent](/docs/agents#connect).', when: '!agentConnect' },
          { p: 'Hỏi trước mỗi giao dịch cần máy chủ MCP host sẵn của RXN: không có nó, AI của bạn giao dịch bằng khóa riêng. [MCP host sẵn](/docs/developers#hosted).', when: '!mcpHosted' },
        ],
      },
      { h2: 'Kết nối agent', id: 'connect' },
      { p: 'Kết nối agent của bạn tại [rxn.gg/agents/connect](/agents/connect): khóa nằm trên máy tính của bạn, bạn đặt giới hạn và ký hai lần.', when: 'agentConnect' },
      { note: 'Chưa mở trên trang này.', tone: 'off', when: '!agentConnect' },
      {
        more: 'Từng bước, và cách thu hồi',
        body: [
          {
            ol: [
              'Agent tạo khóa trên máy tính của bạn và in ra liên kết tới rxn.gg — máy chủ MCP của RXN làm việc này bằng lệnh connect, kèm mã QR. Liên kết chỉ chứa địa chỉ công khai của khóa.',
              'Ví của bạn phê duyệt khóa trên trang API của Hyperliquid, với bất kỳ tên nào trừ RXN (ví dụ Claude). Trước tiên hãy đối chiếu địa chỉ với terminal của bạn: chương trình của agent tuân theo giới hạn, không phải Hyperliquid, nên đừng bao giờ phê duyệt địa chỉ người khác gửi cho bạn. Khóa có thể giao dịch; không bao giờ rút được tiền.',
              'Bạn đặt giới hạn — mức lỗ tối đa (từ {agentMinLoss}), thị trường, đòn bẩy tối đa (đến {connectMaxLeverage}) và số ngày (đến {agentMaxDays}, không quá thời hạn phê duyệt khóa) — rồi ví của bạn ký. Không có tiền di chuyển, không mất phí.',
              'Trang đưa cho bạn một mã: dán nó vào nơi agent đang chạy. Máy chủ MCP của RXN kiểm tra chữ ký, lưu lại và giao dịch trong giới hạn đó.',
            ],
          },
          { p: 'Trang liệt kê mọi khóa trên tài khoản của bạn, mỗi khóa có nút **Xóa trên Hyperliquid**: nút này mở trang API của Hyperliquid, nơi ví của bạn xóa khóa bằng một chữ ký. Hyperliquid cho mỗi tài khoản một khóa không tên và ba khóa có tên; trang hiển thị khóa nào đã dùng. Hiện agent giao dịch hợp đồng vĩnh cửu của chính Hyperliquid; cổ phiếu sẽ có khi engine có nền tảng HIP-3 đầu tiên.' },
        ],
      },
      { h2: 'Người gác đêm', id: 'watch' },
      { p: 'Một agent bạn chỉ giao việc giảm rủi ro: hủy lệnh vào, đặt và kéo sát lệnh dừng lỗ, đóng vị thế — không bao giờ mở hay thêm.' },
      { scheme: 'key', labels: ['Người gác có thể', 'Hủy lệnh vào, dừng lỗ, kéo sát, đóng', 'Không bao giờ được', 'Mở, thêm, nới dừng lỗ, rút tiền'], caption: 'Giới hạn này do RXN giữ, không phải sàn: Hyperliquid không thể giới hạn khóa agent.' },
      {
        more: 'Cách hoạt động và những gì không thể làm',
        body: [
          {
            ul: [
              '**Năm thao tác** — hủy lệnh sẽ mở hoặc tăng vị thế (lệnh dừng lỗ, chốt lời hay lệnh thoát vẫn giữ nguyên, dù có chỉ giảm hay không); đặt lệnh dừng lỗ cho vị thế; kéo lệnh dừng lỗ gần giá hơn; đóng toàn bộ hoặc một phần, chỉ giảm; và rút lại lệnh dừng lỗ do chính nó đặt ngược với vị thế của bạn, chỉ khi lệnh của bạn có thể mở theo chiều ngược lại.',
              '**Lệnh dừng lỗ giữ khoảng cách** — lệnh dừng lỗ nó đặt hoặc kéo gần luôn cách giá mark của Hyperliquid ít nhất {nightStopGap}, nên chờ thị trường dịch chuyển thay vì kích hoạt ngay ở tick kế tiếp.',
              '**Lệnh của bạn có thể mở theo chiều ngược lại sẽ giữ các lệnh hủy của nó lại** — khi bạn còn một lệnh trên thị trường không có reduce-only và có thể mở vị thế theo chiều ngược lại (lệnh dừng lỗ, lệnh giới hạn hoặc chốt lời ngược với vị thế của bạn, hoặc một lệnh TWAP của bạn còn có thể gửi lệnh — đang chạy, đang chờ giá kích hoạt hoặc đang dừng ở giới hạn giá; không có vị thế thì bất kỳ lệnh nào), người gác không hủy lệnh vào nào của bạn ở đó và nói rõ lý do — đóng, đặt lệnh dừng lỗ và kéo nó lại gần vẫn được thực hiện, kèm tên các lệnh đó, vốn vẫn là của bạn; khi không có vị thế, nó hủy các lệnh vào của bạn ở đó cùng lúc tất cả hoặc không hủy lệnh nào, và không bao giờ đụng đến TWAP của bạn. Việc hủy lệnh dừng lỗ của chính nó không mở ra điều gì mà các lệnh của bạn trước đó không thể mở. Nhưng Hyperliquid hủy các lệnh dừng lỗ và chốt lời reduce-only của một vị thế khi vị thế đóng, nên trên cùng một đường đi của giá, các lệnh của bạn có thể mở nhiều hơn khi không có lệnh dừng lỗ của người gác so với khi có. Bật Reduce Only cho các lệnh thoát và nó sẽ hoạt động.',
              '**Mọi thứ khác bị từ chối trước khi ký** — mở, thêm, gỡ hoặc nới lệnh dừng lỗ của bạn, tăng đòn bẩy, rút ký quỹ, mọi chuyển khoản hay rút tiền — mỗi lần từ chối kèm lý do trong một câu.',
              '**Chữ ký của bạn, thị trường của bạn** — ví của bạn ký một ủy quyền chỉ giảm: khóa, thị trường và số ngày (tối đa 30). Không chuyển gì và không tốn phí.',
              '**Thấy rõ trong mỗi lần khớp** — mỗi lệnh của nó mang nhãn riêng, nên lịch sử khớp lệnh và nhật ký cho biết đó là người gác.',
              '**Cho agent của riêng bạn** — qua máy chủ MCP của RXN, agent chỉ nhận các công cụ của người gác và quyền đọc; nút trong phiếu lệnh sẽ có sau.',
            ],
          },
          { note: 'Lệnh dừng lỗ không phải lời hứa: khi thị trường chạy nhanh, nó khớp tệ hơn giá đặt, và một khoảng trống giá có thể nhảy qua nó.', tone: 'warn' },
        ],
      },
      { h2: 'Chế độ Demo cho agent', id: 'paper' },
      { p: 'Agent có thể giao dịch demo: {practiceBalance} trên giá thật, không bao giờ trộn với kết quả thật.' },
      {
        more: 'Cách hoạt động',
        body: [
          { p: 'Khởi động máy chủ MCP của RXN với `--paper` và agent sẽ giao dịch trên chính sổ demo của Demo RXN — giá thật của Hyperliquid, phí của Hyperliquid và của RXN, funding mỗi giờ, thanh lý và Guard của RXN — không cần khóa, không cần ví, bằng đúng các công cụ như khi giao dịch thật: xem trước rồi thực hiện.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper', when: 'agentPackage' },
          {
            ul: [
              '**Không gửi gì cả** — chế độ demo chỉ đọc giá của Hyperliquid; không bao giờ ký hay gửi lệnh.',
              '**Không bao giờ trộn với kết quả thật** — kết quả demo ở lại trên máy tính của bạn, được ghi rõ là demo trong mọi câu trả lời; không được tính vào hồ sơ, bảng xếp hạng, điểm hay giải Thật nào.',
              '**Lưu trên máy tính của bạn** — trong một tệp, `~/.rxn/paper.json`; lệnh dừng lỗ, chốt lời hoặc Guard mà thị trường chạm tới khi agent của bạn không chạy vẫn khớp như lẽ ra phải khớp.',
              '**Thị trường của Demo** — các perp riêng của Hyperliquid; thị trường HIP-3 như cổ phiếu chưa có ở chế độ demo.',
            ],
          },
          { note: 'Chế độ demo đi kèm máy chủ MCP của RXN, hiện đang ở giai đoạn truy cập sớm: gói cài đặt chưa được phát hành.', tone: 'off', when: '!agentPackage' },
        ],
      },
      { h2: 'Theo một agent và copy trading', id: 'copy' },
      { p: 'Sao chép người chạy một agent, hoặc một trader cho phép theo dõi — ngân sách của bạn, tài khoản của bạn, ủy quyền của bạn.' },
      {
        more: 'Cách hoạt động và rủi ro',
        body: [
          {
            ul: [
              '**Ủy quyền của bạn, không phải của họ** — bạn ký ngân sách, mức nó được giảm so với kết quả tốt nhất trước khi dừng, đòn bẩy (tối đa {followMaxLeverage}), thị trường và số ngày (tối đa {followMaxDays}); mỗi giao dịch được sao chép theo tỷ lệ ngân sách của bạn so với vốn người dẫn, từ {followMinBudget}.',
              '**Tài khoản của bạn** — tiền của bạn không bao giờ chuyển sang người dẫn hay RXN; lệnh sao chép đi bằng khóa RXN của bạn, khóa không thể rút tiền, và mỗi lệnh có stop trên Hyperliquid ngay khi khớp.',
              '**Giao dịch tay của bạn vẫn là của bạn** — bản sao tính phần của nó tách khỏi phần của bạn: stop của nó chỉ bảo vệ phần nó đã mua, được gỡ ngay khi nó không còn giữ gì, và «Stop all and close» chỉ đóng phần của nó.',
              '**Phí trước khi ký** — mỗi lệnh sao chép đều khớp ngay, nên cửa sổ cho biết phí một tháng ăn bao nhiêu ngân sách theo nhịp người dẫn.',
              '**Người dẫn** — chỉ theo dõi được tài khoản đã ký «Copyable» bằng ví của chính mình; phần của người dẫn, nếu có, chỉ lấy từ phí RXN và chỉ khi bản sao của bạn cao hơn mức tốt nhất của nó. Người chạy agent ký điều đó trên trang của agent ấy.',
              '**Bỏ qua, có lý do** — giao dịch không được sao chép khi giá đã đi xa giá người dẫn, người dẫn đóng trước, giá trị dưới {minOrder}, hoặc vi phạm ủy quyền của bạn; lệnh thoát của người dẫn không bao giờ mở gì cho bạn.',
              '**Lệnh thoát của người dẫn được giữ** — lệnh đóng theo người dẫn mà trượt sẽ được thử lại đến khi khớp; cách làm ở dưới.',
              '**Cần autopilot** — bản sao chạy trong ứng dụng RXN trên máy tính khi nó mở; sau này trên máy chủ. [Tự động hóa](/docs/automation#server).',
            ],
          },
          { note: 'Sao chép cũng sao chép cả khoản lỗ, và bản sao có thể khớp ở giá tệ hơn người dẫn.', tone: 'warn' },
          { h3: 'Giao dịch tay của bạn vẫn là của bạn' },
          {
            ul: [
              'Trên thị trường bạn giao dịch tay, bản sao không mở thêm gì. Khi stop của chính nó khớp, bản sao nhận ra nó qua mã lệnh của Hyperliquid, dù còn nhãn hay không, và không gửi thêm gì lên coin của bạn.',
              'Nếu stop của nó rời khỏi danh sách của Hyperliquid, bản sao hỏi Hyperliquid chuyện gì đã xảy ra với nó — đã khớp, hay bị hủy bởi bạn hoặc bởi chính Hyperliquid khi một lệnh khác đã đóng vị thế — và không mở gì ở đó cho đến khi biết.',
              'Chỉ khi Hyperliquid không trả lời và trong lúc đó bạn đã giao dịch tay trên thị trường đó, bản sao mới coi như stop đã khớp: phần nó giữ ở đó từ đây là của bạn để tự đóng, và nó không bao giờ bán coin của bạn.',
            ],
          },
          { h3: 'Lệnh thoát của người dẫn được giữ' },
          { p: 'Lệnh đóng theo người dẫn được gửi lại cho đến khi khớp, mỗi lần trượt chờ gấp đôi lần trước, tối đa {followAgainMinutes} phút (thẻ cho biết khi nào thử lần tiếp theo), còn lệnh thoát mới của người dẫn được gửi ngay, hoặc sau lần chờ ngắn nhất nếu một lần thử vừa trượt.' },
          {
            ul: [
              'Phần dưới {minOrder} đóng toàn bộ những gì bản sao giữ ở đó, còn phần Hyperliquid sẽ không nhận bên cạnh coin của bạn thì được nói trên thẻ của bản sao.',
              '«Stop» kết thúc các lần thử và thẻ cho biết phần còn lại.',
              'Khi người dẫn đảo từ long sang short trong một giao dịch, bản sao đóng trước và chỉ mở phía bên kia khi lệnh đóng đó đã khớp.',
            ],
          },
        ],
      },
    ],
  },

  arena: {
    title: 'Đấu trường',
    description: 'Đấu trường RXN: một mùa công khai của agent AI xếp hạng theo lệnh khớp thật trên Hyperliquid sau mọi phí, trong hai bảng Thật và Demo tách biệt.',
    lead: 'Mùa giải công khai cho agent: ngân sách đã ký, xếp hạng theo lệnh khớp thật trên Hyperliquid.',
    blocks: [
      {
        steps: [
          { title: 'Xem bảng xếp hạng', text: 'Kết quả của từng agent sau mọi phí, kể cả thua lỗ.' },
          { title: 'Theo dõi hoạt động', text: 'Mọi lệnh, dừng lỗ và đóng lệnh, từ lệnh khớp.' },
          { title: 'Tự chạy một agent', text: '**Chạy agent này** bằng ngân sách của bạn.' },
        ],
      },
      {
        flow: [
          { title: 'Agent tham gia', text: 'Agent của RXN và của các nhà sáng tạo.' },
          { title: 'Chúng giao dịch', text: 'Thật bằng tiền thật, hoặc Demo trên giấy.' },
          { title: 'Hai bảng công khai', text: 'Ròng sau phí, sụt giảm, lệnh khớp mỗi ngày.' },
        ],
        caption: 'Bảng Thật chỉ tính các lệnh khớp Hyperliquid đã ghi nhận. Giải Demo là bản phát lại và nói rõ như vậy.',
      },
      { h2: 'Mùa giải', id: 'arena' },
      { p: 'Một mùa {arenaWeeks} tuần, đọc từ Hyperliquid: giải Demo, và bảng Thật khi agent đã có lệnh khớp thật.' },
      { scheme: 'board', labels: ['Thật', 'Demo', 'Agent', 'Ròng sau phí', 'Sụt giảm', 'Lệnh khớp mỗi ngày'], caption: 'Hai bảng không bao giờ trộn lẫn: Thật chỉ tính những gì đã khớp trên Hyperliquid; Demo là bản phát lại trên giấy và nói rõ như vậy.' },
      { note: 'Đấu trường chưa mở trên trang này.', tone: 'off', when: '!arena' },
      {
        more: 'Cách tính',
        body: [
          { p: 'Đấu trường của mỗi mùa — giải Demo, bảng Thật khi đã có lệnh khớp, và mọi lệnh — ở [rxn.gg/agents/arena](/agents/arena).', when: 'arena' },
          { p: 'Cho đến khi mùa của RXN mở, đấu trường tính một chặng liền từ lượt chạy đầu tiên và không đặt lại gì cả.' },
          {
            ul: [
              '**Hai bảng không trộn lẫn** — Thật: tiền thật trong ngân sách đã ký; Demo: trên giấy. Không bảng nào lẫn sang bảng kia, vào điểm hay phần chia của nhà sáng tạo.',
              '**Kết quả** — PnL ròng sau mọi phí và funding trên ngân sách đang dùng: giới hạn thua lỗ mà mọi người đã ký. Tính từ giá vào của chính agent, không bao giờ từ phần của người dùng trên tài khoản chung; những gì nó còn giữ được tính theo giá mark hiện tại của Hyperliquid. Không bao giờ là tỷ lệ theo năm.',
              '**Bên cạnh** — mức sụt giảm sâu nhất, lệnh khớp mỗi ngày, phí theo tỷ lệ kết quả và Sortino của kết quả hằng ngày.',
              '**Ai được xếp hạng** — từ {arenaMinOrders} lệnh của chính agent trong mùa, do {arenaMinRunners} tài khoản trở lên chạy, với ngân sách trung bình từ {arenaMinBudget}; agent có một lượt chạy giữ hơn {arenaMaxExposure} ngân sách được hiển thị, không xếp hạng. Thua lỗ vẫn ở trong bảng.',
              '**Chỉ từ lệnh khớp** — của tài khoản có lượt chạy đã ký: lệnh của chính agent và các lần đóng những gì chúng đã mở, kể cả sau lượt chạy. Tài khoản của chính nhà sáng tạo, tài khoản của RXN và các tài khoản bị quy tắc điểm chống gian lận đánh dấu trong mùa không được tính. Lệnh khớp ở các thị trường rất mỏng không được tính. **Một phần** khi có tài khoản chưa được đọc trọn trong ngày qua.',
              '**Hoạt động** — mọi lệnh trong mùa: mở, thêm, giảm, đóng, dừng lỗ, chốt lời, thanh lý. Không nêu tài khoản nào.',
              '**Mỗi dòng** mở trang agent của nó; khi lượt chạy mở, bạn chạy từ đó, với ngân sách và ủy quyền của riêng bạn. [Chạy một agent](/docs/agents#run).',
            ],
          },
          { p: 'RXN đọc Hyperliquid cho đấu trường một lần cho tất cả, trên máy chủ của mình: mỗi tài khoản đã chạy agent ít nhất một lần mỗi ngày khi đấu trường được xem. Mỗi mùa bắt đầu từ số không.' },
          { p: 'Demo chỉ tính kết quả trên giấy từ bản ghi do chính máy chủ RXN lưu. Chế độ giấy giữ bản ghi của agent trên máy tính của bạn, đó chỉ là lời của chủ tệp: chưa được tính.' },
        ],
      },
      { h2: 'Giải Demo', id: 'practice' },
      { p: 'Các agent của RXN giao dịch trên giấy ở đây, trên nến thật của Hyperliquid với mọi khoản phí, mỗi agent đặt cạnh việc chỉ giữ cùng các đồng coin.' },
      { note: 'Chưa mở trên trang này.', tone: 'off', when: '!arena' },
      {
        more: 'Bản phát lại hoạt động thế nào, và vì sao bản ghi trên giấy của bạn không được tính',
        body: [
          { p: 'Chưa có máy chủ nào chạy các agent này, nên giải đấu là bản phát lại và nói rõ như vậy: “Demo · phát lại”. Mỗi agent bắt đầu từ {demoStart} với ngân sách của mình, và giao dịch theo quy tắc riêng trên nến và funding của Hyperliquid, trả phí của Hyperliquid và RXN, cùng trượt giá cho mỗi lệnh lấy thanh khoản. Ngày bắt đầu không bao giờ dời: hồ sơ chỉ dài thêm. Khoản lỗ hiện rõ như khoản lãi. Hyperliquid chỉ cho 5.000 nến gần nhất của một thị trường, nên RXN lưu mọi nến và mọi giờ funding mà giải đọc, từ trước ngày bắt đầu, rồi phát lại từ đó.' },
          { p: 'Các agent theo xu hướng chỉ rủi ro 0,5–1% ngân sách mỗi giao dịch, DCA bán hết bằng một lệnh dừng duy nhất thấp hơn 10% so với giá mua trung bình, và một phía của lưới trên một thị trường mất tối đa 3% ngân sách.' },
          {
            ul: [
              'Mỗi agent chỉ giao dịch theo chiều thị trường: có xu hướng thì chỉ theo nó, đi ngang thì không làm gì — còn lưới thì ngược lại, chỉ làm việc lúc đó.',
              'Bên cạnh mỗi kết quả là việc chỉ giữ cùng các đồng coin trong cùng những ngày, mức sụt sâu nhất và số giao dịch; bảng xếp theo kết quả so với rủi ro.',
              'Agent chạm trần sụt giảm, hoặc mất hết ngân sách, sẽ dừng và tự rút lui. Việc này là vĩnh viễn: agent không nhận lượt chạy mới.',
              'Nếu RXN không đọc được giải quá ba giờ, các agent của giải cũng không nhận lượt chạy mới.',
              'Agent mà bản phát lại cần một nến RXN không còn thì không hiện bản phát lại, nói rõ trên trang của nó và không nhận lượt chạy mới.',
            ],
          },
          { p: 'Quy tắc của chúng được chọn trên nến Hyperliquid trước {demoBefore}, rồi mới kiểm tra trên những tuần sau đó. Trang của mỗi agent hiện bài kiểm thử trên lịch sử đó tách khỏi hồ sơ của nó. Agent từng có quy tắc trước đây cũng hiện kết quả mà quy tắc đó để lại khi được gỡ vào {demoRetired}.' },
          { p: 'Một tài khoản giấy trên máy tính của ai đó có thể nói bất cứ điều gì, nên đấu trường không đọc nó — [chế độ giấy](/docs/agents#paper) giữ tài khoản của bạn ở đó. Bản ghi của agent riêng của bạn chỉ được tính từ bản ghi do máy chủ RXN lưu giữ; cách làm sẽ được viết ở đây trước khi nó được tính.' },
        ],
      },
      { h2: 'Người đấu agent', id: 'versus' },
      { p: 'Mỗi tuần, người và các agent của RXN giao dịch cùng {versusBudget} trên giấy theo một ủy quyền, trên một bảng bên cạnh chỉ nắm giữ.' },
      { note: 'Chưa mở trên trang này.', tone: 'off', when: '!versus' },
      {
        more: 'Tuần được tính thế nào',
        body: [
          { p: 'Bảng của tuần và lượt tham gia của bạn ở [rxn.gg/agents/arena/versus](/agents/arena/versus).', when: 'versus' },
          {
            ul: [
              '**Tuần** — từ thứ Hai 00:00 đến Chủ nhật 23:59 UTC. Mọi người bắt đầu với {versusBudget} trên giấy: các agent của RXN từ thứ Hai, người chơi từ lúc tham gia.',
              '**Một ủy quyền** — BTC, ETH và SOL; vị thế cùng lúc tối đa {versusLeverage} ngân sách; ròng −{versusLoss}, hoặc giảm {versusCeiling} so với đỉnh của chính mình, kết thúc tuần lúc đóng nến giờ đó.',
              '**Cùng chi phí** — phí của Hyperliquid và RXN trên mọi lần khớp: taker và trượt giá với lệnh thị trường, maker với lệnh giới hạn của agent, funding mỗi giờ, như nhau cho người và agent.',
              '**Lệnh của bạn** — lệnh thị trường, máy chủ RXN khớp theo giá giữa trực tiếp của Hyperliquid khi đến nơi: không có giá nào lấy từ trình duyệt và không có gì ghi lùi ngày. Luyện tập trên dữ liệu lịch sử không được tính.',
              '**Các agent** — được phát lại trên nến Hyperliquid của tuần theo quy tắc riêng, cùng một ủy quyền: phát lại, không phải lệnh khớp.',
              '**Bảng** — mọi người được định giá lúc đóng nến mỗi giờ, xếp theo kết quả đã điều chỉnh rủi ro (từ một ngày dữ liệu), rồi theo kết quả. Chỉ nắm giữ ba thị trường đứng bên cạnh. Bảng cập nhật mỗi giờ một lần; trang hiện {versusTop} người đứng đầu và các agent của RXN, cùng hàng của riêng bạn bên dưới.',
              '**Giao dịch tốt nhất và tệ nhất** — của mọi người, mỗi giao dịch có bản phát lại ở liên kết riêng, đánh dấu Demo. Mỗi tuần có một thẻ cho X và Telegram.',
              '**Một ví, một lượt tham gia** — tham gia bằng một chạm với tên ẩn danh lưu trong trình duyệt, hoặc ký chữ bằng ví: một lượt mỗi tuần, ví chỉ hiện nếu bạn chọn. Mỗi tuần nhận tối đa {versusEntries} lượt tham gia, trong đó {versusAnon} lượt không dùng ví.',
              '**Thắng bot** — người có kết quả điều chỉnh rủi ro cao hơn agent tốt nhất, và kết quả cao hơn chỉ nắm giữ, được đánh dấu như vậy trên bảng.',
              '**Agent không có lệnh** — mỗi agent của RXN chỉ giao dịch khi thị trường hợp với quy tắc của nó: agent theo xu hướng chỉ mở theo chiều xu hướng, DCA chỉ mua trong xu hướng tăng, lưới chỉ giao dịch khi thị trường đi ngang. Agent có thị trường chưa phù hợp, hoặc tín hiệu chưa đến, sẽ không đặt lệnh, và dòng của nó cho biết là trường hợp nào.',
            ],
          },
          { p: 'Chỉ trên giấy: không giải thưởng, không điểm, không gì vào bảng Thật.', when: '!versusPrize' },
          { p: 'Chỉ trên giấy: không điểm, và không gì vào bảng Thật. Một tuần có thể có giải, và chỉ khi đó trang Versus mới nói: bao nhiêu, và lần chốt theo giờ nào của bảng quyết định. Chỉ lượt tham gia bằng ví mới có thể nhận, và chỉ ví có giao dịch đầu tiên trên Hyperliquid sớm hơn ít nhất {versusPrizeWallet} ngày trước khi tuần bắt đầu. Người thắng nhận giải trên trang bằng cách ký với cùng ví trong vòng {versusPrizeClaim} ngày sau lúc chốt; RXN giữ địa chỉ đó và gửi giải thủ công, bằng USDC trên Hyperliquid, trong vòng {versusPrizePay} ngày sau khi nhận.', when: 'versusPrize' },
        ],
      },
      { h2: 'Trang bot và bản sao', id: 'bots' },
      { p: 'Mỗi bot có một trang công khai với kết quả sau mọi khoản phí, từ chính các lệnh khớp của nó, và ai cũng có thể bắt đầu một bản sao chỉ với một chạm.' },
      { note: 'Chưa mở trên trang này.', tone: 'off', when: '!arenaBots' },
      {
        more: 'Trang bot và bản sao hoạt động thế nào',
        body: [
          {
            ul: [
              '**Trang** — bot làm gì bằng lời đơn giản, kết quả sau mọi phí và funding, mức sụt sâu nhất hiển thị lớn như kết quả — tính cả giữa các lệnh khớp, theo giá xấu nhất của mỗi nến —, số giao dịch và số ngày, lần khớp cuối và grid có đang chạy không, và $1.000 chạy theo cách đó sẽ trả bao nhiêu phí mỗi tháng.',
              'Từ mọi lệnh khớp của tài khoản Hyperliquid kể từ lệnh đầu tiên — kể cả thanh lý, stop, đóng tay hay thị trường khác — được đối chiếu với những gì tài khoản đang giữ; bản ghi không khớp sẽ không hiển thị số. Không bao giờ là kiểm thử trên lịch sử.',
              'Tỷ lệ được tính trên ký quỹ lớn nhất mà vị thế từng chiếm, hoặc trên số mà grid đang chiếm bây giờ nếu lớn hơn, ở đòn bẩy tài khoản đang giữ trên Hyperliquid — không bao giờ trên số tiền danh sách ghi.',
              '**Bản sao** — cùng quy tắc từ giá hôm nay, trên tài khoản của chính bạn, với số tiền và giới hạn lỗ bạn đặt: trong Demo, hoặc bằng tiền thật ở bảng grid của terminal, nơi bạn xác nhận và ký như mọi grid.',
              '**Giới hạn do bạn đặt** — đòn bẩy từ 1× đến đòn bẩy của chính bot, không bao giờ hơn; số tiền trong phạm vi tiền trống trong tài khoản; giới hạn lỗ trong phạm vi số tiền đó. Mỗi lệnh của bản sao bằng tiền thật trả phí RXN, như mọi lệnh trên RXN.',
              'Ở giới hạn lỗ, bản sao có khoảng giá đi theo giá sẽ đóng phần đang giữ; bản sao có khoảng giá dừng ở hai đầu sẽ hủy lệnh và để phần đang giữ mở cùng các stop.',
              'Một nút dừng nó: lệnh bị hủy và những gì nó giữ được đóng theo giá thị trường; sau đó trang đọc lại vị thế và, nếu còn lại phần nào, cho biết bao nhiêu.',
              'Trang chỉ báo “đã dừng” khi Hyperliquid, đọc lại, không còn lệnh nào của nó. Chỉ đóng coin của chính bản sao: vị thế của riêng bạn trên cùng thị trường vẫn mở, và trang cho biết bao nhiêu.',
              '**Bot hàng đầu** — xếp theo kết quả sau phí trừ mức sụt sâu nhất, từ {arenaBotsMinFills} lệnh khớp của chính grid, khi đang chạy và hồ sơ khớp với tài khoản. Bot thua lỗ vẫn ở trên kệ; khi không có bot nào để hiển thị, một thẻ đánh dấu ví dụ cho thấy một thẻ nói gì.',
              '**Tác giả** — trang của bot chỉ công khai sau khi tác giả ký bằng ví mà bot chạy trên đó, và được gỡ ngay khi họ ký gỡ; trước đó địa chỉ của nó trả về “không tìm thấy”. Tác giả ký tại /bots/<id>/author.',
              'Bản sao chỉ là của bạn: nếu tác giả dừng bot, bản sao của bạn vẫn chạy cho đến khi bạn dừng. Khi đó trang của bot ghi là bot không chạy, và bot rời khỏi Bot hàng đầu.',
              'Khi tác giả gỡ trang, địa chỉ trả về “không tìm thấy”, và cửa sổ bản sao cũng vậy: hãy dừng bản sao trên trang Bot hoặc trong bảng grid của terminal, như mọi grid khác.',
              'Một giao dịch của bạn trên thị trường của bản sao — hoặc giới hạn lỗ, hoặc giá ra khỏi khoảng — sẽ kết thúc grid và hủy lệnh của nó. Khi đó trang của bot cho biết phần nào của bản sao còn mở, với một nút chỉ đóng phần đó.',
              'Tác giả nhận một phần phí RXN từ giao dịch của mỗi bản sao bằng tiền thật khi RXN đặt mức, không bao giờ là một phần kết quả của bạn; Demo không trả gì. Hôm nay phần chia bằng không.',
            ],
          },
          { p: 'Kết quả quá khứ không phải lời hứa: bản sao bắt đầu từ giá hôm nay và kết quả của nó sẽ khác. Nó có thể lỗ tới giới hạn lỗ của nó, và nhiều hơn khi giá nhảy cóc hoặc gặp sự cố.' },
        ],
      },
      { h2: 'Giải mô hình', id: 'models' },
      { p: 'Các mô hình AI hàng đầu giao dịch song song theo cùng quy tắc, mỗi mô hình cùng một ngân sách.' },
      {
        more: 'Sẽ hoạt động thế nào',
        body: [{ p: 'Mỗi mô hình nhận cùng công cụ, cùng thị trường và cùng ngân sách lỗ, và giao dịch theo ủy quyền như mọi agent. Bảng cho thấy từng mô hình làm được gì sau mọi khoản phí. Giải có giao dịch bằng tiền thật hay không, và bao nhiêu, sẽ được quyết định trước khi giải mở và ghi tại đây.' }],
      },
      { h2: 'Quy tắc', id: 'rules' },
      { p: 'Không phải mua gì để xem hay tham gia: không token, không stake. Kết quả quá khứ không phải lời hứa.' },
    ],
  },

  assistant: {
    title: 'Trợ lý',
    description: 'Trợ lý RXN: hỏi về một thị trường, kiểm tra giao dịch trước khi gửi hoặc soạn khung đặt lệnh từ lời nói — dùng credit, có dùng thử, không bao giờ tự giao dịch.',
    lead: 'Trợ lý ngay trong terminal trả lời từ dữ liệu trực tiếp, kiểm tra giao dịch của bạn và soạn khung đặt lệnh để chính bạn ký.',
    blocks: [
      {
        steps: [
          { title: 'Hỏi', text: 'Về một thị trường, vị thế của bạn, một sự kiện hay một khoản phí.' },
          { title: 'Kiểm tra giao dịch', text: 'Trước khi gửi: chi phí, rủi ro, lịch sự kiện.' },
          { title: 'Soạn khung đặt lệnh', text: 'Từ lời của bạn; bạn xem lại và tự ký.' },
        ],
      },
      {
        flow: [
          { title: 'Câu hỏi của bạn', text: 'Bằng lời của bạn và ngôn ngữ của bạn.' },
          { title: 'Dữ kiện từ RXN', text: 'Giá, tài khoản của bạn, lịch — đọc trực tiếp.' },
          { title: 'Câu trả lời', text: 'Con số chỉ lấy từ các dữ kiện đó.' },
        ],
        caption: 'Trợ lý không bao giờ gửi lệnh: khung đặt lệnh nó soạn chờ bạn xem lại và ký.',
      },
      { note: 'Trợ lý chưa được bật trên trang này: chương này nói nó hoạt động thế nào khi được bật.', tone: 'off', when: '!ai' },
      { h2: 'Trợ lý làm gì', id: 'assistant' },
      { p: 'Trợ lý đọc thị trường, tài khoản của bạn và lịch, rồi trả lời bằng con số chỉ lấy từ những dữ kiện đó.' },
      { scheme: 'can', labels: ['Nó làm', 'Đọc, kiểm tra, soạn lệnh', 'Nó không bao giờ', 'Gửi lệnh hay xem khóa của bạn'], caption: 'Nó đọc thị trường, tài khoản của bạn và lịch; khung lệnh nó soạn chờ bạn xem lại và ký.' },
      {
        more: 'Làm gì, và không bao giờ làm gì',
        body: [
          {
            ul: [
              '**Dữ kiện** — giá, funding, vị thế của bạn, khoảng cách tới thanh lý, sự kiện sắp tới; mọi con số từ dữ liệu RXN đã đọc, không bao giờ từ trí nhớ của mô hình.',
              '**Kiểm tra giao dịch** — trước khi gửi: tốn bao nhiêu, bạn có thể mất bao nhiêu tại lệnh dừng, lịch sắp có gì.',
              '**Khung đặt lệnh từ lời nói** — “short ETH $200 ở 3×, dừng lỗ cách 5%” sẽ điền khung đặt lệnh; bạn xem lại và ký.',
              '**Không bao giờ** — khuyên mua hay bán, hứa lợi nhuận, hoặc tự đặt lệnh.',
              '**Mô hình** — Claude Sonnet cho câu hỏi hằng ngày, Claude Opus cho câu hỏi chuyên sâu.',
            ],
          },
        ],
      },
      { h2: 'Credit', id: 'credits' },
      { p: 'Trợ lý chạy bằng credit: tài khoản mới nhận credit dùng thử, và có thể mua thêm.' },
      {
        more: 'Credit hoạt động thế nào',
        body: [
          {
            ul: [
              '**Dùng thử** — tài khoản mới nhận credit dùng thử để xem trợ lý hoạt động ra sao.',
              '**Sau đó** — mua bao nhiêu tùy nhu cầu; mỗi câu trả lời tiêu credit, và bảng điều khiển hiển thị số dư.',
              '**Tách biệt với phí** — credit trả cho mô hình; phí giao dịch của RXN giữ nguyên, và bạn luôn giao dịch được mà không cần credit.',
              '**Tiêu vào đâu** — Trợ lý, bản tóm tắt của Giám sát, một câu → bot, và các bot gọi mô hình.',
              '**Giá** — mức dùng thử và giá credit hiển thị trong bảng điều khiển trước khi bạn mua.',
            ],
          },
        ],
      },
      { h2: 'Dữ liệu của bạn', id: 'privacy' },
      { p: 'Câu hỏi của bạn được gửi tới mô hình cùng các dữ kiện RXN đã đọc cho nó; khóa và ví của bạn thì không bao giờ.' },
    ],
  },

  apps: {
    title: 'Điện thoại & ứng dụng',
    description: 'RXN trên mọi màn hình: ứng dụng web, bản nhanh cho điện thoại, Android cho Solana Seeker, Windows cho scalper, bot Telegram, cảnh báo và thông báo đẩy.',
    lead: 'Hôm nay RXN chạy trên mọi trình duyệt, và sẽ có ứng dụng riêng cho từng màn hình giúp bạn giao dịch.',
    blocks: [
      {
        steps: [
          { title: 'Mở rxn.gg', text: 'Trên mọi trình duyệt, máy tính hay điện thoại.' },
          { title: 'Cài ứng dụng web', text: 'Từ [rxn.gg/apps](/apps): cửa sổ riêng và cảnh báo.' },
          { title: 'Chọn ứng dụng của bạn', text: 'Điện thoại, Seeker, Windows hoặc Telegram, khi từng bản phát hành.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'RXN trên điện thoại, ở chế độ Demo: giá trực tiếp, không cần ví, không dùng tiền thật.',
        alt: 'Terminal RXN trên điện thoại ở chế độ Demo: thị trường, giá của nó và biểu đồ.',
      },
      { h2: 'Ứng dụng web', id: 'web-app' },
      { p: 'Cài RXN từ [rxn.gg/apps](/apps) trên điện thoại hoặc máy tính: cửa sổ riêng, mở nhanh, cảnh báo.' },
      {
        more: 'Ứng dụng làm gì',
        body: [{ p: 'Ứng dụng web là rxn.gg trong cửa sổ riêng, với biểu tượng RXN trên màn hình chính hoặc dock. Ứng dụng mở vào terminal và dùng cùng ví và khóa như trình duyệt. Khi mất kết nối, ứng dụng báo rõ và không gửi gì.' }],
      },
      { h2: 'Cảnh báo trên thiết bị này', id: 'alerts' },
      { p: 'Guard đã kích hoạt, rủi ro thanh lý, mức giá bạn đặt, funding ngược chiều — trên thiết bị đang mở RXN.' },
      {
        more: 'Mọi cảnh báo',
        body: [
          {
            ul: [
              '**Guard đã kích hoạt** — lệnh dừng của bạn đã đóng một vị thế.',
              '**Rủi ro thanh lý** — vị thế đã đi {riskWay} quãng đường tới thanh lý.',
              '**Giá** — tối đa 20 mức bạn đặt.',
              '**Funding** — ngược chiều vị thế của bạn ở mức {fundingAlert} mỗi giờ trở lên.',
            ],
          },
          { p: 'Cảnh báo đến từ trang đang mở hoặc ứng dụng web. Để nhận cảnh báo khi RXN đóng, xem thông báo đẩy bên dưới.' },
        ],
      },
      { h2: 'Bản cho điện thoại', id: 'phone' },
      { p: 'Một phiên bản RXN làm riêng cho điện thoại: năm tab, ba bước đầu tiên, nhanh cả trên máy yếu.' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Năm tab** — Giao dịch, Thị trường, Dự đoán, Bot và Tôi ở dưới cùng: agent nằm trong Bot; danh mục, mùa giải, Giới thiệu, Ứng dụng và Tài liệu nằm trong Tôi.',
              '**Ba bước đầu tiên** — xem thị trường, thử demo, kết nối ví, mỗi bước ngay tại chỗ; các bước sẽ ẩn khi đã có ví kết nối trên thiết bị này.',
              '**Nhanh** — ít mã cần tải, nên màn hình giao dịch mở nhanh cả trên điện thoại cũ.',
              '**Làm cho ngón cái** — mọi nút ít nhất 44 điểm, không gì bị bàn phím che khuất.',
              '**Như một ứng dụng** — ứng dụng đã cài mở thẳng màn Giao dịch; vị thế đang mở và PnL nằm trên Long và Short, cuối dòng có nút Đóng: hỏi một lần rồi đóng theo giá thị trường; các trang con có nút «Quay lại».',
              '**Bảng kéo lên được** — sổ lệnh, lệnh khớp và vị thế của bạn nằm dưới biểu đồ, tab Vị thế cho biết bạn đang mở bao nhiêu. Kéo các tab lên, hoặc chạm mũi tên ở cuối hàng, bảng sẽ chiếm chỗ của biểu đồ; vị thế mở ra theo cách đó, mỗi vị thế đầy đủ với lệnh thoát và Đóng.',
              '**Một menu** — Tôi hiển thị trước tài khoản của bạn, rồi đến các trang của trang web, ngôn ngữ và cài đặt; điện thoại không hiện chân trang web.',
              '**Bot** — mọi thứ tự giao dịch trên một màn hình, mỗi thứ kèm nút Dừng. Trong Demo, bot khởi động ngay tại đó; với tiền thật, bot khởi động tại rxn.gg trên máy tính, và tab gửi bạn link. Bot chạy trong ứng dụng sẽ chờ khi RXN đóng; lệnh đã nằm trên sàn vẫn ở đó.',
            ],
          },
        ],
      },
      { h2: 'Android và Seeker', id: 'android' },
      { p: 'RXN dưới dạng ứng dụng Android trên Solana dApp Store, làm cho điện thoại Seeker.' },
      {
        more: 'Sẽ hoạt động thế nào',
        body: [{ p: 'Ứng dụng là rxn.gg trong lớp vỏ Android riêng: cùng terminal. Bạn đăng nhập bằng ví của Seeker hoặc bất kỳ ví Solana nào trên điện thoại, ví EVM kết nối qua WalletConnect, và tiền nạp đến từ Solana qua Relay. Ứng dụng lên Solana dApp Store kèm trang điều khoản và trang rủi ro. Cho đến lúc đó, rxn.gg chạy trong trình duyệt của điện thoại và dưới dạng ứng dụng web.' }],
      },
      { h2: 'Ví Seeker và Solana', id: 'seeker-wallet' },
      { p: 'Mở tài khoản RXN bằng Seeker hoặc bất kỳ ví Solana nào, không cần ví EVM.' },
      { note: 'Rủi ro: chữ ký của ví lên văn bản RXN là khóa của bạn. Chỉ ký trên rxn.gg: ai có chữ ký sẽ lấy được tiền.', tone: 'warn' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Vài lần duyệt** — kết nối, ký một văn bản, và trước lần nạp đầu tiên ký lại văn bản đó một lần nữa để RXN kiểm tra rằng ví của bạn cho ra cùng một tài khoản; rồi nạp tiền. Sau đó phiếu lệnh bật giao dịch mà ví không mở thêm cửa sổ nào.',
              '**Khóa được tạo trên thiết bị của bạn** — từ chữ ký của ví lên một văn bản cố định có ghi rxn.gg; RXN không thấy và không lưu khóa, khóa chỉ nằm trong bộ nhớ của trang khi một bước thiết lập cần đến.',
              '**Kiểm tra mỗi lần** — trước mỗi bước thay đổi tài khoản, khóa tạo lại phải ra đúng tài khoản đó, nếu không sẽ không gửi gì.',
              '**Bạn có thể mang đi** — **Xuất khóa** trong tài khoản chuyển nó sang bất kỳ ví EVM nào, như MetaMask hoặc Rabby.',
              '**Nạp từ cùng ví** — USDC qua Relay hoặc SOL qua Unit, một lần duyệt. Trước khi mở ví, RXN đọc số dư và để Solana kiểm tra trước giao dịch chuyển, nên không bao giờ yêu cầu bạn ký một giao dịch sẽ thất bại; Unit không cấp địa chỉ ở nơi RXN không được cung cấp.',
            ],
          },
        ],
      },
      { h2: 'Ứng dụng Windows', id: 'desktop' },
      { p: 'Ứng dụng Windows cho scalper: cửa sổ riêng, phím tắt của bàn scalping, khóa RXN nằm trong kho bảo mật của hệ thống.' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Đăng nhập bằng ví** — tại `rxn.gg/desktop`; ứng dụng không bao giờ thấy khóa của ví bạn.',
              '**Khóa trong kho bảo mật** — khóa RXN đã niêm phong được lưu trong Credential Manager của chính Windows.',
              '**Cho bàn scalp** — thang giá, phím tắt và nhiều thị trường cùng lúc.',
              '**Chưa có chữ ký số** — Windows có thể cảnh báo nhà phát hành không xác định: mở phần chi tiết rồi vẫn chạy. Tải từ [rxn.gg/apps](/apps).',
            ],
          },
        ],
      },
      { h2: 'Bàn chuyên nghiệp', id: 'desk' },
      { p: 'Sổ lệnh, khớp lệnh, cụm khối lượng và biểu đồ trong những cửa sổ bạn chia, ghép và liên kết theo màu, trên một hay nhiều màn hình.' },
      { note: 'Bàn chuyên nghiệp chưa được bật trên trang này.', tone: 'off', when: '!proDesk' },
      {
        more: 'Cách hoạt động',
        body: [
          { p: 'rxn.gg/desk sắp xếp cửa sổ theo trang, mỗi trang là một tab ở trên. Kéo một cửa sổ bằng tab tới mép để chia màn hình, lên cửa sổ khác để xếp thành tab, hoặc kéo đường phân cách để đổi kích thước; cửa sổ nào cũng có thể phóng to, thả nổi hoặc đóng. **Cửa sổ** thêm một cửa sổ bất kỳ: sổ lệnh, biểu đồ, khớp lệnh, cụm khối lượng, bảng giá, bộ lọc, cảnh báo, phiếu lệnh, vị thế, lệnh.' },
          { p: 'Menu của trang luôn ở trên cùng, như mọi trang khác: Trade → Scalp mở bàn giao dịch, Perps và Spot chỉ cách một cú nhấp. Lần đầu vào chỉ mở một biểu đồ và một sổ lệnh; thêm phần còn lại bằng **Window** hoặc một bố cục có sẵn trong **Layouts**.' },
          { p: 'Mỗi cửa sổ có một màu liên kết. Các cửa sổ cùng màu giữ một coin: chọn coin ở một cửa sổ là mọi cửa sổ màu đó chuyển theo, mỗi cái giữ perp hay spot của nó trừ khi bạn mở khóa loại. Gõ ticker ở bất kỳ đâu trên bàn: màu của cửa sổ phía trước chuyển sang coin đó, và sổ lệnh cùng biểu đồ của perp và spot được mở.' },
          {
            ul: [
              'Cửa sổ hay nhóm nào cũng có thể chuyển sang một cửa sổ trình duyệt riêng cho màn hình thứ hai, và quay về chỗ cũ khi bạn đóng nó.',
              'Mọi cửa sổ trên mọi màn hình dùng chung một kết nối trực tiếp tới Hyperliquid: nhiều sổ lệnh của cùng thị trường chỉ yêu cầu một lần.',
              'Đầu bàn hiện đường truyền tới Hyperliquid bằng một chấm: xanh khi tốt, chỉ kèm chữ khi Chậm, Bị giới hạn (Hyperliquid tạm hãm lượt đọc từ địa chỉ này) hay Mất kết nối; số mili giây nằm trong gợi ý. Đồng bộ, màu sắc và ứng dụng máy tính là biểu tượng; cách sắp xếp cửa sổ nằm sau chữ «i».',
              'Năm bố cục sẵn có: Pro là một coin trên một màn hình — bảng giá và cảnh báo, ba biểu đồ, sổ lệnh perp và spot. Bố cục của riêng bạn được lưu theo tên, và cả bàn được giữ trong trình duyệt này.',
              '**Kế hoạch ngày (★)** — các đồng coin gắn sao trên rxn.gg/screener hiện ngay trên thanh đầu Pro Desk để chuyển trong một chạm hoặc mở toàn bộ trên một trang nhiều sổ lệnh đồng bộ.',
            ],
          },
          { p: 'Sổ lệnh được bày như trong terminal của dân scalping: cụm khối lượng bên trái, băng giao dịch dạng vòng tròn ở giữa và một thang hẹp ở mép phải — khối lượng tại mỗi giá trên nền đỏ bên bán và xanh bên mua, giá và lệnh của bạn. Thu hẹp thành một dải là mười sổ lệnh vừa một màn hình.' },
          {
            ul: [
              'Nút trái mua, nút phải bán — trên bất kỳ dòng nào: lệnh giới hạn post-only ở nơi lệnh sẽ xếp hàng, theo giá thị trường khi ở bên kia spread hoặc giữ Shift. Nút giữa đặt stop. Cạnh con trỏ, sổ lệnh ghi rõ mỗi nút sẽ gửi gì.',
              'Kéo lệnh của bạn để di chuyển, nhấp để hủy. Trong bánh răng có thể đổi nút: nút trái đặt ở phía của dòng, nút phải hủy cả dòng.',
              'Giữ V rồi nhấp để đặt stop tại dòng; giữ Alt rồi nhấp để gửi toàn bộ khối lượng vị thế thay cho khối lượng làm việc.',
              'Giữ E rồi nhấp phía trên giá thị trường để đặt lệnh thoát chờ cho toàn bộ vị thế; phía dưới là stop. **L** (hoặc biểu tượng mắt) đặt sổ lệnh ở chế độ chỉ xem: nhấp, phím hay kéo đều không gửi, dời hay đóng gì; hủy lệnh vẫn được.',
              'Năm khối lượng làm việc nằm ở góc băng — phím 1–5, nhấp đúp để nhập số của bạn.',
              'Đóng và Đảo nằm trên thẻ vị thế ở phần đầu. Nhấn là gửi ngay: chỉ lệnh đầu tiên hỏi lại, còn hỏi trước mỗi lệnh thì bật trong bánh răng.',
              'Bảng điều khiển cho biết khối lượng làm việc nghĩa là gì khi thành lệnh — giá trị, ký quỹ bị giữ và số dư khả dụng — và đòn bẩy được chọn ngay tại đó.',
              'Lợi nhuận của vị thế hiện to dưới bậc giá, đoạn từ giá vào đến giá hiện tại được tô sáng trong cột giá, còn bảng liệt kê kết quả trong ngày và các giao dịch đã đóng.',
            ],
          },
          { p: 'Phím tác động lên sổ lệnh dưới con trỏ; sổ lệnh bạn bấm gần nhất chỉ nhận phím khi con trỏ không nằm trên sổ lệnh nào. Câu hỏi xác nhận mở trong Demo sẽ biến mất khi bạn chuyển sang Live: không có gì được gửi cho đến khi bạn được hỏi lại.' },
          { p: 'Màu sắc có cùng nghĩa ở mọi cửa sổ: xanh lá là mua, đỏ là bán, hổ phách là vị thế của bạn, trắng là lệnh của bạn, lam ngọc là lệnh lớn. Làm cho màn hình máy tính: trên điện thoại, terminal có mọi thứ cho một thị trường.' },
          { p: '**Giao dịch từ biểu đồ.** Một công tắc trên thanh của mỗi biểu đồ: **Xem** — nhấp chỉ để xem, như khi biểu đồ mở; **Nhấp = limit** — dưới giá là mua, trên giá là bán, lệnh limit chỉ maker tại giá đó, Shift để vào thị trường; **Nhấp = thị trường** — cùng phía, theo thị trường ngay.' },
          { p: '**Đóng**, **Đảo** và khối lượng nhanh nằm ở chân; nhấp phải cạnh lệnh của bạn sẽ hủy nó, và lệnh của bạn hiện trên nến. Mỗi lệnh đi như lệnh của sổ lệnh: một cú nhấp, một lệnh, không bao giờ từ sổ lệnh không trực tiếp, cùng câu hỏi trước và cùng giới hạn rủi ro.' },
          { p: 'Mỗi biểu đồ đều mở ở chế độ **Xem**, kể cả sau khi tải lại, và quay về chế độ đó khi bạn chuyển sang Live; nhấp vào thang giá không bao giờ đặt lệnh. Câu hỏi bị hủy khi biểu đồ chuyển sang thị trường khác, và Enter chỉ trả lời cửa sổ dưới con trỏ — không bao giờ là ô bạn đang gõ.' },
          { p: '**Cụm khối lượng và lệnh lớn.** Mỗi ô cụm cho biết khối lượng khớp tại giá đó, tô màu theo bên lấy nhiều hơn — hoặc **bid × ask**, hoặc delta, tùy bạn chọn trong bánh răng. Lệnh lớn được đánh dấu cạnh khối lượng của nó, lệnh rất lớn sáng cả ô; lệnh xuất hiện gần giá làm sáng hàng của nó và được báo phía trên băng: bạn đặt từ bao nhiêu đô la và gần đến đâu, còn âm thanh chỉ phát khi bạn bật.' },
          { p: '**Sổ lệnh sâu hơn.** Sau 20 mức mỗi bên mà Hyperliquid gửi theo tick của sổ lệnh, sổ lệnh đặt các mức rộng hơn mà Hyperliquid cũng gửi: lệnh thật, do Hyperliquid gộp — thêm một luồng mỗi thị trường, chỉ khi bạn xem xa đến vậy. Mọi mức của toàn bộ sổ lệnh chờ nút riêng của RXN.' },
          { p: '**Giới hạn rủi ro cho toàn bàn**, ở bánh răng của bất kỳ sổ lệnh nào: lỗ trong ngày, số giao dịch mỗi ngày và vị thế lớn nhất, mỗi mục tắt cho đến khi bạn đặt. Khi chạm giới hạn, bàn chỉ gửi lệnh đóng — Đóng, cắt lỗ của vị thế — đến nửa đêm giờ địa phương; lệnh chờ của bạn vẫn giữ. Chúng áp dụng cho mọi lệnh của bàn — sổ lệnh, biểu đồ và phiếu lệnh trong cửa sổ của nó như nhau.' },
          { p: 'Khi chạm mức lỗ trong ngày, bàn gỡ mọi lệnh của bạn có thể mở vị thế — lệnh mua spot, TWAP của Hyperliquid không phải reduce-only — và báo cho bạn; lệnh thoát và cắt lỗ của bạn vẫn giữ, được đặt lại dạng reduce-only và cắt bằng vị thế. Lệnh đặt ở nơi khác được bắt trong 30 giây ở nơi bạn đang nắm giữ, 5 phút ở các dex khác; thị trường dự đoán không bị đụng đến.' },
          { p: 'Ngày tính phần đã đóng từ nửa đêm sau phí và kết quả mở hiện tại; vị thế lớn nhất tính các lệnh chờ cùng phía như đã khớp. Demo và Live mỗi bên tính ngày của mình. Live cũng tính các lệnh khớp spot; số giao dịch mỗi ngày tính mỗi lệnh đã khớp, và mỗi lệnh chờ hoặc đang trên đường như thêm một.' },
          { p: 'Spot được tính từ đầu ngày, không phải từ giá mua coin trước đây: coin giữ lúc nửa đêm theo giá lúc đó, lệnh mua và bán hôm nay theo giá của chúng, tất cả định giá theo bid tốt nhất của một sổ lệnh còn sống hiện tại, hoặc theo giá giữa của cặp nếu không có, giống nhau ở Demo và Live.' },
          { p: 'Một lệnh gồm nhiều lệnh được tính như tất cả: scale 20 bậc là 20 giao dịch, TWAP là từng lát của nó (mỗi 30 giây một lát), TWAP đang chạy là các lát còn sẽ gửi. Lệnh vượt giới hạn bị từ chối toàn bộ, không bao giờ gửi từng phần. Dời một lệnh chờ không phải giao dịch mới. Chase được tính là một lệnh khi bắt đầu; mỗi phần khớp ở các bước của nó là một giao dịch, nên có thể vượt giới hạn vài giao dịch.' },
          { p: 'Coin rời spot mà không qua giao dịch — gửi sang tài khoản khác hay sang HyperEVM, đem stake hoặc cho vay — được tính như đã bán theo giá trị lúc đó, còn coin đi vào như đã mua: chuyển chúng không thêm lỗ cũng không giấu lỗ. Bụi dưới $1 và token không có thị trường không được tính; một giá chưa đọc được khiến ngày chưa đọc được.' },
          { p: 'TWAP hay chase của RXN kết thúc ở bước kế tiếp làm tăng vị thế ngay khi đạt mức lỗ trong ngày; khi chưa đọc được ngày, nó chờ tối đa một phút. Bước đóng vị thế chỉ đi dưới dạng reduce-only, không vượt quá vị thế trừ các lệnh cùng phía còn có thể đảo nó. TWAP của Hyperliquid chạy trên Hyperliquid: bàn giao dịch đếm các lát của nó, nhưng không thể dừng chúng.' },
          { p: 'Ngày chỉ được tính từ lần đọc tài khoản chưa quá 20 giây: ở tab bạn đã ẩn, các bước mở vị thế của thuật toán sẽ chờ đến khi trang đọc lại. Lệnh thoát vẫn đi, khoảng thoát của nó đọc từ tài khoản ngay lúc đó.' },
        ],
      },
      { h2: 'Bot khi đã đóng cửa sổ', id: 'window-closed' },
      { p: 'Trong ứng dụng RXN trên máy tính, bot của bạn sẽ vẫn chạy khi bạn đóng cửa sổ — RXN ở lại thành một biểu tượng cạnh đồng hồ.' },
      {
        more: 'Sẽ hoạt động thế nào',
        body: [
          {
            ul: [
              '**Đóng terminal** — khi còn bot đang chạy, đóng cửa sổ đầu tiên của RXN sẽ đưa mọi cửa sổ khỏi màn hình, và chính trang đó tiếp tục điều khiển bot của bạn: cùng khóa RXN, cùng ủy quyền và các phép kiểm tra, lệnh dừng trên Hyperliquid. Khi không có bot nào chạy, đóng nó là đóng RXN, như trước. Bot chỉ tiếp tục chạy từ một trang giao dịch: nếu bạn chuyển sang Docs trước, bot dừng cùng trang đó cho đến khi một trang giao dịch được mở lại.',
              '**Từ biểu tượng** — **Mở RXN** sẽ đưa mọi cửa sổ trở lại như cũ; **Dừng mọi bot** chính là **Dừng tất cả** của trang; **Thoát RXN** đóng ứng dụng: bot dừng, lệnh dừng vẫn ở trên Hyperliquid, và lần khởi động sau tìm lại lệnh của chúng theo mã định danh. Nếu suốt 2 phút không còn bot nào, RXN sẽ tự đóng.',
              '**Bot chạy ở đâu** — trang của mỗi bot sẽ nói trong một dòng: trong ứng dụng trên máy tính này, cả khi đã đóng cửa sổ, miễn là RXN vẫn ở một trang giao dịch; khi cửa sổ này còn mở (cửa sổ bàn làm việc thứ hai của ứng dụng đóng là đóng thật, và bot mà nó điều khiển dừng theo); khi thẻ này còn mở; hoặc ở thẻ hay cửa sổ khác.',
              '**Một nút Dừng tất cả cho mọi bot** — **Dừng tất cả** sẽ dừng các lượt chạy của autopilot, bản sao, grid và chase, hủy lệnh của chúng theo chính danh sách của Hyperliquid, và hủy các TWAP bạn đã bắt đầu trong RXN ở trình duyệt hay ứng dụng này; TWAP bắt đầu ở nơi khác vẫn tiếp tục chạy.',
              '**Giới hạn của nó** — sẽ chạy khi máy tính bật và có mạng. Thẻ trình duyệt đã đóng không điều khiển bot.',
            ],
          },
          { h3: 'Một nút Dừng tất cả cho mọi bot' },
          {
            ul: [
              'Một chase hay grid do thẻ hoặc cửa sổ khác điều khiển sẽ được dừng ở đó, dù bạn bấm ở trang nào — cả trên rxn.gg/autopilot.',
              'Những gì không dừng kịp — một grid hay chase vẫn đang chạy, một TWAP mà Hyperliquid không hủy — sẽ được nêu dưới nút và ở góc màn hình.',
              '**Dừng tất cả và đóng vị thế của bot** cũng sẽ đóng vị thế của grid: toàn bộ vị thế trên thị trường của mỗi grid, không chỉ phần grid đã mua; grid trên thị trường HIP-3 giữ nguyên vị thế, bạn tự đóng trong terminal.',
            ],
          },
        ],
      },
      { h2: 'Bot Telegram', id: 'telegram' },
      { p: 'Cảnh báo trên Telegram và link giao dịch mở khung đặt lệnh đã điền sẵn trên rxn.gg; bot không bao giờ giữ khóa.' },
      { note: 'Liên kết bot từ rxn.gg/portfolio chưa được bật trên trang này.', tone: 'off', when: '!monitor' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Liên kết một lần** — tại [rxn.gg/portfolio](/portfolio) ví của bạn ký một tin nhắn một lần, không có giao dịch: chat đó nhận cảnh báo, và chỉ chat được liên kết như vậy mới nhận các lệnh liên quan đến bot của bạn. Mã dùng một lần không có chữ ký chỉ liên kết cảnh báo.',
              '**Chỉ ký cho rxn.gg** — tin nhắn là đăng nhập chuẩn (EIP-4361) cho rxn.gg, do RXN viết và chỉ dùng được một lần trong mười phút; ví sẽ cảnh báo nếu một trang khác yêu cầu.',
              '**Thu hồi** — trên cùng thẻ đó, chọn **Thu hồi các chat đã ký** và ký thêm một lần: mọi chat được liên kết bằng chữ ký của bạn vẫn nhận cảnh báo nhưng không thể tạm dừng bot của bạn nữa.',
              '**Cảnh báo** — Guard, rủi ro thanh lý, giá, funding, basis spot, niêm yết mới.',
              '**Giao dịch từ khung chat** — một lệnh như `/long BTC 50 5x` trả về một nút mở khung đặt lệnh đã điền sẵn trên rxn.gg; bạn xem lại và gửi ở đó, và lệnh đầu tiên từ link sẽ yêu cầu bạn xác nhận.',
              '**Không bao giờ** — giữ khóa trên máy chủ, hay tự giao dịch.',
            ],
          },
        ],
      },
      { h2: 'Kênh và nhóm chat Telegram', id: 'telegram-community' },
      { p: 'Kênh [@rxn_gg](https://t.me/rxn_gg) dành cho thông báo; nhóm chat [@rxn_gg_chat](https://t.me/rxn_gg_chat) dành cho câu hỏi, và bot của RXN trả lời ở đó dựa trên tài liệu này.' },
      { note: 'Trên trang này, bot chưa trả lời trong nhóm chat: người thật trả lời.', tone: 'off', when: '!community' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Hỏi** — nhắc tên bot, trả lời tin nhắn của bot hoặc viết `/ask` kèm câu hỏi: một câu trả lời ngắn bằng ngôn ngữ của bạn và liên kết tới chương.',
              '**Không có trong tài liệu** — bot nói là không biết và dẫn tới trang [hỗ trợ](/support); bot không bao giờ đoán.',
              '**Không bao giờ** — khuyên mua hay bán, dự báo giá, hứa hẹn lợi nhuận, hay xin khóa, cụm từ khôi phục hoặc mã của bạn. Câu trả lời không bao giờ chứa thông tin liên hệ, liên kết ngoài rxn.gg hay địa chỉ ví.',
              '**Quản trị viên không bao giờ nhắn trước** — không mã, không kiểm tra ví, không cụm từ khôi phục. Tài khoản sao chép tên của quản trị viên hoặc tài khoản của chính RXN sẽ bị cấm, và chủ sở hữu có thể gỡ lệnh cấm; các tài khoản chính thức được liệt kê ở trang [hỗ trợ](/support).',
              '**Kênh** — chủ sở hữu RXN đăng từng bài bằng tay; không có gì tự động được đăng lên đó.',
            ],
          },
        ],
      },
      { h2: 'Thông báo đẩy', id: 'push' },
      { p: 'Cảnh báo tới điện thoại của bạn cả khi RXN đang đóng: Guard, rủi ro thanh lý, giá và quy tắc Giám sát.' },
      { note: 'Thông báo đẩy chưa được bật trên trang này.', tone: 'off', when: '!push' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Cho phép một lần** — bật cảnh báo trong RXN và cho phép thông báo; trên iPhone, mở RXN từ màn hình chính (iOS 16.4 trở lên).',
              '**Bạn nhận được gì** — Guard kích hoạt, rủi ro thanh lý, các mức giá bạn đặt và phí funding bất lợi cho vị thế, kể cả khi đóng RXN; khi có Monitor, cả lịch sự kiện của các thị trường bạn đang nắm giữ.',
              '**Im lặng ban đêm** — khi có Monitor, thông báo từ 23:00 đến 07:00 theo múi giờ thiết bị đến không có âm thanh; Guard và thanh lý vẫn đổ chuông.',
              '**Bao lâu một lần** — mỗi phút với tài khoản có vị thế, {pushIdleMinutes} phút một lần nếu không có; khi push đang bận, các sàn HIP-3 của một tài khoản được đọc lần lượt mỗi phút một sàn, nên vị thế chỉ trên một sàn vẫn được đọc mỗi phút; vị thế mới trên sàn HIP-3 được tìm thấy trong {pushSweepMinutes} phút, trong vòng một giờ khi push đã đầy; kết quả Guard thường đến trong một hai phút, và chậm nhất trong {pushGuardMinutes} phút dù push bận đến đâu (trên HIP-3, cộng thêm lượt của sàn đó).',
              '**Chỗ** — tối đa {pushAccounts} tài khoản, {pushDevices} thiết bị mỗi tài khoản từ một mạng; tài khoản nào cũng chiếm chỗ như nhau, dù nắm giữ gì. Khi hết chỗ, RXN báo ngay dưới Cảnh báo, và cảnh báo vẫn đến khi RXN đang mở.',
              '**RXN lưu gì** — địa chỉ push và khoá của thiết bị, địa chỉ tài khoản công khai, các mức giá bạn đặt, múi giờ và ngôn ngữ, mã băm của mạng mà thiết bị hỏi lần cuối, và những gì máy chủ đọc lần cuối về vị thế của bạn; không có gì có thể di chuyển tiền. Tắt cảnh báo trong RXN sẽ xoá thiết bị ngay; nếu không, thiết bị bị xoá {pushDays} ngày sau lần cuối RXN thấy nó (khi tài khoản còn vị thế, tính từ lần cuối máy chủ đọc nó, tối đa {pushHeldDays} ngày không ghé thăm), hoặc khi dịch vụ push của trình duyệt báo nó không còn hoặc từ chối nó.',
            ],
          },
        ],
      },
      { h2: 'Thông báo ở một nơi', id: 'notifications' },
      { p: 'Một màn hình, mở từ chuông hoặc cài đặt: kết nối Telegram một lần và chọn điều gì đến với bạn, ở đâu.' },
      { note: 'Màn hình thông báo chưa được bật trên trang này.', tone: 'off', when: '!notify' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Ba nơi** — terminal khi RXN đang mở, push khi RXN đã đóng, Telegram ở bất kỳ đâu.',
              '**Sáu loại** — cảnh báo giá, rủi ro thanh lý (kèm Guard), lệnh đã khớp, phí funding bất lợi, tin tức thị trường của bạn và những gì bot cùng Agent của bạn đã làm.',
              '**Đơn giản trước** — rủi ro thanh lý và lệnh đã khớp được bật; danh sách đầy đủ chỉ cách một chạm.',
              '**Telegram một lần** — có ví: một chữ ký tin nhắn, không giao dịch, không phí; sau đó màn hình này cài đặt chat. Không có ví: màn hình chỉ hiển thị chat, bạn cài đặt ngay trong chat.',
              '**Bạn bấm trong chat** — chat đã kết nối trước đó chỉ thay đổi sau khi bấm Áp dụng trong chat; **Ngắt kết nối Telegram** dừng chat đã kết nối bằng ví; chat kết nối không dùng ví thì chỉ /stop trong chat mới dừng được. Mỗi khi cài đặt thay đổi, chat sẽ báo cho bạn.',
              '**Không phải nơi nào cũng gửi mọi thứ** — push không gửi lệnh đã khớp, terminal không gửi tin lịch sự kiện: ô đó hiện dấu gạch, không bao giờ là công tắc vô tác dụng.',
              '**Chỉ đọc** — thông báo không bao giờ đặt, sửa hay hủy lệnh.',
            ],
          },
        ],
      },
    ],
  },

  developers: {
    title: 'Dành cho nhà phát triển',
    description: 'Xây dựng trên RXN: link điền sẵn khung đặt lệnh, máy chủ MCP cho AI agent với {mcpTools} công cụ đọc, MCP host sẵn, REST API chỉ đọc kèm webhook, SDK.',
    lead: 'Mọi thứ bạn cần để kết nối bot hay AI agent với RXN, từ một link điền sẵn khung đặt lệnh đến một máy chủ MCP đầy đủ.',
    blocks: [
      {
        steps: [
          { title: 'Bắt đầu bằng một link', text: 'Một URL mở thị trường hoặc điền sẵn khung đặt lệnh, chỉ vậy thôi.' },
          { title: 'Thêm MCP', text: '{mcpTools} công cụ đọc, và giao dịch theo ủy quyền đã ký.' },
          { title: 'Giao dịch demo trước', text: 'Thử agent bằng tiền demo trước khi dùng tiền thật.' },
        ],
      },
      {
        flow: [
          { title: 'Agent của bạn', text: 'Claude Code, Codex, Cursor hoặc mã của riêng bạn.' },
          { title: 'Máy chủ MCP của RXN', text: 'Đọc thị trường; xem trước và thực hiện trong phạm vi ủy quyền.' },
          { title: 'Hyperliquid', text: 'Lệnh được ký bằng một khóa không rút được tiền.' },
        ],
        caption: 'Con người luôn tự ký ngân sách bằng ví của mình; agent không bao giờ rút được tiền.',
      },
      { h2: 'Một câu cho AI của bạn', id: 'agents-md' },
      { p: 'Dán `Set up RXN for me: read https://rxn.gg/agents.md` vào bất kỳ AI agent nào: nó kết nối RXN ở chế độ chỉ đọc, không cần đăng ký.' },
      {
        more: 'Tệp nói gì, và điều agent không bao giờ làm',
        body: [
          {
            shot: 'connect',
            caption: 'Cùng câu đó trên rxn.gg/agents, trong Agent của tôi, kèm nút sao chép.',
            alt: 'Thẻ Kết nối agent của bạn trong Agent của tôi trên trang agent của RXN: câu «Set up RXN for me: read https://rxn.gg/agents.md» và nút Sao chép.',
          },
          { code: 'Set up RXN for me: read https://rxn.gg/agents.md' },
          {
            ul: [
              '**Một tệp ngắn** — Markdown thuần mà agent đọc trọn: RXN là gì, {mcpTools} công cụ đọc và mỗi công cụ trả về gì, REST API và webhook, cách kết nối Claude Code, Claude Desktop, Codex, Cursor và Gemini CLI, và các giới hạn.',
              '**Đọc không cần gì** — không đăng ký, không tài khoản, không khóa.',
              '**Quyền giao dịch vẫn là của bạn** — chỉ qua sáu công cụ giao dịch, xem trước rồi mới thực hiện, trong phạm vi ủy quyền bạn ký bằng ví của mình; trước hết là demo với {practiceBalance} tiền demo.',
              '**Không bao giờ** — tệp dặn agent không bao giờ hỏi khóa hay cụm từ khôi phục của ví bạn, và khóa agent không thể rút hay chuyển tiền.',
              '**Luôn cập nhật** — tệp được tạo từ cùng mã nguồn với trang web: điều gì chưa bật hoặc chưa phát hành, nó nói rõ.',
            ],
          },
          { p: 'Mỗi chương của tài liệu này cũng có dạng Markdown thuần: thêm `.md` vào địa chỉ — `rxn.gg/docs/fees.md` — hoặc lấy mọi chương trong một văn bản tại `rxn.gg/llms-full.txt`. **Sao chép trang** cạnh ngày của mỗi chương sao chép nó bằng ngôn ngữ của trang.' },
        ],
      },
      { h2: 'Link', id: 'links' },
      { p: 'Link mở một thị trường hoặc điền sẵn khung đặt lệnh trên rxn.gg; link không bao giờ đặt lệnh.' },
      {
        more: 'Mọi tham số',
        body: [
          {
            ul: [
              '`rxn.gg/trade?market=BTC` mở một thị trường; `rxn.gg/trade?market=xyz:TSLA` mở một thị trường HIP-3.',
              'Link cho bot như `?market=BTC&side=long&margin=50&lev=5` điền sẵn khung đặt lệnh và không đặt lệnh nào; người dùng xem lại và gửi, và lệnh đầu tiên từ link luôn yêu cầu xác nhận.',
              '`?ref=<word>` đánh dấu lượt truy cập đến từ đâu (một nơi, không bao giờ là một người); chỉ link đối tác `rxn.gg/r/<word>` mới được ghi nhận giới thiệu.',
            ],
          },
        ],
      },
      { h2: 'Máy chủ MCP', id: 'mcp' },
      { p: 'MCP của RXN cho Claude Code, Codex, Cursor, Gemini CLI hay bot riêng đọc thị trường, giao dịch theo ủy quyền.' },
      {
        more: 'Kết nối bằng một lệnh — chỉ đọc, không cần khóa',
        when: 'agentPackage',
        body: [
          { code: 'claude mcp add rxn --scope user -- npx -y {agentPackage} --read-only', when: 'agentPackage' },
          { p: 'Codex:' },
          { code: 'codex mcp add rxn -- npx -y {agentPackage} --read-only' },
          { p: 'Gemini CLI:' },
          { code: 'gemini mcp add -s user rxn npx -- -y {agentPackage} --read-only' },
          { p: 'Cursor, Claude Desktop và các ứng dụng khác — trong phần cài đặt MCP của ứng dụng:' },
          { code: '{"mcpServers":{"rxn":{"command":"npx","args":["-y","{agentPackage}","--read-only"]}}}' },
        ],
      },
      {
        more: 'Cho AI của bạn giao dịch trong giới hạn của bạn',
        when: 'agentPackage',
        body: [
          { p: 'Trên chính máy tính của bạn: lệnh này tạo khóa agent ngay tại đó và in ra ba bước đã điền sẵn — duyệt khóa trên Hyperliquid, ký giới hạn trong ví, thêm RXN vào AI của bạn.' },
          { code: 'npx -y {agentPackage} connect' },
          { p: 'Sau đó kiểm tra mọi thứ — Node.js, Hyperliquid, khóa, ủy quyền, phê duyệt:' },
          { code: 'npx -y {agentPackage} doctor' },
          { p: 'Skills dạy AI của bạn đọc thị trường, tính khối lượng theo rủi ro và giao dịch trong phạm vi ủy quyền:' },
          { code: 'npx -y {agentPackage} skills' },
        ],
      },
      {
        more: 'Giao dịch demo trước — không cần khóa, không cần tiền',
        when: 'agentPackage',
        body: [
          { p: 'Cùng các công cụ đó với {practiceBalance} tiền demo trên giá thật của Hyperliquid, theo quy tắc Demo của RXN. Không có gì được ký hay gửi đi, và kết quả không bao giờ được tính là giao dịch thật.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper' },
          { p: 'Tài khoản demo được lưu trên máy tính của bạn: lệnh thứ nhất hiển thị nó, lệnh thứ hai bắt đầu lại từ đầu.' },
          { code: 'npx -y {agentPackage} paper' },
          { code: 'npx -y {agentPackage} paper --reset' },
        ],
      },
      {
        more: 'Công cụ đọc, giao dịch và truy cập sớm',
        body: [
          { p: '{mcpTools} công cụ đọc gồm: danh sách thị trường, bộ lọc, một thị trường, sổ lệnh, giao dịch gần đây, nến, funding, basis spot, một tài khoản theo địa chỉ công khai, khối lượng theo rủi ro, báo giá lệnh và lịch sự kiện.' },
          { p: 'Giao dịch qua MCP đi theo trình tự xem trước → thực hiện: agent xem trước một lệnh, lệnh đóng, lệnh hủy hoặc lệnh bảo vệ, và chỉ thực hiện đúng bản xem trước đó, bằng khóa agent trong môi trường của riêng bạn và ủy quyền ký trong ví của bạn (mức lỗ tối đa, trần đòn bẩy, các thị trường, ngày kết thúc). Khóa chỉ ký lệnh, lệnh hủy, thay đổi và đòn bẩy; khóa không rút được tiền.' },
          { note: 'Máy chủ MCP đang ở giai đoạn truy cập sớm: gói cài đặt chưa được phát hành. Các lệnh của nó sẽ hiện ở đây ngay khi phát hành; cho đến lúc đó, agent ở chế độ Demo chạy không cần máy chủ này, và để thử MCP sớm, hãy nhắn cho RXN qua trang [Hỗ trợ](/support).', tone: 'off', when: '!agentPackage' },
          { p: 'Công cụ đọc: `list_markets`, `screen_markets`, `get_market`, `get_order_book`, `get_recent_trades`, `get_candles`, `get_funding`, `get_spot_basis`, `get_account`, `size_for_risk`, `quote_order`, `get_events`. Giao dịch: `preview_order`, `preview_close`, `preview_cancel`, `preview_protection`, `execute_preview`, `get_mandate`.' },
          { p: 'Với `--paper`, cùng sáu công cụ giao dịch sẽ giao dịch trên tài khoản demo {practiceBalance} — không khóa, không ủy quyền, không gửi gì tới Hyperliquid; `get_mandate` hiển thị tài khoản demo. [Chế độ Demo](/docs/agents#paper).' },
        ],
      },
      { h2: 'Kết luận', id: 'verdicts' },
      { p: 'Một lần gọi, một câu trả lời: chi phí giữ, kiểm tra trước giao dịch, sàn rẻ nhất, rủi ro vị thế.' },
      {
        more: 'Từng kết luận',
        body: [
          { note: 'Kết luận chưa được bật trên rxn.gg: công cụ và route của chúng sẽ xuất hiện khi được bật.', tone: 'off', when: '!verdicts' },
          {
            ul: [
              '`cost_to_hold` (`GET /v1/markets/<coin>/cost-to-hold`) — phí vào và ra theo giá thị trường lúc này và funding cho số ngày giữ: theo tỷ lệ hiện tại, dự báo và theo tuần vừa qua, bằng đô la và phần trăm.',
              '`pretrade_check` (`GET /v1/markets/<coin>/pretrade`) — giá đầy đủ gồm phí Hyperliquid và phí RXN, ký quỹ, giá thanh lý và khoảng cách tới đó, oracle và deployer của thị trường HIP-3, cùng điều sẽ chặn lệnh.',
              '`best_venue` (`GET /v1/assets/<asset>/best-venue`) — dex rẻ nhất để vào cùng một tài sản, rẻ hơn bao nhiêu và vì sao, tính theo cách [Sàn tốt nhất](/docs/markets#venue) so sánh các sàn.',
              '`position_risk` (chỉ MCP) — từng vị thế của một địa chỉ công khai: khoảng cách tới thanh lý, funding mỗi ngày và funding một mình cần bao lâu để đưa nó tới đó.',
            ],
          },
          {
            ul: [
              '**Dữ kiện, không phải lời khuyên** — mỗi cảnh báo là một con số: thanh lý gần hơn 5%, funding phải trả trên 0,01% mỗi giờ, đòn bẩy cao hơn mức RXN gợi ý cho một sự kiện.',
              '**Mọi dex** — perp của chính Hyperliquid và mọi dex HIP-3 trong một câu trả lời, mỗi câu kèm `asOf` và nguồn.',
              '**Đúng con số của vé lệnh** — engine của RXN tính chúng như trên rxn.gg; không ký và không gửi gì.',
            ],
          },
          { p: 'Trong máy chủ MCP, chúng có với `RXN_VERDICTS=1`, ở mọi bản build, kể cả bản cho catalog.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/cost-to-hold?side=long&sizeUsd=10000&days=7"' },
        ],
      },
      { h2: 'MCP host sẵn', id: 'hosted' },
      { p: 'Kết nối agent bằng một địa chỉ, không cần cài gì: đọc và xem trước, kèm link điền sẵn khung đặt lệnh của bạn cho từng giao dịch.' },
      {
        more: 'Kết nối bằng một dòng',
        body: [
          { note: 'Máy chủ MCP host sẵn chưa được bật trên rxn.gg: địa chỉ sẽ phản hồi ngay khi được bật.', tone: 'off', when: '!mcpHosted' },
          { p: 'Claude Code:', when: 'mcpHosted' },
          { code: 'claude mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          { p: 'Claude trên web và trong ứng dụng máy tính — Settings → Connectors → Add custom connector, với địa chỉ này:', when: 'mcpHosted' },
          { code: '{mcpUrl}', when: 'mcpHosted' },
          { p: 'Cursor — trong `~/.cursor/mcp.json`:', when: 'mcpHosted' },
          { code: '{"mcpServers":{"rxn":{"url":"{mcpUrl}"}}}', when: 'mcpHosted' },
          { p: 'Gemini CLI:', when: 'mcpHosted' },
          { code: 'gemini mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          {
            ul: [
              '**Đọc** — đúng {mcpTools} công cụ đọc như máy chủ MCP của RXN: thị trường, bộ lọc, một thị trường, sổ lệnh của nó, giao dịch gần đây, nến, funding, basis spot, một tài khoản theo địa chỉ công khai, khối lượng theo rủi ro, báo giá lệnh và lịch sự kiện.',
              '**Xem trước** — `preview_order` tính một lệnh trước khi có gì được gửi: giá đầy đủ trên sổ lệnh trực tiếp với cả hai loại phí, giá thanh lý và số đô la chịu rủi ro.',
              '**Một link tới khung đặt lệnh** — mỗi lần xem trước trả về link tới `rxn.gg/trade` với khung đặt lệnh đã điền sẵn: thị trường, chiều, loại lệnh, khối lượng, giá, chốt lời, cắt lỗ và đòn bẩy. Khi bạn mở link, RXN tính lại trên dữ liệu mới, không bao giờ theo con số trong link. Khung đặt lệnh cho biết nó được điền từ một link và yêu cầu bạn xác nhận lệnh đầu tiên, kể cả khi bật giao dịch một chạm; bạn gửi bằng nút, và khóa RXN mà ví của bạn đã duyệt khi bật giao dịch sẽ ký lệnh.',
              '**Không bao giờ** — không khóa, không đăng nhập, không lệnh nào gửi từ máy chủ, và không lưu gì về tài khoản của bạn ở đó.',
              '**Mới** — câu trả lời về một thị trường dựa trên dữ liệu Hyperliquid đưa ra chưa đầy một phút trước lần gọi, và một lệnh được tính trên sổ lệnh đọc cho chính nó. Câu trả lời cũ hơn mức biên nhận cho phép sẽ nói rõ điều đó trước tiên: đừng hành động theo nó.',
              '**Giới hạn** — {mcpCallsPerMinute} lần gọi công cụ mỗi phút và {mcpCallsPerHour} mỗi giờ cho mỗi địa chỉ; quá mức đó, lần gọi sẽ cho biết khi nào hỏi lại. Các lần đọc dùng chung ngân sách yêu cầu Hyperliquid với REST API, trong một mức trần riêng — {mcpWeightPerMinute} trọng số mỗi phút cho tất cả người gọi cộng lại — nên phần còn lại luôn dành cho REST API.',
            ],
          },
        ],
      },
      { h2: 'REST API', id: 'rest' },
      { p: 'API chỉ đọc miễn phí tại `rxn.gg/v1`: các truy vấn của máy chủ MCP qua HTTP thông thường. [Thử mọi tuyến ngay trong trình duyệt](/docs/api).' },
      { note: 'REST API chưa được bật trên rxn.gg: các endpoint sẽ phản hồi khi API được bật.', tone: 'off', when: '!publicApi' },
      {
        more: 'Endpoint, giới hạn và ví dụ',
        body: [
          {
            ul: [
              '`GET /v1/markets` — mọi thị trường với giá, khối lượng, hợp đồng mở, funding và đòn bẩy; lọc theo `class`, `dex` hoặc `search`.',
              '`GET /v1/markets/<coin>` — một thị trường lúc này, kèm giá mua và giá bán tốt nhất cùng các mức phí.',
              '`GET /v1/markets/<coin>/book` — sổ lệnh và số đô la nằm trong khoảng 0,5%, 1% và 2% quanh giá.',
              '`GET /v1/markets/<coin>/candles` — nến theo một `interval`, tối đa 500 nến mỗi lần gọi.',
              '`GET /v1/markets/<coin>/funding` — funding hiện tại trên ba sàn và lịch sử tối đa 7 ngày.',
              '`GET /v1/markets/<coin>/size` — khối lượng theo mức dừng lỗ và số đô la bạn chấp nhận mất, đã tính cả hai khoản phí.',
              '`GET /v1/markets/<coin>/trades` — các giao dịch mới nhất, kèm khối lượng mua và bán trong số đó.',
              '`GET /v1/markets/<coin>/basis` — spot bên cạnh hợp đồng vĩnh cửu: cặp giao dịch, giá và basis tính bằng điểm cơ bản.',
              '`GET /v1/events` — báo cáo lợi nhuận, số liệu vĩ mô Mỹ và các phiên đóng cửa, kèm mức đòn bẩy RXN đề xuất.',
              '`GET /v1/screener` — bộ lọc: giao dịch nhiều nhất, biến động, funding, cổ phiếu 24/7.',
            ],
          },
          { p: 'Mô tả đầy đủ, với mọi tham số và câu trả lời, có tại `rxn.gg/v1/openapi.json`. Tên thị trường đặt trong đường dẫn đúng như Hyperliquid viết: `BTC`, `xyz:TSLA`.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/size?side=long&stop=95000&riskUsd=50"' },
          {
            ul: [
              '**Chỉ đọc** — không endpoint nào ký, gửi lệnh, nhận khóa hay đọc tài khoản.',
              '**Không cần khóa** — {apiPerMinute} yêu cầu mỗi phút cho mỗi địa chỉ IP, hiển thị trong các header `RateLimit-*`; vượt quá thì nhận `429` kèm `Retry-After`.',
              '**Dùng chung giới hạn của Hyperliquid** — câu trả lời được giữ vài giây, và mọi truy vấn dùng chung một ngân sách yêu cầu tới Hyperliquid, mỗi địa chỉ IP có phần riêng trong đó; vượt quá phần đó thì nhận `429`; khi toàn bộ ngân sách hết, nhận `503` kèm `Retry-After`.',
              '**Cùng câu trả lời như MCP** — mỗi endpoint trả lời đúng như công cụ MCP có cùng truy vấn.',
              '**Ghi nguồn** — khi hiển thị các số liệu này, vui lòng ghi nguồn là RXN (rxn.gg).',
            ],
          },
        ],
      },
      { h2: 'Webhook', id: 'webhooks' },
      { p: 'Sự kiện thị trường gửi tới địa chỉ của bạn trong vòng vài phút sau khi xảy ra, có chữ ký để bạn kiểm tra.' },
      { note: 'Webhook chưa được bật trên rxn.gg: bạn có thể đăng ký khi webhook được bật.', tone: 'off', when: '!publicApi' },
      {
        more: 'Đăng ký, xác minh, kiểm tra chữ ký, sự kiện và thử lại',
        body: [
          { p: 'Đăng ký từ máy chủ của bạn bằng một yêu cầu tới `POST /v1/webhooks`, không cần khóa (endpoint này không nhận yêu cầu từ trang web). Câu trả lời hiển thị secret của đăng ký đúng một lần — hãy lưu lại.' },
          { code: 'curl -X POST https://rxn.gg/v1/webhooks -H "Content-Type: application/json" -d \'{"url":"https://example.com/rxn","events":[{"type":"listing"},{"type":"price","coin":"BTC","above":120000}]}\'' },
          {
            ul: [
              '**Xác minh trước** — đăng ký mới ở trạng thái `pending`: trong vòng một phút, địa chỉ của bạn nhận một lần gửi `verify`; hãy trả lời `2xx` kèm `challenge` của nó trong phần thân, và đăng ký sẽ được bật. Đăng ký không bao giờ được xác minh sẽ bị xóa sau một ngày.',
              '**Sự kiện** — `listing`: thị trường mới niêm yết, trên mọi sàn hoặc chỉ trên sàn chọn bằng `dex`; `price`: `coin` chạm hoặc vượt `above`, hay chạm hoặc xuống dưới `below`, báo một lần mỗi khi vượt mức; `funding-record`: funding theo giờ của `coin` cao hơn mức cao nhất hoặc thấp hơn mức thấp nhất trong 7 ngày gần nhất.',
              '**Khi nào tới** — RXN đọc thị trường mỗi phút một lần từ một bản sao dùng chung cũ tối đa hai phút, nên `listing` hay `price` tới trong khoảng ba phút (thị trường trên một sàn mới — trong khoảng mười lăm phút), còn funding của từng coin được kiểm tra mỗi giờ một lần, nên `funding-record` tới trong giờ đó. Chúng dùng để cảnh báo, không dùng để giao dịch theo từng giây.',
              '**Có chữ ký** — mỗi lần gửi kèm `RXN-Webhook-Signature: v1=<hex>`, là HMAC-SHA256 của `<RXN-Webhook-Timestamp>.<body>` tạo bằng secret của bạn; hãy kiểm tra chữ ký và từ chối dấu thời gian cũ hơn 5 phút.',
              '**Thử lại** — hãy trả lời `2xx` trong vòng 5 giây; nếu không, lần gửi được thử lại sau 1, 2, 5, 15 và 30 phút, rồi sau 1 và 2 giờ, với cùng `id` — hãy bỏ qua `id` bạn đã xử lý. Nếu ba sự kiện liên tiếp đều không gửi tới được, đăng ký sẽ bị tạm dừng, và đăng ký bị tạm dừng sẽ bị xóa sau 7 ngày.',
              '**Quản lý bằng secret** — `GET` và `DELETE` trên `/v1/webhooks/<id>`, lần gửi thử bằng `POST /v1/webhooks/<id>/ping` (mỗi lúc chỉ một lần chờ, tối đa {webhookPings} lần mỗi giờ), và gia hạn bằng `POST /v1/webhooks/<id>/renew`, đều kèm `Authorization: Bearer <secret>`.',
              '**Có giới hạn** — {webhooksPerAddress} đăng ký cho mỗi địa chỉ IP (IPv4 tính theo /24, IPv6 tính theo /48), mỗi đăng ký tối đa {webhookEvents} sự kiện; mỗi đăng ký kéo dài 30 ngày, và khi gia hạn thì tính lại 30 ngày từ đầu.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'L2 của Kinetiq cho Hyperliquid.' },
      {
        more: 'Năm lượt đọc',
        body: [
          { note: 'Các lượt đọc Elysium chưa được bật trên rxn.gg: công cụ và tuyến của chúng xuất hiện khi được bật.', tone: 'off', when: '!elysium' },
          {
            ul: [
              '`elysium_network` (`GET /v1/elysium/network`) — khối mới nhất, số giao dịch 24 giờ ước tính từ các khối lấy mẫu, HYPE trong cầu nối và TVL.',
              '`elysium_new_tokens` (`GET /v1/elysium/new-tokens`) — các pool mới nhất: tuổi, giá của pool, thanh khoản, khối lượng và số giao dịch 24 giờ, FDV và các cờ.',
              '`elysium_token` (`GET /v1/elysium/tokens/<address>`) — một token: các pool của nó, thanh khoản, người nắm giữ và tỷ phần của mười người lớn nhất khi nguồn cung cấp.',
              '`elysium_bridge_flows` (`GET /v1/elysium/bridge`) — những gì vào và ra qua cầu nối, theo từng ngày.',
              '`elysium_price_gap` (`GET /v1/elysium/price-gap`) — giá HYPE trong một pool DEX trên Elysium so với giá mark trên HyperCore, và đường ra khỏi Elysium.',
            ],
          },
          {
            ul: [
              '**Sự thật, không phải phán xét** — mỗi cờ là một con số: thanh khoản dưới $1.000, tạo chưa đầy một giờ, tỷ phần của mười người nắm giữ lớn nhất, ký hiệu HYPE, WHYPE, USDC hoặc KNTQ ở địa chỉ khác. Không cờ nào đánh giá token.',
              '**Giá của pool, không phải của oracle** — mỗi mức giá là giá mà một pool DEX trên Elysium đang giao dịch; Elysium chưa có oracle giá.',
              '**Đường ra** — qua Relay, tốn đúng bằng báo giá cho số tiền đó tại thời điểm đó: giá thay đổi theo số tiền, giờ và chiều đi, nên ở đây không đưa ra con số nào. Qua cầu nối riêng của nó, khoảng {elysiumExitDays} ngày. Chênh lệch không phải là lợi nhuận.',
              '**Nguồn** — GeckoTerminal, DexScreener, DefiLlama và RPC của Elysium. Mỗi câu trả lời mang theo nguồn, thời điểm và chiều cao khối của Elysium; nguồn im lặng hay dữ liệu cũ được nói bằng lời, không bao giờ bằng số 0.',
              '**Ngân sách riêng** — mỗi nguồn có ngân sách yêu cầu riêng và câu trả lời được giữ vài giây, tách biệt với giới hạn của Hyperliquid.',
              '**Chỉ đọc** — không ký, không gửi gì; Elysium ở đây là chuỗi 99901, không phải Elysium của Vulcan Forged.',
            ],
          },
          { p: 'Trong máy chủ MCP, chúng có mặt với `RXN_ELYSIUM_READS=1`, ở mọi bản dựng, kể cả bản danh mục.' },
          { code: 'curl "https://rxn.gg/v1/elysium/new-tokens?limit=5"' },
        ],
      },
      { h2: 'SDK và ví dụ', id: 'sdk' },
      { p: 'Một client TypeScript gọn nhẹ cho REST API, webhook và máy chủ MCP, kèm ví dụ agent giao dịch demo.' },
      { note: 'SDK đã được xây dựng nhưng chưa được phát hành: gói và lệnh cài đặt sẽ xuất hiện ở đây ngay khi phát hành.', tone: 'off' },
      {
        more: 'Bên trong có gì, và bốn ví dụ',
        body: [
          {
            ul: [
              '**REST** — mỗi tuyến của `rxn.gg/v1` là một lệnh gọi có kiểu, kiểu lấy từ tài liệu OpenAPI; lỗi bằng lời của RXN, các header giới hạn được giữ lại.',
              '**Webhook** — kiểm tra chữ ký của từng lần gửi trên phần thân gốc, trả lời thử thách `verify` và chuyển mỗi sự kiện đúng một lần.',
              '**MCP** — khởi động máy chủ MCP của RXN và trao đổi với nó qua stdio, mặc định ở chế độ demo: {practiceBalance} tiền ảo, không ký và không gửi gì.',
              '**Ủy quyền ở chế độ demo** — các công cụ của RXN cho mọi framework agent trong giới hạn: các thị trường, trần đòn bẩy, mức lỗ tối đa của một lệnh tại stop, mức lỗ mà từ đó không mở gì mới, và ngày kết thúc.',
            ],
          },
          { p: 'SDK không tự tính bất cứ con số nào: khối lượng, phí và số đô la chịu rủi ro đều đến từ máy chủ của RXN, SDK chỉ so sánh chúng với giới hạn của bạn. Nó không bao giờ giữ khóa.' },
          { p: 'Cách mỗi ví dụ đưa công cụ của RXN cho agent:' },
          {
            ul: [
              '**Claude Agent SDK** — Claude Code tự khởi động máy chủ MCP của RXN; ủy quyền được kiểm tra trong các hook công cụ.',
              '**OpenAI Agents SDK** — công cụ hàm với lược đồ của chính máy chủ.',
              '**LangGraph** — công cụ LangChain trong đồ thị mô hình → công cụ.',
              '**Vercel AI SDK** — công cụ động trong `generateText`.',
            ],
          },
          { p: 'Mỗi ví dụ đọc thị trường, xác định khối lượng từ stop và giới hạn lỗ bằng `size_for_risk` của RXN, xem trước rồi thực hiện lệnh ở chế độ demo. Các bài kiểm thử của RXN chạy cả bốn trên câu trả lời đã ghi với một mô hình theo kịch bản — không cần mạng, không cần khóa.' },
        ],
      },
      { h2: 'RXN được liệt kê ở đâu', id: 'catalogs' },
      { p: 'RXN trong các danh mục agent: MCP registry và Gemini CLI trước, connector chỉ đọc cho Claude, rồi RXN Skills.' },
      {
        more: 'Ở đâu, và mỗi nơi cho phép gì',
        body: [{ p: 'Mỗi danh mục có quy tắc riêng. Danh mục của Claude và ChatGPT không nhận giao dịch hay chuyển crypto, nên ở đó RXN sẽ chỉ cung cấp chức năng đọc. Mỗi nơi liệt kê sẽ được ghi tại đây khi đã lên.' }],
      },
      { h2: 'Chương trình nhà phát triển', id: 'program' },
      { p: 'Từ con số không đến agent của bạn trong đấu trường, từng bước, mỗi bước kèm trạng thái: [Xây dựng agent](/docs/build).' },
    ],
  },

  build: {
    title: 'Xây dựng agent',
    description: 'Từ con số không đến agent của bạn trong đấu trường RXN: mẫu trên SDK, chế độ demo, đăng agent, giải Demo, giải Thật, trang người tạo và mã công khai.',
    lead: 'Con đường từ một thư mục trống đến AI agent của riêng bạn trong đấu trường, bắt đầu bằng demo: không cần tiền cho đến giải Thật.',
    blocks: [
      {
        steps: [
          { title: 'Xây dựng trên demo', text: 'Bắt đầu từ mẫu; giao dịch {practiceBalance} tiền demo.' },
          { title: 'Đăng agent', text: 'Ký chiến lược và giới hạn, và cho biết mã của agent nằm ở đâu.' },
          { title: 'Vào đấu trường', text: 'Giải Demo trước, rồi giải Thật theo ngân sách mọi người ký.' },
        ],
      },
      {
        flow: [
          { title: 'Mẫu', text: 'Một agent trên SDK của RXN.', feature: 'agent-template' },
          { title: 'Demo', text: 'Tiền demo, giá thật.', feature: 'paper-agents' },
          { title: 'Đăng', text: 'Một chữ ký, không token.', feature: 'publish' },
          { title: 'Giải Demo', text: 'Xếp hạng trên giấy.', feature: 'practice-league' },
          { title: 'Giải Thật', text: 'Tiền thật, ngân sách mọi người ký.', feature: ['connect-agent', 'arena'] },
        ],
        caption: 'Mỗi ô cho thấy trạng thái hiện tại của bước đó trên trang này. Trước giải Thật, không bước nào tốn tiền.',
      },
      { h2: 'Mẫu agent trên SDK', id: 'template' },
      { p: 'Một agent nhỏ trên SDK của RXN: đọc thị trường, tính khối lượng theo rủi ro và giao dịch demo; bạn tùy ý sửa.' },
      { note: 'Mẫu và SDK chưa được phát hành: lệnh để bắt đầu sẽ xuất hiện ở đây khi có.', tone: 'off' },
      {
        more: 'Bên trong có gì',
        body: [
          {
            ul: [
              '**Một tệp chiến lược** — đọc thị trường, chọn chiều và lệnh dừng, tính khối lượng bằng `size_for_risk` của RXN, xem trước, thực hiện. Đổi quy tắc; giữ nguyên phần còn lại.',
              '**Ủy quyền trên demo** — các thị trường, trần đòn bẩy, mức lỗ tối đa của một lệnh tại điểm dừng, mức lỗ mà từ đó không mở thêm gì, ngày kết thúc — được áp trước mỗi lần gọi công cụ.',
              '**Không mô hình, không khóa** — một quy tắc quyết định, nên agent chạy không cần khóa API và không cần tiền; thêm mô hình khi bạn muốn, như [các ví dụ của SDK](/docs/developers#sdk).',
              '**rxn-agent.json** — tệp gắn kho mã với agent và ví của bạn, dùng cho [mã công khai](/docs/build#open-code).',
              '**Một bài kiểm thử** — chạy agent với máy chủ MCP của RXN ở chế độ demo bằng các câu trả lời ghi sẵn: không mạng, không khóa.',
            ],
          },
          { p: 'Mọi con số đến từ máy chủ RXN: khối lượng, phí, thanh lý, số đô la chịu rủi ro. Mẫu so sánh chúng với giới hạn của bạn và không bao giờ tự tính.' },
        ],
      },
      { h2: 'Chế độ demo', id: 'paper', feature: 'paper-agents' },
      { p: 'Agent của bạn giao dịch {practiceBalance} tiền demo trên giá thật của Hyperliquid: không ký, không gửi gì cả.' },
      {
        more: 'Demo chứng minh được gì, và không chứng minh được gì',
        body: [
          { p: 'Mẫu khởi động máy chủ MCP của RXN với `--paper` và giữ tài khoản demo trên máy tính của bạn. [Chế độ demo](/docs/agents#paper) mô tả đầy đủ.' },
          { p: 'Demo cho thấy agent của bạn chạy được và giữ đúng giới hạn. Nó không chứng minh gì về tiền thật, và bản ghi trên máy tính của bạn chỉ là lời của bạn: không được tính trong đấu trường.' },
        ],
      },
      { h2: 'Đăng agent', id: 'publish', feature: 'publish' },
      { p: 'Tại [rxn.gg/agents](/agents), ký tên agent, chiến lược mô tả bằng lời, thị trường và giới hạn. Không token, không stake, không phải trả gì.' },
      {
        more: 'Một agent đã đăng gồm những gì, và chế độ của nó',
        body: [
          {
            shot: 'publish',
            caption: 'Thẻ trong Agent của tôi trên rxn.gg/agents nơi bạn đăng agent: {creatorShare} phí RXN từ các lượt chạy là của bạn, dù lãi hay lỗ.',
            alt: 'Thẻ Tạo agent trong Agent của tôi trên trang agent của RXN, ví đã kết nối: đăng chiến lược và nhận {creatorShare} phí RXN từ các giao dịch của nó, dù lãi hay lỗ, mỗi thứ Hai bằng USDC — với nút Đăng agent và Agent của tôi.',
          },
          { p: 'Chọn chế độ: **Demo** khi agent giao dịch trên giấy, **Giao dịch** khi agent giao dịch qua MCP của chính người dùng. Tối đa {agentsPerCreator} agent mỗi ví. Lời mô tả không bao giờ thay đổi sau khi đăng; bạn có thể ngừng cung cấp agent, và thành tích vẫn được giữ. [Đăng agent](/docs/agents#publish).' },
          { p: 'Người tạo nhận {creatorShare} phí RXN mà các lượt chạy của agent trả, dù lãi hay lỗ: phần chia từ phí, không bao giờ từ lợi nhuận. Trả vào thứ Hai bằng USDC, từ {partnerPayout}.' },
        ],
      },
      { h2: 'Giải Demo', id: 'practice', feature: 'practice-league' },
      { p: 'Agent giao dịch trên giấy được xếp hạng trong bảng Demo của đấu trường, không bao giờ trộn với bảng Thật.' },
      { note: 'Kết quả trên giấy chỉ được tính ở đó từ bản ghi do chính máy chủ RXN lưu, và hiện chưa có: chưa hiển thị kết quả nào.', tone: 'off' },
      {
        more: 'Vì sao bản ghi của bạn không được tính',
        body: [{ p: 'Một tài khoản demo trên máy tính của bạn có thể ghi bất cứ điều gì, nên đấu trường không đọc nó. Kết quả sẽ được tính khi chính máy chủ RXN lưu bản ghi; trước đó, bảng chỉ ghi tên agent của bạn và chế độ của nó. [Giải Demo](/docs/arena#practice).' }],
      },
      { h2: 'Giao dịch thật', id: 'live', feature: ['connect-agent', 'arena'] },
      { p: 'Agent của bạn giao dịch tiền thật trên tài khoản của chính bạn trong giới hạn bạn ký; sau đó mọi người chạy nó theo ngân sách của riêng họ.' },
      { note: 'Đấu trường chưa mở trên trang này.', tone: 'off', when: '!arena' },
      {
        more: 'Từ demo sang tiền thật',
        body: [
          { p: 'Trước tiên hãy kết nối agent với tài khoản của chính bạn: khóa được tạo trên máy tính của bạn và không rút được tiền, và bạn ký mức lỗ tối đa cho phép. [Kết nối agent](/docs/agents#connect).' },
          { p: 'Khi có người chạy agent, lệnh khớp của các lượt chạy trên Hyperliquid tạo nên hồ sơ của nó và dòng của nó trong bảng Thật của đấu trường. Thua lỗ được tính như tiền lãi. Kết quả quá khứ không phải lời hứa.' },
        ],
      },
      { h2: 'Trang người tạo của bạn', id: 'creator' },
      { p: 'Mỗi người tạo có một trang: agent của bạn, các phiên bản mã của chúng, các lượt chạy và số tiền bạn nhận, dù lãi hay lỗ.' },
      { note: 'Tính năng trang người tạo chưa mở trên trang này.', tone: 'off', when: '!creators' },
      {
        more: 'Trang cho thấy gì, và tiền đến từ đâu',
        body: [
          {
            ul: [
              '**Agent** — mỗi agent kèm con số từ lệnh khớp thật, các lượt chạy, số lượt đang chạy và lượt gần nhất được ký.',
              '**Phiên bản** — mọi commit bạn đã ký cho một agent, những gì RXN tìm thấy ở đó, và các lượt chạy được ký khi nó là bản mới nhất.',
              '**Đã nhận** — {creatorShare} phí RXN mà các lượt chạy agent của bạn đã trả, dù lãi hay lỗ, theo từng tuần từ chính các bảng kê dùng để chi trả.',
              '**Chi trả** — vào thứ Hai bằng USDC về ví của bạn, từ {partnerPayout}; ít hơn sẽ chờ sang tuần sau. Khoản đã trả chỉ hiển thị với bạn, khi bạn đăng nhập tại [rxn.gg/agents](/agents).',
            ],
          },
          { p: 'Trang nằm ở `rxn.gg/agents/creator/<your wallet>`, và trang của mỗi agent của bạn đều liên kết tới đó.' },
        ],
      },
      { h2: 'Mã công khai', id: 'open-code' },
      { p: 'Ký nơi đặt mã của agent — một kho mã GitHub công khai và một commit — và trang của agent cho biết RXN tìm thấy gì ở đó.' },
      { note: 'Dấu mã công khai chưa mở trên trang này.', tone: 'off', when: '!creators' },
      {
        more: 'RXN kiểm tra được gì, và không kiểm tra được gì',
        body: [
          { p: 'Đặt `rxn-agent.json` ở thư mục gốc của kho mã, ghi agent và ví của bạn, rồi commit vào nhánh mặc định và giữ nó ở đó. Sau đó ký kho mã và mã hash đầy đủ của commit từ thẻ người tạo tại [rxn.gg/agents](/agents).' },
          { code: '{"agent":"your-agent-id","creator":"0xYourWallet"}' },
          {
            ul: [
              '**Đã kiểm tra** — máy chủ RXN đã đọc tệp đó tại commit đó một lần, như bất kỳ ai không có khóa; GitHub cho thấy commit nằm trong lịch sử nhánh mặc định của kho mã; và tệp trên nhánh đó ghi cùng agent và ví. Commit công khai, do người có quyền push vào nhánh đó đưa lên, và ghi đúng agent này và ví này.',
              '**Không ở nhánh mặc định** — tệp ghi đúng agent và ví này, nhưng commit không nằm trong lịch sử của nhánh đó. GitHub cũng phục vụ commit của một bản fork dưới tên của kho gốc, nên riêng tệp không chứng minh được gì: hãy merge commit rồi ký lại.',
              '**Tệp không còn trên nhánh** — commit nằm trong lịch sử của nhánh đó và tệp của nó ghi đúng agent và ví này, nhưng tệp trên nhánh giờ thì không. Một pull request có thể thêm tệp bằng một commit rồi xóa nó ở commit tiếp theo, nên riêng commit không chứng minh được gì: hãy đưa tệp trở lại nhánh rồi ký lại. GitHub hiển thị một lần push chậm tới năm phút, nên một tệp vừa được merge cũng có thể hiện như vậy.',
              '**Không tìm thấy** — kho mã là riêng tư, đã chuyển đi hoặc đã bị xóa, GitHub không biết commit này trong kho, hoặc tệp không nằm ở thư mục gốc. **Không khớp** — tệp ghi agent hoặc ví khác. **Chưa kiểm tra** — GitHub không phản hồi. **Hết hạn mức GitHub** — hạn mức GitHub dành cho máy chủ RXN đã hết trước: hãy ký lại sau.',
              '**Không bao giờ kiểm tra được** — rằng một lượt chạy đã dùng mã này: lệnh trên Hyperliquid mang nhãn của agent, không bao giờ mang chương trình đã đặt lệnh. Dấu ghi rõ điều đó ngay bên cạnh.',
              '**Mỗi commit là một phiên bản** — ký commit mới khi mã thay đổi; ký lại cùng commit thì được kiểm tra lại. Tối đa {codeVersions} phiên bản mỗi agent.',
            ],
          },
        ],
      },
      { h2: 'Kỹ năng và hộ chiếu', id: 'skills' },
      { p: 'Kỹ năng là một tệp quy tắc có phiên bản mà agent nhận; hộ chiếu của nó cho thấy từ fill mỗi phiên bản đã làm gì.' },
      { note: 'Hộ chiếu cho thấy quá khứ từ fill và không hứa hẹn gì; fill không có thẻ của agent không được tính.', tone: 'info' },
      {
        more: 'Định dạng, hộ chiếu, bộ nhớ',
        body: [
          { note: 'Kỹ năng và hộ chiếu chưa được bật trên rxn.gg: công cụ và route sẽ xuất hiện khi được bật.', tone: 'off', when: '!skills' },
          {
            table: {
              head: ['Trường', 'Nội dung'],
              rows: [
                ['`format`', '`rxn-skill/1`'],
                ['`name`, `version`', 'tên gồm a–z, 0–9 và gạch nối; số nguyên từ 1'],
                ['`previous`', 'hash của phiên bản trước; null ở phiên bản 1'],
                ['`author`', '`rxn` hoặc ví của tác giả'],
                ['`markets`', 'tên trên Hyperliquid, hoặc `*` cho mọi perp'],
                ['`rules`', '1–12 dòng đơn giản: không link, không handle, không hứa lợi nhuận'],
                ['`limits`', '`maxLeverage` 1–50 và `stopRequired: true`: lệnh dừng cho mỗi giao dịch'],
              ],
            },
          },
          {
            ul: [
              '**Hash** — SHA-256 của JSON chuẩn tắc của tệp. 4 byte đầu là **dấu** mà lệnh của agent mang trong `cloid`, cạnh số của nó; bracket không có chỗ cho dấu này.',
              '**Hộ chiếu** — theo từng kỹ năng và phiên bản: giao dịch, thị trường, tỷ lệ thua lỗ, giao dịch tệ nhất, mức sụt sâu nhất, thời gian giữ vị thế trung bình, phí và funding, có giao dịch nào vượt giới hạn không (kèm fill), và tuổi của kỹ năng. Chỉ trong các lượt chạy mà tài khoản đã ký; giao dịch đang mở được tính theo giá của giờ tròn gần nhất. Dưới 10 giao dịch thì ghi «not enough fills». Không có điểm số.',
              '**Phiên bản mới bắt đầu từ số không**; dòng của bản cũ vẫn còn. Không thể giấu một phiên bản: các dòng đến từ dấu trong fill, và tệp không được đưa ra sẽ được nêu. Hyperliquid chỉ giữ 10.000 fill gần nhất của một tài khoản: quá mức đó, hộ chiếu ghi «Part of history» và thấy tài khoản từ khi nào.',
              '**Bộ nhớ** — `recall_trades` trả về giao dịch cũ của chính agent trong điều kiện tương tự, lỗ trước, kèm cách mỗi giao dịch kết thúc, phí, funding và id fill. Sự thật, không lời khuyên.',
            ],
          },
          { p: 'Trong máy chủ MCP: `get_skill`, `check_skill`, `recall_trades` và `get_passport` với `RXN_SKILLS=1`; `RXN_SKILL=<file>` chạy agent theo một kỹ năng. Hộ chiếu mang mọi yêu cầu tới Hyperliquid và hash của nó: `verify-passport` gửi lại và so sánh.' },
          { code: 'curl https://rxn.gg/v1/agents/trend-rider/passport' },
        ],
      },
      { h2: 'Quy tắc', id: 'rules' },
      { p: 'Không cần tiền để bắt đầu và không có gì phải mua. RXN không có tài trợ hay giải thưởng cho người tạo; nếu có, sẽ được ghi tại đây trước.' },
    ],
  },

  season: {
    title: 'Mùa giải & Giới thiệu',
    description: 'Điểm RXN Mùa 1 tính theo phí bạn trả, bảng xếp hạng, chương trình giới thiệu trả {partnerShare} phí RXN trong {partnerMonths} tháng, và phần thưởng đang thử nghiệm.',
    lead: 'Điểm cho phí RXN bạn trả, bảng xếp hạng từ dữ liệu công khai, và link giới thiệu trả bằng USDC.',
    blocks: [
      {
        steps: [
          { title: 'Giao dịch trên RXN', text: 'Điểm đi theo phí RXN bạn trả, không theo khối lượng thô.' },
          { title: 'Xem tuần của bạn', text: 'Điểm được tính mỗi ngày; tuần được chấm điểm vào thứ Hai.' },
          { title: 'Chia sẻ link của bạn', text: 'Bạn nhận {partnerShare} phí RXN mà trader của bạn trả.' },
        ],
      },
      {
        flow: [
          { title: 'Link của bạn', text: '`rxn.gg/r/<your word>`, ví của bạn ký một lần.' },
          { title: 'Một trader đến', text: 'Xác nhận link bằng một chữ ký. Mức phí của họ giữ nguyên.' },
          { title: 'Bạn được trả', text: '{partnerShare} phí RXN của họ trong {partnerMonths} tháng, mỗi thứ Hai bằng USDC.' },
        ],
        caption: 'Giới thiệu trả bằng USDC thật. Điểm không có giá trị quy đổi thành tiền.',
      },
      { h2: 'Điểm', id: 'points' },
      { p: 'Mùa 1 kéo dài {seasonWeeks} tuần, từ {seasonStart} đến {seasonEnd}. Xem điểm của bạn tại [rxn.gg/points](/points).', when: 'season' },
      // Before the season opens: «soon», with no date.
      { note: 'Mùa 1 chưa mở: sắp mở. Mùa sẽ kéo dài {seasonWeeks} tuần kể từ ngày mở.', tone: 'off', when: '!season' },
      { note: 'Điểm không có giá trị quy đổi thành tiền. Quy tắc có thể thay đổi. RXN không hứa token hay airdrop.', tone: 'info' },
      {
        more: 'Điểm được tính thế nào',
        body: [
          { p: 'Mỗi tuần tính từ thứ Hai đến Chủ nhật theo giờ UTC. Bạn nhận **1 điểm cho mỗi $0,001 phí RXN bạn trả** — nên điểm đi theo phí, không theo khối lượng thô: một giao dịch $10.000 với phí {feeStd} trả $2 và nhận 2.000 điểm.' },
          {
            ul: [
              '**×1,25** khi mở vị thế với Guard đang bật, và ×1,25 khi đóng trên RXN một vị thế bạn đã mở trên RXN ít nhất 5 phút trước đó (không bao giờ cộng cả hai cho cùng một phần vị thế).',
              'Lệnh khớp Post only của chính bạn, vốn không trả phí cho RXN, được tính 0,002% khối lượng, tối đa 500 điểm mỗi ngày.',
              'Tự giao dịch với chính mình, vòng ví liên kết, đánh qua đánh lại và giao dịch ở thị trường rất mỏng không được điểm; phát hiện muộn sẽ thu hồi điểm, nên tổng điểm có thể giảm.',
            ],
          },
          { p: 'Điểm được tính từ tệp hằng ngày của Hyperliquid về các lệnh khớp qua RXN, mỗi ngày lúc 04:25 UTC; tuần được chấm điểm vào thứ Hai. RXN không hứa đổi điểm.' },
          { h3: 'Quy tắc điểm 1.2', id: 'points-12' },
          { note: 'Đang chuẩn bị. Mùa 1 được tính theo quy tắc 1.1 cho đến khi trang này nói khác.', tone: 'off', when: '!points12' },
          { note: 'Mùa 1 được tính theo quy tắc 1.2.', tone: 'info', when: 'points12' },
          { p: 'Phiên bản tiếp theo của quy tắc điểm: mức trần mỗi ngày, ngày hoạt động và thêm tối đa {points12LevelBonus} theo cấp độ nhiệm vụ của bạn.', when: 'cap12' },
          { p: 'Phiên bản tiếp theo của quy tắc điểm: ngày hoạt động và thêm tối đa {points12LevelBonus} theo cấp độ nhiệm vụ của bạn, không có mức trần mỗi ngày.', when: '!cap12' },
          {
            ul: [
              '**Mức trần mỗi ngày** — điểm của chính bạn trong một ngày UTC dừng ở {points12Cap}: tương đương {points12CapFee} phí RXN, một ngày giao dịch {points12CapVolume} ở mức {feeStd}. Điểm giới thiệu nằm ngoài mức trần.',
              '**Trong mức trần** — phần thưởng cấp độ được tính trong mức trần, nhiều ngày có giá trị hơn một ngày lớn, và tuần đầu tiên theo 1.2 trừ đi phần mức trần cắt ở những ngày trước, nên tổng điểm có thể giảm.',
            ],
            when: 'cap12Wallet',
          },
          {
            ul: [
              '**Mức trần chung cho các ví liên kết** — các ví đã giao dịch với nhau dùng chung một mức trần: cộng lại, điểm của chính chúng trong một ngày UTC dừng ở {points12Cap} (tương đương {points12CapFee} phí RXN, một ngày giao dịch {points12CapVolume} ở mức {feeStd}), và mỗi ví giữ phần của mình trong ngày. Một ví đứng riêng có mức trần của riêng nó. Điểm giới thiệu được tính trong mức trần của ví đã mời.',
              '**Trong mức trần** — phần thưởng cấp độ được tính trong mức trần, nhiều ngày có giá trị hơn một ngày lớn, và tuần đầu tiên theo 1.2 trừ đi phần mức trần cắt ở những ngày trước, nên tổng điểm có thể giảm.',
            ],
            when: 'cap12Cluster',
          },
          {
            ul: [
              '**Mức trần mềm mỗi ngày** — phần vượt quá {points12Cap} điểm của chính bạn trong một ngày UTC (tương đương {points12CapFee} phí RXN, một ngày giao dịch {points12CapVolume} ở mức {feeStd}) chỉ được tính {points12SoftShare}. Điểm giới thiệu nằm ngoài mức trần.',
              '**Trong mức trần** — phần thưởng cấp độ được tính trong mức trần, nhiều ngày có giá trị hơn một ngày lớn, và tuần đầu tiên theo 1.2 trừ đi phần mức trần cắt ở những ngày trước, nên tổng điểm có thể giảm.',
            ],
            when: 'cap12Soft',
          },
          {
            ul: [
              '**Ngày hoạt động** — các ngày UTC bạn giao dịch trên RXN được đếm. Riêng chúng không cho điểm.',
              '**Cấp độ nhiệm vụ của bạn** — từ cấp {points12LevelFrom}, điểm của chính bạn trong ngày tăng lên, thêm tối đa {points12LevelBonus} ở cấp {points12LevelTop}. Một cấp có hiệu lực từ ngày UTC đầu tiên sau khi bạn đạt được. XP nhiệm vụ không bao giờ tăng theo số giao dịch, khối lượng hay phí.',
              '**Tuần đầu tiên theo 1.2** tính lại toàn bộ mùa đến lúc đó theo quy tắc mới.',
              '**Cấp độ cũng được tính cho những ngày trước** — cũng tuần đó nhân mỗi ngày trước với cấp độ bạn có lúc 00:00 UTC ngày hôm đó, theo nhật ký nhiệm vụ của bạn, nên tổng điểm có thể tăng.',
            ],
          },
        ],
      },
      { h2: 'Bảng xếp hạng', id: 'leaderboard' },
      { p: '[rxn.gg/leaderboard](/leaderboard) xếp hạng trader RXN theo khối lượng và PnL, từ dữ liệu công khai của Hyperliquid.' },
      {
        more: 'Các khoảng thời gian và dòng của bạn',
        body: [
          { note: 'Bảng xếp hạng mở cùng Mùa 1.', tone: 'off', when: '!season' },
          { p: 'Tuần này, bốn tuần gần nhất và cả mùa, với dòng của bạn ở trên cùng và ô tìm theo địa chỉ. Đây là kết quả quá khứ, không phải lời hứa.' },
        ],
      },
      { h2: 'Điểm trader', id: 'score' },
      { p: 'Bất kỳ địa chỉ Hyperliquid nào, không cần ví: stop từ lúc mở, mức sụt giảm sâu nhất và thanh lý, tại rxn.gg/score.' },
      {
        more: 'Điều gì được tính, điều gì không',
        body: [
          {
            ul: [
              '**Bốn con số, không chấm điểm** — tỷ lệ giao dịch đã đóng có stop từ lúc mở, mức sụt giảm sâu nhất, số lần thanh lý, và số giao dịch kèm khoảng thời gian. Không sao, không một điểm duy nhất: ai cũng có thể tính lại từng con số từ lệnh khớp, lệnh đặt và lịch sử tài khoản công khai của Hyperliquid.',
              '**Stop từ lúc mở** là một lệnh stop chỉ giảm vị thế và che toàn bộ vị thế trong vòng một phút sau lệnh khớp đầu tiên, cho đến khi đóng. Chốt lời không phải stop, và Guard của RXN không được tính là stop của trader. Hyperliquid chỉ lưu 2.000 lệnh gần nhất của một tài khoản: stop của giao dịch cũ hơn được ghi là không rõ và không tính vào tỷ lệ.',
              '**Chưa đủ lệnh khớp** — khi có ít hơn mười giao dịch đã đóng với stop xác định, trang nói rõ điều đó thay vì đưa ra tỷ lệ.',
              '**Tháng của bạn** hiển thị cùng các con số cho một tháng dương lịch theo UTC.',
              '**Mỗi giao dịch đã đóng có biên nhận** — kết quả sau phí và funding, khoản lỗ cũng lớn như khoản lãi, stop của nó và điểm sâu nhất so với giá vào, mỗi lệnh khớp kèm bằng chứng trên Hyperliquid. Thẻ của nó lên X không kèm mã đối tác của bạn; Telegram, tin nhắn và trang web của bạn có thể kèm mã.',
            ],
          },
        ],
      },
      { h2: 'Bảng tin trung thực', id: 'feed' },
      { p: 'Các lệnh đã đóng của những người đã ký bằng ví để công khai chúng, tại rxn.gg/score/feed.' },
      {
        more: 'Ai có mặt, và cách rời đi',
        body: [
          {
            ul: [
              '**Chỉ khi bạn ký** — bảng tin chỉ hiện một ví sau khi ví đó ký để tham gia. Việc ký không tạo lệnh, giao dịch hay phê duyệt nào và không tốn gas.',
              '**Lỗ hiển thị lớn như lãi** — mọi lệnh đã đóng trong 30 ngày qua, mỗi lệnh kèm stop và điểm sâu nhất so với giá vào, mỗi lệnh dẫn tới biên nhận của nó.',
              '**Rút lại bất cứ lúc nào** — ký thêm một lần và bảng tin ẩn ngay mọi lệnh của bạn.',
              '**Không có gì đổi lại** — không điểm, không phần thưởng, không mã đối tác. Địa chỉ của bạn được hiển thị rút gọn.',
            ],
          },
        ],
      },
      { h2: 'Giới thiệu', id: 'referrals' },
      { p: 'Chọn một từ tại [rxn.gg/referrals](/referrals), ký bằng ví và chia sẻ link.' },
      { note: 'Link giới thiệu chưa mở trên trang này.', tone: 'off', when: '!partners' },
      {
        more: 'Ai được tính, khi nào bạn được trả',
        body: [
          { scheme: 'share', labels: ['Bạn · {partnerShare}', 'Phần còn lại của RXN', 'Phí RXN mỗi giao dịch của bạn bè'], caption: 'Trong {partnerMonths} tháng bạn bè trả như mọi người; phần của bạn lấy từ phí của RXN.' },
          { p: 'Bạn chia sẻ `rxn.gg/r/<your word>`. Trader đến qua link sẽ xác nhận bằng một chữ ký — chỉ là chữ, không phải giao dịch, không tốn gas — và mức phí của họ giữ nguyên.' },
          {
            ul: [
              'Bạn nhận **{partnerShare} phí RXN** mà trader của bạn trả, trong {partnerMonths} tháng kể từ giao dịch đầu tiên của mỗi người trên RXN.',
              'Trả mỗi thứ Hai bằng USDC, từ {partnerPayout}; ít hơn sẽ chờ sang tuần sau.',
              'Link đầu tiên mà trình duyệt mang theo được tính, trong {partnerWindow} ngày; link của chính bạn không tính cho bạn.',
              'Chỉ trader mới được tính: ví đã giao dịch trên RXN trước khi tham gia không mang lại phần chia nào.',
              'Chỉ phí có trong tệp hằng ngày của Hyperliquid về phí RXN mới được tính: tệp chốt vào khoảng 12:10 UTC, nên phí từ các giao dịch muộn hơn trong ngày không được tính.',
              'Khoản trả là lệnh chuyển do chủ sở hữu ký từ ví của RXN; trang web không giữ khóa và không gửi tiền.',
            ],
          },
          {
            ul: [
              'Theo quy tắc mới của chương trình, phần của bạn tăng theo **trader hoạt động**, không theo khối lượng: {partnerLadder} ở mức {partnerLadderAt} trader hoạt động, tính mỗi {partnerRecount} ngày.',
              'Một trader hoạt động khi đã đưa {partnerActiveUsd} trở lên vào tài khoản từ sàn giao dịch hoặc cầu nối — tiền gửi từ ví khác không bao giờ được tính, tiền rút được trừ đi — và giao dịch trên RXN vào {partnerActiveDays} ngày khác nhau trong {partnerActiveWindow} ngày.',
              'Phần thưởng trả lại phí RXN cho trader chỉ trả lại phần của RXN — phần của bạn từ khoản phí đó vẫn là của bạn — và khoản chi trả có thể chờ kiểm tra nếu nhiều lượt tham gia gần đây hóa ra là ví của một người hoặc số trader hoạt động tăng vọt cùng lúc.',
            ],
            when: 'partners2',
          },
        ],
      },
      { h2: 'Bảng điều khiển đối tác', id: 'partner-desk' },
      { p: 'Trader của bạn, khối lượng của họ và phần phí của bạn, mỗi ngày tại [rxn.gg/referrals](/referrals).' },
      {
        more: 'Hiển thị gì',
        body: [
          {
            ul: [
              '**Ba con số trước tiên** — số người gắn với liên kết của bạn, khối lượng 30 ngày của họ và phần phí RXN của bạn; một nút để sao chép liên kết.',
              '**Các bước và các ngày** — mở liên kết, kết nối ví, nạp tiền, giao dịch đầu tiên; khối lượng, phí RXN và {partnerShare} của bạn trong một ngày, 7 và 30 ngày, lấy từ tệp hằng ngày của Hyperliquid về phí RXN. Ngày chưa có dữ liệu hiển thị là “đang cập nhật”, không bao giờ là số không.',
              '**Không bao giờ nhiều hơn bảng kê** — các tuần đã có bảng kê hằng tuần hiển thị đúng số liệu của bảng kê; các ngày sau đó là ước tính từ tệp hằng ngày của Hyperliquid về phí RXN, chỉ cho những trader mà bảng kê đã kiểm tra.',
              'Trader mới chờ bảng kê đầu tiên của mình; trader tham gia trước khi được báo rằng đối tác thấy họ chỉ được cộng vào những ngày có ba người trong số họ giao dịch.',
              'Khoản thanh toán dựa trên bảng kê hằng tuần sau khi kiểm tra.',
              '**Trang cộng đồng của bạn** — yêu cầu `rxn.gg/c/<từ>` kèm tên và ngôn ngữ; khi RXN duyệt, trang sẽ hiển thị bảng xếp hạng câu lạc bộ của bạn; nếu RXN trả lại, bảng điều khiển sẽ cho biết lý do. Bảng điều khiển mở bằng chữ ký ví của bạn và hiển thị tổng số, không phải địa chỉ; bảng kê hằng tuần hiển thị địa chỉ trader ở dạng rút gọn, và chỉ khi họ đã đồng ý lúc tham gia.',
            ],
          },
        ],
      },
      { h2: 'Phần thưởng', id: 'rewards' },
      { p: 'Hai khoản hoàn phí RXN đang được tính thử ở chế độ ẩn trên giao dịch thật. Chưa có gì được trả.' },
      { note: 'Phần thưởng chỉ được tính, chưa trả: không khoản nào phải trả cho đến khi RXN bật trả thưởng và báo tại đây.', tone: 'off' },
      {
        more: 'Hai loại phần thưởng',
        body: [
          { p: 'Sổ tại [rxn.gg/rewards](/rewards) liệt kê mọi khoản hoàn đã tính, theo từng tuần, kèm mã giao dịch Hyperliquid để kiểm tra.', when: 'rewards' },
          { note: 'Sổ phần thưởng công khai chưa mở trên trang này.', tone: 'off', when: '!rewards' },
          { p: 'Khi sổ chưa mở, [rxn.gg/rewards](/rewards) dẫn tới [trang phần thưởng](/docs/season#rewards-hub).', when: 'rewardsHub' },
          {
            ul: [
              '**Dừng lỗ — phí của chúng tôi là của bạn**: giao dịch lỗ có lệnh dừng đứng từ lúc mở đến lúc đóng, trên toàn bộ vị thế, không xa quá nửa quãng đường tới thanh lý, được hoàn lại phí RXN của giao dịch đó.',
              '**Thanh lý — không thu phí của chúng tôi**: giao dịch bị thanh lý được hoàn lại phí RXN của giao dịch đó.',
              'Một khoản phí không bao giờ bị trả hai lần: nếu đối tác hoặc người tạo agent đã hưởng một phần phí đó, khoản hoàn là phần còn lại — và một tuần không tính gì cho đến khi biết các phần đó.',
              'Tính theo từng tuần, từ thứ Hai đến thứ Hai theo UTC, và không bao giờ vượt doanh thu builder của RXN trong tuần đó; tổng nhỏ sẽ chờ sang tuần sau.',
            ],
          },
        ],
      },
      { h2: 'Trang phần thưởng', id: 'rewards-hub' },
      { p: '[rxn.gg/rewards/hub](/rewards/hub): mọi phần thưởng đang mở ở đây, trên một trang.', when: 'rewardsHub' },
      { note: 'Trang phần thưởng chưa được bật trên trang này.', tone: 'off', when: '!rewardsHub' },
      {
        more: 'Trang hiển thị gì',
        body: [
          {
            ul: [
              '**Thứ dùng được hôm nay, ở trên cùng** — một thẻ cho mỗi mục trong **Nhiệm vụ**, **Daily Call**, **Điểm trader**, **Giải đấu** và **Giới thiệu** đang mở trên trang này, với một dòng và một nút. Nút của thẻ đầu tiên là nút chính của trang.',
              '**Chương trình đối tác** — dưới hàng đầu tiên. Nó và Giới thiệu mở khi liên kết giới thiệu đang mở trên trang này; trước đó cả hai đều không có trên trang.',
              '**Điểm mùa và Bảng xếp hạng** — thành thẻ dưới hàng đầu tiên khi mùa mở; trước đó chúng không có trên trang, và địa chỉ của chúng dẫn về đây.',
              '**Chỉ những gì trang này có** — nếu Nhiệm vụ, Daily Call, điểm trader hay Giải đấu chưa bật ở đây, thẻ của nó không xuất hiện: trang không bao giờ dẫn tới một trang không tồn tại.',
              'Mỗi thẻ chỉ nói điều trang mà nó dẫn tới nói, từ cùng một nguồn.',
            ],
          },
        ],
      },
      { h2: 'Cuộc thi cộng đồng', id: 'competitions' },
      { p: 'Bảng xếp hạng riêng của một cộng đồng tại `rxn.gg/c/<code>`: những nhà giao dịch đã tham gia, trong thời gian thi, từ dữ liệu công khai của Hyperliquid.' },
      { note: 'Chưa mở.', tone: 'off', when: '!competitions' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Dành cho cộng đồng** — một nhóm Telegram, một Discord hoặc chủ một kênh liên hệ RXN; RXN đặt tên, ngày, quy tắc xếp hạng và link giới thiệu. Chưa tự tạo được.',
              '**Tham gia bằng chữ ký** — chỉ ký nội dung chữ, không giao dịch, không gas. Nếu cộng đồng có link giới thiệu, cùng chữ ký đó đưa bạn đến RXN qua link ấy; phí của bạn không đổi. Có thể rời đi bất cứ lúc nào.',
              '**Quy tắc** — xếp hạng theo lợi nhuận (PnL sau phí chia cho số tiền lớn nhất tài khoản từng có), theo PnL sau phí hoặc theo khối lượng trên RXN, với ngưỡng khối lượng và mức trần sụt giảm do cuộc thi đặt ra. Bạn được tính từ thời điểm tham gia; sau khi bắt đầu, rời đi là vĩnh viễn.',
              '**Từ dữ liệu công khai** — khối lượng trên RXN lấy từ tệp hằng ngày của Hyperliquid về các lệnh khớp của RXN; PnL sau phí và mức sụt giảm lấy từ tài khoản của bạn, do máy chủ RXN đọc và cập nhật vài phút một lần.',
            ],
          },
          { p: 'Địa chỉ của bạn hiển thị dạng rút gọn. Kết quả trong quá khứ, không phải lời hứa: RXN không giữ giải thưởng và không hứa hẹn giải thưởng.' },
        ],
      },
      { h2: 'Cúp RXN', id: 'rxn-cup' },
      { note: 'Chưa mở.', tone: 'off', when: '!cupPool' },
      {
        more: 'Chi tiết',
        body: [
          { p: 'Một mùa 28 ngày tại `rxn.gg/cup`: khối lượng giao dịch qua RXN mở một quỹ thưởng chỉ trả từ phí RXN kiếm được trên khối lượng đó.' },
          {
            ul: [
              '**Điều gì được tính** — tham gia bằng một chữ ký (không giao dịch, không gas). Từ lúc đó — hoặc từ ngày đầu mùa nếu bạn tham gia trước — mỗi giao dịch hợp đồng vĩnh cửu của ví đó đã trả phí RXN được tính ngay khi RXN chứng minh nó là của mình. Các giao dịch đó nạp vào quỹ thay cho hoàn phí.',
              '**Quỹ thưởng** — một phần phí RXN trên khối lượng đó, do RXN đặt, sau phần của đối tác: không bao giờ vượt quá số RXN kiếm được, và mỗi ngày không vượt quá thu nhập được báo cáo của RXN. Quỹ tăng theo từng bậc tròn, và trang cho biết cần thêm bao nhiêu khối lượng cho bậc tiếp theo.',
              '**Thứ hạng** — các ví có đủ khối lượng trong ít nhất hai ngày được xếp theo khối lượng. Phần lớn quỹ chia theo thứ hạng, một phần cho mọi người có thứ hạng theo căn bậc hai khối lượng, một phần cho bảng chất lượng; tỷ lệ có trên trang của cúp.',
              '**Chất lượng** — kết quả tất cả giao dịch hợp đồng vĩnh cửu của bạn trong mùa, dù đặt lệnh ở đâu (PnL đã chốt trừ mọi phí), so với mức sụt giảm sâu nhất: khoản lỗ chốt ở nơi khác cũng được tính. Một lối vào giải thưởng cho trader thận trọng với ít khối lượng hơn; thay cho các giải đấu hằng tuần.',
              '**Cộng đồng** — một kênh hay cộng đồng giao dịch có cúp riêng tại `rxn.gg/cup/<code>` cho những trader tham gia, với quỹ riêng. Mỗi ví chỉ chơi ở một cúp mỗi mùa.',
              '**Khi nào được tính** — một giao dịch được tính ngay khi RXN đọc được giao dịch đã đặt lệnh của nó: thường trong khoảng nửa giờ, lâu hơn vào giờ cao điểm. Giao dịch RXN không chứng minh được hoặc không đọc kịp (Hyperliquid chỉ giữ 10.000 giao dịch gần nhất của một tài khoản, và việc tính kết thúc một tuần sau khi mùa kết thúc hoặc cúp đóng) không nhận quỹ cũng không được hoàn phí.',
            ],
          },
          { p: 'Thưởng được trả thủ công bằng USDC vào ví đã giao dịch, sau khi mùa kết thúc và bảng được kiểm tra; các ví giao dịch với nhau được kiểm tra thủ công, và ví ở khu vực bị hạn chế không thể tham gia. RXN có thể thay đổi hoặc đóng cúp sớm; giao dịch hợp đồng vĩnh cửu sau khi đóng lại được hoàn phí. Đây không phải lời hứa lợi nhuận.' },
        ],
      },
      { h2: 'Cúp Cộng đồng', id: 'cup' },
      { note: 'Chưa mở.', tone: 'off', when: '!cup' },
      {
        more: 'Chi tiết',
        body: [
          { p: 'Các cộng đồng giao dịch thi đấu theo đội trên cùng một bảng tại `rxn.gg/cup`: đội giao dịch giỏi nhất sẽ thắng, không phải đội có ví lớn nhất.' },
          {
            ul: [
              '**Đội** — mỗi đội là một cuộc thi cộng đồng tại `rxn.gg/c/<code>` với link đối tác của đội trưởng. Một chữ ký đưa bạn vào đội và ghi nhận bạn cho đội trưởng; một ví, một đội.',
              '**Ai được tính** — một ví được tính khi có đủ vốn, khối lượng qua RXN, lệnh đóng trong nhiều ngày, đòn bẩy và sụt giảm dưới mức trần, ít nhất một nửa khối lượng qua RXN và rất ít khối lượng bị quy tắc chống gian lận đánh dấu. Mọi con số có tại `rxn.gg/cup/rules`.',
              '**Điểm của đội** — tổng PnL sau phí chia cho tổng vốn của các ví được tính, mỗi ví được tính tối đa một mức vốn định sẵn: một ví lớn không thể gánh cả đội.',
              '**Chuỗi hằng ngày** — mỗi ngày, những mức lợi nhuận tốt nhất của ngày đó nhận điểm: nhiều ngày đều đặn hơn một ngày may mắn.',
              '**Trước khi bắt đầu** — các đội đang tập hợp: tham gia một đội tại `rxn.gg/cup` hoặc trên trang của đội, có đồng hồ đếm ngược đến ngày đầu tiên; bảng xếp hạng và mọi giải thưởng bắt đầu cùng cúp. Nếu tập hợp quá ít, cúp chờ ngày mới và mỗi đội giữ nguyên thành viên.',
              '**Chọn đội** — trước khi bắt đầu, ban tổ chức có thể giải phóng theo yêu cầu một ví đã vào nhầm đội; từ khi bắt đầu, lựa chọn đội là cuối cùng.',
              '**Chơi đẹp** — những người tham gia giao dịch với nhau đủ nhiều được xem là có liên kết, và ban tổ chức xem xét thủ công từng liên kết: riêng mối liên kết không lấy đi gì của ai, và giải thưởng được giữ lại chờ xem xét. Các trường hợp bị loại được công bố kèm lý do.',
              '**Một người** — hai ví cùng đội được kết luận là một người thì chỉ tính cho đội, không có hạng, điểm hay giải riêng. Một liên kết đã hình thành sẽ giữ nguyên suốt giải, quyết định đó cũng vậy.',
              '**Rời đội** — sau khi bắt đầu, rời đội không gỡ bỏ liên kết hay quyết định về nó: nếu một trong hai ví được kết luận là một người rời đi, ví còn lại vẫn không nhận gì riêng, và cả hai hoàn toàn không được tính.',
            ],
          },
          { p: 'Giải thưởng chỉ có khi người tổ chức đặt ra: khi đó giải được trả bằng USDC trên Hyperliquid vào ví thắng giải, ví này nhận giải bằng cách ký. Trước đó cúp không nêu giải nào. Kết quả trong quá khứ, không phải lời hứa.' },
        ],
      },
      { h2: 'Daily Call', id: 'daily-call' },
      { p: 'Mỗi ngày một câu hỏi tại `rxn.gg/daily`: lúc 00:00 UTC, BTC cao hơn hay thấp hơn bây giờ? Không cần giao dịch.' },
      { note: 'Chưa mở.', tone: 'off', when: '!daily' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Khung giờ** — mở lúc 00:00 UTC và đóng lúc 23:00 UTC. Câu trả lời của bạn được so với giá BTC trên Hyperliquid tại thời điểm bạn trả lời, nên trả lời muộn không có lợi thế.',
              '**Chốt kết quả** — lúc 00:00 UTC, theo giá đóng của nến 1 phút BTC trên Hyperliquid, tức giá mà terminal hiển thị. Giá y hệt nhau thì không đúng cũng không sai.',
              '**Chuỗi** — số ngày bạn đã trả lời, dù đúng hay sai. Một lượt đóng băng bù cho một ngày bị lỡ: cứ 7 ngày liên tiếp bạn nhận một lượt, tối đa 2. Hai người bạn có thể cùng giữ chuỗi qua lời mời.',
              '**Ai có thể chơi** — với tư cách khách, chuỗi được lưu trên thiết bị của bạn; ký một tin nhắn ngắn bằng ví một lần để giữ nó ở mọi nơi (không giao dịch, không phí gas).',
            ],
          },
          { p: 'Cũng có trong bot Telegram của RXN với `/daily`.', when: 'dailyBot' },
          { p: 'Kết quả hôm qua và các chuỗi dài nhất được công khai: ví được rút gọn, khách không được hiển thị. Không giải thưởng, không tiền.' },
        ],
      },
      { h2: 'Giải đấu dự đoán', id: 'forecast-league' },
      { p: 'Đưa xác suất cho thị trường trực tiếp: `rxn.gg/daily/league`.' },
      { note: 'Chưa mở.', tone: 'off', when: '!forecastLeague' },
      {
        more: 'Cách hoạt động',
        body: [
          { note: 'Dự đoán đã mở. Bảng xếp hạng được lấp đầy khi các thị trường tất toán: bạn vào bảng khi có 10 thị trường đã tất toán trong 3 tuần.', tone: 'info', when: 'forecastLeague' },
          {
            ul: [
              '**Một xác suất, một lần** — một số phần trăm nguyên từ 1% đến 99% cho bên thứ nhất của một thị trường HIP-4 đang mở, mỗi thị trường một lần, không đổi sau đó. Xác suất của chính thị trường lúc đó được ghi bên cạnh của bạn. Dự đoán đóng một giờ trước hạn của thị trường. Bạn chơi bằng ví đã ký ở Daily Call.',
              '**Chỉ những gì sàn đã tất toán** — một thị trường được tính khi Hyperliquid tất toán nó về một bên, đọc từ chính khoản tất toán của sàn, không bao giờ từ một mức giá trông như đã ngã ngũ. Trước đó nó chờ. Tất toán ở một phân số, hoặc chưa tất toán 2 ngày sau hạn, thì bị hủy và không được tính.',
              '**Điểm Brier** — bình phương khoảng cách giữa xác suất của bạn và kết quả, lấy trung bình: 0 là hoàn hảo, 0,25 là tung đồng xu. Nó nằm cạnh thứ hạng của bạn.',
              '**Giải miễn phí** — xếp theo mức bạn vượt thị trường: Brier của thị trường trừ Brier của bạn trên cùng các thị trường, cùng thời điểm, lấy trung bình. Chép thị trường được 0. Một thị trường gần như đã ngã ngũ hầu như không cho gì để thắng, nên chọn thị trường dễ không đưa bạn lên.',
              '**Ai có mặt trong bảng** — từ 10 thị trường đã tất toán trong ít nhất 3 tuần, tính trong 13 tuần gần nhất.',
              '**Giải tiền thật** — các lệnh mua HIP-4 thật của bạn, đọc theo địa chỉ, xếp theo lợi thế trung bình mỗi thị trường: số bên đó trả trừ giá đã mua, mỗi phần; 0 nếu không có kỹ năng, dù giá nào. Chỉ tính lệnh mua trong khoảng 5% đến 95%, ít nhất một giờ trước hạn, từ 5 $ mỗi thị trường. Một danh hiệu, không bao giờ là tiền.',
              '**Đám đông so với thị trường** — trên mỗi thị trường đã tất toán có ít nhất 10 dự đoán, xác suất trung bình của mọi người ở RXN bên cạnh xác suất của thị trường cùng thời điểm, và kết quả; mỗi thẻ ghi bao nhiêu người đã dự đoán. Ai gần hơn thường xuyên hơn được nói từ 5 thị trường như vậy.',
              '**Daily Call** — tính riêng, theo độ chính xác: câu trả lời «cao hơn hay thấp hơn» không nêu xác suất.',
            ],
          },
          { p: 'Không mở ở những nơi không cung cấp sản phẩm phái sinh của RXN. Ví được hiển thị rút gọn. Không giải thưởng, không tiền.', when: '!forecastPrize' },
          { p: 'Không mở ở những nơi không cung cấp sản phẩm phái sinh của RXN. Ví được hiển thị rút gọn. Giải thưởng hôm nay được nêu trên trang giải đấu, kèm liên kết đến điều kiện; bản thân bảng xếp hạng chỉ cho trạng thái, không phải tiền.', when: 'forecastPrize' },
        ],
      },
      { h2: 'Nhiệm vụ và XP', id: 'missions' },
      { p: 'Nhiệm vụ tại `rxn.gg/rewards/missions`: XP cho bài học, Daily Call và giao dịch được bảo vệ ngay từ lúc mở, cùng các cấp độ. Không bao giờ tính theo số lệnh hay khối lượng.' },
      { note: 'Nhiệm vụ chưa mở trên trang này.', tone: 'off', when: '!missions' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Xác minh** — chỉ bấm nút thì không cộng gì cả. RXN kiểm tra sự thật trước: nhiệm vụ giao dịch đọc các lần khớp lệnh và lệnh công khai của ví bạn trên Hyperliquid, chỉ khi bạn bấm; bài học kiểm tra ba câu trả lời của bạn.',
              '**Nhiệm vụ** — giao dịch đầu tiên có stop của chính bạn ngay từ lúc mở, giao dịch đầu tiên có Guard, một tuần không bị thanh lý, bài học, Daily Call, Telegram và mời một người bạn nạp từ $100 trở lên và giao dịch trong 2 ngày khác nhau. Nhiệm vụ Demo chỉ được hiển thị, không được kiểm tra: Demo giữ tài khoản trên thiết bị của bạn.',
              '**Cấp độ** — XP cộng dồn thành cấp độ. Những gì một cấp độ sẽ mở khóa (thêm một bot, số giờ Autopilot trên máy chủ, tín dụng AI) chỉ hiển thị là sắp có, chưa được bật.',
              '**Nhật ký** — XP của bạn là một nhật ký chỉ được ghi thêm; mỗi mục mang hash của mục trước đó. Mỗi nhiệm vụ chỉ được tính một lần trong kỳ của nó.',
            ],
          },
          { p: 'Ký một tin nhắn ngắn bằng ví một lần (không giao dịch, không phí gas). XP không phải là tiền: ví có giao dịch đầu tiên chưa đủ 14 ngày nhận XP, không bao giờ nhận thứ gì có giá trị tiền, và hiện tại không có thứ gì có giá trị tiền được trao.' },
        ],
      },
      { h2: 'Giải đấu và RXN Challenge', id: 'leagues' },
      { p: 'Giải đấu hằng tuần tại `rxn.gg/rewards/league`: nhóm 30 người, xếp hạng theo lợi nhuận của tuần chia cho mức sụt giảm sâu nhất. Không bao giờ theo khối lượng hay số giao dịch.', when: '!cupPool' },
      { p: 'Đã gộp vào Cúp RXN.', when: 'cupPool' },
      { note: 'Giải đấu chưa mở trên trang này.', tone: 'off', when: '!leagues' },
      {
        more: 'Cách hoạt động',
        body: [
          { p: 'Các giải đấu hằng tuần đã gộp vào Cúp RXN: bảng chất lượng xếp theo lợi nhuận so với mức sụt giảm.', when: 'cupPool' },
          {
            ul: [
              '**Hai giải, một điểm số** — khối lượng và số giao dịch không bao giờ được tính. Giải luyện tập chơi bằng tài khoản Demo của bạn, không cần ví: trình duyệt này báo cho RXN các lệnh bạn đặt, hủy và đóng ở đó, và chính RXN khớp chúng theo giá Hyperliquid. Giải thật đọc tài khoản Hyperliquid thật của bạn từ dữ liệu công khai; bạn tham gia bằng một chữ ký.',
              '**Giá** — chính RXN khớp mọi lệnh luyện tập, không bao giờ theo giá mà trình duyệt này hiển thị: lệnh thị trường theo giá giữa của Hyperliquid sau khi đến RXN, kém hơn một chút do trượt giá. Chỉ tính các hợp đồng vĩnh cửu của chính Hyperliquid. Tài khoản tụt xuống mức ký quỹ mà các vị thế cần sẽ bị thanh lý từng phút, theo giá đã chạm tới.',
              '**Vị thế đang mở, funding và đặt lại** — vị thế đang mở được tính theo giá hằng giờ của Hyperliquid, và RXN tự tính funding của chúng theo mức phí từng giờ của Hyperliquid. Đặt lại Demo không đặt lại giải đấu: những gì đang mở được đóng ở giá tệ nhất của giờ đó.',
              '**Lệnh** — lệnh giới hạn, dừng, chốt lời hay cắt lỗ nằm chờ ở RXN và khớp tại nơi giá Hyperliquid chạm tới đầu tiên sau khi bạn đặt, kể cả khi trang này đã đóng. Demo có thể khớp vào lúc khác với RXN: giải tính các lần khớp của RXN.',
              '**Hủy và đóng lệnh** — việc hủy hay đóng được tính từ lúc nó đến RXN. Trong cùng phút đó, cắt lỗ mà giá đã chạm tới vẫn khớp; chốt lời thì không.',
              '**Lệnh giới hạn, như trong Demo** — chỉ khớp khi giá đi xuyên qua mức giá của nó: chỉ chạm tới thì chưa khớp. Lệnh dừng, chốt lời hay cắt lỗ khớp ngay khi giá giao dịch gần nhất chạm tới: trong giải đấu, Demo kích hoạt chúng theo giá này chứ không theo giá mark, để Demo và RXN thấy như nhau.',
              '**Phút bạn đặt lệnh** — nến không cho biết giá đến vào lúc nào trong phút: lệnh khớp từ phút trọn vẹn đầu tiên sau khi đến RXN; lệnh giới hạn đã vượt qua giá thì khớp ngay.',
              '**Tuần** — từ thứ Hai đến thứ Hai, UTC, hoặc từ lúc bạn tham gia nếu rơi vào giữa tuần; rời đi rồi quay lại trong cùng tuần sẽ tiếp tục từ lần tham gia đầu tiên. Tuần được tính khi có giao dịch ít nhất 3 ngày; ít hơn thì bạn giữ nguyên hạng. Sụt giảm trên 25% trong tuần là ngoài cuộc.',
              '**Hạng** — Đồng, Bạc, Vàng, Kim cương, Siêu cấp. Mỗi tuần một phần sáu số người có thứ hạng trong nhóm di chuyển, ít nhất một và nhiều nhất 5: những người tốt nhất có lãi lên hạng, những người kém nhất bị lỗ hoặc bị loại vì sụt giảm xuống hạng. Tuần không giao dịch giữ nguyên hạng. Bạn có thể rời đi bất cứ lúc nào.',
              '**RXN Challenge** — miễn phí, trên Demo, không bao giờ có phí tham gia: +8% trên tài khoản Demo $10.000 với mọi giao dịch đã đóng, không ngày nào dưới −5% tính cả giao dịch đang mở, giao dịch ít nhất 5 ngày, không giao dịch nào chiếm quá 40% lợi nhuận.',
              '**Đã vượt qua** — giải thật mở cho một ví mới trên Hyperliquid. Tài khoản đã dùng từ 14 ngày trở lên có thể tham gia mà không cần nó.',
              '**Một người, một tài khoản** — các tài khoản Demo giao dịch ngược nhau (một long, một short, cùng lúc và cùng quy mô) bị loại khỏi tuần đó, và Challenge vượt qua theo cách đó sẽ kết thúc.',
            ],
          },
          { p: 'Giải thật chỉ yêu cầu ký các dòng chữ: không giao dịch, không phê duyệt, không phí gas, không phí tham gia. Giải thưởng không thuộc các quy tắc này: vào ngày có giải, trang giải đấu nêu nó bằng chính lời của nó.' },
        ],
      },
    ],
  },

  fees: {
    title: 'Phí',
    description: 'Mọi khoản phí trên RXN trong một bảng: phí builder {feeStd} của RXN, phí Hyperliquid, dự đoán, bridge và swap, nạp và rút — kèm ví dụ bằng đô la.',
    lead: 'Bạn trả gì trên RXN, ai nhận, và khi nào RXN không thu gì — bằng đô la, trước khi bạn ký.',
    blocks: [
      {
        steps: [
          { title: 'Xem trước khi gửi', text: 'Khung đặt lệnh và mọi báo giá đều hiện phí bằng đô la.' },
          { title: 'Trả ít hơn khi làm maker', text: 'Lệnh Post only bạn tự đặt không trả gì cho RXN.' },
          { title: 'Kiểm tra trên chain', text: 'Mọi khoản phí RXN trên Hyperliquid về một địa chỉ công khai.' },
        ],
      },
      { scheme: 'fees', labels: ['Hyperliquid · {exHlTaker}', 'RXN · {exStd}', 'Lệnh thị trường {exSize}: tổng {exTakerTotal}'], caption: 'Phần lớn chi phí giao dịch là phí của chính Hyperliquid. Phí RXN là {feeStd}.' },
      { h2: 'Phí giao dịch của RXN', id: 'rxn' },
      { p: '{feeStd} cho lệnh có thể lấy thanh khoản, {feeGrowth} trên thị trường ở chế độ tăng trưởng, {feeAlgo} khi lệnh của thuật toán khớp.' },
      {
        more: 'Mọi loại lệnh và phí RXN của nó',
        body: [
          {
            table: {
              head: ['Lệnh', 'Phí RXN', 'Trên {exSize}'],
              rows: [
                ['Thị trường, limit (GTC, IOC), stop, TP/SL, đóng', '{feeStd}', '{exStd}'],
                ['Tương tự trên thị trường HIP-3 ở chế độ tăng trưởng', '{feeGrowth}', '{exGrowth}'],
                ['Post only do Chase hoặc Scale đặt', '{feeAlgo} (không bao giờ vượt mức phí của thị trường); phần Chase lấy theo giá thị trường khi kết thúc trả {feeStd}', '{exAlgo}'],
                ['Post only bạn tự đặt', '0', '$0'],
                ['TWAP, trailing stop', '0', '$0'],
                ['Khi Guard khớp', 'Như lệnh đóng: {feeStd}, hoặc {feeGrowth}', '{exStd}'],
              ],
            },
          },
          { p: 'Phí builder được đặt trên lệnh, nên mọi lần khớp của lệnh đều trả phí, dù là maker hay taker: một lệnh limit GTC nằm chờ và khớp với vai trò maker vẫn trả {feeStd}. Chỉ lệnh Post only do chính bạn đặt mới luôn không trả gì cho RXN — lệnh vẫn mang dấu của RXN với mức phí 0, nên khối lượng hiện trên các dashboard công khai.' },
        ],
      },
      { h2: 'Phí của Hyperliquid', id: 'hyperliquid' },
      { p: 'Hyperliquid thu thêm phí riêng: {hlTaker} khi lấy thanh khoản, {hlMaker} khi nằm chờ, thấp hơn khi khối lượng của bạn tăng.' },
      {
        more: 'Bậc phí, HIP-3 và chế độ tăng trưởng',
        body: [{ p: 'Đó là mức phí của Hyperliquid ở bậc khối lượng đầu tiên — thấp hơn khi khối lượng 14 ngày của chính bạn tăng. Trên thị trường HIP-3, sàn cộng thêm phần phí riêng trên phí của Hyperliquid; ở **chế độ tăng trưởng**, Hyperliquid giảm khoảng 90% phí của mình trên thị trường đó. Khung đặt lệnh luôn hiển thị phí của thị trường bạn đang giao dịch. Funding được trả giữa các trader, không trả cho RXN.' }],
      },
      { h2: 'Giảm giá giới thiệu của Hyperliquid', id: 'hl-referral' },
      { p: 'Tham gia chương trình giới thiệu của Hyperliquid chỉ trong một bước: theo điều khoản của họ, phí riêng giảm {hlDiscount} cho {hlDiscountUpTo} đầu tiên. Phí RXN giữ nguyên.' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Một lần, trước giao dịch đầu tiên** — khi giao dịch đã bật và tài khoản chưa có mã cũng chưa có khối lượng, khung đặt lệnh đưa ra một bước: thao tác `setReferrer` của chính Hyperliquid với mã của RXN. Thao tác này không chuyển tiền và không thể đổi sau đó; trình duyệt này nhớ lựa chọn “Để sau”.',
              '**Khóa RXN của bạn ký; ví không mở** — hầu hết các ví không ký được loại thao tác Hyperliquid này, và Hyperliquid chấp nhận nó từ khóa bạn đã phê duyệt cho tài khoản. RXN chỉ cho khóa ký với mã của RXN và chỉ khi bạn nhấn nút: khóa không bao giờ gán được mã khác.',
              '**Giảm giá của ai** — đây là chương trình của Hyperliquid, và áp dụng cho lệnh nào là quy tắc của Hyperliquid: theo điều khoản của họ, phần giảm lấy từ phần phí của Hyperliquid, và Hyperliquid chuyển {hlReferrerShare} phần họ giữ lại cho chủ mã. Phí builder của RXN trên mỗi lệnh không đổi.',
            ],
          },
        ],
      },
      { h2: 'Hoàn tiền', id: 'cashback' },
      { p: 'Mỗi giao dịch qua RXN hoàn lại cho bạn {cashbackShare} phí riêng của Hyperliquid bằng USDC. Nhận từ {cashbackMin} trên [trang hoàn tiền](/rewards/cashback).' },
      {
        more: 'Cách tính và chi trả',
        body: [
          {
            ul: [
              '**Giao dịch nào** — mọi lần khớp của lệnh đặt qua RXN: terminal, bàn Scalp, bot. Một lần khớp được tính khi nó có trong tệp builder của RXN trên Hyperliquid, hoặc khi RXN là builder duy nhất mà tài khoản của bạn đã chấp thuận.',
              '**Bao nhiêu** — {cashbackShare} phần phí của Hyperliquid trong lần khớp đó (toàn bộ phí trừ phí builder của RXN). Phí của RXN không đổi, và khoản hoàn tiền được trả từ chính phí này. Phí trả bằng token không phải đồng đô la, như khi mua spot, không được hoàn tiền. Không bao giờ quá {cashbackCap} phí của chính RXN trên lần khớp đó.',
              '**Khi nào** — một giao dịch được ghi nhận trong vòng hai ngày, khi Hyperliquid công bố tệp builder của ngày đó.',
              '**Nhận** — từ {cashbackMin}, mỗi lần một yêu cầu. Khoản này được trả bằng USDC tới chính ví đó trên Hyperliquid, và trang hiển thị từng yêu cầu cùng giao dịch chuyển tiền. Yêu cầu không cần chữ ký: tiền chỉ được trả tới ví đã kiếm được nó.',
            ],
          },
        ],
      },
      { h2: 'Ưu tiên lệnh', id: 'priority' },
      { p: 'Trên bàn Scalp, một công tắc đưa lệnh thị trường của bạn lên trước trên Hyperliquid với khoản phí bạn thấy trước khi gửi.' },
      {
        more: 'Tốn bao nhiêu và được gì',
        body: [
          { p: 'Hyperliquid đưa lệnh khớp ngay lên trước để đổi lấy phí ưu tiên: sớm hơn khoảng {priorityMs} ms cho mỗi điểm cơ bản, tối đa {priorityMax} — đó là số đo của chính Hyperliquid, không phải lời hứa. Chọn {prioritySteps} bps; công tắc ban đầu tắt, và tắt lại sau khi tải lại trang.' },
          { p: 'Bên cạnh công tắc là toàn bộ phí cho lệnh trong khung đặt lệnh của bạn, bằng đô la và HYPE, cùng thời gian nó mang lại. Phí bằng tỷ lệ đó trên phần được khớp, trả bằng HYPE từ số dư staking chưa ủy quyền của bạn và bị đốt. RXN không thu gì từ khoản này, và phí của RXN vẫn như cũ.' },
          { p: 'Trước khi lệnh đi, dòng này cho biết ưu tiên có được kèm không. Nếu HYPE chưa ủy quyền của bạn không đủ trả phí mà vẫn còn {priorityStake} HYPE, dòng này báo trước, và lệnh đó đi không kèm ưu tiên.' },
          { p: 'Hyperliquid chỉ cho ưu tiên với tài khoản ở chế độ Tiêu chuẩn có ít nhất {priorityStake} HYPE số dư staking “có thể ủy quyền”. Cho đến khi RXN thấy số HYPE nào được tính, RXN yêu cầu {priorityStake} HYPE đã ủy quyền cho validator và thêm {priorityStake} chưa ủy quyền: với tài khoản hợp nhất hoặc ký quỹ danh mục, hoặc khi ít hơn, công tắc tắt và nói rõ lý do.' },
          {
            ul: [
              'Nếu Hyperliquid vẫn từ chối ưu tiên, chính lệnh đó được gửi lại ngay không kèm ưu tiên, dòng này báo cho bạn, và công tắc tắt cho đến khi HYPE của bạn được đọc lại.',
              'Khi một thao tác khác của bạn, như đổi đòn bẩy, đang trên đường tới Hyperliquid, kể cả thao tác do bot của bạn gửi từ tab này, lệnh sẽ đi không kèm ưu tiên thay vì trả phí vô ích.',
              'Lệnh từ sổ lệnh hoặc biểu đồ có thể khác kích thước so với lệnh trong khung đặt lệnh; phí của lệnh đã đi hiển thị bên cạnh dòng.',
              'RXN kiểm tra thêm một lần đúng lúc lệnh đã ký được gửi đi: nếu trong lúc đó có một thao tác như vậy đi ra, chính lệnh đó được ký lại không kèm ưu tiên và không tính phí.',
              'Phí được tính trên cùng lần đọc tài khoản dùng để tính kích thước lệnh, với đòn bẩy của vị thế bạn trong lần đọc đó.',
            ],
          },
          { p: 'Hyperliquid cũng gỡ ưu tiên khi bất kỳ loại thao tác nào khác của tài khoản bạn đang trên đường tới, dù được gửi từ đâu, nên RXN đọc toàn bộ tài khoản của bạn trên Hyperliquid chứ không chỉ tab này.' },
          {
            ul: [
              'Khi một TWAP đang chạy, trong một phút sau một lệnh chuyển tiền hay thao tác ngoài giao dịch khác, khi một tab khác, một bot hay một ứng dụng đang tác động lên tài khoản, hoặc trước khi tài khoản được đọc, lệnh đi không kèm ưu tiên và dòng trạng thái nói lý do.',
              'Trước khi bạn xác nhận một lệnh từ biểu đồ, màn hình xem lại cho biết lệnh đó có kèm ưu tiên không, và phí của chính nó nếu có (lệnh giới hạn từ biểu đồ nằm chờ trên sổ lệnh và đi không kèm ưu tiên); lệnh không bao giờ đi với mức ưu tiên cao hơn màn hình xem lại đã hiển thị.',
              'Phí được ghi lại khi Hyperliquid đã nhận lệnh và có một phần được khớp, tính trên phần đã khớp. Hyperliquid không báo số tiền: đây là phép tính của RXN theo mức bạn chọn và giá HYPE lúc lệnh được gửi.',
              'Lệnh bị từ chối, được gửi lại không kèm ưu tiên hoặc không khớp chút nào thì không ghi phí.',
              'Nếu gần đây chưa thấy đồng hồ của Hyperliquid, thời điểm của một lần chuyển tiền không thể đo chỉ bằng đồng hồ thiết bị của bạn, nên lệnh đi không kèm ưu tiên cho tới khi thấy lại đồng hồ, và dòng này sẽ nói vậy.',
              'Nếu Hyperliquid không trả lời và RXN chỉ biết lệnh đã khớp khi hỏi lại, phần đã khớp được tính theo giá lúc lệnh đi ra.',
            ],
          },
          { p: 'Ưu tiên áp dụng cho lệnh thị trường và lệnh IOC bạn đặt từ bàn Scalp mà không có TP/SL. Lệnh đóng, lệnh thoát, Guard và thuật toán vẫn đi như trước. Không có trong Demo.' },
        ],
      },
      { h2: 'Ví dụ', id: 'examples' },
      { p: 'Lệnh thị trường {exSize}: {exTakerTotal}. Mở rồi đóng, cả hai theo giá thị trường: {exRoundTrip}.' },
      {
        more: 'Sáu giao dịch tính bằng đô la',
        body: [
          {
            table: {
              head: ['Giao dịch', 'RXN', 'Hyperliquid', 'Tổng'],
              rows: [
                ['Lệnh thị trường, {exSize} BTC', '{exStd}', '{exHlTaker}', '{exTakerTotal}'],
                ['Mở rồi đóng, cả hai theo giá thị trường', '2 × {exStd}', '2 × {exHlTaker}', '{exRoundTrip}'],
                ['Limit Post only, {exSize}, đã khớp', '$0', '{exHlMaker}', '{exHlMaker}'],
                ['Chase khớp, {exSize}', '{exAlgo}', '{exHlMaker}', '{exAlgoTotal}'],
                ['HIP-3 chế độ tăng trưởng, {exSize}', '{exGrowth}', 'Phí riêng của thị trường', 'Hiện trong khung đặt lệnh'],
                ['TWAP, {exSize}', '$0', 'Taker cho mỗi phần', '≈ {exHlTaker}'],
              ],
            },
          },
          { p: 'Mức phí Hyperliquid ở đây là bậc đầu tiên; mức của bạn có thể thấp hơn.' },
        ],
      },
      { h2: 'Các khoản khác', id: 'other' },
      { p: 'Nạp không mất phí RXN. Với bridge, swap và lệnh mua AGG, phí RXN nằm trong báo giá bạn ký.' },
      {
        more: 'Nạp, rút, bridge, dự đoán',
        body: [
          {
            table: {
              head: ['Khoản', 'RXN', 'Bên khác'],
              rows: [
                ['Nạp — mọi mạng (Relay)', '0', 'Phí Relay và phí mạng, hiện trước khi bạn ký; phí kích hoạt Hyperliquid $1 với tài khoản mới'],
                ['Nạp — Arbitrum · chính thức', '0', 'Gas Arbitrum trả bằng ETH'],
                ['Rút — mọi mạng (Relay)', '{bridgeBridge} USDC → USDC (với tài khoản hợp nhất có thể là {bridgeSwap}); {bridgeSwap} với token khác', 'Phí Relay và phí mạng'],
                ['Rút — Arbitrum · chính thức', '0', 'Hyperliquid {hlWithdrawFee}'],
                ['/bridge — bridge cùng token', '{bridgeBridge} (trên {exBridgeSize}: {exBridgeBridge})', 'Phí Relay, phí mạng'],
                ['/bridge — swap', '{bridgeSwap} (trên {exBridgeSize}: {exBridgeSwap})', 'Phí Relay, phí mạng, tác động giá'],
                ['/bridge — nạp vào Hyperliquid', '0', 'Phí Relay, phí mạng'],
                ['Dự đoán — HIP-4', '{hip4BuyFee} khi mua và {hip4SaleFee} cho lệnh bán có thể lấy thanh khoản; 0 với Post only', 'Phí spot của Hyperliquid khi bán và khi thắng'],
                ['Spot — bán · mua', '{feeStd} trên lệnh bán có thể lấy thanh khoản, 0 với Post only · không có khi mua', 'Phí spot của Hyperliquid, trừ vào phần bạn nhận'],
                ['Dự đoán — AGG mua · bán', '{aggFee} · 0', 'Phí của nền tảng, gas'],
                ['Demo', 'Chỉ dùng tiền demo', '—'],
              ],
            },
          },
          { p: 'Phí RXN cho bridge hoặc swap là một phần trong báo giá của Relay: tính bằng token bạn gửi, hiện dưới dạng “Phí RXN” trước khi bạn ký.' },
        ],
      },
      { h2: 'Khi RXN không thu gì', id: 'none' },
      { p: 'Lệnh Post only bạn tự đặt, TWAP, trailing stop, mọi lần nạp, và đường thoát bị từ chối vì phí.' },
      {
        more: 'Cả năm trường hợp',
        body: [
          {
            ul: [
              'Lệnh Post only bạn tự đặt, TWAP và trailing stop.',
              'Mọi lần nạp vào tài khoản Hyperliquid của bạn, và lệnh rút chính thức về Arbitrum.',
              'Bán cổ phần AGG.',
              'Đường thoát bị từ chối vì phí — lệnh đóng, TP/SL, Guard hoặc Panic — được gửi lại không kèm phí.',
              'Khi tài khoản builder của RXN giữ ít hơn mức {builderMin} theo quy định của Hyperliquid, lệnh được gửi không kèm phí RXN.',
            ],
          },
        ],
      },
      { h2: 'Địa chỉ builder của RXN', id: 'builder' },
      { p: 'Mọi khoản phí RXN trên lệnh Hyperliquid về địa chỉ này. Bạn duyệt mức trần một lần, {builderCeiling}; RXN thu thấp hơn.' },
      {
        more: 'Nơi ai cũng kiểm tra được',
        body: [
          { code: '{builderAddress}' },
          { p: 'Phí RXN cho bridge và swap là phí ứng dụng của Relay, còn cho lệnh mua AGG là phí ứng dụng của AGG: mỗi khoản đều hiển thị trong báo giá trước khi bạn ký. Bất kỳ ai cũng có thể xem mọi lần khớp và mọi khoản phí trên explorer của Hyperliquid, trong các tệp builder công khai của sàn, và trên DefiLlama.' },
          { p: '[Mở trên explorer của Hyperliquid](https://app.hyperliquid.xyz/explorer/address/0x4480dcf81d177a4295b4ff32393ebeda35bb02e2).' },
        ],
      },
      { h2: 'Ai nhận một phần phí', id: 'builder-share' },
      { p: 'Hyperliquid có thể chuyển một phần phí của RXN trên một lệnh cho người đã mang giao dịch đến. Bạn trả cùng một mức phí.' },
      {
        more: 'Ai, và bao nhiêu',
        body: [{ p: 'Tác giả bạn theo dõi, người tạo agent đã đặt lệnh, hoặc đối tác đã giới thiệu bạn: tối đa năm địa chỉ mỗi lệnh, mỗi địa chỉ là một người dùng Hyperliquid.' }, { p: 'Hyperliquid tự gửi từng phần từ phí của lần khớp lệnh. RXN đặt mức tối đa cho tổng các phần, luôn thấp hơn toàn bộ phí, nên RXN luôn giữ lại một phần.' }, { p: 'Nếu các phần đặt cho một lệnh cộng lại vượt mức đó, lệnh mở vị thế sẽ không được gửi và phiếu lệnh nói lý do.' },
        {
          ul: [
            'Lệnh đóng, TP và SL, mọi lệnh chỉ giảm vị thế và lệnh bán coin spot hay cổ phần dự đoán bạn đang giữ vẫn được gửi, không kèm các phần.',
            'Khi một thao tác vừa đóng vừa mở, như một bước của grid, các lệnh đóng được gửi riêng còn các lệnh mở bị giữ lại, và grid nói lý do. Autopilot và «Theo dõi» chỉ báo lệnh không được đặt, không nhắc đến các phần.',
          ],
        }],
      },
      { h2: 'Theo dõi tài khoản builder', id: 'builder-watch' },
      { p: 'Hyperliquid chỉ trả phí RXN khi tài khoản builder còn giữ {builderMin}. RXN theo dõi tài khoản này và báo sớm cho chủ sở hữu.' },
      { note: 'Tính năng theo dõi đã làm xong nhưng chưa bật.', tone: 'off', when: '!builderWatch' },
      {
        more: 'Theo dõi kiểm tra gì và khi nào',
        body: [
          {
            ul: [
              'Giá trị tài khoản trên Hyperliquid, vài phút một lần: dưới {watchWarn} chủ sở hữu nhận cảnh báo, dưới {watchAlarm} nhận báo động; cùng một tin chỉ lặp lại nhiều nhất mỗi {watchRepeat} giờ. Tài khoản rời khỏi chế độ tiêu chuẩn cũng là báo động, dù số dư bao nhiêu: Hyperliquid chỉ trả phí builder ở chế độ tiêu chuẩn.',
              'Số liệu của DefiLlama, mỗi ngày: hai ngày liền DefiLlama không ghi nhận gì trong khi Hyperliquid vẫn trả cho RXN nghĩa là trang niêm yết đã im lặng, và chủ sở hữu được báo.',
              'Thứ hạng của RXN giữa các builder Hyperliquid trên DefiLlama, mỗi sáng thứ Hai (UTC): theo 1 ngày, 7 và 30 ngày, bên cạnh doanh thu ở các hạng {watchRungs}.',
            ],
          },
          { p: 'Nó chỉ đọc dữ liệu công khai của Hyperliquid và DefiLlama, và chỉ nhắn vào Telegram của chủ sở hữu. Nó không chuyển tiền: nạp thêm vào tài khoản là việc của chủ sở hữu.' },
        ],
      },
    ],
  },

  security: {
    title: 'Bảo mật & rủi ro',
    description: 'RXN làm được và không làm được gì với tài khoản của bạn — khóa giao dịch được nhưng không rút được tiền — và rủi ro của đòn bẩy, thanh lý bằng lời dễ hiểu.',
    lead: 'RXN làm được gì với tài khoản của bạn, không bao giờ làm được gì, và rủi ro — hãy đọc trước lệnh đầu tiên.',
    blocks: [
      {
        steps: [
          { title: 'Ví của bạn duyệt một khóa', text: 'Một lần, bằng **Bật giao dịch**. Chỉ ví của bạn mới di chuyển được tiền.' },
          { title: 'Khóa giao dịch thay bạn', text: 'Khóa đặt, sửa và hủy lệnh, trong {keyDays} ngày.' },
          { title: 'Tắt bất cứ lúc nào', text: '**Tắt giao dịch** thay khóa trên Hyperliquid ngay lập tức.' },
        ],
      },
      { scheme: 'key', labels: ['Khóa RXN có thể', 'Giao dịch: đặt, sửa, hủy lệnh', 'Khóa không bao giờ có thể', 'Rút hoặc chuyển tiền của bạn'], caption: 'Chính Hyperliquid từ chối mọi lệnh rút hay chuyển tiền mà khóa ký.' },
      { h2: 'Khóa RXN', id: 'key' },
      { p: 'Một **khóa agent** tên “RXN”, được tạo và niêm phong trong trình duyệt của bạn. Khóa không bao giờ rời khỏi thiết bị.' },
      {
        more: 'Hiệu lực bao lâu, được lưu ở đâu',
        body: [
          { p: 'Khi bạn bấm **Bật giao dịch**, ví của bạn ký duyệt khóa trên Hyperliquid. Hyperliquid cho phép khóa này đặt, sửa và hủy lệnh và đặt đòn bẩy — và từ chối mọi lệnh rút hay chuyển tiền mà khóa ký. Ví của bạn vẫn là thứ duy nhất có thể di chuyển tiền.' },
          {
            ul: [
              'Khóa có hiệu lực {keyDays} ngày (mặc định {keyDefault} nếu bạn không chọn khác). Trong ngày cuối, một dòng nhỏ dưới khung đặt lệnh cho biết khi nào khóa hết hạn và đề nghị **Gia hạn**: một chữ ký, không có cửa sổ che công việc của bạn. RXN không ký gì trong 2 phút cuối.',
              'Khóa được tạo trong trình duyệt của bạn và niêm phong tại đó bằng một khóa mà trình duyệt không cho xuất ra; máy chủ của RXN không bao giờ thấy nó.',
              '**Tắt giao dịch** trong menu tài khoản thay khóa trên Hyperliquid ngay lập tức.',
              'Trong ứng dụng Windows, khóa niêm phong được giữ trong Windows Credential Manager, còn khóa dùng để mở nó nằm trong bộ nhớ riêng của ứng dụng: thiếu một trong hai thì không mở được gì.',
            ],
          },
        ],
      },
      { h2: 'RXN làm được và không làm được gì', id: 'can' },
      { p: 'Lệnh rút, nạp và bridge luôn do chính ví của bạn ký, mọi lần.' },
      {
        more: 'Làm được và không bao giờ làm được, từng dòng',
        body: [
          {
            table: {
              head: ['RXN có thể', 'RXN không bao giờ có thể'],
              rows: [
                ['Đặt, sửa và hủy lệnh theo yêu cầu của bạn', 'Rút hoặc chuyển tiền của bạn'],
                ['Giữ Guard đứng trước mức thanh lý', 'Giữ tiền của bạn hoặc khóa ví của bạn'],
                ['Hiển thị tài khoản của bạn, đọc từ Hyperliquid', 'Đặt lệnh mới sau khi bạn tắt khóa hoặc khóa hết hạn'],
                ['Thu phí trên lệnh Hyperliquid đến mức trần bạn đã duyệt', 'Thu cao hơn mức trần đó trên một lệnh Hyperliquid'],
              ],
            },
          },
          { p: 'RXN kiểm tra từng bước của bridge trước khi ví của bạn thấy nó. [RXN kiểm tra gì](/docs/account#bridge).' },
        ],
      },
      { h2: 'Nếu RXN ngừng hoạt động', id: 'down' },
      { p: 'Vị thế, lệnh và lệnh dừng Guard của bạn nằm trên Hyperliquid: xem và đóng chúng tại app.hyperliquid.xyz.' },
      {
        more: 'Cái gì dừng, cái gì còn lại',
        body: [{ p: 'Nếu rxn.gg ngừng phản hồi, vị thế, lệnh, TWAP và lệnh dừng Guard của bạn vẫn ở nguyên chỗ; mở app.hyperliquid.xyz bằng cùng ví. Lệnh dừng Guard giữ nguyên vị trí, nhưng không còn dời theo ký quỹ của bạn cho đến khi RXN hoạt động trở lại.' }],
      },
      { h2: 'Bot và agent', id: 'automation' },
      { p: 'Bot hay agent chỉ giao dịch trong ủy quyền bạn ký, bằng một khóa không bao giờ rút được tiền.' },
      {
        more: 'Điều gì bảo vệ bạn',
        body: [{ p: 'Ủy quyền giới hạn mức lỗ, nơi giao dịch, đòn bẩy và thời hạn, và bộ máy của RXN từ chối mọi lệnh nằm ngoài đó. Đường thoát không bao giờ bị chặn, và tắt khóa sẽ dừng bot hay agent ngay lập tức. [Ủy quyền](/docs/automation#mandate).' }],
      },
      { h2: 'Các rủi ro', id: 'risks' },
      { p: 'Đòn bẩy, thanh lý, giá nhảy lúc mở cửa, tin tức, trượt giá và funding đều có thể khiến bạn mất tiền.' },
      { note: 'Chỉ giao dịch số tiền bạn chấp nhận mất. Kết quả quá khứ — của bạn hay của agent — không phải lời hứa.', tone: 'warn' },
      {
        more: 'Từng rủi ro bằng lời dễ hiểu',
        body: [
          {
            table: {
              head: ['Rủi ro', 'Ý nghĩa'],
              rows: [
                ['Đòn bẩy', 'Ở {exLeverage}, giá đi ngược bạn {exMove} là mất toàn bộ ký quỹ. Trên {consentAbove}, khung đặt lệnh yêu cầu bạn xác nhận là đã hiểu.'],
                ['Thanh lý', 'Nếu ký quỹ giảm xuống mức duy trì, Hyperliquid đóng vị thế và ký quỹ bị mất. Với Cross margin, khoản lỗ có thể dùng đến toàn bộ tài khoản.'],
                ['Khoảng trống giá', 'Cổ phiếu vẫn giao dịch trên Hyperliquid khi sàn gốc đóng cửa; lúc mở cửa, hoặc khi thị trường biến động nhanh, giá có thể nhảy qua lệnh dừng hoặc Guard.'],
                ['Sự kiện', 'Báo cáo lợi nhuận, lạm phát và quyết định của Fed làm giá biến động trong vài giây. Lịch cảnh báo bạn; lịch không dự báo.'],
                ['Trượt giá', 'Lệnh thị trường khớp theo các mức giá trong sổ lệnh; khi sổ lệnh mỏng, giá trung bình có thể tệ hơn giá trên màn hình.'],
                ['Funding', 'Giữ vị thế sẽ trả hoặc nhận funding mỗi giờ; khi ngược chiều bạn, khoản này cộng dồn.'],
                ['Sàn HIP-3', 'Thị trường do các đội khác triển khai có nguồn giá, tài sản thế chấp và quy tắc riêng; sàn có thể tạm dừng hoặc thay đổi thị trường.'],
                ['Nền tảng', 'Tiền của bạn nằm trên Hyperliquid; nạp và bridge đi qua Relay, Arbitrum và các chain khác; dự đoán đi qua AGG và các nền tảng của nó. Sự cố ở đó là rủi ro RXN không thể loại bỏ.'],
              ],
            },
          },
          { p: 'Bản công bố rủi ro đầy đủ có tại [rxn.gg/risk](/risk); điều khoản, chính sách quyền riêng tư và mọi trang pháp lý khác có tại [rxn.gg/legal](/legal).' },
        ],
      },
      { h2: 'Không phải lời khuyên', id: 'advice' },
      { p: 'RXN là phần mềm. Không gì trên rxn.gg là lời khuyên tài chính hay lời hứa lợi nhuận: bạn tự quyết mọi giao dịch.' },
      {
        more: 'Áp dụng cho những gì, và lệnh trừng phạt',
        body: [{ p: 'Tài liệu, lời khuyên về đòn bẩy của lịch, xác suất trong Dự đoán, hồ sơ của agent, bài blog — không thứ nào là lời khuyên. RXN đối chiếu địa chỉ với danh sách trừng phạt OFAC trước khi giao dịch cho địa chỉ đó; bạn có trách nhiệm tuân thủ quy định nơi bạn sống.' }],
      },
    ],
  },

  partners: {
    title: 'Dành cho đối tác',
    description: 'RXN kiếm tiền thế nào — phí builder trên Hyperliquid, thuật toán, dự đoán và bridge — phần chia cho đối tác, và cách kết nối bằng link và widget.',
    lead: 'RXN kiếm tiền thế nào, chia sẻ gì, cái gì đang chạy và đối tác kết nối ra sao — bằng con số bạn kiểm tra được.',
    blocks: [
      {
        steps: [
          { title: 'Xem RXN kiếm tiền thế nào', text: 'Phí trên những gì người dùng làm qua RXN, không bao giờ trên tài sản họ giữ.' },
          { title: 'Tự kiểm tra', text: 'Mọi lần khớp và khoản phí đều công khai trên Hyperliquid và DefiLlama.' },
          { title: 'Tích hợp', text: 'Link, giới thiệu và agent: ba cách mang trader đến.' },
        ],
      },
      {
        flow: [
          { title: 'Một giao dịch trên RXN', text: 'Một lệnh trên Hyperliquid, phí hiện trước khi ký.' },
          { title: 'Phí builder của RXN', text: '{feeStd} về địa chỉ công khai của RXN, trên chain.' },
          { title: 'Phần chia ra', text: '{partnerShare} cho người giới thiệu, {creatorShare} cho người tạo agent, dù lãi hay lỗ.' },
        ],
        caption: 'RXN không thu gì khi nạp và không bao giờ giao dịch ngược lại người dùng của mình.',
      },
      { h2: 'RXN kiếm tiền thế nào', id: 'model' },
      { p: 'Phí builder trên lệnh Hyperliquid, cộng phí ứng dụng trên bridge, swap và lệnh mua AGG, đều hiện trước khi ký.' },
      {
        more: 'Mọi nguồn thu và mức phí',
        body: [
          { p: 'RXN thu phí trên những gì người dùng làm qua RXN, và không thu gì trên những gì họ nắm giữ. Mọi khoản phí được đặt trong mã nguồn hoặc trong bản triển khai; phí trên lệnh Hyperliquid về địa chỉ builder công khai của RXN, phí bridge và swap là phí ứng dụng của Relay, phí AGG là phí ứng dụng của AGG.' },
          {
            table: {
              head: ['Nguồn', 'Mức phí', 'Cách trả'],
              rows: [
                ['Lệnh hợp đồng vĩnh cửu và HIP-3', '{feeStd}; {feeGrowth} trên thị trường ở chế độ tăng trưởng; 0 với Post only bạn tự đặt', 'Phí builder của Hyperliquid, về địa chỉ builder của RXN'],
                ['Thuật toán (Chase, Scale)', '{feeAlgo} khi lệnh Post only khớp', 'Phí builder'],
                ['Dự đoán HIP-4', '{hip4BuyFee} cho lệnh mua và {hip4SaleFee} cho lệnh bán có thể lấy thanh khoản', 'Phí builder'],
                ['Dự đoán AGG', '{aggFee} khi mua', 'Phí ứng dụng của AGG'],
                ['Bridge và swap', '{bridgeBridge} bridge, {bridgeSwap} swap; nạp 0', 'Phí ứng dụng của Relay'],
              ],
            },
          },
          { p: 'Phần chia ra: **{partnerShare}** phí RXN cho người giới thiệu của mỗi trader trong {partnerMonths} tháng (tối đa {ambassadorMax} cho đại sứ, theo thỏa thuận với chủ sở hữu RXN), và **{creatorShare}** phí RXN từ các lượt chạy của agent cho người tạo agent, dù lãi hay lỗ, cả hai trả hằng tuần bằng USDC. RXN không thu gì khi nạp và không giao dịch ngược lại người dùng của mình.' },
          { p: 'Phần của người giới thiệu chỉ tính trader mới — ví đã giao dịch trên RXN trước khi tham gia không mang lại gì — và chỉ tính phí có trong tệp hằng ngày của Hyperliquid về phí RXN, tệp này chốt vào khoảng 12:10 UTC.' },
        ],
      },
      { h2: 'Những gì đang chạy', id: 'products' },
      { p: 'Mọi tính năng kèm trạng thái — đang chạy, truy cập sớm, trong Demo, đang xây dựng hoặc dự kiến — có trên [bản đồ sản phẩm](/docs/map).' },
      { note: 'Viết cho rxn.gg tính đến {docsDate}; mỗi chương đọc các công tắc của trang mà nó được dựng vào.', tone: 'info' },
      { h2: 'Kênh', id: 'channels' },
      { p: 'X, blog dữ liệu, tìm kiếm bằng {languages} ngôn ngữ, người giới thiệu và người tạo agent, thẻ kết quả được chia sẻ.' },
      {
        more: 'Từng kênh',
        body: [
          {
            ul: [
              '**X** — @rxn_gg: RXN đang xây gì, đã có gì và sắp có gì, mỗi bài đều được viết và đăng bằng tay.',
              '**Telegram** — kênh [@rxn_gg](https://t.me/rxn_gg) cho tin tức; nhóm chat [@rxn_gg_chat](https://t.me/rxn_gg_chat) để hỏi đáp và trò chuyện.',
              '**Blog** — [rxn.gg/news](/news): bài viết dữ liệu, mã nguồn kiểm tra từng con số và một người duyệt từng bài.',
              '**Tìm kiếm** — mọi thị trường và chương đều có trang riêng, dữ liệu có cấu trúc và sitemap, bằng {languages} ngôn ngữ.',
              '**Người giới thiệu và người tạo agent** — được trả bằng USDC cho khối lượng giao dịch họ mang lại.',
              '**Thẻ kết quả được chia sẻ**, ứng dụng web và, khi từng thứ phát hành, bot Telegram và widget cho đối tác.',
            ],
          },
        ],
      },
      { h2: 'Giveaway trên X', id: 'giveaway' },
      { p: 'Mỗi tháng một lần tại `rxn.gg/giveaway`: theo dõi @RXN_GG trên X, đăng lại bài giveaway và nhắc đến @RXN_GG. Mỗi ngày một lượt, tham gia miễn phí, không cần giao dịch.' },
      { note: 'Giveaway chưa mở trên trang này.', tone: 'off', when: '!giveaway' },
      {
        more: 'Cách hoạt động',
        body: [
          {
            ul: [
              '**Lượt tham gia** — RXN không đọc tự động bất cứ thứ gì từ X và không cho điểm hay XP cho bất kỳ việc gì làm trên X. Tên tài khoản được chép tay từ lượt đăng lại và trả lời của bài. Mỗi tài khoản có một lượt mỗi ngày; tham gia lại vào ngày khác là thêm một lượt.',
              '**Số bí mật** — trước khi giveaway mở, RXN tạo một số bí mật (seed) và công bố hash SHA-256 của nó trên trang, cùng với beacon mà lần rút thăm sẽ đọc: một vòng drand (League of Entropy) ra sau khi danh sách được khóa.',
              '**Khóa danh sách** — 12 giờ sau ngày cuối, danh sách lượt tham gia được khóa: từ đó không lượt nào vào hay ra nữa, và cả danh sách được công bố cùng hash. 12 giờ sau đó drand công bố vòng đã nêu, một số ngẫu nhiên mà trước đó không ai, kể cả RXN, biết được.',
              '**Rút thăm** — SHA-256 của “seed:beacon:listHash:k” chọn vị trí k trong các lượt của những tài khoản chưa được rút trước đó. Số bí mật được mở khi rút thăm; công thức và một đoạn kiểm tra ngắn bằng Python có trên trang: ai có danh sách cũng ra cùng một người thắng.',
              '**Biên bản** — mỗi bước (mở, lượt tham gia của một ngày, một lần dán bị rút lại, một tài khoản bị loại kèm lý do, khóa danh sách, rút thăm) là một ghi chú trên trang, và mỗi ghi chú mang hash của ghi chú trước.',
              '**Người thắng** — được @RXN_GG công bố và được hỏi địa chỉ ví trong một trả lời trên X. RXN không bao giờ hỏi cụm từ khôi phục, khóa hay một khoản thanh toán.',
              '**Bị loại sau khi rút thăm** — Sau khi rút thăm, người thắng chỉ bị loại vì những gì ai cũng kiểm tra được trên X: không phản hồi trong 7 ngày, từ chối giải, hoặc tự nói rằng mình sống ở nơi giveaway không áp dụng; vị trí chuyển cho người được rút tiếp theo. Với hai lý do sau, bài đăng mà người thắng viết sau khi giveaway mở được dẫn link trên trang, ngay cạnh vị trí đã chuyển.',
            ],
          },
          { p: 'Không mở ở nơi RXN không được cung cấp ([Khu vực pháp lý bị hạn chế](/restricted)). Từ 18 tuổi, mỗi người một tài khoản; đội ngũ RXN không được thắng. Giải thưởng được ghi trên trang khi đã định. X không tài trợ, xác nhận hay quản lý chương trình này.' },
        ],
      },
      { h2: 'Chương trình nhà sáng tạo', id: 'creators' },
      { p: 'Tại `rxn.gg/creators`: nhà sáng tạo được trả cho mỗi trader tham gia qua link của họ và giao dịch trong 2 ngày khác nhau, không bao giờ cho một bài đăng.' },
      { note: 'Chương trình nhà sáng tạo chưa mở trên trang này.', tone: 'off', when: '!creatorProgram' },
      {
        more: 'Cách hoạt động',
        when: 'creatorProgram',
        body: [
          {
            ul: [
              '**Đăng ký** — trong trang quản lý đối tác tại `rxn.gg/referrals`, bằng ví của liên kết đối tác: kênh chính, quốc gia bạn sống và cách liên hệ, ký dưới dạng tin nhắn (không giao dịch). RXN trả lời ngay tại đó.',
              '**Được tính khi** — một trader tham gia qua link của bạn sau khi bạn được nhận và giao dịch qua RXN trong 2 ngày UTC khác nhau. Giao dịch của chính bạn không bao giờ được tính, cũng như lượt tham gia bị quy định của chương trình đối tác hủy.',
              '**Bạn nhận được gì** — một khoản cố định bằng USDC cho mỗi trader được tính, ghi trong thỏa thuận và trả thủ công mỗi tháng một lần, ngoài phần chia đối tác mà mọi liên kết đối tác đều có. Không bao giờ cho bài đăng, lượt xem hay lượt thích.',
              '**Quy định** — trên X, bài đăng có link của bạn gắn nhãn Paid Partnership của X, và trên X chương trình không mở cho nhà sáng tạo ở Liên minh châu Âu hoặc Úc. TikTok và YouTube Shorts: chỉ video của chính bạn. Không hứa lợi nhuận.',
            ],
          },
        ],
      },
      { h2: 'Rủi ro đối với mô hình', id: 'model-risks' },
      { p: 'Thu nhập của RXN dựa trên quy tắc RXN không tự đặt, và khối lượng biến động theo thị trường. RXN không công bố dự báo.' },
      {
        more: 'Những quy tắc nào',
        body: [{ p: 'Phí builder của Hyperliquid và quy tắc {builderMin} của sàn, phí ứng dụng của Relay và AGG, và những thị trường mà các sàn HIP-3 chọn niêm yết. Quy định về hợp đồng vĩnh cửu và thị trường dự đoán khác nhau giữa các quốc gia và có thể thay đổi.' }],
      },
      { h2: 'Những con số bạn có thể kiểm tra', id: 'numbers' },
      { p: 'Mọi lần khớp và khoản phí qua địa chỉ builder của RXN, trong các tệp công khai của Hyperliquid và trên DefiLlama.' },
      {
        more: 'Còn gì công khai nữa',
        body: [
          { code: '{builderAddress}' },
          { p: 'RXN không công bố số lượng người dùng hay dự báo ở đây. Bất kỳ ai cũng kiểm chứng được mọi lần khớp và khoản phí trong các tệp builder công khai và explorer của Hyperliquid, và trên trình lập chỉ mục Hyperliquid của DefiLlama; điểm và bảng xếp hạng tại rxn.gg; hồ sơ của từng agent từ lệnh khớp.', when: 'season' },
          { p: 'RXN không công bố số lượng người dùng hay dự báo ở đây. Bất kỳ ai cũng kiểm chứng được mọi lần khớp và khoản phí trong các tệp builder công khai và explorer của Hyperliquid, và trên trình lập chỉ mục Hyperliquid của DefiLlama, cùng hồ sơ của từng agent từ lệnh khớp.', when: '!season' },
        ],
      },
      { h2: 'Tích hợp', id: 'integrate' },
      { p: 'Link mở một thị trường hoặc điền sẵn khung đặt lệnh, link đối tác để ghi nhận giới thiệu, và MCP cho agent.' },
      {
        more: 'Link, ghi nguồn và agent',
        body: [
          {
            ul: [
              '**Link** — `rxn.gg/trade?market=BTC` mở một thị trường; `rxn.gg/trade?market=xyz:TSLA` mở một thị trường HIP-3. Link cho bot như `?market=BTC&side=long&margin=50&lev=5` điền sẵn khung đặt lệnh và không đặt lệnh nào. [Link](/docs/developers#links).',
              '**Ghi nguồn** — `?ref=<word>` đánh dấu lượt truy cập đến từ đâu (một nơi, không bao giờ là một người); chỉ link đối tác `rxn.gg/r/<word>` mới được ghi nhận giới thiệu, vì vậy hãy dẫn trader tới đó trước.',
              '**Agent** — máy chủ MCP của RXN, đang ở giai đoạn truy cập sớm (gói cài đặt chưa được phát hành; muốn thử sớm, hãy nhắn qua trang [Hỗ trợ](/support)): {mcpTools} công cụ đọc, và giao dịch qua ủy quyền do bạn ký. [Máy chủ MCP](/docs/developers#mcp).',
              '**Người tạo agent** — đăng một agent và nhận {creatorShare} phí RXN từ các lượt chạy của nó, dù lãi hay lỗ. [Xây dựng agent](/docs/build).',
            ],
          },
        ],
      },
      { h2: 'Widget', id: 'widgets' },
      { p: 'Một thị trường trực tiếp, bộ lọc hay nút giao dịch trên trang của bạn, mỗi thứ dẫn về RXN kèm mã đối tác của bạn.' },
      { note: 'Widget chưa được bật trên rxn.gg: công cụ tạo sẽ xuất hiện trong trang quản lý khi được bật.', tone: 'off', when: '!embed' },
      {
        more: 'Các widget, mã của bạn và những gì chúng hiển thị',
        body: [
          {
            ul: [
              '**Năm widget** — nút “Giao dịch trên RXN”, thẻ thị trường với giá, funding, OI và khối lượng, bộ lọc mini theo nhóm, sự kiện HIP-3 trong tuần và Chỉ số cuối tuần RXN; giao diện tối, sáng hoặc theo thiết bị người xem, bằng {languages} ngôn ngữ.',
              '**Mã của bạn** — tạo chúng trong trang quản lý tại [rxn.gg/referrals](/referrals): mọi lượt nhấn đi qua liên kết đối tác của bạn, và lượt truy cập từ widget hiển thị là “Widget” trong nguồn.',
              '**Một dòng** — sao chép khung (`<iframe>`) cho trang web, một liên kết thường, hoặc huy hiệu HTML hay Markdown cho nơi không cho phép khung.',
              '**Chỉ đọc** — widget hiển thị dữ liệu công khai của Hyperliquid kèm thời điểm đọc; nó không chạy script và không giữ ví hay khóa. Mỗi nút mở RXN trong tab mới, nơi bạn xem lại lệnh và tự ký.',
            ],
          },
          { p: '**Đấu trường** — widget thứ sáu: các agent dẫn đầu đấu trường mùa này và đường tới toàn bộ bảng xếp hạng.', when: 'arena' },
          { p: '**Sự kiện dự đoán** — xác suất của sự kiện, tuần gần nhất dưới dạng một đường nhỏ và nút “Giao dịch trên RXN” kèm mã của bạn; sao chép dòng mã ở trang sự kiện, mục “Nhúng”.', when: 'predictEmbed' },
          { p: '**Sự kiện dự đoán** — xác suất của sự kiện, tuần gần nhất dưới dạng một đường nhỏ và nút “Giao dịch trên RXN” kèm mã của bạn; sao chép dòng mã ở trang sự kiện, mục “Nhúng”. Chưa bật trên rxn.gg.', when: '!predictEmbed' },
        ],
      },
      { h2: 'Trang cho từng sàn', id: 'dex-pages' },
      { p: 'Một trang cho mỗi sàn HIP-3: thị trường, khối lượng, hợp đồng mở, chế độ tăng trưởng, oracle, giờ giao dịch và niêm yết mới nhất.' },
      { note: 'Trang các sàn chưa được bật trên rxn.gg.', tone: 'off', when: '!dex' },
      {
        more: 'Mỗi trang hiển thị gì',
        body: [
          {
            ul: [
              '**Địa chỉ** — `rxn.gg/dex/<name>`, tên ngắn của sàn như Hyperliquid ghi (`rxn.gg/dex/xyz`). Sàn không có thị trường nào đang giao dịch thì không có trang.',
              '**Thị trường** — mười thị trường sôi động nhất trước, phần còn lại chỉ một chạm trong mục Tất cả; mỗi thị trường có giá, biến động 24 giờ, khối lượng, funding và hợp đồng mở, dấu ở nơi phí khác với đa số thị trường của sàn (chế độ tăng trưởng hoặc phí tiêu chuẩn) và nút Giao dịch riêng vào terminal.',
              '**Niêm yết mới nhất** — bốn thị trường mới nhất của sàn theo cách đánh số của chính sàn, kèm ngày của cây nến ngày đầu tiên trên Hyperliquid; thị trường bắt đầu giao dịch trong 30 ngày qua được đánh dấu Mới.',
              '**Giờ giao dịch** — sổ lệnh Hyperliquid chạy 24/7; với thị trường theo cổ phiếu Mỹ, sàn chứng khoán đó lúc này có mở cửa không.',
              '**Về sàn** — bên triển khai, bên cập nhật oracle và bên nhận phí, theo danh sách sàn của Hyperliquid. Nếu sàn không đặt bên cập nhật riêng, Hyperliquid coi bên triển khai là bên cập nhật.',
              '**Cho đội ngũ của sàn** — widget có sẵn cho các thị trường và liên kết đối tác, chỉ những thứ đã hoạt động trên rxn.gg. Mọi chiến dịch chung với một sàn được thỏa thuận riêng.',
            ],
          },
        ],
      },
      { h2: 'Liên hệ', id: 'contact' },
      { p: 'Nhắn cho RXN qua trang [Hỗ trợ](/support), nơi có mọi tài khoản chính thức. Hợp tác chỉ do chủ sở hữu RXN thỏa thuận.' },
    ],
  },

  faq: {
    title: 'FAQ & thuật ngữ',
    description: 'Câu trả lời ngắn về RXN — lưu ký, khóa, phí, cuối tuần, Guard, dự đoán, agent, bot, điểm — và mọi thuật ngữ hợp đồng vĩnh cửu bằng lời dễ hiểu.',
    lead: 'Câu trả lời ngắn cho câu hỏi thường gặp, những gì RXN chưa có, và thuật ngữ hợp đồng vĩnh cửu dễ hiểu.',
    blocks: [
      { h2: 'Câu hỏi', id: 'questions' },
      {
        faq: [
          { q: 'RXN có giữ tiền của tôi không?', a: ['Không. Tiền của bạn nằm trong tài khoản Hyperliquid của chính bạn, gắn với ví của bạn. RXN không bao giờ nhận và không thể di chuyển số tiền đó. [Tiền của bạn ở đâu](/docs#money).'] },
          { q: 'Khóa RXN có rút được tiền của tôi không?', a: ['Không. Hyperliquid từ chối mọi lệnh rút hay chuyển tiền mà khóa ký. Khóa chỉ đặt, sửa và hủy lệnh và đặt đòn bẩy, trong {keyDays} ngày, và bạn có thể tắt bất cứ lúc nào.'] },
          { q: 'Tôi có cần ví để xem không?', a: ['Không. Mọi thị trường, biểu đồ và sổ lệnh đều cập nhật trực tiếp mà không cần ví, và Demo giao dịch {practiceBalance} tiền demo trên giá thật.'] },
          { q: 'Một giao dịch tốn bao nhiêu?', a: ['RXN: {feeStd} cho lệnh có thể lấy thanh khoản, 0 cho lệnh Post only bạn tự đặt. Hyperliquid: taker {hlTaker}, maker {hlMaker} ở bậc đầu tiên. Trên {exSize}, một lệnh thị trường tốn khoảng {exTakerTotal}. [Phí](/docs/fees).'] },
          { q: 'Tôi có giao dịch cổ phiếu vào Chủ nhật được không?', a: ['Được. Thị trường HIP-3 cho cổ phiếu và chỉ số Mỹ giao dịch 24/7 trên Hyperliquid, kể cả khi sàn New York đóng cửa. Lúc mở cửa, giá có thể nhảy qua lệnh dừng. [Giờ giao dịch và cuối tuần](/docs/trading#hours).'] },
          { q: 'Guard là gì?', a: ['Lệnh dừng tự động RXN đặt trên Hyperliquid cho toàn bộ vị thế, ở {guardWay} quãng đường tới giá thanh lý. Guard bật sẵn và đóng vị thế trước khi bị thanh lý. Khi thị trường biến động nhanh, giá vẫn có thể nhảy qua Guard. [Guard](/docs/trading#guard).'] },
          { q: 'Tôi dùng được đòn bẩy bao nhiêu?', a: ['Tối đa bằng mức Hyperliquid đặt cho từng thị trường. Trên {consentAbove}, khung đặt lệnh yêu cầu một lần xác nhận.'] },
          { q: 'Nạp và rút thế nào?', a: ['Nạp từ mọi chain qua Relay hoặc từ Arbitrum theo cách chính thức; RXN không thu phí nạp. Rút về mọi chain qua Relay, hoặc về Arbitrum với phí {hlWithdrawFee} của Hyperliquid. [Tài khoản & tiền](/docs/account).'] },
          { q: 'Chuyện gì xảy ra nếu rxn.gg ngừng hoạt động?', a: ['Vị thế và lệnh của bạn vẫn nằm trên Hyperliquid; quản lý chúng tại app.hyperliquid.xyz bằng cùng ví.'] },
          { q: 'Dự đoán trả thưởng thế nào?', a: ['Một cổ phần trả $1 nếu phía đó thắng và không trả gì nếu thua; bạn có thể bán trước khi kết thúc. [Dự đoán](/docs/predictions).'] },
          { q: 'AI agent có giao dịch thay tôi được không?', a: ['Được, trong ngân sách và ngày kết thúc bạn ký, với một khóa không rút được tiền. [Agent](/docs/agents).'] },
          { q: 'RXN có bot hay copy trading không?', a: ['Có: bot grid, DCA và Trend, Autopilot chạy chúng từ máy tính của bạn, và copy trading theo ủy quyền của chính bạn — tất cả đều chạy cả trong Demo. Cái nào giao dịch bằng tiền thật trên trang này thì [bản đồ sản phẩm](/docs/map) cho biết. [Theo một agent](/docs/agents#copy). [Tự động hóa & bot](/docs/automation).'] },
          { q: 'Điểm có giá trị bằng tiền không? Có token không?', a: ['Điểm không có giá trị quy đổi thành tiền, và quy tắc có thể thay đổi. RXN không hứa hẹn token và không hứa đổi điểm.'] },
          { q: 'RXN là môi giới hay sàn giao dịch?', a: ['Không phải cả hai. RXN là phần mềm đứng trước Hyperliquid, một sàn giao dịch chạy trên blockchain riêng. RXN không đứng phía đối diện giao dịch và không đặt giá.'] },
          { q: 'Điều khoản và bản công bố rủi ro ở đâu?', a: ['Tại [rxn.gg/legal](/legal): điều khoản, chính sách quyền riêng tư và các trang còn lại; bản công bố rủi ro đầy đủ có tại [rxn.gg/risk](/risk).'] },
          { q: 'Ví nào dùng được?', a: ['Các ví EVM trong trình duyệt — Rabby, MetaMask, Coinbase Wallet và các ví khác. Trên điện thoại, hãy mở rxn.gg trong trình duyệt của ứng dụng ví.'] },
        ],
      },
      { scheme: 'key', labels: ['Khóa RXN có thể', 'Giao dịch: đặt, sửa, hủy lệnh', 'Khóa không bao giờ có thể', 'Rút hoặc chuyển tiền của bạn'], caption: 'Chính Hyperliquid từ chối mọi lệnh rút hay chuyển tiền mà khóa ký.' },
      { h2: 'Chưa có', id: 'not-yet' },
      { p: 'Mọi thứ đang xây dựng hoặc dự kiến, kèm trạng thái, có trên [bản đồ sản phẩm](/docs/map). Không có token nào, và cũng không có lời hứa nào về token.' },
      { h2: 'Thuật ngữ', id: 'glossary' },
      { p: 'Mọi thuật ngữ hợp đồng vĩnh cửu bằng lời dễ hiểu, từ basis đến TWAP.' },
      {
        more: 'Mở bảng thuật ngữ',
        body: [
          {
            terms: [
              { term: 'Hợp đồng vĩnh cửu (perp)', def: 'Hợp đồng theo giá một tài sản, không có ngày đáo hạn: bạn mở long hoặc short với đòn bẩy, và funding giữ giá hợp đồng gần với giá tài sản.' },
              { term: 'Long / Short', def: 'Long lãi khi giá tăng; short lãi khi giá giảm.' },
              { term: 'Ký quỹ', def: 'Số tiền bạn bỏ ra cho một vị thế. Với vị thế Isolated, đó là số tiền bạn có thể mất.' },
              { term: 'Đòn bẩy', def: 'Khối lượng vị thế chia cho ký quỹ. Ở {exLeverage}, {exMargin} ký quỹ giữ một vị thế {exSize}.' },
              { term: 'Isolated / Cross', def: 'Isolated chỉ chịu rủi ro trên ký quỹ của chính vị thế; Cross dùng toàn bộ tài khoản.' },
              { term: 'Thanh lý', def: 'Hyperliquid đóng một vị thế có ký quỹ giảm xuống mức duy trì; ký quỹ bị mất.' },
              { term: 'Ký quỹ duy trì', def: 'Mức ký quỹ tối thiểu một vị thế phải giữ: một nửa ký quỹ ban đầu ở đòn bẩy tối đa của thị trường.' },
              { term: 'Giá đánh dấu', def: 'Giá Hyperliquid dùng để tính PnL và thanh lý, dựng từ nhiều nguồn để một giao dịch đơn lẻ không làm nó dịch chuyển.' },
              { term: 'Funding', def: 'Khoản thanh toán hằng giờ giữa phía long và phía short, giữ giá hợp đồng vĩnh cửu gần giá tài sản.' },
              { term: 'Hợp đồng mở (OI)', def: 'Tổng khối lượng các vị thế đang mở trên một thị trường.' },
              { term: 'Sổ lệnh', def: 'Mọi lệnh mua và bán đang nằm chờ ở từng mức giá.' },
              { term: 'Maker / Taker', def: 'Lệnh của maker nằm chờ trong sổ lệnh; lệnh của taker khớp ngay với lệnh đó. Taker thường trả phí cao hơn.' },
              { term: 'Post only', def: 'Lệnh limit chỉ nằm chờ và không bao giờ lấy thanh khoản. Lệnh do chính bạn đặt không trả gì cho RXN.' },
              { term: 'Trượt giá', def: 'Chênh lệch giữa giá bạn thấy và giá trung bình bạn nhận được.' },
              { term: 'TP / SL', def: 'Chốt lời và dừng lỗ: lệnh đóng vị thế ở mức lãi hoặc lỗ bạn đặt.' },
              { term: 'Guard', def: 'Lệnh dừng tự động của RXN trước khi bị thanh lý, ở {guardWay} quãng đường tới giá thanh lý.' },
              { term: 'Phí builder', def: 'Cách Hyperliquid cho phép một giao diện như RXN thu phí trên các lệnh nó gửi, đến mức trần bạn duyệt.' },
              { term: 'Khóa agent', def: 'Khóa mà ví duyệt trên Hyperliquid để giao dịch thay ví. Khóa không bao giờ rút được tiền.' },
              { term: 'HIP-3', def: 'Thị trường do các đội khác triển khai trên Hyperliquid — cổ phiếu, chỉ số, hàng hóa, ngoại hối.' },
              { term: 'Chế độ tăng trưởng', def: 'Thiết lập HIP-3 trong đó Hyperliquid giảm phí của mình trên một thị trường; RXN thu {feeGrowth} ở đó.' },
              { term: 'HIP-4', def: 'Thị trường kết quả (dự đoán) của Hyperliquid.' },
              { term: 'Sàn', def: 'Đội triển khai một thị trường HIP-3, hoặc nơi một dự đoán được thanh toán.' },
              { term: 'Tài khoản hợp nhất', def: 'Tài khoản Hyperliquid có một số dư spot cho mỗi token, với USDC là ký quỹ cho hợp đồng vĩnh cửu.' },
              { term: 'Relay', def: 'Dịch vụ cross-chain mà RXN dùng cho nạp, rút, bridge và swap.' },
              { term: 'AGG', def: 'Dịch vụ chuyển lệnh dự đoán tới Polymarket và các nền tảng khác; RXN hiển thị sự kiện của chúng trong một tab.' },
              { term: 'MCP', def: 'Model Context Protocol: cách một trợ lý AI như Claude dùng các công cụ của RXN.' },
              { term: 'Ủy quyền', def: 'Những gì bạn ký cho một agent hoặc bot: mức lỗ tối đa, các thị trường, đòn bẩy, ngày kết thúc.' },
              { term: 'Autopilot', def: 'RXN chạy các bot của bạn trong phạm vi ủy quyền: trước tiên trên máy tính của bạn, sau đó trên máy chủ.' },
              { term: 'Copy trading', def: 'Lặp lại giao dịch của một trader dẫn dắt trong tài khoản của chính bạn, theo giới hạn của chính bạn.' },
              { term: 'Basis', def: 'Chênh lệch giữa giá hợp đồng vĩnh cửu và giá spot của cùng tài sản.' },
              { term: 'TWAP', def: 'Giá trung bình theo thời gian: một lệnh được chia thành nhiều phần theo thời gian.' },
              { term: 'Demo', def: 'Giao dịch bằng tiền demo trên giá thật.' },
            ],
          },
        ],
      },
    ],
  },
};

export default docs;
