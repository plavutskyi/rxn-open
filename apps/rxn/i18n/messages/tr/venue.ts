import type { Messages } from '../index.ts';

/**
 * En iyi platform sözleri: biletin Piyasa sekmesinde, birkaç platformda işlem gören bir piyasa için tek satır bu
 * büyüklükle piyasadan girişin toplamda en ucuz nerede olduğunu söyler, altında funding, karşılaştırma bir dokunuş uzakta.
 * Yalnızca giriş karşılaştırılır. Karşılaştırmadır; tavsiye ya da vaat değil.
 */
const venue = {
  line: {
    cheaper: '{venue} üzerinde giriş {bps} daha ucuz',
    here: 'Bu büyüklük için en ucuz giriş burada',
    hereOf: 'En ucuz giriş burada: {m} platformdan {n} tanesi karşılaştırıldı',
    thinHere: 'Burada emir defteri çok sığ; {venue} bu büyüklüğü karşılıyor',
    thinAll: 'Bu büyüklük için her platformda emir defteri çok sığ',
    reading: 'Platformlar karşılaştırılıyor…',
    noRate: 'Buradaki ücretler henüz okunmadı: karşılaştırma yok',
    alone: 'Aynı koşullarda başka platform yok',
    staleAll: 'Diğer platformların defterleri güncellenmiyor: karşılaştırılacak bir şey yok',
    funding: 'Şu anki funding: orada {there}, burada {here}',
    fundingHere: 'Şu anki funding: {here}',
  },
  why: {
    price: 'daha iyi fiyat',
    book: 'daha derin defter',
    fees: 'daha düşük ücretler',
    growth: 'büyüme modu',
  },
  fund: {
    pays: 'saatte {bps} ödersiniz',
    gets: 'saatte {bps} alırsınız',
    zero: 'sıfır',
    unknown: 'henüz okunmadı',
  },
  compare: 'Karşılaştır',
  hide: 'Gizle',
  region: 'Bu büyüklük için karşılaştırılan platformlar',
  head: '{usd} için şimdi piyasadan, referans fiyata göre',
  headSize: 'Sizin büyüklüğünüz için',
  about: 'Platformlar nasıl karşılaştırılır',
  aboutText: 'Her platform, aynı dolar tutarı için, şimdi piyasadan girişle, tek bir fiyattan hesaplanır: biletinizin bulunduğu platformun oracle fiyatı. Tam fiyatı, defterinin makası ve derinliği (orta fiyatından kayma), oradaki Hyperliquid ücreti — HIP-3 platformunun payı ve büyüme modu dahil — ve RXN ücretidir; buna fiyatının o oracle fiyatından uzaklığı eklenir. {apart} fazla uzaktaki bir fiyat başka bir kontrattır ve teminatı başka bir tokende tutulan platform sizinkini atıl bırakır: ikisine de daha ucuz denmez. Seçtiğiniz yöntem bilgi için gösterilir; karşılaştırılan piyasa emridir. Funding, her platformdaki bu saatin oranıdır ve her saat değişir. Derinlik, emrinizin aldığı tarafta orta fiyatın {slip} içinde bekleyen miktardır. Bu bir karşılaştırmadır, tavsiye değil: defterler, ücretler ve funding değişir. RXN emrinizi asla taşımaz: geçiş piyasayı değiştirir ve emri her zamanki gibi gözden geçirirsiniz.',
  aboutSign: 'Her rakam, referans fiyata göre giriştir: sıfırın altında, platformun fiyatı referansı maliyetlerinden daha fazla geçer. Ücretleri yine de ödenir ve alttaki satır ne kadar olduğunu söyler.',
  tag: {
    here: 'Burada',
    cheapest: 'En ucuz',
    margin: 'Teminat {token} cinsinden',
    marginUnknown: 'Teminat tokeni henüz okunmadı',
    apart: 'Başka kontrat · {pct} fark',
  },
  anotherToken: 'başka token',
  fees: 'Ücretler {price}',
  slip: 'Makas ve derinlik {bps} · {gap}',
  slipOnly: 'Makas ve derinlik {bps}',
  thin: 'Emir defteri çok sığ',
  reading: 'Defter okunuyor…',
  stale: 'Defter güncellenmiyor',
  noRate: 'Ücretler henüz okunmadı',
  gap: {
    same: 'fiyat referansla aynı',
    dearer: 'fiyat {bps} daha pahalı',
    better: 'fiyat {bps} daha iyi',
  },
  wayRef: '{way}, bilgi için: {price}',
  funding: {
    pays: 'Şu anki funding: saatte {bps} · {usd} ödersiniz',
    gets: 'Şu anki funding: saatte {bps} · {usd} alırsınız',
    zero: 'Şu anki funding: sıfır',
    unknown: 'Funding henüz okunmadı',
  },
  depth: {
    usd: 'Derinlik {usd}',
    none: 'Derinlik —',
  },
  switch: 'Geç',
  switchTo: '{venue} üzerinde işlem yap',
} satisfies Messages['venue'];

export default venue;
