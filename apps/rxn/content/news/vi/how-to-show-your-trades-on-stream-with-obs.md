---
{
  "slug": "how-to-show-your-trades-on-stream-with-obs",
  "locale": "vi",
  "of": "2d7530033a92585c",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:52:51Z"
  },
  "title": "Cách hiển thị giao dịch của bạn trực tiếp trên luồng phát bằng lớp phủ OBS từ RXN",
  "description": "Tạo liên kết tài khoản trong terminal và thêm vào OBS: vị thế đang mở theo phần trăm, thang giá và các giao dịch mới nhất, với khối lượng và ví được ẩn.",
  "lead": null,
  "imageAlt": "Lớp phủ phát trực tiếp của RXN nghiêng giữa bầu trời đêm, các thẻ của nó đặt trên terminal mà nó phát.",
  "corrections": []
}
---
Trong bài học này, bạn đưa một lớp phủ trực tiếp của tài khoản vào OBS: các vị thế đang mở theo phần trăm, thang giá của thị trường bạn giao dịch và các giao dịch mới nhất.

Khối lượng, số đô la và ví của bạn được ẩn, trừ khi bạn tắt chế độ đó. Bạn cần một máy tính và một ví đã kết nối.

```step stream-button
Bấm Phát, biểu tượng ăng-ten cạnh thị trường. | Phần đầu terminal với nút Phát cạnh thị trường, đánh dấu (1).
```

```step stream-make
Để bật Ẩn khối lượng, số đô la và ví rồi bấm Ký và tạo liên kết. | Cửa sổ Chế độ phát trực tiếp với nút Ký và tạo liên kết, đánh dấu (2).
```

```step stream-copy
Bấm Sao chép liên kết. | Cửa sổ bên dưới liên kết của bạn, vốn luôn được ẩn trên màn hình, với nút Sao chép liên kết được đánh dấu (3).
```

```step stream-obs
Trong OBS, thêm một nguồn trình duyệt, dán liên kết và đặt kích thước. | Lớp phủ như OBS vẽ trên một luồng phát, đánh dấu (4).
```

```step stream-off
Bấm Tắt liên kết khi bạn không cần nó nữa. | Cửa sổ với nút Tắt liên kết, đánh dấu (5).
```

```details Lớp phủ hiển thị gì, bao lâu một lần, và điều gì được ẩn
- **Kích thước**: rộng 1920, cao 1080 cho luồng phát ngang; rộng 1080, cao 1920 cho luồng phát dọc. Nền trong suốt: chỉ các thẻ hiện trên luồng phát của bạn.
- **Được ẩn**: khi bật Ẩn khối lượng, số đô la và ví, khung hình hiện thị trường, chiều và phần trăm, đánh dấu lệnh của bạn trên thang giá mà không có khối lượng, và thời gian giao dịch chỉ đến phút. Khi tắt, khung hình thêm khối lượng, số đô la, giá vào, đòn bẩy, thời gian chính xác và địa chỉ ví rút gọn.
- **Điều vẫn có thể lần ra bạn**: luồng giao dịch công khai của Hyperliquid ghi cả hai ví của mỗi giao dịch, nên vài giao dịch trên lớp phủ được đối chiếu theo thị trường, chiều và phút vẫn có thể lần ra ví của bạn.
- **Ai đọc gì**: máy chủ của RXN đọc tài khoản của bạn từ dữ liệu công khai của Hyperliquid theo địa chỉ, không cần khóa, và lớp phủ xin máy chủ một khung hình mới mỗi 2 giây. Trang phía sau liên kết không bao giờ nhận được địa chỉ ví của bạn.
- **Bạn ký gì**: một đoạn lời nói rằng tài khoản này là của bạn, và không gì hơn. Không giao dịch, không phê duyệt, không gas.
- **Mỗi tài khoản một liên kết**: liên kết mới tắt liên kết cũ. Hãy giữ nó cho riêng bạn, như khóa phát trực tiếp: ai mở nó cũng thấy cùng lớp phủ.
- **Phần trăm** của một vị thế là lợi nhuận trên ký quỹ trước phí, như trong Vị thế.
```

```wrong Điều gì có thể sai
Không có nút Phát cạnh thị trường | Hãy kết nối ví trên máy tính: lớp phủ được tạo ở đó, và điện thoại không có nút Phát.
Lớp phủ ghi Đang kết nối lại… | Máy chủ của RXN đang chờ Hyperliquid trả lời. Khung hình cuối vẫn hiển thị, và lớp phủ tự tiếp tục.
Lớp phủ ghi Trực tiếp · chậm hơn | Nhiều lớp phủ đang chạy cùng lúc, nên mỗi lớp phủ được đọc thưa hơn. Khung hình vẫn chuyển động theo nhịp đó.
```

Lớp phủ cho thấy tài khoản của bạn đã làm gì, không phải lời khuyên cho người đang xem. Hợp đồng vĩnh cửu có đòn bẩy có thể khiến bạn mất ký quỹ nhanh, dù đang phát hay không.

## Các con số đến từ đâu

[Tài liệu RXN: chế độ phát trực tiếp](https://rxn.gg/docs/portfolio#stream), kèm cách thêm liên kết vào OBS. Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
