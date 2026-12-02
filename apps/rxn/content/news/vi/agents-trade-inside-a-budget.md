---
{
  "slug": "agents-trade-inside-a-budget",
  "locale": "vi",
  "of": "8c6911cd05f6e3a6",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:53Z"
  },
  "title": "AI agent trên RXN giao dịch trong ngân sách do bạn ký",
  "description": "Agent của bạn đọc các thị trường của RXN và giao dịch từ tài khoản của bạn trong phạm vi hạn mức lỗ, mức trần khối lượng và thời hạn do bạn đặt.",
  "lead": {
    "value": "30",
    "label": "ngày tối đa, sau đó bạn ký lại"
  },
  "imageAlt": null,
  "corrections": []
}
---
Một AI agent có thể đọc mọi thị trường RXN hiển thị và giao dịch từ tài khoản Hyperliquid của bạn. Agent làm việc đó trong các giới hạn do bạn ký: được lỗ bao nhiêu, được giữ vị thế bao nhiêu, trên những thị trường nào và trong bao lâu. Khóa của agent giao dịch được và không bao giờ rút được tiền.

```figures
12 | công cụ để đọc thị trường, mọi tài khoản và lịch
20 | lần hạn mức lỗ: quy mô vị thế tối đa agent được giữ
30 | ngày tối đa, sau đó bạn ký lại
```

## Giới hạn bạn ký

- **Hạn mức lỗ.** Mức tối đa agent được lỗ kể từ khi bạn ký: phí, funding, và khoản lỗ của từng vị thế nếu chạm lệnh dừng. Khoản lãi sau một lần lỗ không bù lại hạn mức.
- **Khối lượng.** Tổng vị thế agent giữ luôn nằm trong mức 20 lần hạn mức lỗ, dù lệnh dừng có sát đến đâu. Hạn mức lỗ $50 cho phép giữ tối đa $1.000 vị thế.
- **Đòn bẩy và thị trường.** Đòn bẩy cao nhất và các thị trường agent được giao dịch, không bao giờ vượt mức tối đa của chính thị trường đó.
- **Thời hạn.** Tối đa 30 ngày. Sau đó bạn ký lại.

## Cách kết nối

Máy chủ của RXN chạy trên chính máy tính của bạn, cạnh agent, và hỗ trợ MCP. Claude Code, Claude Desktop hoặc bot của riêng bạn có thể gọi máy chủ này qua stdio hoặc HTTP, và mọi phản hồi đều là JSON. Sau đó bạn chỉ cần hỏi bằng lời thường, ví dụ: “Thị trường nào trả funding cao nhất cho Short?”

Để cho agent giao dịch, bạn duyệt một khóa cho agent trên trang API của Hyperliquid. Đây là khóa riêng của agent, không phải khóa RXN trong trình duyệt của bạn, và Hyperliquid cho khóa này giao dịch nhưng không bao giờ cho rút tiền.

```details Tình trạng hiện nay
Các giới hạn trên là những gì máy chủ của RXN áp dụng cho agent, đúng như rxn.gg/docs liệt kê từ code.

Agent có thể thua lỗ trong phạm vi giới hạn của mình, như bất kỳ trader nào. Hợp đồng vĩnh cửu có rủi ro thua lỗ.
```
