import type { Messages } from '../index.ts';

/** Hyperliquid hesap modu, sade dille: rxn.gg/portfolio üzerinde bir kart ve emir formunun altında bir satır. Yalnızca Hyperliquid belgelerindeki olgular: geçiş tavsiyesi ve hangi modun daha iyi olduğuna dair yargı yok. */
const mode = {
  title: 'Hesap modu',
  name: {
    standard: 'Standart',
    unified: 'Birleşik hesap',
    portfolio: 'Portföy marjini',
  },
  means: {
    standard: 'Her vadeli işlem platformunun spottan ayrı kendi bakiyesi vardır: bir pozisyon marjini yalnızca kendi platformunun bakiyesinden alır.',
    unified: 'Her token için spotta tek bakiye: buradaki USDC, Hyperliquid vadeli işlemlerinin ve USDC ile hesaplaşan her platformun marjinidir.',
    portfolio: 'Spot ve vadeli işlemler tek portföy olarak marjinlenir: HYPE ve BTC gibi tokenler de değerlerinin bir kısmıyla marjine sayılır.',
    other: 'Hyperliquid bu moda “{name}” diyor. RXN bunun marjinini standart hesap gibi, platform platform sayar.',
  },
  fact: {
    venues: 'HIP-3 ve tahminler',
    venuesApart: 'Her HIP-3 platformunun kendi bakiyesi vardır; tahminler spottan alınır.',
    venuesShared: 'USDC cinsinden platformlar ve tahminler tek USDC bakiyesini paylaşır; başka tokendeki bir platform o tokeni kullanır.',
    liquidation: 'Likidasyon',
    byVenue: 'Bir platformdaki çapraz pozisyonlar onun bakiyesini paylaşır ve birlikte likide edilir; izole pozisyon kendi marjiniyle durur.',
    byAccount: 'Parça parça, marjin oranı {ratio} değerini aşınca',
    actions: 'Günlük işlem',
    upTo: 'En fazla {n}',
    noCap: 'Günlük tavan yok',
    limits: 'Sınırlar',
    capped: 'Hyperliquid tavanlarına ulaşıldığında hesap, portföy marjini olmadan marjinlemeye döner.',
  },
  others: 'Modlar nasıl farklı',
  this: 'bu hesap',
  change: {
    money: {
      venue: 'Her vadeli işlem platformunun spottan ayrı kendi bakiyesi vardır.',
      token: 'Her token için spotta tek bakiye; o tokendeki her platform için.',
      portfolio: 'Spot ve vadeli işlemler tek portföy olarak marjinlenir.',
    },
    collateral: {
      none: 'Bir platformun marjinine yalnızca kendi tokeni sayılır.',
      some: 'HYPE ve BTC gibi tokenler değerlerinin bir kısmıyla marjine sayılır.',
    },
    liquidation: {
      venue: 'Bir platformdaki çapraz pozisyonlar onun bakiyesini paylaşır ve birlikte likide edilir; izole pozisyon kendi marjiniyle durur.',
      account: 'Marjin oranı {ratio} değerini aşınca hesap parça parça likide edilebilir.',
    },
    actions: {
      none: 'Günlük işlem tavanı yok.',
      limit: 'Günde en fazla {n} işlem.',
    },
  },
  set: 'Bu, hesabın Hyperliquid’deki bir ayarıdır; burada yalnızca gösterilir. RXN anahtarları onu asla değiştirmez.',
  docs: 'Hyperliquid belgeleri',
  about: 'Bu mod ne anlama geliyor',
  more: 'Portföydeki modunuz',
} satisfies Messages['mode'];

export default mode;
