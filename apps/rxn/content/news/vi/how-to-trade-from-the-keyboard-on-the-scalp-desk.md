---
{
  "slug": "how-to-trade-from-the-keyboard-on-the-scalp-desk",
  "locale": "vi",
  "of": "a3648d78fd79f8ef",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T09:11:00Z"
  },
  "title": "Cách giao dịch bằng bàn phím trong chế độ Scalp của RXN",
  "description": "Mở bố cục Scalp, đặt số tiền một phím sẽ gửi, bật giao dịch một chạm và phím tắt, rồi đổi bất kỳ phím nào. Năm bước trên màn hình thật.",
  "lead": null,
  "imageAlt": "Chế độ Scalp của RXN nghiêng giữa bầu trời đêm: sổ lệnh của scalper, dòng giao dịch và biểu đồ bên cạnh khung đặt lệnh.",
  "corrections": []
}
---
Trong bài học này, bạn thiết lập chế độ Scalp và giao dịch bằng bàn phím: một phím tác động lên thị trường đang hiện và gửi lệnh ngay lập tức.

Tốc độ làm cái giá của một sai lầm cao hơn. Phím tắt luôn tắt cho đến khi bạn bật, và không gửi gì nếu không có giao dịch một chạm.

```step keys-view
Mở menu Bố cục ở góc trên bên phải và chọn Scalp. | Menu Bố cục với chế độ Scalp, đánh dấu (1).
```

Sổ lệnh của scalper thay cho sổ lệnh thường: các giao dịch ở từng mức giá, sổ lệnh hiển thị sâu đến đâu, và dòng giao dịch lớn bên dưới.

```step keys-amount
Bấm Nâng cao trên khung đặt lệnh và nhập số tiền mà một phím sẽ gửi. | Khung đặt lệnh Nâng cao với số tiền bằng USDC, đánh dấu (2).
```

```step keys-oneclick
Tích chọn Giao dịch một chạm dưới khung đặt lệnh. | Giao dịch một chạm dưới nút của khung đặt lệnh, đánh dấu (3).
```

```step keys-on
Nhấn phím dấu chấm hỏi và tích chọn Bật phím tắt. | Danh sách phím với Bật phím tắt, đánh dấu (4).
```

```step keys-change
Click vào một phím trong danh sách, rồi nhấn phím bạn muốn dùng thay thế. | Một phím trong danh sách đang chờ phím mới, đánh dấu (5).
```

Delete xóa một phím. Dưới Trong chế độ Scalp, danh sách hiện các phím riêng của chế độ này.

```details Mỗi phím làm gì, và các phanh
- **B và S** bắt đầu Chase mua hoặc Chase bán với số tiền trên khung đặt lệnh, còn **C** dừng nó. Chase từ một phím lấy số tiền theo USDC hoặc coin, không bao giờ theo Rủi ro.
- **F, R, E và H** đóng hết, đảo chiều, dời dừng lỗ về hòa vốn và đóng một nửa vị thế của thị trường đang hiện. **X** hủy lệnh của thị trường.
- **Trong chế độ Scalp**, Shift B và Shift S gửi lệnh thị trường, bị từ chối nếu sổ lệnh cũ hơn 1 giây. Shift C đóng vị thế và Shift X hủy mọi lệnh.
- **Giao dịch một chạm** gửi ngay từ biểu đồ, sổ lệnh hoặc một phím, không cần bấm lần hai. Nó tắt lại khi bạn tải lại trang.
- **Scalp Guard** làm bạn chậm lại khi cần: tối đa 30 lệnh mỗi phút, tạm dừng 5 phút sau 3 lần lỗ liên tiếp, và không vào lệnh khi spread trên 0,1%.
- **Các phím của bạn** và Bật phím tắt được lưu trên thiết bị này. Một phím không bao giờ hoạt động khi bạn đang gõ trong một ô hoặc khi một cửa sổ đang mở.
```

```wrong Điều gì có thể sai
Một phím hiện một dòng thay vì giao dịch | Giao dịch một chạm đang tắt: tích chọn Giao dịch một chạm dưới khung đặt lệnh. Phím không bao giờ gửi lệnh nếu thiếu nó.
Chase từ một phím yêu cầu số tiền theo USDC hoặc coin | Khung đặt lệnh đang tính theo Rủi ro: bấm Ký quỹ hoặc KL và nhập số tiền.
Một phím báo không có vị thế | R, E và H tác động lên vị thế của thị trường đang hiện: hãy mở thị trường bạn đang giữ trước.
```

## Các con số đến từ đâu

[Tài liệu RXN: phím tắt và chế độ scalping](https://rxn.gg/docs/tools#scalp) và [Tài liệu RXN: xác nhận và công tắc](https://rxn.gg/docs/trading#confirm). Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
