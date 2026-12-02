import type { Messages } from '../index.ts';

/** rxn.gg/docs çerçevesi. Bölümler — `lib/docs/content/tr.ts`. */
const docs = {
  name: "Belgeler",
  groups: { basics: "Temeller", use: "RXN kullanımı", auto: "Otomasyon ve ajanlar", reference: "Başvuru", company: "Şirket" },
  menu: "Bölümler",
  menuButton: "Bölümler",
  search: {
    label: "Belgelerde ara",
    placeholder: "Belgelerde ara",
    empty: "“{query}” için sonuç bulunamadı",
    keys: "Aramak için / tuşuna basın",
    count: "{n, plural, one {# sonuç} other {# sonuç}}",
  },
  onThisPage: "Bu sayfada",
  prev: "Önceki",
  next: "Sonraki",
  updated: "Güncelleme: {date}",
  readTime: "{n} dk okuma",
  fallback: "Bu bölüm henüz {language} dilinde yok. İngilizcesi aşağıda.",
  anchor: "Bu bölüme bağlantı",
  notes: { info: "Bilmekte fayda var", warn: "Risk uyarısı", off: "Henüz açık değil" },
  stateLabel: "Durum",
  states: { live: "Canlı", early: "Erken erişim", practice: "Demoda", building: "Geliştiriliyor", planned: "Planlandı" },
  stateHints: { live: "Şu anda rxn.gg’de çalışıyor", early: "İlk kullanıcılara açık; hâlâ değişebilir", practice: "Demo modunda, sanal parayla çalışıyor", building: "Şu anda geliştiriliyor; henüz rxn.gg’de yok", planned: "Tamamen anlatıldı; çalışma henüz başlamadı" },
  mapEmpty: "Bu sitede şu anda bu durumda hiçbir şey yok.",
  mapCount: "{n, plural, one {# özellik} other {# özellik}}",
  mapFeature: "Özellik",
  mapWhere: "Bölüm",
  copy: "Kopyala",
  copied: "Kopyalandı",
  copyLabel: "Adresi kopyala",
  copyCommand: "Komutu kopyala",
  copyPage: "Sayfayı kopyala",
  copyPageLabel: "Bu sayfayı yapay zekâ ya da notlarınız için Markdown olarak kopyalayın",
  markdown: "Markdown",
  markdownLabel: "Bu sayfayı Markdown olarak açın",
  foot: "RXN bir yazılımdır, yatırım tavsiyesi değildir. Buradaki hiçbir şey kazanç vaat etmez. Vadeli işlemler beklediğinizden fazla kaybettirebilir.",
} satisfies Messages['docs'];

export default docs;
