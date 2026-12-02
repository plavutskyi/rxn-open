---
{
  "slug": "how-to-bridge-and-swap-tokens-on-rxn",
  "locale": "vi",
  "of": "7bbfefbf9013f923",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T09:11:00Z"
  },
  "title": "Cách bridge và swap token trên RXN, thấy mọi khoản phí trước khi ký",
  "description": "Chuyển token sang chain khác, swap nó, hoặc gửi thẳng vào tài khoản Hyperliquid của bạn trên trang Bridge. Sáu bước trên màn hình thật.",
  "lead": null,
  "imageAlt": "Trang Bridge của RXN nghiêng giữa bầu trời đêm: bạn trả gì, bạn nhận gì và mọi khoản phí trước khi ký.",
  "corrections": []
}
---
Trong bài học này, bạn chuyển một token sang chain khác, swap nó lấy token khác, hoặc gửi thẳng vào tài khoản Hyperliquid của bạn, và đọc mọi khoản phí trước khi ví của bạn ký.

Relay chuyển tiền và RXN không bao giờ giữ tiền: mỗi bước được ký trong chính ví của bạn.

```step swap-open swap-open-phone
Mở Bridge trên thanh ở đầu bất kỳ trang RXN nào. | Thanh trên cùng của RXN với Bridge, đánh dấu (1).
```

Trên điện thoại, chạm Tôi ở dưới cùng: Bridge là một ô ở đó.

```step swap-pay
Bấm vào token dưới Bạn trả rồi chọn mạng và token của nó. | Chọn token, với Base và USDC đã chọn, đánh dấu (2).
```

```step swap-get
Bấm vào token dưới Bạn nhận rồi chọn thứ bạn muốn nhận về. | Chọn token, với Base và ETH đã chọn, đánh dấu (3).
```

Swap hoạt động trên một chain và giữa hai chain. Để nạp tiền vào tài khoản giao dịch, chọn Hyperliquid dưới Bạn nhận, hoặc bấm Nạp vào Hyperliquid ở đầu biểu mẫu.

```step swap-fees
Nhập số lượng và bấm Chi tiết phí để xem mọi khoản phí trước khi ký. | Biểu mẫu với số lượng, mức nhận tối thiểu, tổng chi phí và từng khoản phí, đánh dấu (4).
```

```step swap-sign
Bấm Swap, hoặc Nạp vào Hyperliquid, rồi ký từng bước trong ví của bạn. | Nút dưới các dòng giá, đánh dấu (5).
```

```step swap-transfers
Bấm Lịch sử chuyển của bạn để theo dõi từng lệnh cho đến khi tiền đến. | Lịch sử chuyển của bạn, từng lệnh với trạng thái của nó, đánh dấu (6).
```

```details RXN lấy gì, kiểm tra gì và từ chối gì
- **Phí RXN** là 0,1% khi chuyển cùng một token sang chain khác và 0,2% khi token thay đổi. Nạp vào Hyperliquid không trả gì cho RXN. Phí này là một phần trong báo giá của Relay và nằm trên dòng riêng.
- **Phí Relay và phí mạng** cũng có dòng riêng, bên cạnh tác động giá, tổng chi phí và mức nhận tối thiểu.
- **RXN đọc từng bước** trước khi ví của bạn thấy nó, và từ chối cả lộ trình nếu một bước làm điều gì đó mà RXN không đọc được.
- **Giới hạn:** lộ trình mất hơn 30% vì tác động giá, hoặc có mức tối thiểu dưới 90% số lượng Relay báo sẽ đến, sẽ bị từ chối.
- **Mạng:** Solana, Robinhood Chain, Hyperliquid, Ethereum, Base và Arbitrum đứng đầu, và mọi mạng khác Relay hỗ trợ chỉ cần một lần tìm kiếm. Bitcoin chỉ dùng được làm đích đến.
- **Giá có thể thay đổi** giữa lúc báo giá và lúc khớp: lệnh khớp không thấp hơn mức tối thiểu hiển thị, hoặc được hoàn tiền.
```

```wrong Điều gì có thể sai
Nút hiện Kết nối ví | Kết nối ví đang giữ token: ví EVM cho Ethereum, Base, Arbitrum và Hyperliquid, ví Solana cho Solana.
Biểu mẫu báo không có lộ trình, hoặc RXN không kiểm tra được lộ trình | Thử số lượng hoặc token khác: RXN chỉ đưa ra những lộ trình mà nó đọc được từng bước.
Một lệnh hiện Đã hoàn tiền trong Lịch sử chuyển của bạn | Relay không khớp được lệnh ở mức tối thiểu hiển thị và đã gửi tiền về nơi nó xuất phát. Hãy yêu cầu lại để có giá mới.
```

## Các con số đến từ đâu

[Tài liệu RXN: bridge và swap](https://rxn.gg/docs/account#bridge) và [Tài liệu RXN: mọi khoản phí](https://rxn.gg/docs/fees#other). Giá và số lượng trên màn hình chỉ để minh họa. Bài học này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
