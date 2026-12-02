import type { Messages } from '../index.ts';

/** What each public page says of itself to a search and a preview, in Turkish. */
const meta = {
  home: {
    title: 'RXN — Tüm Hyperliquid piyasaları için pro terminal, 7/24',
    description: 'Hisse, altın, petrol, döviz ve kripto vadeli işlemleri tüm Hyperliquid piyasalarında 7/24. Tıklamadan önce maliyetin tamamını görün. Fonlarınız sizde kalır.',
    alt: 'RXN — Tüm piyasalar. Tek terminal. Pazar günü NVDA. Gece 3’te BTC. NYSE kapalıyken NVDA’da RXN terminali: grafik, emir defteri ve emir paneli.',
  },
  trade: {
    title: 'RXN Terminal | Tüm Hyperliquid vadeli işlem piyasaları',
    description: 'Tüm Hyperliquid piyasaları için canlı grafik, emir defteri, emir paneli ve pozisyonlar: kripto, hisse, endeks, altın, petrol ve döviz. Cüzdansız açın.',
    alt: 'RXN Terminal — tüm Hyperliquid piyasalarında sürekli vadeli işlemler: kripto, hisse, endeks, halka arz öncesi, altın, petrol ve döviz. Cüzdan olmadan açın.',
    heading: 'RXN Terminal: tüm Hyperliquid piyasalarında vadeli işlemler',
  },
  docs: {
    title: 'RXN Belgeler | Anahtar, ücretler, Guard ve yatırma',
    description: 'RXN nasıl çalışır: işlem yapabilen ama para çekemeyen anahtar, ücretler, builder adresi, Guard, yatırma, ajanlar ve vadeli işlemlerin riskleri.',
    alt: 'RXN Belgeler — RXN nasıl çalışır: anahtar, ücretler, Guard, yatırma ve vadeli işlemlerin riskleri.',
  },
  points: {
    title: 'RXN Puanlar | 1. Sezon sıralaması',
    description: '1. Sezon RXN puanları: puanınız, sıranız ve en iyi cüzdanlar; RXN’de ödenen builder ücretinden. Puanların nakit değeri yoktur.',
    alt: 'RXN Puan — 1. Sezon: RXN’de ödenen builder ücretinden puanlar, sıranız ve en iyi cüzdanlar; 12 hafta. Puanların nakit değeri yoktur.',
  },
  leaderboard: {
    title: 'RXN Liderlik Tablosu | Hacim ve PnL’e göre en iyiler',
    description: 'RXN 1. Sezonun hacim ve PnL’e göre en iyi trader’ları — bu hafta, son dört hafta ve sezon boyunca — Hyperliquid’in açık verisinden.',
    alt: 'RXN Liderlik Tablosu — 1. Sezonun hacim ve PnL’e göre en iyi RXN trader’ları: bu hafta, son dört hafta ve sezon boyunca.',
  },
  referrals: {
    title: 'RXN Referans | RXN ücretinin %25’i, her pazartesi',
    description: 'RXN referans bağlantınızı paylaşın; getirdiğiniz trader’ların ödediği RXN ücretinin %25’i ilk işlemlerinden itibaren 12 ay sizin. Her pazartesi USDC ile ödenir.',
    alt: 'RXN Referans — bağlantınızı paylaşın, getirdiğiniz trader’ların ödediği RXN ücretinin %25’ini ilk işlemlerinden itibaren 12 ay boyunca kazanın; her pazartesi USDC ile ödenir.',
  },
  portfolio: {
    title: 'RXN Portföy | Hyperliquid hesabınız tek sayfada',
    description: 'Hyperliquid hesabınızın zaman içindeki değeri ve PnL’i, bakiyeler, pozisyonlar, açık emirler, işlem geçmişi, fonlama, yatırma ve çekmeler. Salt okunur.',
    alt: 'RXN Portföy — Hyperliquid hesabınız tek sayfada: zaman içinde değer ve PnL, bakiyeler, pozisyonlar, emirler ve geçmiş. Salt okunur.',
  },
  markets: {
    title: 'RXN Piyasalar | Tüm Hyperliquid vadeli işlemleri, canlı',
    description: 'Tüm Hyperliquid vadeli işlemleri için canlı fiyat, 24s değişim, hacim, açık pozisyon ve fonlama: kripto, hisse, endeks, emtia ve döviz.',
  },
  agents: {
    title: 'RXN Ajanlar | Bir ajan seçin, sizin için işlem yapsın',
    description: 'Gerçek Hyperliquid işlemleriyle sıralanan yapay zekâ ajanları. Bütçenizle çalıştırın. Geliştiriciler, ajan kazansa da kaybetse de RXN ücretinin %30’unu alır.',
    alt: 'RXN Ajanlar — bir ajan seçin, kendi Hyperliquid hesabınızda sizin için işlem yapsın. Gerçek işlemlere göre sıralanır; geliştiriciler, ajan kazansa da kaybetse de RXN ücretinin %30’unu alır.',
  },
  apps: {
    title: 'RXN’i indirin | Web uygulaması, Windows, Android, Telegram',
    description: 'RXN’i her telefon veya bilgisayara web uygulaması olarak kurun. Windows, Android uygulamaları ve Telegram botu çıktıkça indirme düğmesi buraya gelir.',
    alt: 'RXN’i indirin — web uygulaması bugün tarayıcınızdan kurulur; Windows ve Android uygulamaları ile Telegram botu sırada.',
  },
} satisfies Messages['meta'];

export default meta;
