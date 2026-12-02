import type { Messages } from '../index.ts';

/** Words of RXN as an app and its service pages, in Turkish. */
const pwa = {
  install: {
    go: 'RXN’i kur',
    share: '<icon></icon> Paylaş’a, ardından Ana Ekrana Ekle’ye dokunun.',
  },
  alerts: {
    on: 'Alarmlar',
    blocked: 'Alarmlar engelli',
    allow: 'Tarayıcı ayarlarından bu site için bildirimlere izin verin.',
    full: 'RXN kapalıyken alarmlar için şu an yer yok. RXN açıkken alarmlar gelmeye devam eder.',
    account: 'Bu hesap, RXN kapalıyken alarmlar için bu ağdan en fazla cihaza ulaştı. RXN burada açıkken alarmlar gelir.',
    busy: 'Bugün bu ağdan çok fazla yeni cihaz geldi. RXN açıkken alarmlar gelmeye devam eder.',
  },
  bell: {
    title: 'Fiyat alarmları · {coin}',
    field: '{coin} için alarm fiyatı',
    add: 'Ekle',
    none: '{coin} için henüz alarm yok. Bir fiyat yazın: piyasa o seviyeyi geçince bildirim alırsınız.',
    side: '{op, select, above {Üstünde} other {Altında}}',
    remove: '{price} {op, select, above {üstü} other {altı}} alarmını kaldır',
  },
  window: {
    full: 'Tam ekran',
    exitFull: 'Tam ekrandan çık',
    close: 'Kapat',
    openWindows: 'Açık bloklar',
    goOut: 'Başka monitörde aç',
    backToDesk: 'Masaya dön',
    confirmInWallet: 'Cüzdanınızda onaylayın',
    outTray: 'Başka monitördeki bloklar',
    bringBack: '{title} geri getir',
    loading: 'Yükleniyor',
    snap: 'Buraya yerleştir',
  },
  offline: {
    title: 'Bağlantı yok',
    retry: 'Tekrar dene',
  },
  desktop: {
    title: 'RXN masaüstü',
    soon: 'İşlem yakında açılıyor',
  },
  wayBack: {
    label: 'Bu sayfadan çık',
    terminal: 'Terminali aç',
    download: 'Windows için RXN’i indir',
    home: 'Ana sayfa',
  },
  aggCheck: {
    wait: 'Bir saniye: çok sayıda kişi giriş yaparken AGG kısa bir doğrulama istiyor.',
    wrongWay: 'Bunu RXN’deki tahmin emir panelinden açın.',
    done: 'Tamam. Emir formuna dönün.',
    failed: 'Doğrulama yüklenmedi. Bu pencereyi kapatıp tekrar deneyin.',
  },
} satisfies Messages['pwa'];

export default pwa;
