import type { Messages } from '../index.ts';

/** Kerangka rxn.gg/docs. Isi bab — `lib/docs/content/id.ts`. */
const docs = {
  name: "Dokumentasi",
  groups: { basics: "Dasar", use: "Menggunakan RXN", auto: "Otomasi & agen", reference: "Referensi", company: "Perusahaan" },
  menu: "Bab",
  menuButton: "Bab",
  search: {
    label: "Cari di dokumentasi",
    placeholder: "Cari di dokumentasi",
    empty: "Tidak ada hasil untuk “{query}”",
    keys: "Tekan / untuk mencari",
    count: "{n, plural, other {# hasil}}",
  },
  onThisPage: "Di halaman ini",
  prev: "Sebelumnya",
  next: "Berikutnya",
  updated: "Diperbarui {date}",
  readTime: "{n} menit baca",
  fallback: "Bab ini belum tersedia dalam {language}. Berikut versi bahasa Inggrisnya.",
  anchor: "Tautan ke bagian ini",
  notes: { info: "Perlu diketahui", warn: "Risiko", off: "Belum aktif" },
  stateLabel: "Status",
  states: { live: "Aktif", early: "Akses awal", practice: "Di Simulasi", building: "Sedang dibangun", planned: "Direncanakan" },
  stateHints: { live: "Sudah berjalan di rxn.gg", early: "Terbuka untuk pengguna pertama; masih bisa berubah", practice: "Berjalan di Simulasi, dengan uang mainan", building: "Sedang dibangun; belum ada di rxn.gg", planned: "Dijelaskan lengkap; pengerjaan belum dimulai" },
  mapEmpty: "Saat ini tidak ada fitur dengan status ini di situs ini.",
  mapCount: "{n, plural, other {# fitur}}",
  mapFeature: "Fitur",
  mapWhere: "Bab",
  copy: "Salin",
  copied: "Tersalin",
  copyLabel: "Salin alamat",
  copyCommand: "Salin perintah",
  copyPage: "Salin halaman",
  copyPageLabel: "Salin halaman ini sebagai Markdown, untuk AI atau catatanmu",
  markdown: "Markdown",
  markdownLabel: "Buka halaman ini sebagai Markdown",
  foot: "RXN adalah perangkat lunak, bukan nasihat. Tak ada janji untung. Kerugian di perpetual bisa melebihi perkiraan Anda.",
} satisfies Messages['docs'];

export default docs;
