---
{
  "slug": "whats-new-on-rxn-nov-8-2026",
  "locale": "id",
  "of": "1e76654012715c89",
  "translated": {
    "by": "RXN",
    "at": "2026-11-08T11:59:00Z"
  },
  "title": "Yang baru di RXN: beberapa pasar di Scalping, venue terbaik, dan API publik",
  "description": "Empat pasar berdampingan, venue termurah untuk ukuran Anda, tiga cara mengeksekusi order, jurnal rencana dan fakta, serta API baca. Semua sudah aktif di rxn.gg.",
  "lead": null,
  "imageAlt": "Meja Scalping RXN dengan empat pasar yang disematkan, di atas sisi malam Bumi.",
  "corrections": []
}
---
Pada 7 dan 8 November 2026, delapan hal berubah di rxn.gg, dan semuanya sudah berjalan. Scalper mendapat beberapa pasar di satu meja. Siapa pun yang trading saham bisa melihat venue mana yang paling murah untuk masuk dengan ukurannya, dan order market mendapat tiga cara eksekusi, masing-masing dengan harganya. Developer mendapat API publik.

Sebagian besar bisa Anda coba di Simulasi, tanpa dompet, dalam beberapa menit.

```figures
4 | pasar berdampingan di meja Scalping
3 | cara mengeksekusi satu order, masing-masing dengan harga penuhnya
60 | permintaan API per menit, tanpa kunci
```

| Yang baru | Di mana |
| --- | --- |
| Beberapa pasar | Trading, tampilan Scalping, Sematkan pada sebuah pasar |
| Venue terbaik | Tab Market di tiket order, pada pasar yang terdaftar di beberapa venue |
| Order cerdas | Tab Market di tiket order, di bawah Cara eksekusi |
| Tiket sederhana | Tiket order, Sederhana |
| Jurnal algoritma | Portofolio, Jurnal, Algoritma |
| Pengukur biaya | Portofolio, di bawah nilai akun |
| Radar peluang | Prediksi, Radar |
| API publik dan webhook | `rxn.gg/v1`, dijelaskan di [dokumentasi untuk developer](/docs/developers) |

## Beberapa pasar di meja Scalping

Sematkan sebuah pasar di meja Scalping dan pasar itu tetap di sana, hingga empat sekaligus. Setiap pasar yang disematkan punya order book sendiri dengan tick Hyperliquid, transaksi di setiap harga, dan pita transaksinya sendiri, jadi Anda bisa memantau BTC, ETH, SOL, dan HYPE berdampingan.

```shot whats-new-multi
Meja Scalping di Simulasi dengan empat pasar yang disematkan, bernomor | Empat pasar yang disematkan dengan order book dan transaksinya (1), pasar yang ada di grafik (2), dan grafik dengan tangga harganya (3).
```

Satu pasar berstatus Di grafik: grafik, tangga harga, tiket order, dan tombol pintas memperdagangkannya. Klik nama, order book, atau transaksi pasar lain untuk memindahkannya ke grafik. Selama satu detik setelah berpindah, tombol yang membuka, menutup, atau membatalkan semuanya menunggu, agar tangan yang cepat tidak trading di pasar yang salah.

## Venue terbaik untuk ukuran Anda

Saham yang sama bisa diperdagangkan di beberapa venue Hyperliquid. NVDA, misalnya, ada di trade[XYZ] dan di EntropyIO. Pada pasar seperti itu, tab Market di tiket order menambahkan satu baris di bawah jumlah: di mana masuk dengan harga market untuk ukuran Anda paling murah.

```shot whats-new-venue
Tiket order NVDA dengan baris venue dan perbandingan yang terbuka, bernomor | Kesimpulan untuk ukuran Anda (1), harga penuh tiap venue dengan biaya, spread, funding, dan kedalaman (2), dan Pindah (3).
```

Baris itu berbunyi «Masuk paling murah di sini untuk ukuran ini», atau menyebut venue yang lebih murah, seberapa murah, dan alasannya: harga lebih baik, order book lebih dalam, biaya lebih rendah, atau mode pertumbuhan. Bandingkan membuka setiap venue untuk jumlah dolar yang sama, dengan funding jam ini dan kedalaman dalam 2% dari harga tengah.

RXN tidak pernah memindahkan order Anda. Pindah hanya mengganti pasar, dan Anda meninjau order seperti biasa. Harga yang terpaut lebih dari 2% adalah kontrak lain, dan venue yang menyimpan margin dalam token lain akan membuat dana Anda menganggur, jadi keduanya tidak disebut lebih murah.

