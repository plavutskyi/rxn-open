import type { Messages } from '../index.ts';

/** Di mana prediksi tidak bisa dibeli, seperti `predictCountries.ts` bahasa Inggris. */
const predictCountries = {
  ticket: 'Tidak tersedia di beberapa negara',
  head: {
    venue: 'Platform',
    where: 'Tidak tersedia di',
    source: 'Sumber',
  },
  rows: {
    rxn: 'Semua prediksi di RXN',
    hyperliquid: 'Hyperliquid (perps, spot, HIP-3, pasar hasil HIP-4)',
    agg: 'AGG dan setiap platform di bawah',
  },
  places: {
    usTerritories: 'wilayah AS',
    ontario: 'Ontario (Kanada)',
    crimea: 'Krimea',
    donetsk: 'wilayah Donetsk',
    luhansk: 'wilayah Luhansk',
    occupied: 'wilayah Ukraina yang diduduki Rusia',
    russiaBelarus: 'Rusia dan Belarus (sejauh sanksi berlaku)',
    sanctioned: 'siapa pun yang terkena sanksi',
    exportControls: 'tempat yang terkena sanksi atau kontrol ekspor',
  },
  placeNote: '{places}: {note}',
  factJoin: '. ',
  notes: {
    uaRegulator: 'akses dibatasi berdasarkan keputusan regulator komunikasi elektronik nasional (NKEK) tanggal {date}',
    hlCitizens: 'Juga warga negara dari tempat yang terkena sanksi atau kontrol ekspor, di mana pun mereka tinggal',
    hip4More: 'Pasar hasil (HIP-4) juga dapat ditutup di tempat lain yang ditetapkan Hyperliquid',
    venueList: 'Tempat dalam daftar {venue} sendiri',
    venueTerms: 'Tempat dalam ketentuan {venue} sendiri',
    eachTerms: 'Tempat dalam ketentuan masing-masing platform',
  },
  source: {
    rxn: 'Yurisdiksi Terbatas',
    sanctioned: 'Yurisdiksi yang terkena sanksi',
    terms: 'Ketentuan {venue}',
    list: 'Daftar {venue}',
    site: 'Situs {venue}',
    decision: {
      nkek: 'Keputusan NKEK No. {number} tanggal {date}',
    },
    others: 'Ketentuan tiap platform',
    checked: 'Dicek {date}',
  },
  prevail: 'Ketentuan terbaru tiap platform berlaku di atas tabel ini.',
  yours: 'Hanya Anda yang bertanggung jawab memastikan prediksi diizinkan di tempat Anda.',
} satisfies Messages['predictCountries'];

export default predictCountries;
