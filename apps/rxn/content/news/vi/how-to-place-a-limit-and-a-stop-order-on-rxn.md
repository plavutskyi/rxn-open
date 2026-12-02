---
{
  "slug": "how-to-place-a-limit-and-a-stop-order-on-rxn",
  "locale": "vi",
  "of": "b16759add6ed4430",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Cách đặt lệnh limit và lệnh stop trên RXN",
  "description": "Vào lệnh ở giá của bạn bằng limit, bắt một nhịp chạy tại giá kích hoạt bằng stop, và hủy lệnh nào cũng được ngay dưới biểu đồ. Bốn bước trên màn hình thật.",
  "lead": null,
  "imageAlt": "Terminal RXN nghiêng trên nền trời đêm: một lệnh limit và một lệnh stop đang chờ trên biểu đồ và trong tab Lệnh.",
  "corrections": []
}
---
Trong bài học này, bạn đặt một lệnh limit chờ giá của bạn và một lệnh stop kích hoạt tại một mức giá. Sau đó bạn tìm chúng dưới biểu đồ và hủy một lệnh.

Lệnh thị trường khớp ngay ở các giá tốt nhất trong sổ lệnh. Lệnh limit chờ giá của bạn, còn lệnh stop chờ giá chạm mức kích hoạt của bạn.

```step limit-price
Bấm Nâng cao ở đầu phiếu lệnh, rồi Limit, và nhập giá của bạn. | Phiếu lệnh với Nâng cao và Limit được chọn và giá đã nhập, đánh dấu (1).
```

GTC bên dưới giữ lệnh cho đến khi khớp hoặc bạn hủy. Giữa đưa giá giữa sổ lệnh vào ô.

```step limit-send
Nhập số tiền và bấm nút ở cuối phiếu lệnh. | Số tiền, dòng phía trên nút và nút, đánh dấu (2).
```

Phía trên nút, phiếu lệnh cho thấy khối lượng, giá thanh lý và chi phí trước khi bạn gửi.

```step limit-stop
Bấm Stop, nhập giá kích hoạt và chọn Thị trường hoặc Theo Limit. | Stop được chọn, giá kích hoạt đã nhập và cách lệnh khớp, đánh dấu (3).
```

Rồi nhập số tiền và bấm nút, như với lệnh limit. Lệnh stop mua chờ phía trên giá, lệnh stop bán chờ phía dưới.

```step limit-orders
Mở Lệnh dưới biểu đồ và bấm × để hủy một lệnh. | Tab Lệnh với một lệnh stop và một lệnh limit, dấu × của lệnh stop được đánh dấu (4).
```

Mỗi lệnh đang chờ cũng nằm trên biểu đồ thành một đường, với dấu × riêng.

Trên điện thoại, bấm Long hoặc Short ở cuối màn hình giao dịch: cùng phiếu lệnh đó mở ra dạng trang trượt, với Limit và Stop bên cạnh Thị trường.

```details Mỗi lệnh làm gì, và các con số
- **Thị trường** khớp ngay ở các giá tốt nhất trong sổ lệnh, trong phạm vi 2% so với giá giữa. Phần không khớp được ở đó bị hủy.
- **Limit** chờ ở giá của bạn. **GTC** chờ đến khi khớp hoặc bạn hủy, **IOC** khớp phần có thể ngay rồi hủy phần còn lại, còn **Post only** chỉ nằm trong sổ lệnh và không bao giờ khớp ngay.
- **Stop** trở thành lệnh thị trường khi giá đánh dấu chạm giá kích hoạt của bạn, hoặc thành lệnh limit ở giá của bạn với **Theo Limit**.
- **Chỉ giảm** chỉ có thể làm vị thế nhỏ lại, không bao giờ mở hay đảo chiều nó.
- **Phí**: RXN thu 0,02% trên lệnh có thể khớp ngay với sổ lệnh, kể cả lệnh limit GTC. Lệnh Post only do bạn đặt không trả phí cho RXN.
- Hyperliquid không nhận lệnh dưới $10.
```

```wrong Điều gì có thể sai
Phiếu lệnh báo lệnh Post only ở giá này sẽ khớp ngay | Đặt giá xa sổ lệnh hơn: dưới giá bán tốt nhất để mua, trên giá mua tốt nhất để bán.
Phiếu lệnh báo giá kích hoạt nằm sai phía so với giá hiện tại | Lệnh stop mua chờ phía trên giá, lệnh stop bán chờ phía dưới.
Lệnh stop khớp ở giá tệ hơn giá kích hoạt | Theo thị trường, nó khớp ở giá kế tiếp đang có, và trong thị trường chạy nhanh giá đó có thể ở xa. Theo Limit giới hạn giá, nhưng lệnh có thể không khớp.
```

Lệnh stop không hứa giá của nó, và lệnh limit không hứa sẽ khớp.

## Các con số đến từ đâu

[Tài liệu RXN: lệnh](https://rxn.gg/docs/trading#orders) và [Tài liệu RXN: phí RXN trên giao dịch](https://rxn.gg/docs/fees#rxn). Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