## Tiga cara mengeksekusi satu order

Tab Market kini menanyakan bagaimana order harus dieksekusi, lalu menghitung harga tiap cara untuk ukuran Anda pada order book saat itu: harga eksekusi, biaya Hyperliquid, biaya RXN, dan seberapa mungkin order tereksekusi.

```shot whats-new-smart
Tab Market dengan tiga cara eksekusi, bernomor | Pasif (1), Seimbang (2), dan Segera (3), masing-masing dengan harga penuhnya dalam basis poin dan dolar.
```

- **Pasif** memasang satu order post-only di harga terbaik. Ia membayar biaya maker dan mungkin tidak pernah tereksekusi jika harga menjauh.
- **Seimbang** mengikuti harga terbaik hingga 1% jauhnya. Setelah 30 detik, sisanya masuk dengan harga market, tidak pernah melewati batas harga itu.
- **Segera** adalah order market sekarang, dalam 2% dari harga tengah.

Selama Anda belum memilih, tiket order mengirim order market seperti biasa. Pilihan Anda tersimpan di perangkat ini.

## Tiket sederhana untuk trade pertama

Perangkat baru kini membuka tiket sederhana: satu kolom untuk jumlah dan dua tombol. Pada saham tertulis Beli dan Jual, pada kripto Long dan Short.

```shot whats-new-simple
Tiket sederhana NVDA dengan jumlah, dua tombol, dan baris di bawahnya, bernomor | Jumlah (1), dua tombol (2), dan berapa yang bisa hilang, berapa yang Anda bayar, serta apakah bursa sedang buka (3).
```

Tiket ini trading dengan leverage 1 pada margin terisolasi, jadi pembelian paling banyak kehilangan dana yang Anda masukkan, dan penjualan dilindungi Guard. Baris di bawah tombol menunjukkan berapa yang bisa hilang, berapa yang Anda bayar untuk membuka, dan apakah bursa asal saham itu sedang tutup. Lanjutan membuka tiket lengkap dalam satu ketukan, dengan angka yang sama, dan tiket mengingat pilihan Anda.

## Rencana di samping fakta: jurnal algoritma

Setiap jalannya Kejar, Scale, atau TWAP kini punya halaman sendiri, dan di Simulasi juga setiap jalannya grid atau bot. Halaman itu menyimpan rencana yang dihitung tiket di awal, yaitu ukuran, harga terburuk, dan harga tengah, lalu menaruh di sampingnya apa yang benar-benar dieksekusi order-ordernya: harga rata-rata, porsi maker dan taker, dan kedua biaya, sampai ke sen.

```shot whats-new-journal
Kejar kertas yang selesai di Simulasi, dengan rencana di samping fakta, bernomor | Jalannya (1), jalan ke halamannya di Jurnal (2), dan rencananya di samping fakta (3).
```

Eksekusinya dicocokkan dengan yang ditandai Hyperliquid dengan tag algoritma, dan halaman memberi tahu jika ada selisih. Kejar yang berhenti karena halamannya ditutup tampil sebagai terputus, tidak pernah sebagai selesai. Setiap order lain mendapat tanda terima dengan semangat yang sama: apa yang dijanjikan tiket di samping apa yang tereksekusi.

Jalannya algoritma ada di Portofolio, Jurnal, Algoritma. Di Simulasi, Kejar dan TWAP berjalan dengan uang kertas dan jurnal yang sama. Semuanya tetap di browser Anda, dan masing-masing bisa disimpan sebagai CSV.

## Biaya Anda dalam sekilas

Portofolio kini menampilkan 30 hari terakhir dalam empat angka: volume, biaya, funding, dan hasil bersih. Di sampingnya, 7 hari terakhir: trade per hari, pembagian maker dan taker, dan berapa kali Guard terpicu.

```shot whats-new-fees
Pengukur biaya di Portofolio dengan dua bagian bernomor | 30 hari terakhir (1) dan 7 hari terakhir (2).
```

Angkanya berasal dari eksekusi dan funding Anda di Hyperliquid, dengan setiap biaya dihitung, milik Hyperliquid maupun RXN. Masing-masing dibulatkan ke sisi yang kurang menguntungkan, tanpa skor dan tanpa saran.

## Radar peluang di Prediksi

Peristiwa yang sama bisa diperdagangkan di dua venue dengan peluang berbeda. Papan Radar di Prediksi mencari pasangan seperti itu dan menunjukkan seberapa jauh dua peluang itu berbeda, uang dalam 2¢ dari harga terbaik tiap sisi, dan sisa setelah biaya kedua venue.

