import type { Messages } from '../index.ts';

/** Words of an order held for RXN's fee shares, in Chinese: the English source is `en/subBuilders.ts`. */
const subBuilders = {
  // Why an order that opens was not sent: its shares of RXN's fee pass the ceiling, or the whole fee.
  held: {
    ceiling: '未发送：RXN 费用中分给{who}的份额合计 {total}%，超过本站设定的 {limit}% 上限。若不带这些份额发送，它们会在无人察觉时丢失。平仓和卖出所持仍可进行。',
    whole: '未发送：RXN 费用中分给{who}的份额合计 {total}%，超过全部费用。若不带这些份额发送，它们会在无人察觉时丢失。平仓和卖出所持仍可进行。',
    split: '平仓的订单已发送，不带这些份额；开仓的订单已暂缓。{held}',
  },
  // Whose shares, said after «for»: one role, two or three of them, or none known.
  who: {
    author: '作者',
    agent: '智能体创建者',
    partner: '合作伙伴',
    order: '此订单',
    two: '{a}和{b}',
    three: '{a}、{b}和{c}',
  },
} satisfies Messages['subBuilders'];

export default subBuilders;
