---
{
  "slug": "what-a-trade-costs-on-rxn",
  "locale": "vi",
  "of": "ed4bff8af380691b",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:53Z"
  },
  "title": "Một giao dịch trên RXN tốn bao nhiêu, hiện rõ trước khi bạn bấm",
  "description": "Phí RXN cộng thêm vào phí của chính Hyperliquid. Khung đặt lệnh quét sổ lệnh theo khối lượng của bạn và hiện toàn bộ chi phí trước khi bạn ký.",
  "lead": {
    "value": "2 bps",
    "label": "phí RXN trên hầu hết thị trường"
  },
  "imageAlt": null,
  "corrections": []
}
---
Mọi lệnh trên RXN đều được gửi tới Hyperliquid và tất toán tại đó. Lệnh trả phí của Hyperliquid, cộng thêm phí RXN. Trước khi bạn ký, khung đặt lệnh hiện toàn bộ chi phí của lệnh theo đúng khối lượng của bạn: giá khớp, khoảng cách từ giá đó tới giá giữa, và cả hai loại phí.

```figures
2 bps | phí RXN trên hầu hết thị trường
0,5 bps | trên thị trường HIP-3 ở chế độ tăng trưởng
0,045% | phí taker cơ bản của Hyperliquid, hợp đồng vĩnh cửu chính
```

## Hai loại phí

**Phí của Hyperliquid.** Trên các hợp đồng vĩnh cửu chính, biểu phí của Hyperliquid bắt đầu ở 0,045% cho taker và 0,015% cho maker, và giảm dần khi tài khoản giao dịch nhiều hơn. Thị trường HIP-3 có mức phí riêng, được đặt cùng deployer của từng thị trường. Khung đặt lệnh dùng chính mức phí của bạn trên từng thị trường.

**Phí của RXN.** 2 bps (0,02%) trên thị trường crypto và thị trường tiêu chuẩn, và 0,5 bps (0,005%) trên thị trường HIP-3 ở chế độ tăng trưởng, chế độ do deployer bật cho từng thị trường. Lệnh Limit Post only do bạn đặt không mất phí RXN. Chase hoặc Scale trả 1 bp cho mỗi lệnh Post only nó đặt chờ, hoặc mức phí riêng của thị trường nếu mức đó thấp hơn.

## Một ví dụ cụ thể

Một lệnh thị trường $10.000 trên hợp đồng vĩnh cửu crypto, theo mức phí cơ bản của Hyperliquid: phí Hyperliquid là $4,50, phí RXN là $2. Tổng cộng $6,50, chưa tính trượt giá. Khung đặt lệnh cộng thêm khoản chênh lệch giá mà lệnh phải chịu khi quét qua sổ lệnh, nên con số bạn thấy là con số bạn trả tại thời điểm đó.

## Cách tính tổng chi phí

“Tổng phí” quét sổ lệnh trực tiếp qua từng mức giá theo khối lượng của bạn: giá khớp trung bình, khoảng cách tới giá giữa, phí Hyperliquid theo mức phí của bạn và phí RXN. Lệnh Limit nằm chờ thì không tính trượt giá và tính phí maker. Khi 20 mức giá mỗi phía mà Hyperliquid hiển thị không đủ khớp khối lượng, khung đặt lệnh báo “sổ lệnh quá mỏng” thay vì đoán.

```details Cách duyệt phí
Ví của bạn duyệt một lần mức trần cho phí RXN, 5 bps, và Hyperliquid không bao giờ thu nhiều hơn mức bạn đã duyệt. Sau đó mỗi lệnh mang mức phí của thị trường tương ứng. Nếu chưa duyệt, lệnh được gửi không kèm phí RXN: lệnh không bao giờ bị từ chối vì lý do này.

Hyperliquid tính phí builder theo lệnh, không theo lần khớp. Lệnh Limit nằm chờ vẫn trả phí RXN kể cả khi khớp dưới dạng maker; chỉ lệnh Post only do bạn đặt mới chắc chắn không mất phí.
```
