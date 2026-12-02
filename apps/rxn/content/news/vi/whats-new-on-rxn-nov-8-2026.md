---
{
  "slug": "whats-new-on-rxn-nov-8-2026",
  "locale": "vi",
  "of": "1e76654012715c89",
  "translated": {
    "by": "RXN",
    "at": "2026-11-08T11:59:00Z"
  },
  "title": "Có gì mới trên RXN: nhiều thị trường trên bàn Scalp, sàn tốt nhất và API công khai",
  "description": "Bốn thị trường cạnh nhau, sàn rẻ nhất cho khối lượng của bạn, ba cách khớp một lệnh, nhật ký kế hoạch và thực tế, cùng API chỉ đọc. Tất cả đã có trên rxn.gg.",
  "lead": null,
  "imageAlt": "Bàn Scalp của RXN với bốn thị trường đã ghim, phía trên mặt tối của Trái Đất.",
  "corrections": []
}
---
Ngày 7 và 8 tháng 11 năm 2026, rxn.gg có tám thay đổi, và tất cả đều đã hoạt động. Người lướt sóng có nhiều thị trường trên một bàn. Người giao dịch cổ phiếu thấy sàn nào vào lệnh rẻ nhất cho khối lượng của mình, còn lệnh thị trường có ba cách khớp, mỗi cách kèm giá riêng. Nhà phát triển có một API công khai.

Phần lớn có thể thử trong Demo, không cần ví, chỉ vài phút.

```figures
4 | thị trường cạnh nhau trên bàn Scalp
3 | cách khớp một lệnh, mỗi cách kèm giá đầy đủ
60 | yêu cầu API mỗi phút, không cần khóa
```

| Có gì mới | Tìm ở đâu |
| --- | --- |
| Nhiều thị trường | Giao dịch, giao diện Scalp, Ghim trên một thị trường |
| Sàn tốt nhất | Tab Thị trường của phiếu lệnh, trên thị trường có ở nhiều sàn |
| Lệnh thông minh | Tab Thị trường của phiếu lệnh, mục Cách khớp |
| Phiếu lệnh đơn giản | Phiếu lệnh, Đơn giản |
| Nhật ký thuật toán | Danh mục, Nhật ký, Thuật toán |
| Đồng hồ phí | Danh mục, bên dưới giá trị tài khoản |
| Radar tỷ lệ cược | Dự đoán, Radar |
| API công khai và webhook | `rxn.gg/v1`, mô tả trong [tài liệu cho nhà phát triển](/docs/developers) |

## Nhiều thị trường trên bàn Scalp

Ghim một thị trường trên bàn Scalp và nó sẽ ở đó, tối đa bốn cái cùng lúc. Mỗi thị trường đã ghim có sổ lệnh riêng theo bước giá của Hyperliquid, các giao dịch ở từng mức giá và băng giao dịch riêng, nên bạn theo dõi BTC, ETH, SOL và HYPE cạnh nhau.

```shot whats-new-multi
Bàn Scalp trong Demo với bốn thị trường đã ghim, có đánh số | Bốn thị trường đã ghim với sổ lệnh và giao dịch (1), thị trường đang trên biểu đồ (2), và biểu đồ với thang giá (3).
```

Một thị trường ở trạng thái Trên biểu đồ: biểu đồ, thang giá, phiếu lệnh và phím tắt đều giao dịch thị trường đó. Bấm vào tên, sổ lệnh hoặc giao dịch của thị trường khác để đưa nó lên biểu đồ. Trong một giây sau khi chuyển, các phím mở, đóng hay hủy tất cả sẽ chờ, để bàn tay nhanh không giao dịch nhầm thị trường.

## Sàn tốt nhất cho khối lượng của bạn

Cùng một cổ phiếu có thể giao dịch trên nhiều sàn của Hyperliquid. Ví dụ NVDA có trên trade[XYZ] và trên EntropyIO. Trên thị trường như vậy, tab Thị trường của phiếu lệnh thêm một dòng dưới số tiền: nơi vào lệnh thị trường với khối lượng của bạn tốn ít nhất.

```shot whats-new-venue
Phiếu lệnh NVDA với dòng sàn và bảng so sánh đang mở, có đánh số | Kết luận cho khối lượng của bạn (1), giá đầy đủ của từng sàn với phí, spread, funding và độ sâu (2), và Chuyển (3).
```

Dòng này ghi «Vào lệnh ở đây rẻ nhất cho khối lượng này», hoặc nêu sàn rẻ hơn, rẻ hơn bao nhiêu và vì sao: giá tốt hơn, sổ lệnh sâu hơn, phí thấp hơn hay chế độ tăng trưởng. So sánh mở từng sàn cho cùng số đô la, kèm funding của giờ này và độ sâu trong phạm vi 2% quanh giá giữa.

RXN không bao giờ chuyển lệnh của bạn. Chuyển chỉ đổi thị trường, và bạn xem lại lệnh như thường lệ. Giá cách xa hơn 2% là một hợp đồng khác, còn sàn giữ ký quỹ bằng token khác sẽ để tiền của bạn nằm yên, nên cả hai đều không được gọi là rẻ hơn.

