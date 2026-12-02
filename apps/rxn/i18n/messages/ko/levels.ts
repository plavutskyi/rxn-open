import type { Messages } from '../index.ts';

/** 터미널 차트의 가격대: 가격이 되돌아섰던 곳, 당일 범위, 추세선, 호가창의 대량 주문. */
const levels = {
  label: '가격대',
  show: '차트에 가격대 표시',
  head: '가격이 이전에 되돌아섰던 곳, 당일 범위, 추세선, 호가창의 대량 주문입니다. 가격이 지나온 흔적이지 예측이 아닙니다.',
  kinds: {
    levels: '가격대',
    day: '당일 고가와 저가',
    lines: '추세선',
    big: '대량 주문',
  },
  hints: {
    levels: '1시간, 4시간, 1일 캔들에서 두 번 이상 되돌아선 가격: 위아래로 가장 가까운 두 개씩.',
    day: '오늘 00:00 UTC부터, Hyperliquid가 하루를 세는 방식입니다.',
    lines: '세 번의 전환점을 지나는 기울어진 선. 차트에는 지금 위치가 표시됩니다.',
    big: '호가창에서 다른 호가보다 몇 배 큰 호가로, 가격에서 {pct} 이내에 있습니다.',
  },
  line: {
    level: '가격대 · {n, plural, other {#회 터치}}',
    dayHigh: '당일 고가',
    dayLow: '당일 저가',
    support: '추세 지지 {arrow}',
    resistance: '추세 저항 {arrow}',
    bid: '대량 매수 주문 {usd} · {pct} · {age}',
    ask: '대량 매도 주문 {usd} · {pct} · {age}',
    bidCard: '대량 매수 주문 {usd}',
    askCard: '대량 매도 주문 {usd}',
  },
  age: {
    under: '<1분',
    m: '{m}분',
    hm: '{h}시간 {m}분',
  },
  touches: '{n, plural, other {#회 터치}}',
  stands: '{age} 유지',
  eats: '평소 거래량으로 ≈{age}',
  now: '현재 차트에 표시',
  pick: '표시할 항목',
  states: {
    off: '켜면 이 시장의 가격대를 볼 수 있습니다.',
    reading: '캔들을 읽는 중…',
    waiting: '거래가 먼저입니다: 가격대는 곧 표시됩니다.',
    thin: '이 시장은 거래가 너무 적어 가격대를 계산할 수 없습니다.',
    few: '이 시장은 아직 가격대를 계산할 만큼 기록이 없습니다.',
    failed: 'Hyperliquid가 응답하지 않았습니다. 다시 시도합니다.',
    none: '현재가 근처에 가격대가 없습니다.',
    noBig: '지금은 현재가 근처에 대량 주문이 없습니다.',
    noBook: '이 시장의 호가창을 열면 대량 주문을 볼 수 있습니다.',
  },
  frames: {
    h1: '1시간',
    h4: '4시간',
    d1: '1일',
  },
} satisfies Messages['levels'];

export default levels;
