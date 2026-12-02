/** Words of «one sentence → a bot» in Korean, from `../en/sentence.ts`: the same keys, the same placeholders. */
const sentence = {
  /** rxn.gg/autopilot's line under its title where this is the page's only part. */
  pageSub: '한 문장으로 말하세요. RXN이 봇을 만들고, 최근 30일로 테스트하고, 모의 거래에서 돈 없이 시작해요.',
  title: '봇이 할 일을 말해 주세요',
  placeholder: '매일 BTC를 $50씩 사고 10% 떨어지면 멈춰',
  build: '봇 만들기',
  reading: '읽는 중…',
  /** Three sentences to tap; the grid's two prices come from the price now. */
  examples: '예시',
  example: {
    dca: '매일 BTC를 $50씩 사고 10% 떨어지면 멈춰',
    trend: 'SOL 추세를 따라가고 거래당 리스크는 $5',
    grid: 'ETH에 {lower}~{upper} 그리드를 걸어 줘',
  },
  note: '입력한 문장은 Anthropic의 AI 모델이 읽어요. 문장만 전달되고 지갑 정보는 전달되지 않아요. RXN은 문장을 저장하지 않아요. 모든 숫자는 RXN 엔진이 확인하고, 버튼을 누르기 전에는 아무것도 시작되지 않아요.',
  /** Under the note: the way to the Privacy Policy's row on who reads the sentence. */
  privacy: '문장 처리 방식',
  /** The card. */
  understood: '이렇게 이해했어요',
  bot: '{template, select, dca {{coin} 적립식} trend {{coin} 추세} other {{coin} 그리드}}',
  about: '{template, select, dca {정해진 금액을 일정마다 사고, 손절가에서 모두 팔아요.} trend {가격이 돌파하면 진입하고, 손절가에서 종료해요.} other {두 가격 사이의 라인에서 낮게 사고 높게 팔아요.}}',
  rows: {
    buys: '매수',
    buysValue: '{coin} {amount}씩 {every, select, 1 {1시간마다} 4 {4시간마다} 8 {8시간마다} 24 {매일} other {매주}}, {buys, plural, other {#회}}: 총 {budget}',
    stop: '손절가',
    stopValue: '{price}. 여기서 모두 팔아요.',
    cap: '이 가격 위로는 매수 안 함',
    trades: '거래',
    tradesValue: '{sides, select, long {롱만} short {숏만} other {롱과 숏}}, {frame} 캔들, {signal, select, cross {두 이평선이 교차할 때} other {최근 캔들 20개를 돌파할 때}}',
    perTrade: '거래당 리스크',
    leverage: '레버리지',
    leverageValue: '{leverage}배, 격리',
    range: '구간',
    rangeValue: '{lower}–{upper}, 라인 {lines}개',
    order: '주문당',
    orderValue: '{amount}. {side, select, short {먼저 매도해요.} other {먼저 매수해요.}}',
    gridStop: '손절가',
    gridStopValue: '{price}. 여기서 모두 종료해요.',
    loss: '최대 손실',
    lossValue: '{loss}. 갭이나 장애 시에는 더 클 수 있어요.',
  },
  assumed: '말하지 않은 항목: {fields}. {count, plural, other {템플릿이 정했어요.}}',
  field: {
    amount: '금액',
    every: '주기',
    buys: '매수 횟수',
    cap: '가격 상한',
    stop: '손절가',
    maxLoss: '손실 한도',
    range: '구간',
    lines: '라인 수',
    leverage: '레버리지',
    side: '방향',
    perTrade: '거래당 리스크',
    frame: '캔들 주기',
    signal: '신호',
  },
  /** A number the person wrote in words was not taken. */
  digits: '숫자는 아라비아 숫자로 써 주세요: “삼십 달러”가 아니라 “$30”.',
  test: {
    reading: '최근 30일로 테스트하는 중…',
    line: '최근 {days}일: 수수료 {fees} 차감 후 {net}. 최대 낙폭: {drawdown}.',
    badge: '시뮬레이션일 뿐, 실제 결과 아님',
    limit: '{date}에 손실 한도에 닿아 거기서 멈췄을 거예요.',
    anchored: '테스트는 30일 전 가격에서, 지금 가격과 떨어진 만큼 같은 거리에 가격을 둬요.',
    idle: '이 30일 동안 거래가 없었어요.',
    failed: '과거 데이터 테스트를 읽지 못했어요.',
    again: '다시 테스트',
  },
  startDemo: '모의 거래로 시작',
  demoNote: '모의 거래는 실시간 가격으로 종이 위에서 거래해요. 돈은 들지 않아요.',
  change: '수정',
  goLive: '실전으로: 다섯 단계와 내 서명',
  /** One question back to the person. */
  ask: '{ask, select, MARKET {어느 마켓인가요? BTC나 ETH처럼 하나를 말해 주세요.} TEMPLATE {무엇을 할까요? 일정마다 사기, 추세 따라가기, 두 가격 사이에 그리드 걸기 중에서 골라 주세요.} other {이해하지 못했어요. 무엇을, 어느 마켓에서, 얼마로 거래할지 말해 주세요.}}',
  error: '{code, select, limit {시도가 너무 많아요. {minutes, plural, other {#분}} 뒤에 다시 시도하세요.} unavailable {지금은 문장을 읽을 수 없어요. 나중에 다시 시도하세요.} markets {Hyperliquid 마켓을 읽지 못했어요. 잠시 후 다시 시도하세요.} other {되지 않았어요. 다시 시도하세요.}}',
  /** The engine's refusals, one a line. */
  refused: 'RXN이 이 봇을 만들 수 없어요',
  refusal:
    '{code, select, MARKET_UNKNOWN {{market}은(는) 봇이 거래할 수 있는 Hyperliquid 마켓이 아니에요.} MARKET_DEX {{market}은(는) Hyperliquid 자체 무기한 선물이 아니에요. 이 봇들은 그것만 거래해요.} MARKET_THIN {{market}은(는) 봇에게 너무 얇아요: 거래도 미결제약정도 너무 적어요.} NO_PRICE {{market} 가격을 읽지 못했어요. 잠시 후 다시 시도하세요.} LEVERAGE {{asked}배는 한도를 넘어요. {bot, select, dca {적립식 봇은 {max}배로 돌아요.} trend {추세 봇은 이 마켓에서 최대 {max}배로 돌아요.} other {그리드는 이 마켓에서 최대 {max}배로 돌아요.}}} BELOW_MINIMUM {{asked}은(는) Hyperliquid의 주문당 최소 금액 {min}보다 작아요.} BUYS {적립식 봇은 1회부터 {max}회까지 매수해요.} TOTAL {{total}로는 {amount} 매수를 한 번도 할 수 없어요.} HORIZON {그러면 {asked}일 동안 매수해요. 봇은 최대 {days}일까지 돌아요.} CAP {가격 상한은 0보다 큰 가격이어야 해요.} STOP_LINE {손절가({stop})는 지금 가격({price})보다 낮고, 가격 상한보다도 낮아야 해요.} STOP_DROP {{asked}% 하락은 손절이 아니에요. 100% 미만이어야 해요.} PER_TRADE {거래당 리스크({risk})가 손실 한도({limit})보다 커요.} LOSS_SMALL {손실 한도 {limit}은(는) 주문 하나를 걸기에도 너무 작아요. 최소 {min}로 하세요.} RANGE {그리드에는 두 가격이 필요해요: 구간의 하단과 상단.} OUTSIDE {지금 가격({price})이 {lower}–{upper} 밖에 있어요. 그리드는 가격이 구간 안에 있을 때 시작해요.} LINES {그리드 라인은 {min}개부터 {max}개까지예요. 요청한 수는 {asked}개예요.} TOO_DENSE {라인 간격이 마켓의 가격 단위보다 좁아요. 라인을 줄이거나 구간을 넓히세요.} FEES {간격마다 버는 금액이 수수료보다 적어요. 라인을 줄이거나 구간을 넓히세요.} WORST_CASE {최악의 경우 {worst}로, 손실 한도 {limit}보다 커요. 한도를 올리거나 봇을 작게 하세요.} HOLDS {{holds}을(를) 보유하게 돼요. 봇은 손실 한도의 20배까지만 보유하므로 {limit}은(는) 너무 낮아요. 최소 {need}로 하세요.} ACCOUNT {{limit}을(를) 잃을 수 있어서, 계정에 있는 금액({account})보다 커요.} MARKET_TAKEN {{market}에서 이미 다른 봇이 돌고 있어요. 마켓 하나에 봇 하나예요.} other {엔진이 거부했어요({code}).}}',
  /** In the terminal, when «Start in Demo» could not start it there. */
  demoRefused:
    '{code, select, NOT_FLAT {모의 거래에 {coin} 포지션이나 주문이 있어요. 그것을 종료한 뒤 알고에서 봇을 시작하세요.} RUNNING {모의 거래에서 {coin}에 이미 봇이 돌고 있어요. 먼저 멈추세요.} ELSEWHERE {모의 거래가 다른 탭에서 열려 있어요. 거기서 봇을 시작하세요.} LOST {봇의 일부가 전달되지 않았어요: {fields}. 아무것도 시작되지 않았어요. 알고에서 설정하세요.} LATE {봇이 너무 오래 기다려서 시작되지 않았어요. 다시 만들거나 알고에서 설정하세요.} TIMEOUT {모의 거래가 제때 {coin}을(를) 열지 못했어요. 알고에서 봇을 시작하세요.} other {봇이 모의 거래에서 시작되지 않았어요. 알고에서 설정하세요.}}',
};

export default sentence;
