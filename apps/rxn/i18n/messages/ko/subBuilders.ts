import type { Messages } from '../index.ts';

/** Words of an order held for RXN's fee shares, in Korean: the English source is `en/subBuilders.ts`. */
const subBuilders = {
  // Why an order that opens was not sent: its shares of RXN's fee pass the ceiling, or the whole fee.
  held: {
    ceiling: '전송되지 않음: RXN 수수료 중 {who}의 몫이 합계 {total}%로, 이 사이트에 설정된 상한 {limit}%를 넘습니다. 몫 없이 보내면 아무도 모르게 사라집니다. 청산과 보유분 매도는 계속 할 수 있습니다.',
    whole: '전송되지 않음: RXN 수수료 중 {who}의 몫이 합계 {total}%로, 수수료 전체보다 많습니다. 몫 없이 보내면 아무도 모르게 사라집니다. 청산과 보유분 매도는 계속 할 수 있습니다.',
    split: '청산 주문은 몫 없이 전송되었고, 신규 주문은 보류되었습니다. {held}',
  },
  // Whose shares, said after «for»: one role, two or three of them, or none known.
  who: {
    author: '작성자',
    agent: '에이전트 제작자',
    partner: '파트너',
    order: '이 주문',
    two: '{a}·{b}',
    three: '{a}·{b}·{c}',
  },
} satisfies Messages['subBuilders'];

export default subBuilders;
