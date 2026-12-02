import type { Messages } from '../index.ts';

/**
 * 保险栓文案，简体中文；原文为 `en/safety.ts`。限额只做约束，不作承诺。
 */
const safety = {
  group: '保险栓',
  strict: {
    label: '严格模式',
    hint: '突破限额就拦下新交易',
  },
  trades: {
    label: '每日交易数',
    hint: '从午夜起新交易的上限',
    empty: '不限',
  },
  streak: {
    label: '连续亏损',
    hint: '之后暂停，不开新交易',
    off: '关',
    pause: '暂停',
    hours: '{h} 小时',
  },
  honest: '限额不能封住亏损本身：滑点和强平可能让你亏得比止损更多。它只拦得住通过 RXN 发出的订单。',
  warns: '始终提示：亏损后加大仓位，以及给亏损中的仓位加仓。',
  glance: {
    strict: '严格',
    trades: '每天 {n, plural, other {# 笔}}',
    streak: '亏 {n, plural, other {# 笔}}后暂停',
  },
  find: {
    RISK_OVER: '风险 {risk}：超过你每笔 {limit} 的限额',
    RISK_OVER_MARGIN: '没有止损：{risk} 保证金承担风险，超过你每笔 {limit} 的限额',
    RISK_OVER_ACCOUNT: '没有止损：整个账户都在风险中；你每笔的限额是 {limit}',
    TRADES_DAY: '今日交易：{n}/{limit} 笔；新交易从 {when} 起',
    LOSS_STREAK: '连续亏损 {n, plural, other {# 笔}}：暂停到 {when}',
    SIZE_UP: '比刚亏损的那笔更大：{usd}，上一笔 {last}',
    ADD_TO_LOSER: '给亏损中的{side, select, long {多单} other {空单}}加仓：当前 {usd}',
    UNREAD: '正在读取今日交易…',
    UNREAD_POSITION: '正在读取持仓…',
    UNREAD_PRICE: '正在计算订单价格…',
  },
  held: '严格模式：{say}。平仓仍可进行。',
  open: '我的规则',
  // The journal's «Make it a rule»: the period's longest run of losing trades, and the press that makes a pause of it.
  journal: {
    say: '最长连续亏损：连续 {n, plural, other {# 笔}}，{usd}',
    make: '设为规则',
  },
} satisfies Messages['safety'];

export default safety;
