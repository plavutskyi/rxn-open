import type { Messages } from '../index.ts';

/** The simple ticket's words — the source is English, `../en/simple.ts`. */
const simple = {
  view: {
    label: 'Emir',
    simple: 'Basit',
    pro: 'Gelişmiş',
  },
  terms: '1× · izole',
  guard: '{on, select, yes {Guard açık} other {Guard kapalı}}',
  noLiquidation: 'likidasyon yok',
  guardTurnOn: 'Aç',
  amount: 'Tutar',
  free: 'Serbest {usd}',
  act: '{way, select, buy {{coin} al} sell {{coin} sat} long {{coin} Long} close {{coin} kapat} other {{coin} Short}}',
  actFor: '{way, select, buy {{usd} {coin} al} sell {{usd} {coin} sat} long {{coin} Long · {usd}} other {{coin} Short · {usd}}}',
  close: '{coin} kapat · {usd}',
  lines: {
    lose: 'En fazla kaybın ≈ {usd}',
    loseAbout: '1× ve izole marjinle en fazla koyduğun kadarını kaybedersin: açılış ücretiyle birlikte {usd}.',
    noLiquidation: '1× {way, select, buy {alış pozisyonunun} sell {satış pozisyonunun} long {Long pozisyonun} other {Short pozisyonun}} likidasyon fiyatı yoktur, bu yüzden otomatik stop konmaz.',
    guardAbout: '{way, select, buy {Alış pozisyonunda} sell {Satış pozisyonunda} long {Long pozisyonda} other {Short pozisyonda}} Guard pozisyonu likidasyondan önce kapatır, ama sıçrayan bir fiyat — açılışta, bir haberle — onu geçebilir.',
    pay: 'Ödeyeceğin ≈ {usd}',
    payAbout: 'Şimdi açmak için, canlı defterde: Hyperliquid ücreti, RXN ücreti ve defter derinliğinin bu büyüklük için eklediği. Kapatmak aşağı yukarı aynı tutar; tutmak fonlamaya mal olur.',
    counting: 'Canlı defterde hesaplanıyor…',
    open: 'Borsa {time} saatine kadar açık',
    closed: 'Borsa {time} saatine kadar kapalı: fiyat defteri izler, spread daha geniş',
    hoursAbout: 'Hyperliquid {coin} işlemini gece gündüz sürdürür. ABD borsası kapalıyken fiyat yalnızca Hyperliquid defterini izler: spread daha geniştir ve açılış bir stop’un üzerinden atlayabilir.',
  },
  held: '{coin} pozisyonun {leverage}× {mode, select, cross {çapraz} other {izole}}: bu pozisyon Gelişmiş görünümde yönetilir.',
  passport: {
    about: '{coin} hakkında',
    what: 'Nedir',
    future: '{stock, select, yes {Sürekli vadeli bir kontrat, hisse değil: sahiplik yok, temettü yok} other {Sürekli vadeli bir kontrat: coinin kendisi sende değil}}',
    listed: 'Listeleyen',
    price: 'Fiyat kaynağı',
    oracleDeployer: 'Dağıtıcının oracle’ı',
    oracleHyperliquid: 'Hyperliquid oracle’ı: büyük borsaların medyanı',
    growth: 'Büyüme modu',
    growthYes: 'Açık: bu piyasada daha düşük ücretler',
    holding: '{usd} tutmanın bir günü',
    holdingPays: '{stock, select, yes {alış ≈ {fee} öder, satış bunu alır} other {long ≈ {fee} öder, short bunu alır}}',
    holdingGets: '{stock, select, yes {alış ≈ {fee} alır, satış bunu öder} other {long ≈ {fee} alır, short bunu öder}}',
  },
} satisfies Messages['simple'];

export default simple;