```shot whats-new-radar
Papan Radar di Prediksi di rxn.gg, bernomor | Pasangan venue dengan peluang berbeda (1), hari ini tidak ada yang aturannya sama, dan peristiwa harga Hyperliquid dibandingkan dengan perpetual-nya (2).
```

Radar hanya memasangkan dua pasar jika pertanyaan, hasil, waktu, sumber, dan aturannya diketahui dan sama. Saat ini hanya sedikit venue yang menyebutkan semua itu, jadi daftarnya sering kosong, dan pasangan yang mirip dicantumkan terpisah beserta alasannya.

Papan kedua membandingkan setiap peristiwa harga Hyperliquid dengan peluang yang tersirat dari harga dan volatilitas perpetual-nya: sebuah model, bukan ramalan. Radar hanya membaca; ia tidak pernah trading.

## API publik dan webhook

`rxn.gg/v1` adalah API gratis yang hanya untuk membaca, dengan pembacaan dan jawaban yang sama seperti server MCP RXN: pasar, order book, transaksi, candle, funding, screener, kalender peristiwa, dan ukuran posisi untuk kerugian yang Anda terima. API ini dijelaskan dalam OpenAPI di `rxn.gg/v1/openapi.json`, menerima 60 permintaan per menit per alamat, dan tidak perlu kunci.

```shot whats-new-api
Bab dokumentasi untuk developer dengan REST API bernomor | API dan statusnya (1), dan rutenya (2).
```

Webhook mengirim tiga peristiwa pasar ke server Anda: `listing`, `price`, dan `funding-record`. Setiap pengiriman ditandatangani dengan HMAC-SHA256 di header `RXN-Webhook-Signature`, agar Anda bisa memastikan datangnya dari RXN. `listing` atau `price` tiba sekitar tiga menit setelah pasar bergerak, dan `funding-record` dalam satu jam, cocok untuk peringatan dan bukan untuk trading per detik. Satu alamat bisa memegang 5 langganan.

Tidak ada rute yang menandatangani, mengirim order, mengambil kunci, atau membaca akun. Setiap rute dan batasnya ada di [dokumentasi untuk developer](/docs/developers).

## Juga baru

- **Tangga harga di Scalping.** Setiap harga dengan tick Hyperliquid di samping grafik; klik pada satu baris menyiapkan order limit sebesar ukuran di tiket.
- **Playbook sebelum laporan keuangan dan akhir pekan.** Kartu pada posisi saham Anda menyebutkan apa yang bisa terjadi dan berapa biayanya.
- **Kapitalisasi pasar di samping harga** di daftar pasar, untuk kripto dan saham, dengan pengurutan yang menunjukkan arahnya.

Sedang dibangun, di [peta jalan](/roadmap): autopilot yang berjalan di komputer Anda sendiri, arena untuk agen, dan peringatan yang sampai ke ponsel Anda saat RXN ditutup.

## Pertanyaan dari trader

### Apakah saya perlu dompet untuk mencobanya?

Tidak. Beberapa pasar, tiket sederhana, dan Kejar kertas berjalan di Simulasi. Tiga cara eksekusi dan venue terbaik muncul di tiket pasar sungguhan sebelum Anda menghubungkan apa pun. Radar dan API hanya membaca.

### Apakah RXN memindahkan order saya ke venue yang lebih murah?

Tidak. Baris itu hanya membandingkan. Pindah mengganti pasar di tiket order, dan tidak ada yang dikirim sampai Anda meninjau order dan menekan tombolnya.

### Apakah API-nya gratis, dan apakah perlu kunci?

Gratis dan tanpa kunci, dengan 60 permintaan per menit per alamat. API ini tidak pernah trading dan tidak pernah membaca akun.

### Di mana jalannya algoritma saya disimpan?

Hanya di browser Anda. Tidak ada yang dikirim ke server, dan setiap jalannya bisa Anda simpan sebagai CSV.

## Dari mana angkanya

Setiap angka di sini berasal dari [dokumentasi RXN](/docs) dan [peta produk](/docs/map) per 8 November 2026. Gambar diambil pada build rxn.gg dengan sakelarnya, dengan data Hyperliquid yang direkam dan akun rekaan; Kejar kertas berjalan pada harga langsung Hyperliquid, dan radarnya adalah rxn.gg sendiri. Harga dan jumlah di dalamnya hanya ilustrasi.

Artikel ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
