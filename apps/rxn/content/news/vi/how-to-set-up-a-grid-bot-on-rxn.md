---
{
  "slug": "how-to-set-up-a-grid-bot-on-rxn",
  "locale": "vi",
  "of": "7fd75f9d7170d6fd",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Cách thiết lập bot grid trên RXN",
  "description": "Đặt khoảng giá, số đường lưới và số đô mỗi lệnh, đọc grid có thể lỗ bao nhiêu trước khi chạy, rồi bắt đầu và dừng nó. Năm bước trên màn hình thật.",
  "lead": null,
  "imageAlt": "Bảng grid của RXN nghiêng trên nền trời đêm: khoảng giá, đường lưới, số đô mỗi lệnh và ba con số.",
  "corrections": []
}
---
Trong bài học này, bạn thiết lập một grid trên máy tính: khoảng giá, số đường lưới và số đô mỗi lệnh. Sau đó bạn đọc nó có thể lỗ bao nhiêu, bắt đầu và dừng nó.

Grid đặt lệnh thật trên chính tài khoản Hyperliquid của bạn và chạy khi RXN còn mở. Cùng bảng đó chạy ở Demo với giá thật mà không dùng tiền: hãy thử ở đó trước.

```step grid-open
Bấm Nâng cao ở đầu phiếu lệnh, rồi Algo và Grid. | Phiếu lệnh với Nâng cao, Algo và Grid được chọn, đánh dấu (1).
```

Long hoặc Short phía trên quyết định chiều của grid: grid Long mua ở một đường và bán ở đường cao hơn một bậc, grid Short bán ở một đường và mua lại ở đường thấp hơn một bậc.

```step grid-form
Đặt khoảng giá, số đường lưới và số đô mỗi lệnh. | Giá dưới và Giá trên, các khoảng quanh giá, Đường lưới và Mỗi lệnh, đánh dấu (2).
```

```step grid-numbers
Chọn đòn bẩy và đọc ba con số bên dưới. | Đòn bẩy và ba con số: Trong lệnh, Mỗi cặp và Ra khỏi khoảng, đánh dấu (3).
```

Nếu dưới chúng hiện một dòng đỏ, đòn bẩy của bạn khiến việc thanh lý đến trước điểm dừng của grid, và dòng đó cho biết ở giá nào. Hãy giảm đòn bẩy cho đến khi dòng biến mất.

```step grid-start
Bấm Bắt đầu grid. | Bắt đầu grid dưới các con số, đánh dấu (4).
```

```step grid-stop
Bấm Dừng grid trên bảng của nó khi bạn muốn kết thúc. | Một grid đang chạy, với Dừng grid, đánh dấu (5).
```

Dừng grid gỡ các lệnh của grid. Những gì nó đang giữ vẫn mở, kèm Guard nếu vị thế có thể bị thanh lý: hãy đóng nó ở Vị thế.

Trên điện thoại, grid với tài khoản thật không khởi chạy: phiếu lệnh cho biết grid đó khởi chạy trên máy tính, còn ở Demo thì khởi chạy từ tab Bot. Grid đang chạy vẫn hiện ở đó, với nút Dừng grid của nó.

```details Grid giao dịch thế nào, và các con số
- **Đường lưới**: từ 3 đến 41 giữa Giá dưới và Giá trên, lúc đầu là 11. Khoảng cách Đều $ hoặc Đều % nằm trong Chi tiết.
- **Mỗi lệnh**: bất kỳ số tiền nào từ $10 của Hyperliquid, mỗi đường một lệnh với kích thước đó.
- **Đòn bẩy**: bất kỳ số nguyên nào tới mức tối đa của chính thị trường đó, ký quỹ isolated. Bắt đầu ở 2.
- **Trong lệnh** là vị thế lớn nhất grid có thể gom. **Mỗi cặp** là số mà một cặp đã đóng mang lại sau cả hai khoản phí. **Ra khỏi khoảng** là mức lỗ lớn nhất của grid nếu giá đi xuyên qua khoảng: ở điểm dừng của nó, hoặc nếu thanh lý đến trước, là ký quỹ của các lệnh đã khớp tới lúc đó.
- **Phí**: mỗi đường là Post only, và mỗi lần khớp trả phí maker của Hyperliquid và 0,01% của RXN.
- **Ngoài khoảng**: qua đầu xa, grid chờ 15 phút rồi đặt lại cùng khoảng đó quanh giá. Ở điểm dừng, nó đóng vị thế trước, rồi chỉ đặt khoảng mới từ phần còn lại của giới hạn lỗ. Tối đa 6 lần dời trong một ngày.
- **Nó tự dừng** ở giới hạn lỗ của nó hoặc ở mức sàn ký quỹ khả dụng, cả hai nằm trong Chi tiết. Tối đa 2 grid chạy cùng lúc.
```

```wrong Điều gì có thể sai
Nút ghi Đóng vị thế BTC hoặc Hủy lệnh BTC | Grid bắt đầu trên thị trường không có vị thế và lệnh của bạn. Bấm nút đó để giải phóng thị trường, hoặc chọn thị trường khác.
Bảng cho biết phí của mỗi cặp sẽ lớn hơn khoản thu từ một bước lưới | Các đường quá sát nhau: giảm số đường hoặc nới rộng khoảng giá.
Một dòng đỏ báo thanh lý tại một mức giá, trước điểm dừng | Đòn bẩy của bạn khiến thanh lý đến trước điểm dừng của grid: giảm nó cho đến khi dòng biến mất.
```

Kết quả tính các cặp đã đóng, vị thế đang mở theo giá đánh dấu, funding và mọi khoản phí. Một xu hướng đi xuyên qua khoảng khiến grid giữ một vị thế đang lỗ, và kết quả trong quá khứ không hứa hẹn điều gì.

## Các con số đến từ đâu

[Tài liệu RXN: grid](https://rxn.gg/docs/tools#grid) và [Tài liệu RXN: grid đi theo giá](https://rxn.gg/docs/tools#grid-follow). Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
