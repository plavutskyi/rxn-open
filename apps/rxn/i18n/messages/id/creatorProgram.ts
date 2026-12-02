import type { Messages } from '../index.ts';

/** rxn.gg/creators: program kreator — dibayar per trader, bukan per postingan; pendaftaran di dasbor mitra. «Paid Partnership» adalah nama label milik X, apa adanya. */
const creatorProgram = {
  kicker: 'Program kreator',
  title: 'Dibayar per trader, bukan per postingan',
  description: 'Program kreator RXN: buat video dan postingan Anda sendiri tentang trading, dan dapatkan bayaran untuk setiap trader yang bergabung lewat tautan Anda dan trading pada 2 hari berbeda. Tidak pernah untuk postingan, tayangan, atau suka.',
  lead: 'Buat video, siaran langsung, dan postingan Anda sendiri tentang trading. RXN membayar untuk setiap trader yang bergabung lewat tautan Anda dan trading pada 2 hari berbeda.',
  apply: 'Daftar di dasbor mitra Anda',
  applyLine: 'Buka Referral, masuk dengan wallet tautan mitra Anda, lalu buka «Program kreator».',
  who: {
    title: 'Siapa yang bisa menjadi kreator',
    own: 'Anda membuat video, siaran langsung, postingan, atau buletin Anda sendiri tentang trading, setidaknya sebulan sekali.',
    age: 'Anda berusia 18 tahun ke atas dan tinggal di tempat RXN tersedia.',
    honest: 'Kejujuran Anda saat menampilkan trading lebih penting daripada jumlah pengikut: kerugian ditampilkan sejelas keuntungan.',
  },
  get: {
    title: 'Yang Anda dapatkan',
    perTrader: 'Untuk setiap trader yang bergabung lewat tautan Anda dan trading pada 2 hari berbeda: {amount} dalam USDC.',
    perTraderSoon: 'Untuk setiap trader yang bergabung lewat tautan Anda dan trading pada 2 hari berbeda: jumlah tetap dalam USDC, tertulis di perjanjian Anda.',
    share: 'Tautan Anda tetap tautan mitra: bagian mitra dari biaya RXN yang dibayar trader Anda, {share} selama {months} bulan, seperti setiap mitra.',
    never: 'Tidak pernah untuk postingan, tayangan, atau suka. Dibayar dalam USDC dari biaya RXN, manual, sebulan sekali, setelah diperiksa.',
  },
  steps: {
    title: 'Cara kerjanya',
    link: 'Ambil tautan mitra Anda',
    linkLine: 'Di halaman Referral, dengan wallet Anda.',
    apply: 'Daftar di dasbor Anda',
    applyLine: 'Kanal utama, negara Anda, dan cara menghubungi Anda, ditandatangani dengan wallet Anda. Tanpa transaksi.',
    agree: 'Tanda tangani perjanjian',
    agreeLine: 'RXN menjawab di dasbor Anda. Setelah diterima, dasbor menghitung trader yang memenuhi syarat.',
  },
  rules: {
    title: 'Aturan untuk kreator',
    label: 'Di X, setiap postingan dengan tautan Anda memakai label Paid Partnership milik X.',
    euAu: 'Di X, program ini tidak terbuka bagi kreator di Uni Eropa atau Australia. Kanal lain terbuka.',
    own: 'TikTok dan YouTube Shorts: hanya video Anda sendiri, tidak pernah klip orang lain.',
    honest: 'Tanpa janji keuntungan, tanpa «dijamin», tanpa «bebas risiko». Tampilkan kerugian sejelas keuntungan.',
    fake: 'Tanpa pengikut, tayangan, atau interaksi yang dibeli, dan tanpa undian sendiri atas nama RXN.',
    self: 'Trade Anda sendiri, lewat tautan Anda atau dari wallet Anda sendiri, tidak pernah dihitung.',
  },
  closed: {
    title: 'Tempat yang tidak berlaku',
    line: 'Program ini tidak terbuka bagi kreator yang tinggal atau berdomisili di:',
    ukraine: 'wilayah Ukraina yang diduduki Rusia',
    law: 'Daftarnya mengikuti halaman',
    link: 'Yurisdiksi Terbatas',
  },
  fine: 'RXN dapat mengakhiri perjanjian yang aturannya dilanggar. Aturan program mitra berlaku untuk tautan Anda seperti untuk tautan setiap mitra.',
} satisfies Messages['creatorProgram'];

export default creatorProgram;
