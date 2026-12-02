import type { Messages } from '../index.ts';

/** The simple ticket's words — the source is English, `../en/simple.ts`. */
const simple = {
  view: {
    label: '주문',
    simple: '간편',
    pro: '프로',
  },
  terms: '1× · 격리',
  guard: '{on, select, yes {Guard 켜짐} other {Guard 꺼짐}}',
  noLiquidation: '청산 없음',
  guardTurnOn: '켜기',
  amount: '금액',
  free: '사용 가능 {usd}',
  act: '{way, select, buy {{coin} 매수} sell {{coin} 매도} long {{coin} 롱} close {{coin} 종료} other {{coin} 숏}}',
  actFor: '{way, select, buy {{coin} {usd} 매수} sell {{coin} {usd} 매도} long {{coin} 롱 · {usd}} other {{coin} 숏 · {usd}}}',
  close: '{coin} 종료 · {usd}',
  lines: {
    lose: '최대 손실 ≈ {usd}',
    loseAbout: '1× 격리라면 넣은 금액까지만 잃습니다: 진입 수수료를 포함해 {usd}.',
    noLiquidation: '1× {way, select, buy {매수} sell {매도} long {롱} other {숏}}에는 청산 가격이 없어 자동 스톱이 걸리지 않습니다.',
    guardAbout: '{way, select, buy {매수} sell {매도} long {롱} other {숏}}에서는 Guard가 청산 전에 포지션을 닫지만, 개장이나 뉴스로 가격이 튀면 그 너머에서 체결될 수 있습니다.',
    pay: '지불 ≈ {usd}',
    payAbout: '지금 실시간 호가창에서 진입할 때: Hyperliquid 수수료, RXN 수수료, 이 수량에서 호가 깊이가 더하는 비용. 종료도 비슷하게 들고, 보유하면 펀딩비가 듭니다.',
    counting: '실시간 호가창으로 계산 중…',
    open: '거래소 {time}까지 개장',
    closed: '거래소 {time}까지 휴장: 가격은 호가창을 따르고 스프레드가 넓습니다',
    hoursAbout: 'Hyperliquid는 {coin}을(를) 24시간 거래합니다. 미국 거래소가 휴장인 동안 가격은 Hyperliquid 호가창만 따릅니다: 스프레드가 넓고, 개장 때 스탑을 건너뛸 수 있습니다.',
  },
  held: '{coin}을(를) {leverage}× {mode, select, cross {교차} other {격리}}로 보유 중: 이 포지션은 프로에서 다룹니다.',
  passport: {
    about: '{coin} 정보',
    what: '무엇인가',
    future: '{stock, select, yes {무기한 선물이며 주식이 아닙니다: 소유권도 배당도 없습니다} other {무기한 선물입니다: 코인 자체를 보유하지 않습니다}}',
    listed: '상장 주체',
    price: '가격 출처',
    oracleDeployer: '배포자의 오라클',
    oracleHyperliquid: 'Hyperliquid 오라클: 주요 거래소 가격의 중앙값',
    growth: '성장 모드',
    growthYes: '켜짐: 이 시장은 수수료가 낮습니다',
    holding: '{usd} 하루 보유',
    holdingPays: '{stock, select, yes {매수가 ≈ {fee}를 내고 매도가 받습니다} other {롱이 ≈ {fee}를 내고 숏이 받습니다}}',
    holdingGets: '{stock, select, yes {매수가 ≈ {fee}를 받고 매도가 냅니다} other {롱이 ≈ {fee}를 받고 숏이 냅니다}}',
  },
} satisfies Messages['simple'];

export default simple;
