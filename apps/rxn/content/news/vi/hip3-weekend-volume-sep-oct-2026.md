---
{
  "slug": "hip3-weekend-volume-sep-oct-2026",
  "locale": "vi",
  "of": "4e35aeb9a309aff3",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:53Z"
  },
  "title": "HIP-3 giao dịch khoảng 8,9 tỷ USD vào cuối tuần từ 7/9 đến 31/10",
  "description": "Vào thứ Bảy và Chủ nhật, các thị trường HIP-3 trên Hyperliquid giao dịch trung bình khoảng 590 triệu USD mỗi ngày, so với khoảng 2,9 tỷ USD vào ngày thường. Ước tính từ nến ngày công khai.",
  "lead": {
    "value": "$8,9 tỷ",
    "label": "vào cuối tuần, 7/9 – 31/10"
  },
  "imageAlt": null,
  "corrections": []
}
---
Từ ngày 7/9 đến 31/10/2026, các thị trường HIP-3 trên Hyperliquid giao dịch khoảng 8,9 tỷ USD vào các ngày thứ Bảy và Chủ nhật. Tính trên 15 ngày cuối tuần, con số này tương đương khoảng 590 triệu USD mỗi ngày. Một ngày thường trung bình trong cùng các tuần đó giao dịch khoảng 2,9 tỷ USD, nghĩa là một ngày cuối tuần bằng khoảng một phần năm khối lượng của một ngày thường.

```figures
$8,9 tỷ | vào cuối tuần, 7/9 – 31/10
$590 triệu | một ngày cuối tuần trung bình
$2,9 tỷ | một ngày thường trung bình
```

## Giao dịch khi sàn đóng cửa

HIP-3 cho phép các builder triển khai thị trường hợp đồng vĩnh cửu của riêng mình trên Hyperliquid, bao gồm cổ phiếu, chỉ số và hàng hóa. Các thị trường này giao dịch suốt ngày đêm, kể cả khi các sàn niêm yết tài sản gốc đóng cửa.

Giá cuối tuần được lấy từ sổ lệnh cho đến giờ mở cửa. Giá này có thể lệch khỏi giá mở cửa của tài sản gốc vào thứ Hai.

## Phương pháp

- **Nguồn.** API công khai của Hyperliquid: nến ngày của từng thị trường HIP-3.
- **Thị trường.** 166 thị trường HIP-3: những thị trường đang niêm yết và giao dịch tại thời điểm đọc nến, ngày 2/11/2026.
- **Ngày.** UTC. Thứ Bảy và Chủ nhật đều tính từ 00:00 đến 24:00 UTC.
- **Khối lượng.** Giá trị danh nghĩa, tính bằng đô la, ước tính từ nến. Đây là ước tính của chúng tôi, không phải số liệu chính thức.
- **Làm tròn.** Hai chữ số có nghĩa.

```details Những gì các con số không nói lên
Ngày UTC không khớp với giờ giao dịch của các sàn. Các sàn chứng khoán lớn đóng cửa vào tối thứ Sáu theo giờ UTC và mở cửa vào chiều thứ Hai theo giờ UTC, nên trong số liệu này, một phần thời gian sàn đóng cửa rơi vào các ngày thường.

Ước tính này tính các thị trường HIP-3 đang niêm yết và giao dịch tại thời điểm đọc nến, bất kể tài sản là gì. Thị trường đã bị hủy niêm yết trước đó, hoặc không có giao dịch vào ngày đó, không nằm trong số liệu, nên tổng có thể thấp hơn một chút.

Khối lượng không phải hợp đồng mở, và không nói lên điều gì về việc giá sẽ đi về đâu.
```
