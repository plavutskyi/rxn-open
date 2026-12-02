import type { Messages } from '../index.ts';

/**
 * 티켓의 현물 문구: 같은 RXN 키로 Hyperliquid 선물 옆의 현물 페어(BTC 옆의 UBTC/USDC)를 사고판다. 현물은 토큰 자체를 산다: 레버리지도 청산도 없다 — 담백하게, 약속 없이. RXN 수수료는 매도에만 붙는다.
 */
const spotTicket = {
  market: { label: '선물 또는 현물', perp: '선물', spot: '현물' },
  head: { about: '{pair} 정보' },
  about: '현물: {base} 자체를 사며, 현물 {quote}로 전액 지불합니다. 레버리지도, 청산도, 펀딩도 없습니다. 팔려면 보유한 {base}가 필요합니다. Hyperliquid 현물 수수료는 받는 쪽에서 떼고, RXN 수수료는 매도에만 붙습니다.',
  side: { label: '매수 또는 매도', buy: '매수', sell: '매도' },
  unit: { label: '수량 단위', coins: '{base}', usd: 'USD' },
  amount: '수량',
  held: '현물: {coins} {base} · {usd} {quote}',
  reading: '현물 잔고를 읽는 중…',
  lines: { pay: '지불', get: '수령', hyperliquid: 'Hyperliquid 수수료', hyperliquidUpTo: 'Hyperliquid 수수료, 최대', rxn: 'RXN 수수료', rxnNone: '매수에는 없음', slippage: '슬리피지', total: '전체 가격', feeAt: '{rate} · {usd}', inCoins: '{rate} · {usd}({base}로)', worst: '{price}보다 불리하게 체결되지 않음' },
  linesAbout: '이 주문의 비용',
  linesAboutText: 'Hyperliquid 현물 수수료는 주문이 받는 쪽에서 뗍니다: 매수는 {base}, 매도는 {quote}. RXN 수수료는 유동성을 가져갈 수 있는 매도에 {rate}, 메이커 전용에 0이며 매수에는 없습니다. 슬리피지는 화면의 호가창을 중간가 대비 따라 내려가는 몫입니다. 시장가 주문은 지금 표시된 가격보다 불리하지 않게 체결되거나 아예 체결되지 않습니다.',
  act: { buy: '{base} 매수', sell: '{base} 매도', buyFor: '{usd}로 {base} 매수', sellFor: '{usd}어치 {base} 매도' },
  simple: { cost: '수수료와 슬리피지 최대 {usd}', none: '매도할 {base}가 없습니다' },
  problem: { NO_AMOUNT: '수량을 입력하세요', NO_PRICE: '아직 {pair} 가격이 없습니다', NO_TOKEN: '매도할 {base}가 없습니다', NOT_ENOUGH_TOKEN: '보유한 {base}가 이 매도보다 적습니다', NOT_ENOUGH: '이 매수에 필요한 현물 {quote}가 부족합니다', BELOW_MINIMUM: 'Hyperliquid 주문은 $10 이상입니다', POST_ONLY_CROSSES: '이 가격에서는 메이커 전용 주문이 유동성을 가져가 취소됩니다', DEPTH: '지금 호가창에는 이 수량보다 적게 있습니다', NOT_ENABLED: '이 빌드에서는 현물 거래가 꺼져 있습니다', NO_BOOK: '지금 {pair}의 실시간 호가창이 없습니다: 아무것도 보내지 않았습니다', STALE: '{pair} 호가창이 몇 초 동안 갱신되지 않았습니다: 아무것도 보내지 않았습니다' },
  move: { needed: '현물의 {quote}가 이 매수에 부족합니다. 먼저 선물에서 {usd}를 옮기세요.', act: '{usd}를 현물로 옮기기', confirm: '지갑에서 확인하세요', after: '옮겼습니다. 잔고가 곧 갱신됩니다.' },
  done: { bought: '{size} {base}를 {price}에 매수했습니다', sold: '{size} {base}를 {price}에 매도했습니다', boughtSize: '{size} {base} 매수', soldSize: '{size} {base} 매도', resting: '주문이 {price}에 대기 중입니다', unmatched: '체결 없음: 가격 범위 안에 호가창의 상대 주문이 없었습니다', silent: 'Hyperliquid가 아직 답하지 않았습니다. 다시 시도하기 전에 현물 잔고를 확인하세요', expired: 'Hyperliquid가 늦게 도착했다며 거부했습니다. 거래된 것은 없습니다', cancelled: '주문을 취소했습니다' },
  orders: { title: '미체결 현물 주문', cancel: '취소', cancelLabel: '주문 취소: {side} {size}, {price}', side: { buy: '매수', sell: '매도' } },
  confirm: { title: '{act}?', send: '보내기' },
  // rxn.gg/spot: the spot's own page — a pair, its book, and the ticket. {amount} — a balance already written.
  page: {
    title: '현물',
    sub: 'Hyperliquid에서 토큰을 사서 보유합니다. 레버리지도, 청산도 없습니다.',
    metaTitle: '현물: Hyperliquid에서 토큰 사고팔기 | RXN',
    metaDescription: '내 지갑으로 Hyperliquid 현물에서 토큰을 사고팝니다. 레버리지도, 청산도 없고, 주문 전에 수수료를 보여 드립니다.',
    pairs: '페어',
    noLeverage: '레버리지 없음',
    available: '사용 가능 {amount}',
    shares: '보유량 대비 비율',
    unit: '수량 단위: {unit}. 변경',
    youGet: '수령',
    fee: '수수료',
    details: '자세히',
    hide: '숨기기',
    go: '{base} {side, select, buy {매수} other {매도}} · {amount}',
    reading: 'Hyperliquid 현물 페어를 읽는 중…',
    none: '지금 표시할 현물 페어가 없습니다. 잠시 후 다시 시도하세요.',
    perp: '{coin} 레버리지로 거래하기 →',
  },
} satisfies Messages['spotTicket'];

export default spotTicket;
