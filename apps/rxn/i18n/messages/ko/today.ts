/**
 * Today, rxn.gg/today, in this language: every key of `en/today.ts`, the same values in braces. Plain words,
 * never a signal to buy or sell, never a promise.
 */
const today = {
  metaTitle: '오늘: 시장에서 지켜볼 것',
  metaDescription: '한 줄로 보는 시장, 오늘과 내일의 이벤트, 눈여겨볼 마켓. 오늘 집중할 마켓을 1~3개 고르세요.',
  title: '오늘',
  lead: '한 줄로 보는 시장, 오늘의 이벤트와 눈여겨볼 마켓. 오늘 집중할 마켓을 1~3개 고르세요.',
  // {time}: «09:14».
  readAt: '{time} 기준',
  readAgain: '다시 읽기',
  reading: '시장을 읽는 중…',
  offline: 'Hyperliquid에 연결되지 않았어요. 연결이 돌아오면 수치도 다시 보여요.',
  fullScreener: '스크리너 전체 보기',
  mood: {
    label: '시장',
    up: '대부분의 마켓이 오르고 있어요',
    down: '대부분의 마켓이 내리고 있어요',
    mixed: '공통된 방향이 없어요',
    selective: '오늘은 신중하게 고르세요',
    // {pct}: «62%».
    breadth: '마켓의 {pct} 상승 중',
    // {market}: «FARTCOIN»; {rate}: «0.031%».
    fundingLongs: '상승에 가장 많이 베팅: {market}, 롱이 시간당 {rate} 지불',
    fundingShorts: '하락에 가장 많이 베팅: {market}, 숏이 시간당 {rate} 지불',
  },
  events: {
    label: '이벤트',
    none: '오늘과 내일 예정된 지표 발표나 실적 발표가 없어요',
    failed: '이벤트를 읽지 못했어요.',
    retry: '다시 시도',
    cpi: '미국 물가(CPI)',
    jobs: '미국 고용 보고서',
    fomc: '연준 금리 결정',
    eia: '미국 원유 재고',
    opec: '오펙 회의',
    // {market}: «NVDA».
    earnings: '{market} 실적 발표',
    // {n}: «2».
    more: '외 {n}건',
  },
  // When an event is, in the person's own calendar. A time only where the calendar has one; a company's report is said
  // as before the US open or after its close — the calendar knows no more.
  when: {
    today: '오늘',
    tomorrow: '내일',
    // {time}: «16:30».
    todayAt: '오늘 {time}',
    tomorrowAt: '내일 {time}',
    pre: '미국장 개장 전',
    post: '미국장 마감 후',
    todayPre: '오늘 미국장 개장 전',
    todayPost: '오늘 미국장 마감 후',
    tomorrowPre: '내일 미국장 개장 전',
    tomorrowPost: '내일 미국장 마감 후',
  },
  picks: {
    title: '오늘 눈여겨볼 마켓',
    note: '활성도 순: 거래대금, 등락, 펀딩비, 가격대. 매수·매도 신호가 아니에요.',
    empty: '시장이 조용해요. 지금은 눈에 띄는 게 없어요. 골라서 기다리는 것도 계획이에요.',
    why: {
      // {when}: «today after the US close».
      earnings: '{when} 실적 발표',
      // {kind}: «US crude stocks»; {when}: «today at 16:30».
      eventMarket: '{kind}: {when}',
      // {pct}: «0.4%»; {n}: «3» — two at least.
      levelBelow: '{n, plural, other {#회}} 터치한 가격대보다 {pct} 위에서 거래 중',
      levelAbove: '{n, plural, other {#회}} 터치한 가격대보다 {pct} 아래에서 거래 중',
      levelAt: '{n, plural, other {#회}} 터치한 가격대 안에서 거래 중',
      // {rate}: «0.031%».
      crowdedShort: '하락을 예상하는 쪽이 많아요: 숏이 시간당 {rate} 지불',
      crowdedLong: '상승을 예상하는 쪽이 많아요: 롱이 시간당 {rate} 지불',
      // {pct}: «8.4%»; {volume}: «$120M».
      moveUp: '24시간 {pct} 상승, 거래대금 {volume}',
      moveDown: '24시간 {pct} 하락, 거래대금 {volume}',
      // {pct}: «5.2%».
      ownUp: '독자적인 움직임: 오늘 BTC보다 {pct} 강세',
      ownDown: '독자적인 움직임: 오늘 BTC보다 {pct} 약세',
      // {x}: «3.1».
      burst: '지금 거래대금이 평소 속도의 {x}배',
      // {volume}: «$310M».
      busy: '오늘 가장 활발한 마켓 중 하나: 거래대금 {volume}',
    },
    // Where the situation the reason names is over — a fact of the chart, never «where to buy or sell». {price}: «$178.10».
    edge: {
      rise: '{price} 아래로 내려가면 상승 흐름이 깨져요',
      fall: '{price} 위로 올라가면 하락 흐름이 깨져요',
      support: '{price} 아래로 내려가면 가격대가 무너져요',
      resistance: '{price} 위로 올라가면 가격대가 뚫려요',
      // {low}: «$176.20»; {high}: «$184.90».
      range: '최근 4시간: {low} – {high}',
    },
    edgeWhy: {
      rise: '최근 4시간 최저가',
      fall: '최근 4시간 최고가',
      support: '가격대 하단',
      resistance: '가격대 상단',
    },
    edgeWait: '캔들 읽는 중…',
    edgeNone: '아직 뚜렷한 경계가 없어요',
    add: '오늘 목록에 추가',
    added: '오늘 목록에 있음',
    // {max}: «3».
    full: '목록이 가득 찼어요({max})',
    details: '자세히',
    figures: {
      volume: '24시간 거래대금',
      funding: '시간당 펀딩비',
      oi: '미결제약정',
      activity: '활성도 점수',
      range: '당일 변동폭',
    },
    open: '터미널에서 열기',
    // {market}: «NVDA».
    chart: '{market}: 최근 24시간 가격',
  },
  list: {
    title: '오늘 목록',
    // {n}: «2»; {max}: «3».
    count: '{n}/{max}',
    empty: '위에서 마켓을 1~3개 추가하세요. 이 기기의 터미널과 데스크에 ★로 고정돼요.',
    pinned: '이 기기의 터미널과 데스크에 ★로 고정돼요.',
    // {n}: «5».
    many: '목록에 {n}개가 있어요. 하루는 1~3개에 집중하는 게 좋아요.',
    // {market}: «NVDA».
    remove: '{market} 삭제',
    start: '터미널에서 시작',
    desk: '데스크 열기',
  },
  rules: {
    title: '오늘의 내 규칙',
    connect: '규칙을 보려면 지갑을 연결하세요. 규칙은 이 기기에 지갑별로 저장돼요.',
  },
  disclaimer: '수치는 Hyperliquid 실시간 데이터를 RXN 엔진이 계산한 거예요. 매수·매도 권유가 아니며, 어떤 결과도 약속하지 않아요.',
};

export default today;
