import type { Messages } from '../index.ts';

/** Hyperliquid's referral code on RXN: the first entry's step and the prize fund on the Rewards page. */
const hlReferral = {
  step: {
    label: 'Hyperliquid 추천 할인',
    title: 'Hyperliquid 자체 추천 할인',
    line: '코드 {code}를 설정해 Hyperliquid 추천 프로그램에 참여하세요. Hyperliquid 조건에 따라 처음 {upTo}의 거래량에 대해 거래소 자체 거래 수수료가 {discount} 할인됩니다. RXN 수수료는 그대로입니다.',
    sees: '지갑은 열리지 않아요. 이 브라우저에서 승인한 거래 키가 주문에 서명하듯 서명해요. 이 키는 이 코드만 설정할 수 있어요.',
    whatLabel: '코드를 설정하면 일어나는 일',
    what: 'RXN이 아니라 Hyperliquid의 추천 프로그램입니다. Hyperliquid 액션 하나가 계정에 코드 {code}를 설정합니다. 대부분의 지갑은 이런 종류의 Hyperliquid 액션에 서명할 수 없어서, 이 브라우저에서 승인한 거래 키가 서명합니다. 코드 {code}로만, 버튼을 눌렀을 때만 서명합니다. 자금은 이동하지 않으며 나중에 바꿀 수 없습니다. 어떤 주문에 할인이 적용되는지는 RXN이 아니라 Hyperliquid 규칙이 정합니다. 그 조건에 따라 Hyperliquid는 자체 수수료의 일부를 코드 소유자인 RXN에게 줍니다. 각 주문의 RXN 수수료는 바뀌지 않습니다.',
    set: '코드 설정',
    later: '나중에',
    busy: '코드 설정 중…',
    done: '코드 {code}가 Hyperliquid 계정에 설정되었습니다.',
    errors: {
      KEY: '이 브라우저의 거래 키가 서명하지 않았어요. 바뀐 것은 없어요. 거래를 켠 뒤 다시 시도하세요.',
      REFUSED: 'Hyperliquid가 거부했습니다: {detail}',
      SILENT: 'Hyperliquid가 응답하지 않았습니다. 1분 후 다시 시도하세요.',
    },
  },
  fund: {
    title: '상금 기금',
    line: 'Hyperliquid 추천 프로그램에서 받은 금액으로, 코드 {code}를 설정한 {traders, plural, other {트레이더 #명}}의 거래에서 Hyperliquid 자체 수수료의 일부입니다. RXN 수수료는 포함되지 않습니다.',
    in: '유입',
    paid: '지급',
    left: '잔액',
    atLeast: '최소 {amount}',
    fine: '몇 분마다 Hyperliquid에서 읽어 옵니다. 모든 지급은 RXN이 하는 송금이며 하나하나 목록에 공개됩니다.',
    pageFine: '위의 리워드는 RXN 자체 수수료에서 나와요. 상금 기금은 추천 프로그램에 따른 Hyperliquid 자체 수수료의 일부에서 나와요. 이 페이지의 어떤 내용도 수익을 약속하지 않아요.',
  },
} satisfies Messages['hlReferral'];

export default hlReferral;
