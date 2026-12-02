import type { Messages } from '../index.ts';

/** Tahminin alınamadığı yerler, İngilizce `predictCountries.ts` gibi. */
const predictCountries = {
  ticket: 'Bazı ülkelerde kullanılamaz',
  head: {
    venue: 'Platform',
    where: 'Kullanılamadığı yerler',
    source: 'Kaynak',
  },
  rows: {
    rxn: 'RXN’deki tüm tahminler',
    hyperliquid: 'Hyperliquid (perps, spot, HIP-3, sonuç piyasaları HIP-4)',
    agg: 'AGG ve aşağıdaki her platform',
  },
  places: {
    usTerritories: 'ABD’ye bağlı topraklar',
    ontario: 'Ontario (Kanada)',
    crimea: 'Kırım',
    donetsk: 'Donetsk bölgesi',
    luhansk: 'Luhansk bölgesi',
    occupied: 'Ukrayna’nın Rusya işgalindeki bölgeleri',
    russiaBelarus: 'Rusya ve Belarus (yaptırımların geçerli olduğu ölçüde)',
    sanctioned: 'yaptırım altındaki herkes',
    exportControls: 'yaptırım veya ihracat kontrolü altındaki yerler',
  },
  placeNote: '{places}: {note}',
  factJoin: '. ',
  notes: {
    uaRegulator: 'ulusal elektronik haberleşme düzenleyicisinin (NKEK) {date} tarihli kararıyla erişim kısıtlandı',
    hlCitizens: 'Yaptırım veya ihracat kontrolü altındaki yerlerin vatandaşları da, nerede yaşarlarsa yaşasınlar',
    hip4More: 'Sonuç piyasaları (HIP-4), Hyperliquid’in belirlediği başka yerlerde de kapatılabilir',
    venueList: '{venue} listesindeki yerler',
    venueTerms: '{venue} koşullarındaki yerler',
    eachTerms: 'Her platformun kendi koşullarındaki yerler',
  },
  source: {
    rxn: 'Kısıtlı Yargı Bölgeleri',
    sanctioned: 'Yaptırım uygulanan yargı bölgeleri',
    terms: '{venue} koşulları',
    list: '{venue} listesi',
    site: '{venue} sitesi',
    decision: {
      nkek: 'NKEK’in {date} tarihli {number} sayılı kararı',
    },
    others: 'Her platformun koşulları',
    checked: 'Kontrol tarihi: {date}',
  },
  prevail: 'Her platformun güncel koşulları bu tablodan önce gelir.',
  yours: 'Bulunduğunuz yerde tahminlere izin verilip verilmediğinden yalnızca siz sorumlusunuz.',
} satisfies Messages['predictCountries'];

export default predictCountries;
