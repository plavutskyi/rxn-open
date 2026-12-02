import type { Messages } from '../index.ts';

/** rxn.gg/agents/connect: hubungkan agen Anda sendiri. Kunci agen, batas, setujui, cabut — sesuai glosarium. */
const connect = {
  metaTitle: 'Hubungkan agen Anda sendiri ke Hyperliquid | RXN',
  metaDescription: 'Hubungkan agen AI Anda sendiri ke akun Hyperliquid Anda. Kuncinya tetap di komputer Anda dan tidak pernah bisa menarik dana; Anda menentukan rugi maksimal, pasar, leverage, dan jumlah hari, dan program agen Anda mematuhinya. Hapus kuncinya di Hyperliquid kapan saja.',
  eyebrow: 'Agen',
  title: 'Hubungkan agen Anda',
  sub: 'Agen Anda trading di akun Hyperliquid Anda; programnya mematuhi batas yang Anda tanda tangani. Kuncinya tetap di komputer Anda dan tidak pernah bisa menarik dana.',

  agent: {
    title: 'Agen Anda',
    lead: 'Agen membuat kuncinya di komputernya sendiri dan mencetak tautan ke halaman ini. Hanya alamat kunci yang sampai ke sini.',
    label: 'Alamat kunci agen',
    placeholder: '0x… yang dicetak agen Anda',
    use: 'Pakai alamat ini',
    change: 'Ganti',
    empty: 'Tempel alamat yang dicetak agen Anda.',
    key: 'Itu kunci privat — jangan pernah menempelkannya di mana pun. Di sini hanya alamat: 0x dan 40 karakter. Buat kunci baru untuk agen Anda.',
    keyInLink: 'Tautan ini memuat kunci privat. Anggap kunci itu sudah bocor: buat kunci baru untuk agen Anda.',
    bad: 'Itu bukan alamat: 0x dan 40 karakter.',
    self: 'Itu alamat wallet Anda sendiri. Agen Anda butuh kunci sendiri.',
    check: 'Cocokkan {n} karakter terakhirnya dengan yang dicetak terminal Anda:',
    mine: 'Saya membuat kunci ini sendiri, di komputer saya sendiri',
    warn: 'Yang mematuhi batas adalah program agen Anda, bukan Hyperliquid. Siapa pun yang memegang kunci yang Anda setujui bisa trading di akun ini tanpa batas itu: jangan pernah menyetujui alamat yang dikirim orang lain.',
    network: 'Tautan ini untuk {network}; situs ini trading di {here}. Buat ulang tautan untuk {here}.',
  },

  wallet: {
    title: 'Wallet Anda',
    lead: 'Wallet akun Hyperliquid yang akan ditradingkan oleh agen Anda.',
  },

  approve: {
    title: 'Setujui kunci',
    lead: 'Di halaman API Hyperliquid: tempel alamatnya, beri nama apa pun selain RXN (misalnya Claude), lalu otorisasi. Wallet Anda menandatangani sekali.',
    open: 'Buka Hyperliquid',
    copy: 'Salin alamat',
    copied: 'Tersalin',
    waiting: 'Menunggu Hyperliquid menampilkannya…',
    check: 'Periksa lagi',
    done: 'Disetujui sebagai "{name}" sampai {until}.',
    doneUnnamed: 'Disetujui tanpa nama sampai {until}.',
    doneNoEnd: 'Disetujui sebagai "{name}".',
    slots: 'Kunci bernama di akun Anda: {n} dari {max}.',
    full: 'Semua {max} kunci bernama sudah terpakai. Di Hyperliquid, beri kunci ini nama kunci yang digantikannya — atau hapus satu di bawah terlebih dahulu.',
    rxnName: 'Kunci ini disetujui dengan nama RXN — nama kunci terminal itu sendiri. Kunci ini sudah menggantikan kunci terminal, dan mengaktifkan trading di sana akan menggantikannya lagi. Di Hyperliquid, setujui ulang dengan nama lain.',
  },

  limits: {
    title: 'Batasnya',
    loss: 'Rugi maksimal',
    other: 'Lainnya',
    lossBad: 'Dari {min} sampai {max}.',
    markets: 'Pasar',
    marketsHint: 'Hingga {max}. Perpetual milik Hyperliquid sendiri.',
    leverage: 'Leverage maksimal',
    days: 'Selama',
    daysN: '{n, plural, other {# hari}}',
    summary: 'Rugi maks. {loss} — lebih saat gap atau gangguan. Posisi maks. {held}, leverage hingga {lev}×, di {markets}, sampai {until}.',
    sign: 'Tanda tangani batas',
    busy: 'Menunggu wallet Anda…',
    fine: 'Wallet Anda hanya menandatangani teks: tidak ada dana yang berpindah, tanpa biaya.',
    needsApproval: 'Setujui kuncinya dulu: batasnya berakhir bersama persetujuannya.',
    fromLink: 'Batas diisi dari tautan — periksa satu per satu sebelum menandatangani.',
    refused: 'Tidak diambil dari tautan karena bukan pilihan di sini: {what, select, loss {rugi maksimal} leverage {leverage maksimal} markets {pasar} other {durasi}}. Gantinya: {value}.',
  },

  errors: {
    DECLINED: 'Anda menolak di wallet.',
    ACCOUNT: 'Akun lain sedang terbuka di wallet Anda. Ganti ke {account}.',
    CONTRACT_SIGNER: 'Wallet ini menandatangani sebagai kontrak, dan agen tidak akan menerimanya. Tanda tangani dengan wallet milik akun itu sendiri.',
    WALLET: 'Wallet Anda tidak merespons. Coba lagi.',
    RULES: 'Batas ini tidak bisa ditandatangani. Periksa lalu coba lagi.',
    READ: 'Hyperliquid tidak merespons. Mencoba lagi…',
  },

  done: {
    title: 'Berikan ke agen Anda',
    lead: 'Sudah ditandatangani. Tempel ini di tempat agen Anda berjalan: agen memeriksa tanda tangan lalu menyimpannya.',
    command: 'Dengan server MCP RXN',
    code: 'Kodenya',
    copy: 'Salin',
    copied: 'Tersalin',
    download: 'Unduh {file}',
    file: 'Atau taruh file di ~/.rxn/mandate.json pada komputer agen Anda.',
    again: 'Tanda tangani batas lain',
  },

  list: {
    title: 'Kunci di akun Anda',
    lead: 'Semua kunci yang bisa trading untuk akun ini. Tidak satu pun bisa menarik dana.',
    empty: 'Belum ada kunci.',
    connectFirst: 'Hubungkan wallet Anda untuk melihatnya.',
    unnamed: 'Tanpa nama',
    mine: 'Agen ini',
    rxn: 'RXN di browser',
    until: 'sampai {date}',
    noEnd: 'tanpa tanggal akhir',
    revoke: 'Hapus di Hyperliquid',
    revokeHow: 'Hapus di halaman API Hyperliquid — alamatnya sudah tersalin. Wallet Anda menandatangani sekali; daftar ini diperbarui sendiri.',
    rxnOff: 'Matikan di terminal.',
  },
} satisfies Messages['connect'];

export default connect;
