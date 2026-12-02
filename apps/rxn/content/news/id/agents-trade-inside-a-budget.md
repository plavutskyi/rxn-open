---
{
  "slug": "agents-trade-inside-a-budget",
  "locale": "id",
  "of": "8c6911cd05f6e3a6",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:59Z"
  },
  "title": "Agen AI di RXN trading dalam batas anggaran yang Anda tanda tangani",
  "description": "Agen Anda membaca pasar RXN dan trading dari akun Anda dalam batas rugi, batas ukuran, dan jangka waktu yang Anda tetapkan.",
  "lead": {
    "value": "30",
    "label": "hari paling lama, lalu Anda tanda tangan lagi"
  },
  "imageAlt": null,
  "corrections": []
}
---
Agen AI bisa membaca setiap pasar yang ditampilkan RXN dan trading dari akun Hyperliquid Anda. Agen melakukannya dalam batas yang Anda tanda tangani: berapa besar kerugian yang boleh dialaminya, berapa besar posisi yang boleh dipegang, di pasar mana, dan untuk berapa lama. Kuncinya bisa trading dan tidak pernah bisa menarik dana.

```figures
12 | tool untuk membaca pasar, akun mana pun, dan kalender
20 | kali batas rugi: posisi terbesar yang boleh dipegangnya
30 | hari paling lama, lalu Anda tanda tangan lagi
```

## Batas yang Anda tanda tangani

- **Batas rugi.** Kerugian maksimum sejak Anda tanda tangan: biaya, funding, dan kerugian setiap posisi jika kena stop-nya. Profit setelah rugi tidak mengisi ulang batasnya.
- **Ukuran.** Posisi yang dipegangnya tetap dalam 20 kali batas rugi, seketat apa pun stop-nya. Batas rugi $50 memungkinkan posisi senilai $1.000.
- **Leverage dan pasar.** Leverage tertinggi dan pasar yang boleh diperdagangkan, tidak pernah melebihi batas maksimum pasar itu sendiri.
- **Waktu.** Hingga 30 hari. Lalu Anda tanda tangan lagi.

## Cara terhubung

Server RXN berjalan di komputer Anda sendiri, di samping agen Anda, dan mendukung MCP. Claude Code, Claude Desktop, atau bot Anda sendiri bisa memanggilnya lewat stdio atau HTTP, dan setiap jawaban berupa JSON. Lalu Anda bertanya dengan kata-kata biasa, misalnya: “Pasar mana yang membayar funding paling besar ke posisi short?”

Agar agen bisa trading, Anda menyetujui satu kunci untuk agen di halaman API Hyperliquid. Itu kunci milik agen sendiri, bukan kunci RXN di browser Anda, dan Hyperliquid mengizinkannya trading, tetapi tidak pernah mengizinkannya menarik dana.

```details Status saat ini
Batas di atas adalah batas yang diterapkan server RXN pada agen, sebagaimana dicantumkan rxn.gg/docs dari kodenya.

Agen bisa merugi dalam batasnya, seperti trader mana pun. Futures perpetual memiliki risiko kerugian.
```
