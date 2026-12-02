/** Where a bot runs now in Turkish, from `../en/botsWhere.ts`: the same keys, the same placeholders. */
const botsWhere = {
  app: 'Bu bilgisayardaki RXN uygulamasında çalışır, penceresi kapalıyken de — RXN bir işlem sayfasında kaldığı sürece.',
  tab: 'Bu sekme açık kaldıkça çalışır.',
  window: 'Bu pencere açık kaldıkça çalışır.',
  elsewhere: 'Başka bir sekmede ya da pencerede çalışır.',
  trayOpen: 'RXN’yi aç',
  trayStopAll: 'Tüm botları durdur',
  trayQuit: 'RXN’den çık',
  trayRunning: 'RXN · {n, plural, one {# bot çalışıyor} other {# bot çalışıyor}}',
  awayTitle: 'Botlarınız çalışmaya devam ediyor',
  awayBody: 'Bilgisayarınız açık kaldıkça RXN onları çalıştırır. RXN’yi saatin yanındaki simgesinden açın ya da kapatın.',
  stopAllNote: 'Tüm botları hemen durdurur — otopilot çalıştırmaları, kopyalar, gridler ve chase’ler — ve Hyperliquid’deki emirlerini, bu tarayıcıda ya da uygulamada RXN’de başlattığınız TWAP’larla birlikte iptal eder. Başka bir yerde başlatılan TWAP çalışmaya devam eder. Açık pozisyonların stopları siz kapatana kadar kalır.',
  stopAllNoteShadow: 'Tüm canlı botları hemen durdurur — otopilot çalıştırmaları, kopyalar, gridler ve chase’ler — ve Hyperliquid’deki emirlerini, bu tarayıcıda ya da uygulamada RXN’de başlattığınız TWAP’larla birlikte iptal eder. Başka bir yerde başlatılan TWAP çalışmaya devam eder. Açık pozisyonların stopları siz kapatana kadar kalır. Gölgedeki botlar devam eder: her birini kendi kartında durdurun.',
  stopAllLine: 'Tüm botları durdurur ve emirlerini iptal eder. Açık pozisyonların stopları kalır.',
  stopAllLineShadow: 'Tüm canlı botları durdurur ve emirlerini iptal eder. Gölgedeki botlar devam eder.',
  details: 'Ayrıntılar',
  leftGrid: '{coin} gridi',
  leftChase: '{coin} chase’i',
  leftTwaps: 'RXN’de başlatılan {n, plural, one {# TWAP} other {# TWAP}}',
  leftTwapsUnread: 'RXN’de başlatılan TWAP’lar (Hyperliquid listelemedi)',
  stopLeft: 'Henüz durmadı: {what}. Hâlâ çalışıyor olabilir — Hepsini durdur’a yeniden basın ya da terminalde durdurun.',
};

export default botsWhere;
