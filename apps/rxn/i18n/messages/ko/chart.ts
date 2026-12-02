import type { Messages } from '../index.ts';

/** Words of the chart, in Korean. */
const chart = {
  label: '{market} 차트',
  tickLine: '{market} 틱 라인',

  intervals: {
    seconds: '초',
    minutes: '분',
    hours: '시간',
    days: '일 이상',
    trades: '체결 건수 기준',
    tick: '틱',
    tickLabel: '틱 라인',
    all: '전체 주기',
    pin: '{interval} 고정',
    unpin: '{interval} 고정 해제',
  },

  settings: {
    label: '차트 설정',
    volume: '거래량',
    funding: '펀딩비',
    interest: '미결제약정',
    grid: '격자',
    spot: '현물 가격선',
    candles: '캔들',
    scale: '눈금',
    colours: '색상',
    zone: '시간대',
    device: '이 기기',
    styles: {
      candles: '캔들',
      hollow: '빈 캔들',
      bars: '바',
      line: '라인',
    },
    scales: {
      linear: '선형',
      log: '로그',
      percent: '%',
    },
    colors: {
      mint: '민트와 레드',
      classic: '틸과 로즈',
      contrast: '블루와 앰버',
      mono: '화이트와 슬레이트',
    },
    zones: {
      utc: 'UTC',
      newYork: '뉴욕',
      chicago: '시카고',
      london: '런던',
      kyiv: '키이우',
      dubai: '두바이',
      singapore: '싱가포르',
      hongKong: '홍콩',
      tokyo: '도쿄',
      sydney: '시드니',
    },
  },

  layers: {
    label: '차트의 선',
    labelHidden: '차트의 선: {n}개 숨김',
    head: '캔들 위에 표시되는 내 계정의 항목입니다. 여기서 숨겨도 포지션과 주문에는 그대로 남습니다.',
    kinds: {
      position: '포지션과 손익',
      orders: '주문, 익절과 손절',
      liquidation: '청산',
      guard: 'Guard',
    },
    fills: '내 매수와 매도',
    tags: '라벨',
    tagStyles: { compact: '간단히', full: '전체' },
    showAll: '모두 표시',
    hideAll: '모두 숨기기',
  },

  menu: {
    label: '차트 메뉴',
    order: '{price}에 주문',
    notLive: '차트 데이터가 실시간이 아니에요.',
    alert: '{price}에 알림',
    removeAlert: '{price} 알림 삭제',
    blocked: '이 브라우저에서 알림이 차단돼 있어요.',
    reading: '시장을 읽는 중…',
    copy: '{price} 복사',
    copied: '복사됨',
    reset: '보기 초기화',
  },

  alertAbove: '이상',
  alertBelow: '이하',

  tick: {
    lastPrice: '{market} 최근 체결가',
    lastPriceAt: '{market} 최근 체결가, {price}',
    entry: '진입',
    tp: 'TP',
    sl: 'SL',
    liquidation: '청산',
  },

  bigTrades: {
    label: '대량 체결, {threshold} 이상',
    title: '대량 체결',
    from: '{threshold} 이상',
    seconds: '{n}초',
    minutes: '{n}분',
    hours: '{n}시간',
  },
  draft: { buy: '매수', sell: '매도', shown: '주문 초안', hide: '숨기기', guard: '전송 후 Guard' },
} satisfies Messages['chart'];

export default chart;