## Ba cách khớp một lệnh

Tab Thị trường giờ hỏi lệnh nên khớp thế nào, và tính giá từng cách cho khối lượng của bạn trên sổ lệnh lúc đó: giá khớp, phí Hyperliquid, phí RXN và khả năng khớp.

```shot whats-new-smart
Tab Thị trường với ba cách khớp, có đánh số | Thụ động (1), Cân bằng (2) và Khẩn (3), mỗi cách kèm giá đầy đủ tính bằng điểm cơ bản và đô la.
```

- **Thụ động** đặt một lệnh post-only ở giá tốt nhất. Trả phí maker và có thể không bao giờ khớp nếu giá đi xa.
- **Cân bằng** bám theo giá tốt nhất trong phạm vi 1%. Sau 30 giây, phần còn lại khớp theo giá thị trường, không bao giờ vượt quá mức giá đó.
- **Khẩn** là lệnh thị trường ngay lập tức, trong phạm vi 2% quanh giá giữa.

Khi bạn chưa chọn, phiếu lệnh gửi lệnh thị trường như trước. Lựa chọn của bạn được lưu trên thiết bị này.

## Phiếu lệnh đơn giản cho giao dịch đầu tiên

Thiết bị mới giờ mở phiếu lệnh đơn giản: một ô nhập số tiền và hai nút. Với cổ phiếu là Mua và Bán, với tiền mã hóa là Long và Short.

```shot whats-new-simple
Phiếu lệnh đơn giản cho NVDA với số tiền, hai nút và các dòng bên dưới, có đánh số | Số tiền (1), hai nút (2), và số có thể mất, số phải trả và sàn có đang mở hay không (3).
```

Phiếu lệnh giao dịch với đòn bẩy 1 trên ký quỹ cô lập, nên lệnh mua chỉ có thể mất tối đa số bạn bỏ vào, còn lệnh bán có Guard bảo vệ. Các dòng dưới nút cho biết bạn có thể mất bao nhiêu, phải trả bao nhiêu để mở và sàn gốc của cổ phiếu có đang đóng cửa không. Nâng cao mở phiếu lệnh đầy đủ bằng một chạm, cùng các con số, và phiếu lệnh nhớ lựa chọn của bạn.

## Kế hoạch cạnh thực tế: nhật ký thuật toán

Mỗi lần chạy Chase, Scale hay TWAP giờ có trang riêng, và trong Demo, mỗi lần chạy grid hay bot cũng vậy. Trang giữ kế hoạch mà phiếu lệnh tính lúc bắt đầu, gồm khối lượng, giá tệ nhất và giá giữa, rồi đặt cạnh đó những gì các lệnh thực sự đã khớp: giá trung bình, tỷ lệ maker và taker và cả hai loại phí, chính xác đến từng xu.

```shot whats-new-journal
Một lệnh Chase giấy đã xong trong Demo, với kế hoạch cạnh thực tế, có đánh số | Lần chạy (1), đường đến trang của nó trong Nhật ký (2), và kế hoạch cạnh thực tế (3).
```

Các lần khớp được đối chiếu với những lần Hyperliquid gắn thẻ của thuật toán, và trang sẽ nói nếu có chênh lệch. Một lệnh Chase dừng vì trang bị đóng được ghi là bị gián đoạn, không bao giờ là đã xong. Mọi lệnh khác cũng nhận một biên nhận theo cùng tinh thần: điều phiếu lệnh hứa cạnh điều đã khớp.

Các lần chạy nằm ở Danh mục, Nhật ký, Thuật toán. Trong Demo, Chase và TWAP chạy bằng tiền giấy với cùng nhật ký. Các lần chạy ở lại trong trình duyệt của bạn, và mỗi lần có thể lưu thành CSV.

## Phí của bạn trong một cái nhìn

Danh mục giờ hiển thị 30 ngày qua bằng bốn con số: khối lượng, phí, funding và kết quả ròng. Bên cạnh là 7 ngày qua: số giao dịch mỗi ngày, tỷ lệ maker và taker, và số lần Guard kích hoạt.

```shot whats-new-fees
Đồng hồ phí trong Danh mục với hai nửa được đánh số | 30 ngày qua (1) và 7 ngày qua (2).
```

Các con số lấy từ các lần khớp và funding của bạn trên Hyperliquid, tính đủ mọi khoản phí, của Hyperliquid lẫn của RXN. Mỗi số được làm tròn về phía kém đẹp hơn, không có điểm số hay lời khuyên.

## Radar tỷ lệ cược trong Dự đoán

Cùng một sự kiện có thể giao dịch trên hai sàn với tỷ lệ cược khác nhau. Bảng Radar trong Dự đoán tìm những cặp như vậy và cho thấy hai xác suất cách nhau bao xa, số tiền trong phạm vi 2¢ quanh giá tốt nhất của mỗi bên, và phần còn lại sau phí của cả hai sàn.

