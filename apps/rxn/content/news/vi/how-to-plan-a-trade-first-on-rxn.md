---
{
  "slug": "how-to-plan-a-trade-first-on-rxn",
  "locale": "vi",
  "of": "220ce4d91d7d6b54",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Cách lên kế hoạch cho một lệnh trước khi mở trên RXN: quy tắc của bạn, xu hướng và stop",
  "description": "Đặt ngân sách tuần trong Quy tắc của tôi, đọc xu hướng dưới Long và Short, và để kế hoạch ba dòng tính khối lượng lệnh từ stop. Năm bước trên màn hình thật.",
  "lead": {
    "value": "5%",
    "label": "ngân sách tuần là rủi ro mặc định của một lệnh"
  },
  "imageAlt": "Phiếu lệnh của RXN nghiêng giữa bầu trời đêm, với Quy tắc của tôi và kế hoạch ba dòng bên cạnh sổ lệnh.",
  "corrections": []
}
---
Trong bài học này, bạn đặt giới hạn của mình một lần, đọc xem giá đã làm gì, và để một kế hoạch ba dòng tính khối lượng lệnh tiếp theo từ stop của nó.

Quy tắc của bạn được lưu trong trình duyệt này cho ví của bạn, và không có gì ở đây tự mở lệnh.

```step plan-rules plan-rules-phone
Bấm Đặt trên dòng Quy tắc của tôi phía trên nút của phiếu lệnh. | Phiếu lệnh với Quy tắc của tôi và nút Đặt, đánh dấu (1).
```

Trên điện thoại, mở Tôi ở dưới cùng: Quy tắc của tôi là một ô ở đó.

```step plan-budget
Nhập ngân sách tuần của bạn và bấm Lưu. | Quy tắc của tôi với ngân sách tuần đã nhập và nút Lưu, đánh dấu (2).
```

Quy tắc chặt hơn có hiệu lực ngay, quy tắc lỏng hơn có hiệu lực từ thứ Hai. Đóng lệnh, stop, Guard và Panic luôn hoạt động.

```step plan-lights
Đọc các đèn Xu hướng dưới Long và Short. | Các đèn xu hướng của thị trường, đánh dấu (3).
```

```step plan-card
Bấm Thêm trên dòng Kế hoạch, chọn vì sao bạn vào lệnh, rồi nhập nơi bạn sai và nơi bạn chốt. | Kế hoạch với Vì sao tôi vào, Tôi sai ở đâu và Tôi chốt ở đâu, đánh dấu (4).
```

```step plan-use
Bấm Dùng để đưa khối lượng, stop và điểm chốt lời vào phiếu lệnh. | Rủi ro và khối lượng của kế hoạch với nút Dùng, đánh dấu (5).
```

Dưới ba dòng đó, kế hoạch cho biết bạn rủi ro bao nhiêu tại stop, khối lượng và phần còn lại của ngân sách tuần này. Sau đó bấm Long hoặc Short như mọi khi: stop và điểm chốt lời đi cùng lệnh.

```details Kế hoạch tính thế nào, và các dòng màu vàng
- **Rủi ro mỗi lệnh** là mức lỗ tối đa một lệnh được phép chịu tại stop, đã gồm phí và trượt giá. Nếu để trống, nó bằng 5% ngân sách tuần.
- **Khối lượng** được tính từ rủi ro của bạn tại stop, cả hai khoản phí và trượt giá 0,1% mỗi chiều. Chỉ kế hoạch hiện tại đi cùng lệnh: nó được định giá theo giữa sổ lệnh lúc bạn bấm, và bắt đầu lại sau 30 phút không động đến.
- **Xu hướng** là tăng, giảm hay đi ngang trên ba khung nến của Hyperliquid, từ giờ đến ngày. Đó là điều giá đã làm, không phải dự báo.
- **Dòng màu vàng chỉ cảnh báo và không bao giờ chặn**: lệnh ngược xu hướng trên cả ba khung, Guard đóng thị trường và chiều này 2 lần trong 6 giờ, tiền được thêm sau giới hạn lỗ trong ngày, vị thế giữ qua đêm.
- **Chỉ theo kế hoạch** mặc định tắt. Khi bật, lệnh chỉ mở khi có kế hoạch cho đúng thị trường và chiều của nó, và không bao giờ lớn hơn kế hoạch.
- **Ngân sách tuần** tính các lệnh đã đóng, phí và funding từ thứ Hai trên thiết bị của bạn. Khi đã dùng hết, lệnh mới chờ đến thứ Hai, còn đóng lệnh vẫn hoạt động.
```

```wrong Điều gì có thể sai
Phiếu lệnh không có Quy tắc của tôi và dòng Kế hoạch | Kết nối ví: quy tắc và kế hoạch của bạn được lưu theo ví. Không có ví, phiếu lệnh chỉ hiện các đèn xu hướng.
Kế hoạch hỏi bạn muốn rủi ro bao nhiêu | Đặt ngân sách tuần trong Quy tắc của tôi, hoặc nhập mức rủi ro vào ô riêng của kế hoạch.
Long hoặc Short đang chờ, với một dòng phía trên | Đọc dòng đó: Chỉ theo kế hoạch cần một kế hoạch cho chiều này trước, hoặc ngân sách tuần này đã hết. Đóng lệnh luôn hoạt động.
```

## Các con số đến từ đâu

[Tài liệu RXN: Quy tắc của tôi](https://rxn.gg/docs/portfolio#my-rules) và [Tài liệu RXN: xu hướng và kế hoạch](https://rxn.gg/docs/portfolio#plan). Quy tắc là của bạn; RXN cho biết giá đã làm gì và kế hoạch rủi ro bao nhiêu. Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
