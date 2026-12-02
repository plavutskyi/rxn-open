import type { Messages } from '../index.ts';

/** Words of Hyperliquid's own rules on a market, as English's `venueRules.ts` says them. */
const venueRules = {
  // The marks beside a market's name: short, one or two words.
  mark: {
    hyperp: 'Hyperp',
    isolated: '격리 전용',
    reduceOnly: '축소 전용',
    notPermitted: '허용되지 않음',
  },
  // One sentence behind each mark.
  about: {
    hyperp: '따라갈 외부 가격이 없어요. 오라클은 자체 마크 가격의 8시간 평균이라, 한쪽으로 쏠리면 펀딩비가 크게 불리해질 수 있어요.',
    hyperpTerms: '격리 증거금만 가능하고, 레버리지는 최대 {lev}예요.',
    isolated: '이 마켓에서 Hyperliquid는 격리 증거금만 받아요.',
    strict: '격리 증거금만 가능하고, 포지션을 닫기 전에는 증거금을 뺄 수 없어요.',
    reduceOnly: '{dex}에서 이 계정은 축소 전용으로 설정됐어요. 포지션을 줄이는 주문만 들어가요.',
    removed: '{dex}는 배포자가 승인한 계정의 주문만 받는데, 이 계정의 승인은 취소됐어요.',
    notApproved: '{dex}는 배포자가 승인한 계정의 주문만 받는데, 이 계정은 목록에 없어요.',
  },
  // Why an order is not sent: what Hyperliquid itself would refuse.
  refusal: {
    cross: '이 마켓에서는 교차 증거금을 쓸 수 없어요. Hyperliquid가 격리만 받아요.',
    marginStays: '이 포지션에서는 증거금을 뺄 수 없어요. 포지션이 닫히는 만큼 돌아와요.',
  },
  send: {
    reduceOnly: '축소 전용으로 보내져요. {dex}에서 이 계정은 축소만 할 수 있어 주문이 포지션을 넘어 열리지 않아요.',
    rest: '축소 전용으로 보내져요. 보유 포지션을 닫고, 포지션을 넘는 부분은 열리지 않아요.',
    unread: '축소 전용으로 보내져요. 포지션을 읽지 못해 주문은 보유분만 닫아요.',
  },
  // An action that went without one of its orders: which order did not go, and why — one sentence.
  dropped: {
    reduceOnly: '{dex}에서 이 계정은 축소만 할 수 있어 {coin} 포지션을 여는 주문은 보내지 않았고, 나머지는 보냈어요.',
    notApproved: '{dex}가 이 계정을 승인하지 않아 {coin} 포지션을 여는 주문은 보내지 않았고, 나머지는 보냈어요.',
    removed: '{dex}가 이 계정의 승인을 취소해 {coin} 포지션을 여는 주문은 보내지 않았고, 나머지는 보냈어요.',
    cross: '이 마켓에서 Hyperliquid가 격리 증거금만 받아 {coin} 포지션을 여는 주문은 보내지 않았고, 나머지는 보냈어요.',
    other: 'Hyperliquid 자체 규칙이 받지 않아 {coin} 포지션을 여는 주문은 보내지 않았고, 나머지는 보냈어요.',
  },
  // A HIP-3 venue's page: where cross margin is open.
  dex: {
    label: '증거금',
    cross: '모든 마켓에서 교차 가능',
    isolated: '격리 전용',
    mixed: '{n}개 마켓 중 {cross}개에서 교차 가능',
    rest: '나머지는 격리 전용',
    about: 'HIP-3 거래소에서는 배포자가 마켓별로 교차 증거금을 열어요.',
  },
  // Hyperliquid's TWAP while it is not sending.
  twap: {
    held: '가격 한도에서 대기 중',
    heldNote: '한도를 넘으면 주문이 체결되지 않아요. 가격이 돌아오면 다시 진행돼요.',
    waiting: '트리거 대기 중',
  },
} satisfies Messages['venueRules'];

export default venueRules;
