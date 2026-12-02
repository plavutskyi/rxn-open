---
{
  "slug": "first-trade-in-demo-in-five-steps",
  "locale": "vi",
  "of": "d6f9ee459c7c1aa9",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:52:51Z"
  },
  "title": "Cách thực hiện giao dịch đầu tiên trong Demo qua năm bước, với cắt lỗ và kế hoạch",
  "description": "Năm bước trong Demo với tiền tập trên giá thật: giao dịch đầu tiên, cắt lỗ, cách thoát lệnh, kế hoạch ba dòng và một bot. Không cần ví, không cần đăng ký.",
  "lead": null,
  "imageAlt": "Terminal RXN trong Demo với thẻ lộ trình năm bước phía trên phiếu lệnh và hai dòng của nó được làm sáng.",
  "corrections": []
}
---
Trong bài học này, bạn đi qua lộ trình Demo của RXN: năm bước ngắn, từ hai nút bấm đến một kế hoạch mà bot có thể giữ, với $10.000 tiền tập trên giá thật của Hyperliquid.

Không cần ví và không cần đăng ký. Mỗi bước là một thao tác và một dòng giải thích vì sao, và nó làm sáng phần terminal mà bước đó nói đến.

```step demo-path-trade demo-path-phone
Mở Demo, chọn số tiền và bấm Long hoặc Short. | Bước đầu tiên của lộ trình phía trên phiếu lệnh, với Long và Short được đánh dấu (1) và hai dòng bên dưới được làm sáng.
```

```step demo-path-stop
Đặt cắt lỗ cho vị thế của bạn. | Bước cắt lỗ, với mức cắt lỗ của vị thế đã nhập và nút Đặt được đánh dấu (2).
```

```step demo-path-exit
Đóng một nửa vị thế, rồi phần còn lại. | Bước thoát lệnh phía trên phiếu lệnh, cùng các nút Đóng và Đóng ½ trên vị thế, đánh dấu (3).
```

```step demo-path-plan
Viết kế hoạch của bạn: vì sao bạn vào lệnh, chỗ bạn sai và, nếu muốn, chỗ bạn chốt. | Các mức giá của kế hoạch, dòng bên dưới chúng và nút Lưu kế hoạch, đánh dấu (4).
```

```step demo-path-bot
Giao kế hoạch cho bot từ một câu, hoặc khởi chạy một grid. | Bước bot với Bot từ một câu, đánh dấu (5).
```

```details Mỗi bước cho bạn thấy gì
- **Giao dịch đầu tiên**: trước khi bạn bấm, hai dòng dưới các nút cho biết vị thế này có thể lỗ tối đa bao nhiêu và bạn trả bao nhiêu để mở nó: phí của Hyperliquid, phí của RXN và phần sổ lệnh cộng thêm cho khối lượng của bạn.
- **Cắt lỗ**: bước này cho biết mức giá mà vị thế của bạn sẽ đóng. Ở bất cứ đâu vị thế có thể bị thanh lý, Guard đã đứng sẵn trước mức thanh lý; cắt lỗ của riêng bạn mới là kế hoạch.
- **Thoát lệnh**: đóng một nửa là chốt một phần kết quả, phần còn lại vẫn mở. Cũng bước này hiển thị funding trên vị thế của bạn bằng đô la.
- **Kế hoạch**: trước hết là vì sao bạn vào lệnh, với ba đèn bên cạnh: xu hướng trong 1 giờ, 4 giờ và một ngày, tức điều giá đã làm chứ không phải dự báo. Sau đó là các mức giá, và bên dưới là cắt lỗ sẽ tốn bao nhiêu nếu bị chạm, đã gồm phí. Khi chưa có cắt lỗ, chỗ bạn sai bắt đầu ở giá của Guard, ngay trước mức thanh lý, và dòng bên dưới cho biết Guard đóng theo giá thị trường ở đó và một cú nhảy giá có thể khớp xa hơn. Cắt lỗ vượt quá giá của Guard sẽ không được lưu. Lưu kế hoạch đặt cắt lỗ lên vị thế của bạn, và chỉ đặt chốt lời nếu bạn đã nhập.
- **Bot**: bot từ một câu lấy cắt lỗ của kế hoạch, và cả chốt lời nếu có; grid khởi chạy trong phiếu lệnh, hoặc trong Bot trên điện thoại. Bot trong Demo chạy khi RXN đang mở.
- **Di chuyển**: Bỏ qua để dành một bước cho sau, hàng năm bước đưa bất kỳ bước nào quay lại, và dấu chéo đóng lộ trình vĩnh viễn. Trên điện thoại, lộ trình là một tấm nằm dưới biểu đồ, nên biểu đồ cùng Long và Short luôn trong tầm mắt.
```

```wrong Điều gì có thể sai
Không có lộ trình phía trên phiếu lệnh | Lộ trình hiện trong Demo trên thiết bị chưa từng kết nối ví. Đã đóng bằng dấu chéo thì nó vẫn đóng.
Lưu kế hoạch vẫn tắt, kèm một dòng về Guard | Cắt lỗ của bạn vượt quá giá của Guard, nên Guard sẽ đóng vị thế trước. Hãy đặt cắt lỗ gần giá hơn.
Cắt lỗ khớp ở giá tệ hơn mức bạn đặt | Cắt lỗ trở thành lệnh thị trường tại giá của bạn, và khi thị trường chạy nhanh, giá có thể nhảy qua mức đó.
```

Mọi thứ trong lộ trình đều là tiền tập: không lệnh nào đến được Hyperliquid.

Hợp đồng vĩnh cửu có đòn bẩy có thể khiến bạn mất ký quỹ nhanh. Lộ trình có mặt để lần đầu bạn chịu rủi ro đó bằng tiền thật, bạn đã có sẵn cắt lỗ, cách thoát lệnh và kế hoạch. Khi hoàn tất cả năm bước, lộ trình đề nghị kết nối ví; tài khoản Demo của bạn vẫn giữ nguyên.

## Các con số đến từ đâu

[Tài liệu RXN: năm bước trong Demo](https://rxn.gg/docs/start#path), [Tài liệu RXN: giao dịch](https://rxn.gg/docs/trading) và [Tài liệu Hyperliquid: funding](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/funding). Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
