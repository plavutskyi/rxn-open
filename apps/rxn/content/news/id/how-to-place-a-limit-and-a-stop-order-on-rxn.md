---
{
  "slug": "how-to-place-a-limit-and-a-stop-order-on-rxn",
  "locale": "id",
  "of": "b16759add6ed4430",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Cara memasang order limit dan order stop di RXN",
  "description": "Masuk di harga Anda sendiri dengan limit, tangkap pergerakan di harga pemicu dengan stop, dan batalkan salah satunya di bawah grafik. Empat langkah di layar sungguhan.",
  "lead": null,
  "imageAlt": "Terminal RXN miring di langit malam: sebuah limit dan sebuah stop menunggu di grafik dan di tab Order.",
  "corrections": []
}
---
Dalam pelajaran ini Anda memasang order limit yang menunggu harga Anda dan order stop yang aktif di harga pemicu. Lalu Anda menemukannya di bawah grafik dan membatalkan salah satunya.

Order market terisi sekarang di harga terbaik buku order. Limit menunggu harga Anda, dan stop menunggu harga mencapai pemicu Anda.

```step limit-price
Tekan Lanjutan di bagian atas tiket order, lalu Limit, dan ketik harga Anda. | Tiket order dengan Lanjutan dan Limit terpilih dan harga terketik, ditandai (1).
```

GTC di bawahnya menahan order sampai terisi atau Anda membatalkannya. Tengah memasukkan harga tengah buku order ke kolom.

```step limit-send
Ketik jumlahnya dan tekan tombol di bagian bawah tiket order. | Jumlah, baris di atas tombol, dan tombolnya, ditandai (2).
```

Di atas tombol, tiket order menunjukkan ukuran, harga likuidasi, dan biaya sebelum Anda mengirim.

```step limit-stop
Tekan Stop, ketik pemicunya, dan pilih Di harga market atau Di harga limit. | Stop terpilih, pemicu terketik, dan cara terisinya, ditandai (3).
```

Lalu ketik jumlahnya dan tekan tombol, sama seperti limit. Stop beli menunggu di atas harga, stop jual di bawahnya.

```step limit-orders
Buka Order di bawah grafik dan tekan × untuk membatalkan order. | Tab Order dengan sebuah stop dan sebuah limit, × milik stop ditandai (4).
```

Tiap order yang menunggu juga tampil di grafik sebagai garis, dengan × miliknya sendiri.

Di ponsel, tekan Long atau Short di bagian bawah layar trading: tiket order yang sama terbuka sebagai lembar, dengan Limit dan Stop di samping Market.

```details Apa yang dilakukan tiap order, dan angkanya
- **Market** terisi sekarang di harga terbaik buku order, dalam 2% dari harga tengah. Yang tidak terisi di sana dibatalkan.
- **Limit** menunggu di harga Anda. **GTC** menunggu sampai terisi atau Anda membatalkannya, **IOC** mengisi yang bisa sekarang dan membatalkan sisanya, dan **Post-Only** hanya diam di buku order dan tidak pernah mengambil.
- **Stop** menjadi order market saat harga mark mencapai pemicu Anda, atau order limit di harga Anda dengan **Di harga limit**.
- **Reduce-Only** hanya bisa memperkecil posisi, tidak pernah membuka atau membaliknya.
- **Biaya**: RXN mengambil 0,02% dari order yang bisa mengambil dari buku order, termasuk limit GTC. Order Post-Only yang Anda pasang tidak membayar biaya ke RXN.
- Hyperliquid tidak menerima order di bawah $10.
```

```wrong Apa yang bisa salah
Tiket order menyebut Post-Only di harga ini akan langsung terisi | Jauhkan harga dari buku order: di bawah harga jual terbaik untuk membeli, di atas harga beli terbaik untuk menjual.
Tiket order menyebut harga pemicu berada di sisi harga yang salah | Stop beli menunggu di atas harga, stop jual di bawahnya.
Stop terisi di harga yang lebih buruk dari pemicunya | Di harga market, stop terisi di harga berikutnya yang ada, dan di pasar yang cepat harga itu bisa jauh. Di harga limit membatasi harga, tetapi order bisa tidak terisi.
```

Stop tidak menjanjikan harganya, dan limit tidak menjanjikan terisi.

## Dari mana angkanya

[Dokumentasi RXN: order](https://rxn.gg/docs/trading#orders) dan [Dokumentasi RXN: biaya RXN atas trading](https://rxn.gg/docs/fees#rxn). Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
