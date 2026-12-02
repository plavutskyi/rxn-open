---
{
  "slug": "how-to-buy-yes-or-no-on-rxn",
  "locale": "vi",
  "of": "e6dc88d2d8f7c351",
  "translated": {
    "by": "RXN",
    "at": "2026-11-17T22:28:00Z"
  },
  "title": "Cách mua Có hoặc Không trên thị trường dự đoán của RXN",
  "description": "Chọn một sự kiện, chọn Có hoặc Không, nhập số tiền và mua, trên các thị trường kết quả của chính Hyperliquid, trong tài khoản của bạn. Năm bước trên màn hình thật.",
  "lead": null,
  "imageAlt": "Một đồng xu trơn xoay trên cạnh trên phiến đá sẫm, bên cạnh các sự kiện dự đoán của RXN.",
  "corrections": []
}
---
Trong bài này bạn mua Có (Yes) hoặc Không (No) cho một kết quả, như giá vào một ngày hay một trận đấu, trên các thị trường dự đoán của chính Hyperliquid, trong tài khoản của bạn.

Một phần trả $1 nếu phía của nó thắng và không gì nếu thua, nên thứ bạn có thể mất là số tiền đã trả.

```step predict-open predict-open-phone
Mở Dự đoán ở đầu RXN. | Phần đầu RXN với Dự đoán, đánh dấu (1).
```

```step predict-event
Nhấn Mở trên sự kiện bạn muốn giao dịch. | Các sự kiện, với Mở được đánh dấu trên sự kiện nổi bật (2).
```

Tỷ lệ trên thẻ là giá của thị trường, không phải dự báo: giá của một phần, tối đa $1, được đọc như tỷ lệ mà thị trường đưa ra.

```step predict-side predict-side-phone
Chọn Yes hoặc No trong phiếu lệnh. | Phiếu lệnh với Yes và No, đánh dấu (3).
```

```step predict-amount predict-amount-phone
Nhập số tiền và nhấn nút Mua. | Phiếu lệnh với số tiền, dòng tóm tắt và nút Mua, đánh dấu (4).
```

Dòng phía trên nút cho biết số tiền mua được bao nhiêu phần và chúng thắng bao nhiêu nếu phía của bạn thắng; mua không mất phí.

```step predict-review
Kiểm tra số phần và giá, rồi nhấn Mua trong bước xem lại. | Bước xem lại với Mua, đánh dấu (5).
```

Cổ phần nằm trong tài khoản Hyperliquid của bạn: tìm ở Danh mục → Dự đoán, mỗi dòng mở sự kiện ở phía của bạn. Bán ở đó bằng Bán hết theo giá lúc đó, hoặc chờ: Hyperliquid tự thanh toán kết quả trong tài khoản của bạn. Cổ phần trị giá dưới $10 theo giá mua không thể bán ngay, vì lệnh tối thiểu của Hyperliquid là $10: giữ đến kết quả, hoặc bán bằng lệnh giới hạn ở mức giá phiếu lệnh đưa ra.

Trên điện thoại: Dự đoán là một tab ở cuối màn hình. Trên một sự kiện, Yes và No cũng nằm ở cuối, và phiếu lệnh mở ra dạng trang trượt với cùng số tiền và nút.

```details Phí, thanh toán và các con số
- Một phần thắng trả $1, phần thua không trả gì. Không có đòn bẩy và không có thanh lý.
- Mua không mất phí: Hyperliquid chỉ trả RXN khi bán, nên RXN lấy 0,02% trên lệnh bán có thể lấy thanh khoản, và không lấy gì trên Limit Post only. Bán, và thanh toán thắng, trả phí spot của Hyperliquid.
- Các phần được trả bằng USDC spot của bạn. Khi thiếu, phiếu lệnh đề nghị chuyển USDC từ perp sang spot bằng một chữ ký trong ví; tiền vẫn ở trong tài khoản Hyperliquid của bạn.
- Thị trường mua theo giá trong sổ, không tệ hơn giá mà bước xem lại hiển thị. Limit đặt giá của chính bạn vào sổ.
- Sổ mỏng có thể chạy nhanh theo tin tức; RXN ghi Thanh khoản mỏng khi chênh lệch giá rộng.
- Thẻ thanh toán trên Polymarket, Kalshi hoặc sàn khác qua AGG được giao dịch qua AGG: trước tiên bạn đăng nhập bằng ví và nạp tiền vào tài khoản AGG. RXN lấy 0,5% trên một lần mua qua AGG, và một lệnh AGG chi tối đa $25, đã gồm phí.
- Nơi thị trường dự đoán bị hạn chế với bạn, bạn có trách nhiệm tuân theo quy định địa phương.
```

```wrong Điều gì có thể sai
Nút ghi Chuyển sang spot thay vì Mua | Các phần được trả bằng USDC spot: nhấn nút đó, ký một lần trong ví, rồi mua.
Phiếu lệnh nói số tiền dưới mức tối thiểu của Hyperliquid | Tăng lên cao hơn $10 một chút: số phần nguyên phải đáng ít nhất $10 theo giá lệnh.
Một phía hiện Ít lệnh thay vì giá | Phía đó có ít lệnh: mở Sổ lệnh dưới sự kiện, hoặc dùng Limit với giá của chính bạn.
```

## Các con số từ đâu

[Tài liệu RXN: dự đoán](https://rxn.gg/docs/predictions) và [Tài liệu RXN: phí dự đoán](https://rxn.gg/docs/predictions#hip4). Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