```shot whats-new-radar
Bảng Radar trong Dự đoán trên rxn.gg, có đánh số | Các cặp sàn có tỷ lệ cược khác nhau (1), hôm nay không cặp nào cùng quy tắc, và các sự kiện giá của Hyperliquid so với hợp đồng vĩnh cửu của chúng (2).
```

Radar chỉ ghép hai thị trường khi câu hỏi, kết quả, thời điểm, nguồn và quy tắc đều đã biết và giống nhau. Hôm nay ít sàn nêu đủ những điều đó, nên danh sách này thường trống, còn các cặp na ná được liệt kê riêng kèm lý do.

Bảng thứ hai đặt mỗi sự kiện giá của Hyperliquid cạnh xác suất mà giá và độ biến động của hợp đồng vĩnh cửu của nó hàm ý: một mô hình, không phải dự báo. Radar chỉ đọc; nó không bao giờ giao dịch.

## API công khai và webhook

`rxn.gg/v1` là API miễn phí, chỉ đọc, với cùng các truy vấn và câu trả lời như máy chủ MCP của RXN: thị trường, sổ lệnh, giao dịch, nến, funding, bộ lọc thị trường, lịch sự kiện và quy mô vị thế cho mức lỗ bạn chấp nhận. API được mô tả bằng OpenAPI tại `rxn.gg/v1/openapi.json`, nhận 60 yêu cầu mỗi phút từ mỗi địa chỉ và không cần khóa.

```shot whats-new-api
Chương dành cho nhà phát triển trong tài liệu với REST API được đánh số | API và trạng thái của nó (1), và các route của nó (2).
```

Webhook gửi ba sự kiện thị trường đến máy chủ của bạn: `listing`, `price` và `funding-record`. Mỗi lần gửi được ký bằng HMAC-SHA256 trong tiêu đề `RXN-Webhook-Signature`, để bạn kiểm tra nó đến từ RXN. `listing` hay `price` đến khoảng ba phút sau diễn biến thị trường, còn `funding-record` đến trong vòng một giờ, phù hợp cho cảnh báo chứ không phải giao dịch từng giây. Mỗi địa chỉ có thể giữ 5 đăng ký.

Không route nào ký, gửi lệnh, nhận khóa hay đọc tài khoản. Mọi route và giới hạn đều có trong [tài liệu cho nhà phát triển](/docs/developers).

## Cũng mới

- **Thang giá trên bàn Scalp.** Mọi mức giá theo bước của Hyperliquid cạnh biểu đồ; bấm vào một dòng để soạn lệnh giới hạn với khối lượng của phiếu lệnh.
- **Kịch bản trước kỳ báo cáo và cuối tuần.** Một thẻ trên vị thế cổ phiếu của bạn cho biết điều gì có thể xảy ra và sẽ tốn bao nhiêu.
- **Vốn hóa cạnh giá** trong danh sách thị trường, cho tiền mã hóa và cổ phiếu, với cách sắp xếp cho biết đang xếp theo chiều nào.

Đang xây, trên [lộ trình](/roadmap): chế độ tự lái chạy trên máy tính của chính bạn, đấu trường cho agent và cảnh báo đến điện thoại khi RXN đang đóng.

## Câu hỏi của nhà giao dịch

### Tôi có cần ví để thử không?

Không. Nhiều thị trường, phiếu lệnh đơn giản và lệnh Chase giấy đều chạy trong Demo. Ba cách khớp và sàn tốt nhất hiện trên phiếu lệnh của thị trường thật trước khi bạn kết nối bất cứ gì. Radar và API chỉ đọc.

### RXN có chuyển lệnh của tôi sang sàn rẻ hơn không?

Không. Dòng đó chỉ so sánh. Chuyển đổi thị trường trên phiếu lệnh, và không có gì được gửi đi cho đến khi bạn xem lại lệnh và bấm nút.

### API có miễn phí không, có cần khóa không?

Miễn phí và không cần khóa, 60 yêu cầu mỗi phút từ mỗi địa chỉ. Nó không bao giờ giao dịch và không bao giờ đọc tài khoản.

### Các lần chạy thuật toán của tôi được lưu ở đâu?

Chỉ trong trình duyệt của bạn. Không có gì được gửi lên máy chủ, và bạn có thể lưu bất kỳ lần chạy nào thành CSV.

## Các con số đến từ đâu

Mọi con số ở đây lấy từ [tài liệu của RXN](/docs) và [bản đồ sản phẩm](/docs/map) vào ngày 8 tháng 11 năm 2026. Các hình được chụp trên một bản dựng của rxn.gg với các công tắc của nó, trên dữ liệu Hyperliquid đã ghi lại và một tài khoản giả; lệnh Chase giấy chạy trên giá trực tiếp của Hyperliquid, còn radar là chính rxn.gg. Giá và số tiền trong hình chỉ mang tính minh họa.

Bài viết này giải thích cách RXN hoạt động; đây không phải lời khuyên giao dịch.
