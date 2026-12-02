import type { Messages } from '../index.ts';

/** Hyperliquid's referral code on RXN: the first entry's step and the prize fund on the Rewards page. */
const hlReferral = {
  step: {
    label: 'Hyperliquid referans indirimi',
    title: 'Hyperliquid’in kendi referans indirimi',
    line: 'Hyperliquid’in referans programına katılmak için {code} kodunu tanımla: Hyperliquid’in koşullarına göre ilk {upTo} işlem hacminde borsanın kendi işlem ücretinde {discount} indirim. RXN’in ücreti aynı kalır.',
    sees: 'Cüzdanın açılmaz: bu tarayıcıda onayladığın işlem anahtarı, emirlerini imzaladığı gibi bunu da imzalar. Yalnızca bu kodu tanımlayabilir, başkasını değil.',
    whatLabel: 'Kodu tanımlamak ne yapar',
    what: 'Bu, RXN’in değil Hyperliquid’in referans programıdır. Tek bir Hyperliquid işlemi hesabına {code} kodunu tanımlar. Çoğu cüzdan bu tür bir Hyperliquid işlemini imzalayamaz; bu yüzden onu bu tarayıcıda onayladığın işlem anahtarı imzalar: yalnızca {code} koduyla ve yalnızca düğmeye bastığında. Para taşımaz ve sonradan değiştirilemez. İndirimin hangi emirlere uygulanacağını RXN değil Hyperliquid’in kuralları belirler; koşullarına göre Hyperliquid kendi ücretinin bir kısmını kodun sahibine, yani RXN’e verir. RXN’in her emirdeki ücreti değişmez.',
    set: 'Kodu tanımla',
    later: 'Şimdi değil',
    busy: 'Kod tanımlanıyor…',
    done: '{code} kodu Hyperliquid hesabına tanımlandı.',
    errors: {
      KEY: 'Bu tarayıcıdaki işlem anahtarı imzalamadı. Hiçbir şey değişmedi: alım satımı etkinleştir, sonra tekrar dene.',
      REFUSED: 'Hyperliquid reddetti: {detail}',
      SILENT: 'Hyperliquid yanıt vermedi. Bir dakika sonra tekrar dene.',
    },
  },
  fund: {
    title: 'Ödül fonu',
    line: '{code} kodunu tanımlayan {traders, plural, one {# yatırımcının} other {# yatırımcının}} işlemlerinden Hyperliquid’in kendi ücretinin bir kısmı, Hyperliquid’in referans programından. RXN’in ücreti buna dahil değil.',
    in: 'Gelen',
    paid: 'Ödenen',
    left: 'Kalan',
    atLeast: 'en az {amount}',
    fine: 'Birkaç dakikada bir Hyperliquid’den okunur. Her ödeme RXN’in yaptığı bir transferdir ve her biri listelenir.',
    pageFine: 'Yukarıdaki ödüller RXN’in kendi ücretinden gelir; ödül fonu ise referans programı yoluyla Hyperliquid’in kendi ücretinin bir kısmından gelir. Buradaki hiçbir şey kâr vaadi değildir.',
  },
} satisfies Messages['hlReferral'];

export default hlReferral;
