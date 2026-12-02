---
{
  "slug": "how-to-see-news-and-events-beside-the-chart",
  "locale": "vi",
  "of": "b9ab5a1a84f33dff",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:52:50Z"
  },
  "title": "Cách xem tin tức và sự kiện của một thị trường ngay cạnh biểu đồ trên RXN",
  "description": "Một dòng phía trên biểu đồ cho biết điều gì mới trên thị trường: báo cáo kết quả kinh doanh, số liệu lạm phát hay việc làm, niêm yết mới, funding bất thường. Bốn bước trên màn hình thật.",
  "lead": null,
  "imageAlt": "Terminal RXN nghiêng giữa bầu trời đêm, với dòng tin tức và sự kiện phía trên biểu đồ và danh sách tin đang mở.",
  "corrections": []
}
---
Trong bài học này, bạn xem điều gì mới trên một thị trường mà không rời biểu đồ: điều sắp đến, điều vừa xảy ra, và mỗi dữ kiện đến từ đâu. Tính năng này hoạt động ở chế độ Thật và Demo, có ví hay không có ví đều được.

```step wire-line
Mở một thị trường trong terminal và đọc dòng phía trên biểu đồ. | Terminal trên NVIDIA với dòng phía trên biểu đồ, đánh dấu (1).
```

```step wire-feed
Chạm vào dòng đó để mở bảng tin. | Bảng tin mở ra dưới dòng, với mục Sắp diễn ra, đánh dấu (2).
```

```step wire-scope
Chuyển bảng tin sang Tất cả vị thế của tôi để xem mọi thị trường bạn đang nắm giữ. | Bảng tin với Tất cả vị thế của tôi đã được chọn, đánh dấu (3).
```

```step wire-source
Chuyển sang Chi tiết và chạm vào một dữ kiện để xem nguồn của nó. | Bảng tin chi tiết với một dữ kiện đang mở đến nguồn của nó, đánh dấu (4).
```

```details Các dữ kiện đến từ đâu, và bao lâu một lần
- **Từ lịch**: kết quả kinh doanh của một công ty, lạm phát (CPI), việc làm và quyết định của Fed, các mốc EIA và OPEC+ của dầu mỏ, và các ngày nghỉ của thị trường chứng khoán. Crypto không có mục nào, giống như trên lịch.
- **Từ Hyperliquid**: một thị trường trong 7 ngày đầu tiên, funding vượt mức cao nhất hoặc xuống dưới mức thấp nhất của tuần đã chốt, và biến động quá 5% trong một ngày của một cổ phiếu hay một chỉ số khi có 1 triệu USD được giao dịch.
- **Từ RXN**: một bài viết của rxn.gg/news về thị trường đó, và một hồ sơ nộp lên SEC mà biên tập viên của RXN đã đọc.
- **Khi nào**: kết quả kinh doanh vào bảng tin trước 7 ngày, ngày nghỉ trước 3 ngày và các mốc khác trước 2 ngày; một thị trường mới, một hồ sơ nộp lên SEC hay một bài viết ở lại 7 ngày, phần còn lại từ 1 đến 3 ngày. Dòng ưu tiên hiện điều sắp đến hoặc đã xảy ra trong vòng một ngày, và trang đọc lại bảng tin mỗi 2 phút khi đang mở.
- **Tất cả vị thế của tôi**: tối đa 8 thị trường bạn đang nắm giữ, từ tài khoản Demo hoặc từ tài khoản của ví bạn.
- **Đơn giản hoặc Chi tiết**: các câu đơn giản, hoặc thời gian chính xác và loại của từng dữ kiện. Các dữ kiện vẫn như nhau.
- **Trên điện thoại**: dòng nằm giữa thị trường và biểu đồ, và bảng tin mở thành một tấm trượt đặt ngay trên Long và Short.
```

```wrong Điều gì có thể sai
Dòng ghi Tin tức và sự kiện kèm một con số | Trong một ngày không có gì sắp đến hay đã xảy ra với thị trường. Con số là số tin trong bảng tin: chạm vào dòng để xem Sắp diễn ra, Mới nhất và Tất cả vị thế của tôi.
Một vòng tròn đầy một nửa nằm cạnh dòng | Lần này một nguồn không phản hồi; những gì dòng hiển thị là đã đọc được. Nó tự thử lại.
Tin tức và sự kiện hiện kèm một vòng tô nửa và không có số | Không nguồn nào phản hồi. Hãy chờ một phút: biểu đồ và phiếu lệnh vẫn hoạt động như thường.
```

Mỗi dòng là một dữ kiện kèm thời gian và nguồn, không phải lời khuyên và không phải dự báo. Một báo cáo hay một đợt công bố số liệu có thể làm giá biến động nhanh, và hợp đồng vĩnh cửu có đòn bẩy có thể khiến bạn mất ký quỹ.

## Các con số đến từ đâu

[Tài liệu RXN: tin tức và sự kiện cạnh biểu đồ](https://rxn.gg/docs/markets#wire) và [lịch công bố kết quả kinh doanh của Nasdaq](https://www.nasdaq.com/market-activity/earnings). Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
