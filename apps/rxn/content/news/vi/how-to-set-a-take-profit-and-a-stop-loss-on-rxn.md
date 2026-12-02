---
{
  "slug": "how-to-set-a-take-profit-and-a-stop-loss-on-rxn",
  "locale": "vi",
  "of": "5867009a7b0ee64f",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Cách đặt chốt lời và dừng lỗ trên RXN và tính khối lượng theo rủi ro",
  "description": "Nhập số tiền bạn chấp nhận lỗ, đặt chốt lời và dừng lỗ, để phiếu lệnh tự tính khối lượng. Rồi đặt điểm thoát cho vị thế đang giữ, toàn bộ hoặc từng phần.",
  "lead": null,
  "imageAlt": "Phiếu lệnh RXN nghiêng trên nền trời đêm: khối lượng theo rủi ro với chốt lời và dừng lỗ, và các đường của chúng trên biểu đồ.",
  "corrections": []
}
---
Trong bài học này, bạn tính khối lượng giao dịch theo mức lỗ chấp nhận được tại điểm dừng và đặt chốt lời, dừng lỗ trước khi mở lệnh. Sau đó bạn đặt điểm thoát cho vị thế bạn đang giữ.

Với Rủi ro, bạn cho biết có thể lỗ bao nhiêu, và phiếu lệnh tính khối lượng từ mức dừng lỗ của bạn.

```step exit-risk
Bấm Nâng cao ở đầu phiếu lệnh, rồi Rủi ro, và nhập số tiền bạn chấp nhận lỗ. | Phiếu lệnh với Nâng cao và Rủi ro được chọn và Chấp nhận lỗ đã nhập, đánh dấu (1).
```

```step exit-prices
Nhập mức chốt lời vào TP và mức dừng lỗ vào SL. | TP và SL đã nhập, mỗi ô kèm khoảng cách tới giá, đánh dấu (2).
```

Cả hai mức giá đi cùng lệnh, cho phần mà lệnh mở ra.

```step exit-line
Đọc khối lượng và mức lỗ tại điểm dừng phía trên nút, rồi bấm nút. | Dòng có khối lượng và mức lỗ tại SL, cùng nút, đánh dấu (3).
```

```step exit-position
Với vị thế bạn đang giữ, bấm Thêm TP/SL trên dòng của nó. | Vị thế với Thêm TP/SL trên một lệnh long BTC, đánh dấu (4).
```

```step exit-parts
Chọn Toàn bộ hoặc Từng phần, nhập các mức giá và bấm Đặt. | Cửa sổ TP/SL từng phần: hai mức chốt lời mỗi mức một nửa, đánh dấu (5).
```

Trên điện thoại, bấm Long hoặc Short ở cuối màn hình giao dịch: cùng phiếu lệnh đó mở ra dạng trang trượt, và thẻ của mỗi vị thế có TP/SL riêng.

```details Rủi ro tính khối lượng thế nào, và các con số
- **Rủi ro** là số bạn lỗ nếu dừng lỗ khớp đúng giá của nó: quãng giá tới điểm dừng và cả hai khoản phí. Phiếu lệnh đổi nó thành khối lượng, và dòng phía trên nút cho biết bạn lỗ bao nhiêu tại điểm dừng.
- **Ký quỹ** tính khối lượng theo số USDC bạn bỏ ra, đã gồm phí; **KL** tính theo số coin.
- **Từng phần** đặt tối đa 5 mức chốt lời hoặc dừng lỗ trên một vị thế, các phần cộng lại thành 100%. Trong Thêm ở dòng của vị thế, Hòa vốn dời điểm dừng về giá vào lệnh cộng cả hai khoản phí.
- **Phí**: lệnh chốt lời hay dừng lỗ trả 0,02% cho RXN, như một lệnh đóng.
- **Kiểm tra chi phí**: khi phí hai chiều, tác động giá và một ngày funding sẽ chiếm hơn 10% ký quỹ, phiếu lệnh từ chối và yêu cầu đòn bẩy thấp hơn.
- Phía sau điểm dừng của bạn là Guard, bật sẵn ở mọi nơi vị thế có thể bị thanh lý.
```

```wrong Điều gì có thể sai
Phiếu lệnh yêu cầu đặt dừng lỗ để tính khối lượng theo rủi ro | Nhập mức dừng lỗ vào SL: Rủi ro tính khối lượng từ đó.
Phiếu lệnh báo phí và một ngày funding sẽ chiếm quá nhiều ký quỹ | Giảm đòn bẩy: cùng các chi phí đó khi ấy là phần nhỏ hơn của ký quỹ.
Lệnh dừng khớp xa hơn giá của nó | Lệnh dừng khớp ở giá kế tiếp đang có: trong thị trường chạy nhanh, hãy dùng khối lượng nhỏ hơn.
```

Lệnh dừng không hứa giá của nó: một cú nhảy giá vượt qua nó có thể khiến bạn lỗ hơn mức Rủi ro đã đặt.

## Các con số đến từ đâu

[Tài liệu RXN: lệnh](https://rxn.gg/docs/trading#orders) và [Tài liệu RXN: công cụ vị thế](https://rxn.gg/docs/tools#position). Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
