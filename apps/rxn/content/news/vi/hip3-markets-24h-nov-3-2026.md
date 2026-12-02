---
{
  "slug": "hip3-markets-24h-nov-3-2026",
  "locale": "vi",
  "of": "398a22133e4bf7d7",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:53Z"
  },
  "title": "Thị trường HIP-3 giao dịch khoảng 4,5 tỷ USD trong một ngày, dầu dẫn đầu",
  "description": "Trong 24 giờ tính đến 15:35 UTC ngày 3/11, 167 thị trường HIP-3 trên Hyperliquid giao dịch khoảng 4,5 tỷ USD, chiếm 43% tổng khối lượng hợp đồng vĩnh cửu tại đây. Dầu thô dẫn đầu.",
  "lead": {
    "value": "$4,5 tỷ",
    "label": "khối lượng HIP-3 trong 24 giờ"
  },
  "imageAlt": null,
  "corrections": []
}
---
Trong 24 giờ tính đến 15:35 UTC ngày 3/11/2026, 167 thị trường HIP-3 của Hyperliquid giao dịch khoảng 4,5 tỷ USD. Trong cùng khoảng thời gian đó, các hợp đồng vĩnh cửu chính của Hyperliquid giao dịch khoảng 6,0 tỷ USD, nghĩa là HIP-3 chiếm 43% tổng khối lượng hợp đồng vĩnh cửu tại đây.

```figures
$4,5 tỷ | khối lượng HIP-3 trong 24 giờ
43% | tổng khối lượng hợp đồng vĩnh cửu trên Hyperliquid
$4,4 tỷ | hợp đồng mở (OI) của HIP-3
```

## Dầu dẫn đầu phiên

Thị trường HIP-3 sôi động nhất là dầu thô (WTI), với khoảng 580 triệu USD được giao dịch. Theo sau là dầu Brent với khoảng 470 triệu USD, rồi hợp đồng vĩnh cửu chỉ số `XYZ100` với khoảng 380 triệu USD. Xa hơn trong danh sách, bạc giao dịch khoảng 190 triệu USD.

Đây là các hợp đồng vĩnh cửu trên cổ phiếu, chỉ số, hàng hóa và tiền tệ, do các builder triển khai theo HIP-3. Chúng giao dịch suốt ngày đêm. Khi các sàn niêm yết tài sản gốc đóng cửa, giá được lấy từ sổ lệnh và có thể lệch khỏi giá mở cửa của tài sản gốc.

## Phương pháp

- **Nguồn.** API công khai của Hyperliquid: danh sách các dex HIP-3, rồi dữ liệu trong ngày của từng thị trường từ `metaAndAssetCtxs`.
- **Thời gian.** Một lần đọc, lúc 15:35 UTC ngày 3/11/2026. Khối lượng tính trong cửa sổ 24 giờ trượt mà API trả về tại thời điểm đó.
- **Khối lượng.** Giá trị danh nghĩa, tính bằng đô la. Hợp đồng mở được định giá theo giá đánh dấu của từng thị trường.
- **Làm tròn.** Hai chữ số có nghĩa.

```details Những gì các con số không nói lên
Cửa sổ 24 giờ trượt không phải một ngày theo lịch, và một lần đọc không phải là xu hướng: vào một giờ khác, các con số sẽ khác.

Khối lượng không phải hợp đồng mở, và cả hai đều không cho biết giá sẽ đi về đâu.
```
