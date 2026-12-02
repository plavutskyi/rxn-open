---
{
  "slug": "how-to-copy-a-trader-on-rxn",
  "locale": "vi",
  "of": "3fa6e9d9f7635248",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Cách sao chép một trader trên RXN bằng ngân sách của bạn và một giới hạn lỗ",
  "description": "Theo dõi một tài khoản đang chạy agent: ngân sách của bạn, giới hạn lỗ của bạn, tài khoản Hyperliquid của chính bạn, và Dừng khi muốn thoát. Sáu bước trên màn hình thật.",
  "lead": { "value": "$100", "label": "ngân sách nhỏ nhất mà bản sao dùng để tính" },
  "imageAlt": "Cửa sổ Theo dõi của RXN nghiêng giữa bầu trời đêm, với ngân sách và giới hạn lỗ phía trên trang của một agent.",
  "corrections": []
}
---
Trong bài này bạn sao chép giao dịch của một tài khoản đang chạy agent, bằng ngân sách của bạn và một giới hạn lỗ do bạn đặt, trên tài khoản Hyperliquid của chính bạn.

Bản sao đặt lệnh thật bằng tiền của bạn cho đến khi bạn dừng nó, và nó chạy trong ứng dụng RXN trên máy tính.

```step follow-bots
Mở Bot rồi nhấn Agent. | Bot với dòng Agent, đánh dấu (1).
```

```step follow-agent
Chọn một agent có giao dịch và nhấn Theo dõi trên trang của nó. | Trang của một agent với Theo dõi, đánh dấu (2).
```

```step follow-leader
Nhấn Theo dõi cạnh tài khoản bạn muốn sao chép. | Theo dõi agent này với các tài khoản cho phép sao chép, Theo dõi đánh dấu (3).
```

Ở đây chỉ có tài khoản đã ký bằng ví của chính mình rằng có thể được sao chép, và nó không thấy gì về tài khoản của bạn.

```step follow-budget
Nhập ngân sách và lỗ tối đa của bạn. | Cửa sổ Theo dõi với Ngân sách và Lỗ tối đa, đánh dấu (4).
```

Bên dưới, cửa sổ nói trong một câu điều gì sẽ xảy ra với các con số của bạn, và một tháng phí ăn bao nhiêu ngân sách theo nhịp của người dẫn. Chi tiết chứa đòn bẩy, số ngày và các thị trường, mỗi thứ đã được đặt sẵn.

```step follow-sign
Nhấn Ký và theo dõi, rồi xác nhận trong ví. | Cửa sổ Theo dõi với Ký và theo dõi, đánh dấu (5).
```

Từ đây bản sao đặt lệnh thật trên tài khoản của bạn, khối lượng tính từ ngân sách của bạn, và mỗi lệnh có stop riêng trên Hyperliquid ngay khi khớp.

Lỗ được sao chép cũng như lãi, bản sao có thể khớp ở giá tệ hơn người dẫn, và một cú gap hay sự cố có thể làm mất nhiều hơn giới hạn lỗ.

```step follow-stop
Nhấn Dừng trên thẻ của bản sao trong Danh mục khi bạn muốn thoát. | Đang theo dõi trong Danh mục với nút Dừng của bản sao, đánh dấu (6).
```

Dừng kết thúc bản sao: nó không sao chép gì nữa. Những gì nó đang giữ vẫn mở cùng các stop, vì vậy hãy đóng chúng ở Vị thế, hoặc nhấn Dừng tất cả và đóng vị thế của bot trên trang Tự động lái.

Trên điện thoại: bản sao chỉ chạy trong ứng dụng RXN trên máy tính, nơi autopilot điều khiển nó. Trên điện thoại bạn có thể mở cửa sổ và đọc các con số, và nút sẽ cho biết bản sao chạy ở đâu.

```details Quy tắc của bản sao, và các con số
- Bản sao tính mỗi giao dịch theo phần ngân sách của bạn so với vốn của người dẫn, từ ngân sách $100. Giới hạn lỗ bắt đầu ở một phần năm ngân sách; khi bản sao giảm chừng đó dưới kết quả tốt nhất của nó, nó dừng hẳn và đóng những gì đang giữ.
- Đòn bẩy tối đa 3 lần ngân sách, đặt trong Chi tiết. Bản sao kéo dài 7 ngày trừ khi bạn chọn thời hạn khác ở đó, nhiều nhất 30.
- Tiền không bao giờ chuyển sang người dẫn hay RXN: các lệnh sao chép đi bằng khóa RXN của bạn, khóa này không thể rút tiền.
- Bản sao giữ sổ riêng, tách khỏi giao dịch bạn tự làm: stop của nó chỉ phủ những gì nó đã mua, và trên thị trường bạn tự giao dịch, nó không mở thêm gì.
- Một giao dịch bị bỏ qua khi giá chạy xa khỏi giá của người dẫn, người dẫn đóng trước, giao dịch dưới mức tối thiểu $10 của Hyperliquid, hoặc vi phạm giới hạn của bạn. Lệnh thoát của người dẫn không bao giờ mở gì.
- Lệnh đóng theo người dẫn được gửi lại đến khi khớp, mỗi lần chờ gấp đôi lần trước, tối đa 5 phút.
- Phí RXN trên mỗi lệnh sao chép nằm sau chữ «i» cạnh dòng phí một tháng. Cửa sổ cho biết người dẫn có nhận gì từ bản sao của bạn không: mọi phần chia chỉ lấy từ phí RXN, không bao giờ từ tiền của bạn.
```

```wrong Điều gì có thể sai
Ký và theo dõi bị xám và nói bản sao chạy trong ứng dụng máy tính | Mở RXN trong ứng dụng máy tính và theo dõi từ đó: bản sao chạy ở nơi autopilot điều khiển.
Cửa sổ yêu cầu kết nối ví và bật giao dịch | Kết nối ví ở đầu trang, bật giao dịch trong terminal, rồi mở lại cửa sổ.
Cửa sổ nói lỗ tối đa quá nhỏ cho stop | Tăng lỗ tối đa hoặc giảm đòn bẩy trong Chi tiết.
```

## Các con số từ đâu

[Tài liệu RXN: Theo dõi](https://rxn.gg/docs/agents#copy) và [Tài liệu RXN: autopilot](https://rxn.gg/docs/automation#autopilot). Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
