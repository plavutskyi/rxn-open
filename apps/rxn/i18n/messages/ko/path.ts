import type { Messages } from '../index.ts';

/** The newcomer's path in Demo: five short steps, each one action and one line of why. */
const path = {
  label: '모의 거래 가이드',
  of: '{n}/{total}',
  // Read aloud when a step changes by itself: «Step 2 of 5: Don’t let a loss grow».
  now: '{total}단계 중 {n}단계: {title}',
  close: '모의 거래 가이드 영구히 닫기',
  fold: '모의 거래 가이드 접기',
  folded: '모의 거래 가이드',
  skip: '건너뛰기',
  done: '완료',
  skipped: '건너뜀',
  steps: {
    trade: '거래',
    stop: '손절',
    exit: '청산',
    plan: '계획',
    bot: '봇',
  },
  trade: {
    title: '첫 거래',
    do: '금액을 고르고 롱 또는 숏을 누르세요.',
    why: '누르기 전에 주문창이 최대 손실과 지불할 금액을 보여 줍니다.',
    go: '주문창 열기',
    glow: '누르기 전에 읽어 보세요',
  },
  stop: {
    title: '손실이 커지지 않게',
    do: '포지션에 손절을 거세요.',
    why: '정한 가격 근처에서 손실을 제한합니다. 급한 장에서는 조금 불리하게 체결될 수 있습니다.',
    at: '포지션은 {price}에서 닫힙니다.',
    none: '먼저 거래를 여세요: 1단계.',
    go: '손절 걸기',
    change: '손절 바꾸기',
    glow: '내 손절',
    // On a phone: the position's line, where its stop is set (its positions' TP / SL).
    glowPosition: '내 포지션',
  },
  exit: {
    title: '빠져나오기',
    do: '절반을 닫고, 나머지도 닫으세요 — 포지션에서.',
    why: '절반을 닫으면 결과 일부가 확정되고, 나머지는 열려 있습니다.',
    go: '내 포지션 열기',
    glow: '절반 또는 전부 종료',
  },
  plan: {
    title: '나만의 계획',
    do: '다음 거래 전에 세 줄.',
    why: '시장이 시험하기 전에 어디서 틀린 것인지 정하세요.',
    lights: '가격 흐름',
    lightsAbout: '1시간, 4시간, 하루 동안 가격이 간 방향. 지나간 움직임이지 예측이 아닙니다.',
    frame: '{frame, select, 1h {1시간} 4h {4시간} other {1일}}',
    way: '{way, select, up {상승} down {하락} flat {횡보} other {읽지 못함}}',
    side: '방향',
    long: '롱',
    short: '숏',
    whyLabel: '진입 이유',
    whys: {
      trend: '추세',
      level: '가격대',
      news: '뉴스',
      other: '기타',
    },
    wrong: '틀린 지점',
    take: '익절 지점',
    // Under the fields while «Where I’m wrong» holds the Guard’s price as it is now, not one the person typed. The Guard
    // closes at the market once the price gets there, and a price that jumps fills past it: the line says whose price it
    // is and that it is no promise of a fill there — never advice to put the stop there.
    wrongGuard: 'Guard는 여기서 시장가로 닫아요. 더 멀리 체결될 수도 있어요.',
    keep: '계획 저장',
    kept: '계획을 저장했습니다. 손절과 익절이 포지션에 걸렸습니다.',
    // The same, for a plan with no take: only its stop is set.
    keptStop: '계획을 저장했습니다. 손절이 포지션에 걸렸습니다.',
    keptNoPosition: '계획을 저장했습니다. 다음 거래에 쓸 수 있습니다.',
    // The browser kept nothing (private mode, site data off): never «kept».
    notKept: '이 브라우저가 계획을 저장하지 않았습니다. 이번 방문에만 유효합니다.',
    notKeptOnPosition: '손절과 익절은 포지션에 걸렸지만, 이 브라우저가 계획을 저장하지 않았습니다.',
    notKeptOnPositionStop: '손절은 포지션에 걸렸지만, 이 브라우저가 계획을 저장하지 않았습니다.',
    // A price off the market's tick was moved in its field: nothing kept yet.
    moved: '가격을 시장의 호가 단위에 맞췄습니다. 확인하고 다시 누르세요.',
    // From the first part (why) to the second (prices); the summary's button goes back.
    next: '다음',
    change: '변경',
    // The engine's figure: the move to the stop, both taker fees and slippage. {usd} for the position held; {pct} of a trade's size.
    loss: '손절에 닿으면 포지션은 수수료 포함 약 {usd} 손실입니다.',
    lossShare: '손절에 닿으면 거래는 수수료 포함 규모의 약 {pct}를 잃습니다.',
    problems: {
      price: '가격을 기다리는 중…',
      wrong: '롱은 손절을 현재가 아래에, 숏은 위에 두세요.',
      // A stop beyond the Guard of the position: the Guard is met first and closes it, so the stop is not taken.
      guard: '이 손절보다 Guard가 먼저 포지션을 닫아요. 손절을 가격에 더 가깝게 두세요.',
      take: '롱은 익절을 현재가 위에, 숏은 아래에 두세요.',
    },
  },
  bot: {
    title: '봇에게 맡기기',
    do: '모의 거래에서 봇을 시작하세요.',
    doPlanTake: '한 문장으로 손절과 익절이 담긴 계획을 모의 거래의 봇에게 넘깁니다.',
    // The same, for a plan with no take: its stop only.
    doPlan: '한 문장으로 손절이 담긴 계획을 모의 거래의 봇에게 넘깁니다.',
    why: '봇은 RXN이 열려 있는 동안 작동합니다 — 먼저 모의로.',
    sentence: '한 문장으로 만드는 봇',
    grid: '주문창의 그리드',
    // On a phone, or a market the desk's ticket does not open in Demo: the Bots section, whose Demo starts a grid.
    bots: '봇 열기',
    say: '{side} {coin}, 손절 {wrong}',
    sayTake: '{side} {coin}, 손절 {wrong}, 익절 {take}',
    sayTrend: '추세가 맞으면 {side} {coin}, 손절 {wrong}',
    sayTrendTake: '추세가 맞으면 {side} {coin}, 손절 {wrong}, 익절 {take}',
    glow: '모의 거래의 봇',
  },
  end: {
    title: '다섯 단계 완료',
    line: '실제 자금으로 해 볼까요? 지갑을 연결하세요. 모의 계좌는 그대로 남습니다.',
    wallet: '지갑 연결',
    learn: '지갑은 어떻게 작동하나요',
    finish: '마치기',
  },
  offer: {
    title: '선물 거래가 처음인가요?',
    line: '{amount}의 연습 자금으로 모의 거래에서 짧은 다섯 단계.',
    go: '모의 거래 시작',
    close: '나중에',
  },
} satisfies Messages['path'];

export default path;
