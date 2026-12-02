import type { Messages } from '../index.ts';

/**
 * Hesabın günlük sınırının sözleri: tüm hesap için günde tek sınır — en fazla zarar, en fazla hacim ve en yüksek
 * kaldıraç —, bu cihazda saklanır ve pozisyon açan her emirden önce, emir panelinden, bir algoritmadan, gridden ya da bir
 * ajandan gelsin, kontrol edilir. Frenleyen bir sınır, asla bir vaat değil: buradaki hiçbir söz her zarardan koruduğunu
 * (bir fiyat boşluğu daha pahalıya mal olabilir) ya da RXN dışında geçerli olduğunu söylemez.
 */
const limit = {
  title: 'Günlük sınır',
  off: 'Kapalı',
  set: 'Ayarla',
  edit: 'Düzenle',
  reading: 'Bugünkü işlemler okunuyor…',
  unread: 'Bugünkü işlemler henüz okunmadı: pozisyon açan emirler bekliyor',
  left: {
    loss: 'Bugün için {usd} zarar payı kaldı',
    volume: 'Bugün için {usd} hacim kaldı',
    leverage: 'en fazla {x}',
  },
  part: {
    loss: 'günde en fazla {usd} zarar',
    volume: 'günde en fazla {usd} hacim',
  },
  reached: {
    title: 'Günlük sınıra ulaşıldı',
    loss: 'Bugünkü sonuç {result}. Sınırınız {limit} zarar.',
    volume: 'Bugünkü hacminiz {volume}. Sınırınız {limit}.',
    tomorrow: 'Kendi saatinizle gece yarısı yeni gün başlar ve emirler yeniden pozisyon açabilir. O zamana kadar kapatma, iptal ve Panik çalışmaya devam eder.',
    resting: 'Bekleyen emirler ve çalışan TWAP’lar iptal edilmez: isterseniz kendiniz iptal edin.',
  },
  refused: {
    DAY_LOSS: 'Günlük sınıra ulaşıldı: bugünkü zarar sınırınıza ulaştı. Gece yarısına kadar yeni pozisyon açılmaz; kapatabilirsiniz.',
    DAY_VOLUME: 'Günlük sınıra ulaşıldı: bugünkü hacim sınırınıza ulaştı. Gece yarısına kadar yeni pozisyon açılmaz; kapatabilirsiniz.',
    DAY_VOLUME_ORDER: 'Bu emir bugünkü hacmi günlük sınırınızın üstüne çıkarır. Daha küçük bir emir yine geçebilir.',
    DAY_LEVERAGE: 'Günlük sınırınız bu kaldıraca izin vermiyor. Açmak için kaldıracı düşürün.',
    DAY_UNREAD: 'Bugünkü işlemler okunamadı, bu yüzden günlük sınırınız kontrol edilemiyor. Birazdan tekrar deneyin.',
  },
  form: {
    title: 'Bu hesabın günlük sınırı',
    lead: 'RXN’in bu cihazdan gönderdiği her şey için tek sınır: emir paneli, algoritmalar, grid ve ajanınız.',
    loss: 'Günde en fazla zarar, $',
    volume: 'Günde en fazla hacim, $',
    leverage: 'En yüksek kaldıraç, ×',
    empty: 'Sınır yok',
    counts: 'Bu cihazda gece yarısından beri kapanan işlemleri, ücretleri ve fonlamayı sayar. Açık pozisyon kapandığında sayılır.',
    only: 'RXN üzerinden gönderilen emirler için geçerlidir, Hyperliquid’in kendi uygulaması için değil.',
    later: 'Daha sıkı bir sınır hemen geçerli olur; daha gevşek bir sınır ya da sınırı kapatmak yarından itibaren.',
    waiting: 'Yarından itibaren: {parts}',
    none: 'sınır yok',
    agent: 'Ajanınız (MCP) için yapılandırmasına şunu ekleyin:',
    copy: 'Kopyala',
    copied: 'Kopyalandı',
    save: 'Kaydet',
    cancel: 'İptal',
    turnOff: 'Kapat',
  },
} satisfies Messages['limit'];

export default limit;
