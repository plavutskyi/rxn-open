import type { Messages } from '../index.ts';

/** The smart order's words — the same keys as English's (`../en/smart.ts`). */
const smart = {
  label: 'Nasıl gerçekleşir',
  passive: 'Pasif',
  balanced: 'Dengeli',
  urgent: 'Acil',
  risk: { mayNot: 'Gerçekleşmeyebilir', after: '{s} sn sonra piyasa', now: 'Hemen gerçekleşir' },
  line: '{risk} · RXN ücreti {usd}',
  sum: { thin: 'Sığ defter', pastCap: 'Geniş makas' },
  thin: 'Defter çok sığ',
  pastCap: 'Makas {cap} değerinden geniş',
  noExits: 'Dengeli, TP/SL ve riske göre büyüklük taşımaz',
  about: 'Üç yol hakkında',
  aboutText: 'Aynı emir, onu gerçekleştirmenin üç yolu; her biri şu anki defterde sizin büyüklüğünüz için hesaplanır: gerçekleşme fiyatı, Hyperliquid ücreti ve RXN ücreti, orta fiyattan toplam. Pasif: en iyi alış fiyatında (satarken en iyi satış fiyatında) tek bir sadece maker emri — Hyperliquid maker ücreti; bekler ve fiyat uzaklaşırsa hiç gerçekleşmeyebilir. Dengeli: takip — en iyi fiyatta sadece maker, {cap} uzağa kadar onu izler, bu sayfa açıkken; {s} saniye sonra kalan kısım piyasadan gider, o fiyatı asla geçmez. Acil: şimdi piyasa emri, orta fiyatın {slip} içinde. Bu bir karşılaştırma, tavsiye değil: defter hareket eder. Seçiminiz bu cihazda kalır.',
  button: {
    way: '{way, select, reduce {Azalt} long {Long} other {Short}} {coin} · {fill}',
    noExits: 'Dengeli: TP/SL yok',
  },
  allIn: 'Toplam {price}',
  press: {
    STALE: 'Defter güncellenmiyor: emri koyacak fiyat yok. Güncellenince tekrar basın.',
    MOVED: 'Satır çizildiğinden beri en iyi fiyat değişti. Kontrol edip tekrar basın.',
    NO_PRICE: 'Emri koyacak en iyi fiyat henüz yok. Birazdan tekrar basın.',
  },
} satisfies Messages['smart'];

export default smart;
