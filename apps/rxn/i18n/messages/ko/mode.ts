import type { Messages } from '../index.ts';

/** Hyperliquid 계정 모드를 쉬운 말로: rxn.gg/portfolio의 카드와 주문 티켓 아래 한 줄. Hyperliquid 문서의 사실만 씁니다. 전환을 권하지 않고, 어느 모드가 더 낫다고 평가하지 않습니다. */
const mode = {
  title: '계정 모드',
  name: {
    standard: '표준',
    unified: '통합 계정',
    portfolio: '포트폴리오 증거금',
  },
  means: {
    standard: '무기한 선물 거래소마다 현물과 별도의 잔고가 있습니다. 포지션은 해당 거래소 잔고에서만 증거금을 씁니다.',
    unified: '토큰마다 잔고는 하나이며 현물에 있습니다. 그 USDC가 Hyperliquid 무기한 선물과 USDC로 정산하는 모든 거래소의 증거금입니다.',
    portfolio: '현물과 무기한 선물을 하나의 포트폴리오로 묶어 증거금을 계산합니다. HYPE, BTC 같은 토큰도 가치의 일부가 증거금에 반영됩니다.',
    other: 'Hyperliquid는 이 모드를 “{name}”(이)라고 부릅니다. RXN은 표준 계정처럼 거래소별로 증거금을 계산합니다.',
  },
  fact: {
    venues: 'HIP-3와 예측',
    venuesApart: 'HIP-3 거래소마다 잔고가 따로 있고, 예측은 현물에서 구매합니다.',
    venuesShared: 'USDC 기반 거래소와 예측은 하나의 USDC 잔고를 함께 쓰고, 다른 토큰 기반이면 그 토큰을 씁니다.',
    liquidation: '청산',
    byVenue: '같은 거래소의 교차 포지션은 그 잔고를 함께 쓰고 함께 청산됩니다. 격리 포지션은 자체 증거금으로만 유지됩니다.',
    byAccount: '증거금 비율이 {ratio}를 넘으면 단계적으로',
    actions: '하루 액션 수',
    upTo: '최대 {n}',
    noCap: '일일 상한 없음',
    limits: '한도',
    capped: 'Hyperliquid의 상한에 도달하면 계정은 포트폴리오 증거금 없이 증거금을 계산하는 방식으로 돌아갑니다.',
  },
  others: '모드별 차이',
  this: '이 계정',
  change: {
    money: {
      venue: '무기한 선물 거래소마다 현물과 별도의 잔고가 있습니다.',
      token: '토큰마다 현물에 잔고 하나, 그 토큰의 모든 거래소가 함께 씁니다.',
      portfolio: '현물과 무기한 선물을 하나의 포트폴리오로 묶어 증거금을 계산합니다.',
    },
    collateral: {
      none: '거래소 자체 토큰만 그 거래소의 증거금으로 계산됩니다.',
      some: 'HYPE, BTC 같은 토큰도 가치의 일부가 증거금에 반영됩니다.',
    },
    liquidation: {
      venue: '같은 거래소의 교차 포지션은 그 잔고를 함께 쓰고 함께 청산됩니다. 격리 포지션은 자체 증거금으로만 유지됩니다.',
      account: '증거금 비율이 {ratio}를 넘으면 계정이 단계적으로 청산될 수 있습니다.',
    },
    actions: {
      none: '하루 액션 수 상한이 없습니다.',
      limit: '하루 최대 {n}회 액션.',
    },
  },
  set: 'Hyperliquid에 있는 계정 설정이며, 여기서는 보여 주기만 합니다. RXN 키는 이를 절대 바꾸지 않습니다.',
  docs: 'Hyperliquid 문서',
  about: '이 모드의 의미',
  more: '포트폴리오에서 내 모드 보기',
} satisfies Messages['mode'];

export default mode;
