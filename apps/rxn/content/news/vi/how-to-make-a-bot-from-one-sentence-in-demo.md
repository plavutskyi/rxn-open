---
{
  "slug": "how-to-make-a-bot-from-one-sentence-in-demo",
  "locale": "vi",
  "of": "0887b23801aa6fc8",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Cách tạo bot giao dịch từ một câu và chạy nó trong Demo trên RXN",
  "description": "Viết bằng lời thường điều bot của bạn cần làm, xem RXN đã hiểu gì và bài kiểm tra trên 30 ngày gần nhất, rồi chạy nó trên giấy trong Demo mà không cần tiền.",
  "lead": {
    "value": "30",
    "label": "ngày lịch sử dùng để kiểm tra mỗi bot"
  },
  "imageAlt": "Tự động lái của RXN nghiêng giữa bầu trời đêm: một câu, con bot mà RXN hiểu từ câu đó và bài kiểm tra trên dữ liệu lịch sử.",
  "corrections": []
}
---
Trong bài học này, bạn viết một câu, xem bot mà RXN tạo từ câu đó cùng bài kiểm tra trên dữ liệu lịch sử, rồi chạy nó trong Demo: trên giấy, theo giá thực, không dùng tiền.

Mô hình chỉ phân loại lời của bạn, còn bộ máy của RXN kiểm tra từng con số.

```step sentence-open sentence-open-phone
Mở Bot ở trên cùng và bấm Nói bot của bạn cần làm gì. | Trang Bot với thẻ Nói bot của bạn cần làm gì, đánh dấu (1).
```

Trên điện thoại, Bot là một tab ở dưới cùng.

```step sentence-write
Viết điều bot của bạn cần làm và bấm Tạo bot. | Ô nhập có một câu và nút Tạo bot, đánh dấu (2).
```

```step sentence-card
Đọc thẻ: điều RXN đã hiểu, điều mẫu đã đặt và bài kiểm tra. | Thẻ của bot với các con số và bài kiểm tra trên lịch sử, đánh dấu (3).
```

Bài kiểm tra được ghi Mô phỏng, không phải kết quả thực. Thay đổi đưa bạn về lại câu của mình.

```step sentence-demo
Bấm Bắt đầu trong Demo. | Thẻ với nút Bắt đầu trong Demo, đánh dấu (4).
```

```step sentence-run sentence-run-phone
Theo dõi bot của bạn trong Demo và bấm nút Dừng của nó để kết thúc. | Bot đang chạy trong Demo với nút Dừng, đánh dấu (5).
```

Màn hình giao dịch mở trong Demo với bot ở Algo, và trang Bot liệt kê nó dưới Bot của tôi. Nó chạy khi RXN đang mở.

```details Mô hình làm gì, RXN kiểm tra gì, và các giới hạn
- **Ba loại bot**: bot DCA mua theo lịch, bot Xu hướng hoặc Grid. Viết bằng bất kỳ ngôn ngữ nào của trang, với các con số viết bằng chữ số.
- **Mô hình chỉ phân loại lời của bạn**: nó chọn một trong ba mẫu và chép các con số của bạn vào đó. Nó không tính gì, không thấy tài khoản nào và không gửi gì.
- **Bộ máy của RXN kiểm tra từng con số**: thị trường là một trong các hợp đồng perp của chính Hyperliquid mà bot giao dịch, đòn bẩy nằm trong giới hạn của bot, mỗi lệnh ít nhất $10, và trường hợp xấu nhất nằm trong giới hạn lỗ. Bot nào nó không thể tạo sẽ bị từ chối bằng lời đơn giản.
- **Điều bạn không nói** sẽ do mẫu đặt, và thẻ nêu tên từng giá trị như vậy.
- **Bài kiểm tra** là một dòng: kết quả sau phí trong 30 ngày gần nhất và mức sụt sâu nhất.
- **Tiền thật** chỉ đi qua autopilot: các bước của nó và chữ ký của bạn. Không có autopilot, một câu không bao giờ dẫn đến tiền thật.
- **Giới hạn**: 10 câu trong mười phút và 40 câu mỗi ngày, mỗi câu tối đa 280 ký tự. Câu không được lưu sau khi đã đọc.
```

```wrong Điều gì có thể sai
RXN không thể tạo bot này | Đọc từng dòng bên dưới: nó nêu con số cần thay đổi, như đòn bẩy hoặc một lệnh dưới $10. Sửa câu của bạn và bấm Tạo bot lại.
Nó hỏi lại bạn một câu | Nêu thị trường, như BTC hoặc ETH, và điều bot cần làm, rồi gửi lại.
Quá nhiều lần thử | Chờ số phút mà nó nêu: mỗi người có thể gửi 10 câu trong mười phút và 40 câu mỗi ngày.
```

## Các con số đến từ đâu

[Tài liệu RXN: từ một câu thành bot](https://rxn.gg/docs/automation#sentence) và [Tài liệu RXN: autopilot](https://rxn.gg/docs/automation#autopilot). Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
