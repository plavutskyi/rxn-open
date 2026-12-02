import type { Messages } from '../index.ts';

/** Hyperliquid's referral code on RXN: the first entry's step and the prize fund on the Rewards page. */
const hlReferral = {
  step: {
    label: 'Hyperliquid 推荐折扣',
    title: 'Hyperliquid 自己的推荐折扣',
    line: '设置推荐码 {code}，加入 Hyperliquid 的推荐计划：按 Hyperliquid 的条款，你前 {upTo} 交易量的交易所自身交易手续费可降低 {discount}。RXN 的费用保持不变。',
    sees: '钱包不会弹出：由你在此浏览器中批准的交易密钥签名，就像它为你的订单签名一样。它只能设置这个推荐码，不能设置其他推荐码。',
    whatLabel: '设置推荐码会做什么',
    what: '这是 Hyperliquid 的推荐计划，不是 RXN 的。一个 Hyperliquid 操作会把推荐码 {code} 设置到你的账户上。大多数钱包无法签署这类 Hyperliquid 操作，所以由你在此浏览器中批准的交易密钥签名：只用推荐码 {code}，且只在你按下按钮时签名。它不会转移资金，之后也无法更改。折扣覆盖哪些订单由 Hyperliquid 的规则决定，而不是 RXN；按其条款，Hyperliquid 会把自身手续费的一部分给推荐码的所有者，即 RXN。RXN 在每笔订单上的费用不变。',
    set: '设置推荐码',
    later: '暂不',
    busy: '正在设置推荐码…',
    done: '推荐码 {code} 已设置到你的 Hyperliquid 账户。',
    errors: {
      KEY: '此浏览器中的交易密钥未签名。没有任何变化：请开启交易后重试。',
      REFUSED: 'Hyperliquid 拒绝了：{detail}',
      SILENT: 'Hyperliquid 没有响应。请一分钟后再试。',
    },
  },
  fund: {
    title: '奖金池',
    line: '来自 Hyperliquid 推荐计划：设置了推荐码 {code} 的 {traders, plural, other {# 位交易者}}的交易中，Hyperliquid 自身手续费的一部分。其中不含 RXN 的费用。',
    in: '流入',
    paid: '已支付',
    left: '余额',
    atLeast: '至少 {amount}',
    fine: '每隔几分钟从 Hyperliquid 读取一次。每笔支付都是 RXN 进行的转账，并逐笔列出。',
    pageFine: '上面的奖励来自 RXN 自己的手续费；奖金池来自 Hyperliquid 推荐计划中 Hyperliquid 自身手续费的一部分。这里的任何内容都不是盈利承诺。',
  },
} satisfies Messages['hlReferral'];

export default hlReferral;
