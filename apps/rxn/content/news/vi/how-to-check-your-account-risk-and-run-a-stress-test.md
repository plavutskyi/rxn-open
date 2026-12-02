---
{
  "slug": "how-to-check-your-account-risk-and-run-a-stress-test",
  "locale": "vi",
  "of": "cf9fed2c06a39466",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:52:50Z"
  },
  "title": "Cách kiểm tra rủi ro của toàn bộ tài khoản trên RXN và chạy kiểm tra sức chịu",
  "description": "Một thẻ trong Danh mục tính mọi sàn bạn giao dịch: giá có thể biến động bao xa trước lần thanh lý đầu tiên, bạn nắm giữ gì theo loại, và một phép kiểm tra sức chịu.",
  "lead": null,
  "imageAlt": "Thẻ Rủi ro của RXN nghiêng giữa bầu trời đêm: dư địa đến lần thanh lý đầu tiên, kiểm tra sức chịu đựng và mức phơi nhiễm theo nhóm.",
  "corrections": []
}
---
Trong bài học này, bạn đọc rủi ro của toàn bộ tài khoản trên một màn hình: giá có thể biến động bao xa trước khi có gì bị thanh lý, bạn nắm giữ gì theo loại, và một biến động của mọi giá, hoặc của một loại, sẽ gây ra điều gì.

Thẻ tính các vị thế của bạn trên Hyperliquid và trên mọi sàn HIP-3, nên bạn cần một ví đã kết nối và có vị thế đang mở.

```step risk-mark
Mở tài khoản của bạn ở đầu terminal và bấm dòng rủi ro dưới giá trị tài khoản. | Menu tài khoản với nhãn rủi ro, con số của nó và lối sang Danh mục, đánh dấu (1).
```

```step risk-room
Đọc con số đầu tiên: giá có thể biến động bao xa trước lần thanh lý đầu tiên. | Phần đầu thẻ Rủi ro: khoảng cách Đến lần thanh lý đầu tiên và cái gì biến động để tới đó, đánh dấu (2).
```

```step risk-stress
Trong Kiểm tra sức chịu, chọn Cái gì biến động và Bao nhiêu. | Kiểm tra sức chịu với một loại và một mức biến động đã chọn, cùng những gì thay đổi, đánh dấu (3).
```

```step risk-positions
Tìm vị thế gần thanh lý nhất trong Theo vị thế. | Theo vị thế, với vị thế gần thanh lý nhất được đánh dấu (4).
```

```details Nhãn nói gì, và được tính thế nào
- **Còn dư địa**: không có lần thanh lý nào trong phạm vi biến động 20%. **Cần theo dõi**: có một lần thanh lý trong phạm vi 20%. **Gần thanh lý**: trong phạm vi 5%.
- **Con số đầu tiên** là biến động nhỏ nhất làm thanh lý bất kỳ thứ gì: riêng một thị trường, cả một loại cùng nhau, hoặc mọi giá cùng nhau. Dòng bên dưới cho biết là trường hợp nào.
- **Kiểm tra sức chịu** cho mọi giá, hoặc một loại, biến động 5%, 10% hoặc 20% xuống hay lên: mức thay đổi, tài khoản sau đó và những gì bị thanh lý, ở các giá đó và trước mọi lần thanh lý.
- **Vị thế chéo** dùng chung số dư của sàn (với tài khoản hợp nhất là số dư token của chúng) và bị thanh lý cùng nhau; vị thế cô lập dựa trên ký quỹ riêng của nó.
- **Funding mỗi ngày** là mức phí của giờ này trong 24 giờ, tính bằng đô la.
- **Ký quỹ danh mục** không có giá thanh lý: con số là một dấu gạch ngang, và dòng bên dưới nêu tỷ lệ ký quỹ 95% mà khi vượt qua, Hyperliquid thanh lý tài khoản từng phần.
- **Chưa đủ**: một sàn hoặc điều khoản của một thị trường chưa tải được. Những gì chưa đọc được không bao giờ được tính là còn dư địa.
```

```wrong Điều gì có thể sai
Nhãn ghi Chưa đủ | Một sàn hoặc điều khoản của một thị trường chưa tải được. Mở lại Danh mục sau một phút: không có gì chưa đọc được lại được tính là còn dư địa.
Thẻ ghi Không có vị thế mở trên sàn nào | Ví đã kết nối không có vị thế. Hãy kiểm tra đó có phải ví bạn dùng để giao dịch không.
Con số là dấu gạch ngang và nhãn ghi Theo tỷ lệ ký quỹ | Tài khoản của bạn dùng ký quỹ danh mục, vốn không có giá thanh lý: hãy đọc tỷ lệ ký quỹ ở dòng bên dưới.
```

Thẻ nêu dữ kiện ở các giá đã biến động, không nói bạn nên làm gì. Một lần thanh lý có thể làm mất toàn bộ ký quỹ của một vị thế, và giá có thể đi xa hơn bất kỳ con số nào trên thẻ này.

## Các con số đến từ đâu

[Tài liệu RXN: rủi ro trên toàn tài khoản](https://rxn.gg/docs/portfolio#risk) và [Tài liệu Hyperliquid: thanh lý](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/liquidations). Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
