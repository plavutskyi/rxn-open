import type { Messages } from '../index.ts';

/** Words of rxn.gg's front page, in Korean. */
const landing = {
  nav: {
    label: '메인',
    brand: 'RXN, 페이지 맨 위로',
    x: 'X의 RXN',
    menu: '메뉴',
    leaderboard: '리더보드',
  },
  cta: {
    open: '터미널 열기',
    start: '거래 시작하기',
    demo: '모의 거래 해보기',
    openFull: '터미널 열기',
    practice: '실시간 가격으로 모의 거래',
    more: '더 보기',
  },
  invite: {
    line: '{code} 님의 초대입니다. 먼저 모의 거래로 해 보세요. 비트코인을 실시간 가격으로, 지갑 없이.',
  },
  hero: {
    title: '<line>{market}, {when, select, sat {토요일에도} sun {일요일에도} other {언제든지}}.</line> <line>연중무휴.</line>',
    titlePlain: 'NVDA, 언제든지. 연중무휴.',
    rotate: 'NVDA · 골드 · 테슬라 · 원유 · S&P 500',
    sub: '모든 Hyperliquid 마켓을 하나의 터미널에서. 청산 전에 Guard, 클릭 전에 모든 비용.',
  },
  status: {
    nyse: 'NYSE <b>{state}</b>',
    state: '{state, select, open {개장} other {휴장}}',
    newYork: '뉴욕 {time}',
    timeFallback: '월 오전 9:30',
    rxn: 'RXN 거래 가능',
  },
  ticker: {
    label: '마켓, Hyperliquid 실시간',
  },
  safety: {
    title: '터미널이에요.\n자금은 안 맡아요.',
    link: '거래 키의 작동 방식',
    wallet: { tag: '내 지갑', title: '서명은 모두 내가', line: '입금과 출금은 Hyperliquid에서만, 내 서명으로 이뤄져요. 서명 한 번으로 거래 키가 켜져요.' },
    terminal: { tag: 'RXN 터미널', title: '거래는 하고, 출금은 못 해요', line: '차트, 호가창, 주문창, Guard. 거래 전용 키를 쓰며, 이 키는 {min}~{max}일 동안 유효하고 그 뒤에는 다시 서명해요.' },
    account: { tag: 'Hyperliquid 계정', title: '돈은 여기에 있어요', line: '증거금과 포지션은 내 명의의 내 Hyperliquid 계정에 있어요. 체결과 정산도 그곳에서 이뤄져요.' },
    signs: '키에 서명',
    sends: '주문 전송',
    fine: '거래에는 위험이 있어요: 급변하는 시장에서 Guard는 더 나쁜 가격에 체결될 수 있어요.',
    can: {
      title: 'RXN 키가 할 수 있는 일',
      orders: '주문 넣기와 취소',
      guard: 'Guard 손절 걸기',
      close: '포지션 종료',
    },
    never: {
      title: '절대 할 수 없는 일',
      withdraw: '자금 출금',
      transfer: '다른 사람에게 이체',
      outlive: '{max, plural, other {#일}} 넘게 유지',
    },
  },
  markets: {
    title: '모든 마켓을\n한 스크리너에.',
    shares: '여기서 거래하는 주식과 지수는 가격을 추종하는 무기한 선물이에요. 실제 주식이 아니에요.',
    seeAll: '전체 마켓 보기',
    live: 'Hyperliquid 실시간 데이터',
  },
  screener: {
    counts: {
      all: '{n, plural, other {마켓}}',
      stocks: '{n, plural, other {미국 주식, 24시간}}',
      crypto: '{n, plural, other {암호화폐 무기한 선물}}',
      other: '{n, plural, other {지수, 원자재, 외환 등}}',
    },
    label: '마켓, Hyperliquid 실시간',
    kinds: '마켓 종류',
    tabs: { all: '전체', crypto: '암호화폐', stocks: '주식', indices: '지수', commodities: '원자재', fx: '외환' },
    kind: { crypto: '암호화폐', stocks: '주식', indices: '지수', commodities: '원자재', fx: '외환', preipo: '상장 전', rates: '금리' },
    market: '마켓',
    price: '가격',
    change: '24시간',
    volume: '거래대금',
    funding: '시간당 펀딩비',
    loading: '마켓 불러오는 중…',
    // The screener's markets by the names a reader of this language knows them.
    names: { btc: '비트코인', nvda: '엔비디아', gold: '금', sp500: 'S&P 500', eth: '이더리움', oil: 'WTI 원유', tsla: '테슬라', eur: 'EUR/USD' },
  },
  weekend: {
    title: '주말 내내\n열려 있어요.',
    hours: '시간: 금요일 마감부터 월요일 개장까지. 주식, 금, 원유는 계속 거래돼요.',
  },
  clock: {
    dayShort: '{day, select, fri {금} sat {토} sun {일} other {월}}',
    when: '{day} {time}',
  },
  moments: {
    closed: {
      tag: '24시간',
      title: '월가는 문을 닫아도 RXN은 열려 있어요.',
      line: '주식, 금, 원유는 밤에도 주말에도 계속 거래돼요. 미국 정규장이 언제 다시 열리는지는 주문창이 알려 줘요.',
    },
    scalp: {
      tag: '스캘핑',
      title: '새벽 3시의 1초봉.',
      line: '틱봉과 1초봉, 호가창, 체결 내역. 도시가 잠든 사이에도 실시간이에요.',
    },
    guard: {
      tag: 'Guard',
      title: '내 손절이 지키고 있어요.',
      line: '청산될 수 있는 포지션이면 Guard가 진입가와 청산가 사이에 자리해요. 기본으로 켜져 있어요.',
    },
    practice: {
      tag: '모의 거래',
      title: '모의 자금으로 먼저 연습하세요.',
      line: '내 돈을 넣기 전에 Hyperliquid 자체 무기한 선물을 실시간 가격으로 거래해 보세요. 터미널의 주문창과 수수료도 그대로예요.',
    },
    bell: {
      tag: '내 계정',
      title: '개장 종이 울릴 때, 이미 포지션을 잡고 있어요.',
      line: '금요일 마감부터 월요일 개장까지, 같은 차트, 같은 호가창, 같은 계정.',
    },
  },
  figure: {
    times: '{n}배',
    upTo: '최대 {n}배',
    days: '{n, plural, other {#일}}',
    daysShort: '{n}일',
  },
  tools: {
    title: '다음 틱을 위해\n만들었어요.',
    scalp: {
      tag: '스캘핑 화면',
      title: '1초봉. 가격별 체결량.',
      alt: 'RXN의 Scalp 화면: 거래소 호가 단위의 오더북과 가격별 체결',
    },
    risk: {
      tag: '리스크로 수량 정하기',
      title: '위험을 고르면 주문창이 수량을 계산해요.',
      result: '= {size}',
      stop: '손절 {stop}',
    },
    guard: {
      tag: 'Guard',
      title: '청산가까지 {share} 지점에 거는 손절.',
      line: 'Hyperliquid에 직접, 청산될 수 있는 모든 포지션에 걸려요. 기본으로 켜져 있어요.',
      entry: '진입가',
      liq: '청산가',
    },
    chase: {
      tag: '체이스와 분할 주문',
      title: '가격을 따라가는 메이커 전용 주문.',
      alt: 'RXN 주문창 옵션 더보기의 체이스: 한도까지 가격을 따라가는 포스트 온리 주문',
    },
    desk: {
      tag: '내 데스크',
      title: '한 번 배치하고, 계속 쓰세요.',
      alt: '컴퓨터의 RXN 터미널: 차트, 호가창, 체결 내역, 주문 티켓이 한 화면에',
    },
  },
  predictions: {
    eyebrow: '예측',
    title: '이벤트도 거래하세요.',
    open: '예측 열기',
    // The card's live event: over it while it is live; while the list is read; with nothing to show.
    live: '실시간',
    loading: '시장을 불러오는 중…',
    none: '지금 보여 드릴 실시간 가격이 없습니다. 전체 목록은 한 번만 누르면 됩니다.',
  },
  cost: {
    title: '클릭 전에,\n비용을 한눈에.',
    cap: 'RXN 수수료는 Hyperliquid 자체 수수료에 더해져요. TWAP 주문에는 RXN 수수료가 없어요.',
    more: '수수료 구조',
  },
  fees: {
    what: {
      standard: '암호화폐와 일반 마켓',
      growth: '그로스 모드 마켓(대부분의 주식 포함)',
      postOnly: '직접 거는 메이커 전용 지정가 주문',
      algo: '체이스나 분할 주문의 메이커 전용 주문',
    },
  },
  calc: {
    title: 'RXN 수수료는 얼마일까요?',
    size: '포지션 규모',
    kind: '주문 유형',
    kinds: { standard: '일반 마켓', growth: '그로스 모드', algo: '체이스 / 분할', postOnly: '내 메이커 전용 지정가' },
    fee: 'RXN 수수료',
    of: '{size}의 {rate}',
  },
  agents: {
    eyebrow: '에이전트',
    early: '얼리 액세스',
    readOnly: '지금은 읽기 전용',
    title: '에이전트에게는\n키 대신 예산을.',
    figures: {
      tools: '마켓을 읽는 도구',
      days: '가장 긴 위임 기간',
      withdraw: '출금할 방법',
    },
    mandate: {
      label: '에이전트에게 서명해 주는 한도의 예시',
      head: '에이전트 한도',
      tag: '예시',
      loss: '손실 한도',
      size: '포지션 상한',
      guard: 'Guard',
      guardValue: '청산될 수 있는 포지션에',
      note: '지갑으로 한 번 서명해요. 포지션 종료는 언제나 실행돼요.',
    },
    board: {
      title: '또는 순위표에서 하나 고르세요',
      ranked: '실제 체결 {n}건부터 순위',
      fresh: '신규',
      'funding-harvest': '모든 마켓',
      'trend-rider': 'BTC와 ETH',
      'earnings-guard': '미국 주식 무기한 선물',
      'weekend-index': 'S&P 500 무기한 선물',
    },
    link: '에이전트 둘러보기',
  },
  practice: {
    eyebrow: '모의 거래',
    title: '실전 전에 먼저 연습하세요.',
    line: 'Hyperliquid 자체 무기한 선물에서 {balance} 모의 자금. 지갑은 필요 없어요.',
    figures: {
      balance: '모의 잔고',
      replay: '어제 시장의 최고 리플레이 속도',
    },
  },
  partners: {
    title: '트레이더를 초대하고\n수수료의 {share}를 받으세요.',
    line: '추천한 트레이더가 내는 RXN 수수료 중, 각자의 첫 거래부터 {months, plural, other {#개월}}간.',
    fine: '새 트레이더만 인정돼요. 내 지갑은 인정되지 않아요.',
    steps: {
      share: { title: '링크 공유' },
      trade: { title: 'RXN에서 거래' },
      paid: { title: 'USDC로 받기' },
    },
    go: '추천 페이지 열기',
    creators: {
      tag: '에이전트 제작자',
      line: '내 에이전트의 거래가 내는 RXN 수수료 중, 수익이든 손실이든. 실제 체결로 순위가 매겨져요.',
      go: '에이전트 만들기',
    },
  },
  blog: {
    eyebrow: '블로그',
    title: '숫자로 보는 시장.',
    all: '전체 글',
    english: '영문',
    day: '{year}년 {month} {day}일',
  },
  start: {
    title: '첫 거래까지 네 단계.',
    connect: { title: '연결', line: '지금 쓰는 EVM 지갑 그대로. Rabby, MetaMask 등 무엇이든요.' },
    fund: { title: '입금', line: '어느 네트워크에서든 1분 정도면 돼요. 돈은 내 Hyperliquid 계정에 그대로 있어요.' },
    enable: { title: '거래 켜기', line: '서명 한 번. 거래는 하되 출금은 못 하는 키.' },
    trade: { title: '거래', line: '고른 리스크로 수량을 정해요. Guard는 기본으로 청산 전에 걸려요.' },
    paused: '곧 거래가 열려요',
    pausedLine: '모든 마켓은 지금 터미널에서 실시간으로 열려 있어요. 지갑 없이 둘러보세요.',
  },
  faq: {
    title: '자주 묻는 질문',
    docs: '문서 읽기',
    money: {
      q: '제 돈은 어디에 있나요?',
      a: '내 명의의 내 Hyperliquid 계정에 있어요. RXN은 보관하지 않아요. 입금과 출금은 내 지갑 서명으로 Hyperliquid에서만 이뤄져요.',
    },
    key: {
      q: 'RXN 키로 출금할 수 있나요?',
      a: '아니요. 거래는 할 수 있지만 출금이나 이체는 못 하며, 유효 기간은 {min}~{max}일이에요. 다만 이 키가 낸 거래로 증거금을 잃을 수는 있어요.',
    },
    wallet: {
      q: '둘러보려면 지갑이 필요한가요?',
      a: '아니요. 모든 마켓, 차트, 호가창은 지갑 없이 열리고, 모의 거래에서는 {balance}의 모의 자금으로 실시간 가격에 거래해 볼 수 있어요. 지갑은 실거래를 하고 싶을 때만 연결하세요.',
    },
    cost: {
      q: '비용은 얼마인가요?',
      a: 'Hyperliquid 수수료에 RXN 수수료가 더해져요: 암호화폐와 일반 마켓은 {standard}, 그로스 모드 마켓(대부분의 주식 포함)은 {growth}, 체이스나 분할 주문의 메이커 전용 주문은 {algo}, 직접 거는 메이커 전용 지정가 주문은 {postOnly}. 서명하기 전에 주문창이 합계를 보여 줘요.',
    },
    stocks: {
      q: '실제 주식을 사는 건가요?',
      a: '아니요. 가격을 추종하는 무기한 선물이에요: 소유권, 배당, 의결권이 없어요.',
    },
    sunday: {
      q: '일요일에 주식이 어떻게 거래되나요?',
      a: 'Hyperliquid 위에 만든 거래소의 주식 무기한 선물은 24시간 거래돼요. 미국 정규장 시간 밖에서는 각 거래소의 자체 호가창에서 가격이 정해져서, 변동과 스프레드가 더 클 수 있어요. 미국 정규장이 언제 다시 열리는지는 주문창이 알려 줘요.',
    },
    guard: {
      q: 'Guard면 확실히 빠져나올 수 있나요?',
      a: '아니요. Guard는 Hyperliquid의 손절 주문으로, 진입가에서 청산가까지 {share} 지점에 걸려요. 급변하는 시장에서는 손절이 더 나쁜 가격에 체결될 수 있어요.',
    },
    independent: {
      q: 'RXN은 Hyperliquid의 일부인가요?',
      a: '아니요. RXN은 Hyperliquid 공개 API 위에 만든 독립 터미널이에요. 주문은 Hyperliquid로 가서 그곳에서 정산돼요.',
    },
  },
  final: {
    closed: '미국 증시는 휴장.\nRXN은 연중무휴.',
    open: '미국 증시는 개장.\nRXN은 연중무휴.',
  },
} satisfies Messages['landing'];

export default landing;
