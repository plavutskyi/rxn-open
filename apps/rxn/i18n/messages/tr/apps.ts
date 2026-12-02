import type { Messages } from '../index.ts';

/** Words of rxn.gg/apps — «Get RXN», in Turkish. */
const apps = {
  title: 'RXN’i indirin',
  sub: 'İşlem yaptığınız her ekranda aynı terminal, aynı hesap.',
  ready: 'Hazır',
  web: {
    title: 'Telefon veya Mac kısayolu',
    line: 'Kurulum dosyası gerekmez: iPhone, iPad, Android ana ekranına veya Mac Dock’a rxn.gg simgesi ekleyerek ayrı pencerede açar.',
  },
  ships: {
    desktop: {
      line: 'Terminal kendi penceresinde, tüm monitörlerinize yayılır. Cüzdanınız yine tarayıcıda imzalar. Henüz imzasız: Windows onay isteyebilir.',
      action: 'Windows için indir',
    },
    android: {
      line: "Solana Seeker mağazasında yayında — Solana Seeker ve Android için tam ekran yerel RXN uygulaması.",
      action: 'Android için indir',
    },
    bot: {
      line: 'Fiyat, fonlama ve likidasyon alarmları, /status komutuyla pozisyonlarınız ve RXN’de açılan işlem bağlantıları.',
      action: 'Telegram’da aç',
      actionNamed: '{bot} aç',
    },
  },
  more: 'Bir yapay zekâ ajanıyla mı işlem yapıyorsunuz? <docs>Belgelerde ajanlar</docs> · ya da doğrudan <terminal>terminali açın</terminal>',
  install: {
    go: 'Kısayol ekle',
    installed: 'Bu cihazda kurulu. RXN’i ana ekranınızdan veya uygulama listenizden açın.',
    share: '<icon></icon> <b>Paylaş</b>’a, ardından <b>Ana Ekrana Ekle</b>’ye dokunun.',
    elsewhere: 'Chrome ve Edge: adres çubuğunda veya menüde Yükle. Mac’te Safari: Dosya → Dock’a Ekle.',
    apple: 'iPhone veya iPad’de: Paylaş, ardından Ana Ekrana Ekle.',
  },
} satisfies Messages['apps'];

export default apps;
